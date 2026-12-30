from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable, Sequence
from decimal import Decimal
from uuid import UUID

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from src.entities.models import FoodAlias, FoodCatalogItem, FoodFavorite, User, UserFood, UserFoodUsage
from src.foods.models import CustomFoodRequest, FoodAliasRequest, FoodCandidate, FoodPortionCandidate, FoodResolutionResponse, FoodSearchGroup
from src.foods.barcodes import validate_barcode


OPTIONAL_SEARCH_WORDS = frozenset({"de", "del", "el", "la", "los", "las", "un", "una", "unos", "unas", "con"})


def normalize_query(value: str) -> str:
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", ascii_value.casefold())).strip()


def search_tokens(value: str) -> list[str]:
    tokens = normalize_query(value).split()
    meaningful = [token for token in tokens if token not in OPTIONAL_SEARCH_WORDS]
    return meaningful or tokens


def catalogue_candidate(food: FoodCatalogItem) -> FoodCandidate:
    return FoodCandidate(
        id=food.id, kind="catalogue", source=food.source, image_url=food.image_url, display_name=food.display_name,
        brand=food.brand, barcode=food.barcode, calories_per_100g=food.calories_per_100g,
        catalogue_type=food.catalogue_type, variant_description=food.variant_description,
        serving_description=food.serving_description,
        portions=[
            FoodPortionCandidate(id=portion.id, label=portion.label, unit=portion.unit, grams_per_unit=portion.amount_g, default_quantity=portion.default_quantity)
            for portion in food.portions
        ],
        protein_per_100g=food.protein_per_100g, carbohydrates_per_100g=food.carbohydrates_per_100g,
        fat_per_100g=food.fat_per_100g, fiber_per_100g=food.fiber_per_100g,
        sugars_per_100g=food.sugars_per_100g,
    )


def user_food_candidate(food: UserFood) -> FoodCandidate:
    return FoodCandidate(
        id=food.id, kind="user_food", display_name=food.display_name, brand=food.brand, barcode=food.barcode,
        catalogue_type="custom",
        calories_per_100g=food.calories_per_100g, protein_per_100g=food.protein_per_100g,
        carbohydrates_per_100g=food.carbohydrates_per_100g, fat_per_100g=food.fat_per_100g,
        fiber_per_100g=food.fiber_per_100g, sugars_per_100g=food.sugars_per_100g,
    )


def _matches_all_tokens(columns: Sequence[object], tokens: Sequence[str]) -> list[object]:
    # Keep the SQL preselection compatible with PostgreSQL trigram indexes. Exact
    # normalized word boundaries are applied below after the bounded fetch.
    return [or_(*(column.like(f"%{token}%") for column in columns)) for token in tokens]


def _candidate_matches_tokens(candidate: FoodCandidate, tokens: Sequence[str], *, allow_last_prefix: bool = False) -> bool:
    words = [
        normalize_query(value).split()
        for value in (candidate.display_name, candidate.brand or "", candidate.variant_description or "")
    ]
    return all(
        any(
            word.startswith(token) if len(token) < 5 or (allow_last_prefix and index == len(tokens) - 1) else word == token
            for field_words in words
            for word in field_words
        )
        for index, token in enumerate(tokens)
    )


def _matching_candidates(candidates: Sequence[FoodCandidate], tokens: Sequence[str]) -> list[FoodCandidate]:
    exact = [candidate for candidate in candidates if _candidate_matches_tokens(candidate, tokens)]
    return exact or [candidate for candidate in candidates if _candidate_matches_tokens(candidate, tokens, allow_last_prefix=True)]


def _nutritionally_equivalent(left: FoodCandidate, right: FoodCandidate) -> bool:
    tolerances = (
        (left.calories_per_100g, right.calories_per_100g, Decimal("5")),
        (left.protein_per_100g, right.protein_per_100g, Decimal("1")),
        (left.carbohydrates_per_100g, right.carbohydrates_per_100g, Decimal("1")),
        (left.fat_per_100g, right.fat_per_100g, Decimal("1")),
    )
    return all(abs(first - second) <= tolerance for first, second, tolerance in tolerances)


def _same_variant(left: FoodCandidate, right: FoodCandidate) -> bool:
    return (
        normalize_query(left.display_name) == normalize_query(right.display_name)
        and normalize_query(left.brand or "") == normalize_query(right.brand or "")
        and normalize_query(left.variant_description or "") == normalize_query(right.variant_description or "")
        and left.catalogue_type == right.catalogue_type
    )


def _deduplicate_equivalent(candidates: Sequence[FoodCandidate]) -> list[FoodCandidate]:
    unique: list[FoodCandidate] = []
    for candidate in candidates:
        if any(_same_variant(candidate, current) and _nutritionally_equivalent(candidate, current) for current in unique):
            continue
        unique.append(candidate)
    return unique


def _deduplicate_barcode_matches(candidates: Sequence[FoodCandidate]) -> list[FoodCandidate]:
    unique: list[FoodCandidate] = []
    for candidate in candidates:
        if any(_nutritionally_equivalent(candidate, current) for current in unique):
            continue
        unique.append(candidate)
    return unique


def search_foods(
    db: Session,
    query: str,
    *,
    user_id: UUID | None = None,
    limit: int = 20,
    exclude_exact_name: bool = False,
) -> list[FoodCandidate]:
    original_normalized = normalize_query(query)
    if not original_normalized:
        return []
    tokens = search_tokens(query)
    normalized = " ".join(tokens)
    pattern = f"%{normalized}%"
    name_prefix = case((or_(*(FoodCatalogItem.normalized_name.startswith(token) for token in tokens)), 0), else_=1)
    name_token_hits = sum(
        (case((FoodCatalogItem.normalized_name.like(f"%{token}%"), 1), else_=0) for token in tokens),
        start=0,
    )
    catalogue_columns = (
        FoodCatalogItem.normalized_name,
        func.coalesce(FoodCatalogItem.normalized_brand, ""),
        func.coalesce(FoodCatalogItem.normalized_variant, ""),
    )
    catalogue_query = select(FoodCatalogItem).where(
        FoodCatalogItem.is_active.is_(True),
        *_matches_all_tokens(catalogue_columns, tokens),
    )
    if exclude_exact_name:
        catalogue_query = catalogue_query.where(FoodCatalogItem.normalized_name != normalized)
    personalized_order = []
    if user_id is not None:
        catalogue_query = (
            catalogue_query
            .outerjoin(
                FoodFavorite,
                (FoodFavorite.user_id == user_id)
                & (FoodFavorite.food_catalog_item_id == FoodCatalogItem.id),
            )
            .outerjoin(
                UserFoodUsage,
                (UserFoodUsage.user_id == user_id)
                & (UserFoodUsage.food_catalog_item_id == FoodCatalogItem.id),
            )
        )
        personalized_order = [
            FoodFavorite.food_catalog_item_id.is_not(None).desc(),
            func.coalesce(UserFoodUsage.use_count, 0).desc(),
            UserFoodUsage.last_used_at.desc(),
        ]
    catalogue = db.scalars(
        catalogue_query.order_by(
            case((FoodCatalogItem.quality_score <= 25, 1), else_=0),
            name_prefix,
            name_token_hits.desc(),
            *personalized_order,
            FoodCatalogItem.quality_score.desc(),
            case((FoodCatalogItem.catalogue_type == "generic", 0), else_=1),
            FoodCatalogItem.display_name,
        ).limit(max(limit * 6, limit))
    ).all()
    results = _deduplicate_equivalent(_matching_candidates([catalogue_candidate(food) for food in catalogue], tokens))
    if user_id is None:
        return results[:limit]
    user_columns = (UserFood.normalized_name, func.coalesce(UserFood.normalized_brand, ""))
    user_food_query = (
        select(UserFood)
        .where(
            UserFood.user_id == user_id,
            *_matches_all_tokens(user_columns, tokens),
        )
        .order_by(
            case(
                (UserFood.normalized_name == normalized, 0),
                (UserFood.normalized_name.startswith(normalized), 1),
                (UserFood.normalized_name.like(pattern), 2),
                else_=3,
            ),
            UserFood.display_name,
        )
        .limit(max(limit * 2, limit))
    )
    if exclude_exact_name:
        user_food_query = user_food_query.where(UserFood.normalized_name != normalized)
    user_foods = db.scalars(user_food_query).all()
    custom_candidates = _matching_candidates([user_food_candidate(food) for food in user_foods], tokens)
    combined = _deduplicate_equivalent(_alias_candidates(db, user_id, original_normalized) + custom_candidates + results)
    return combined[:limit]


def _alias_candidates(db: Session, user_id: UUID, normalized_query: str) -> list[FoodCandidate]:
    """El alimento que la persona ha asociado a esta búsqueda exacta va el primero, aunque su nombre no coincida."""
    alias = db.scalar(select(FoodAlias).where(FoodAlias.user_id == user_id, FoodAlias.normalized_alias == normalized_query))
    if alias is None:
        return []
    if alias.user_food_id:
        food = db.get(UserFood, alias.user_food_id)
        return [user_food_candidate(food)] if food else []
    catalogue_food = db.get(FoodCatalogItem, alias.food_catalog_item_id)
    return [catalogue_candidate(catalogue_food)] if catalogue_food and catalogue_food.is_active else []


def group_food_candidates(candidates: Iterable[FoodCandidate]) -> list[FoodSearchGroup]:
    grouped: dict[str, FoodSearchGroup] = {}

    def add_candidate(candidate: FoodCandidate) -> None:
        identity = "|".join((
            candidate.kind,
            normalize_query(candidate.display_name),
        ))
        group = grouped.get(identity)
        if group is None:
            group = FoodSearchGroup(
                key=identity,
                display_name=candidate.display_name,
                brand=candidate.brand,
                candidates=[],
                candidate_count=0,
            )
            grouped[identity] = group
        elif normalize_query(group.brand or "") != normalize_query(candidate.brand or ""):
            group.brand = None
        group.candidate_count += 1
        group.candidates.append(candidate)

    for candidate in candidates:
        add_candidate(candidate)
    return list(grouped.values())


def search_food_groups(db: Session, query: str, *, user_id: UUID | None = None, limit: int = 20) -> list[FoodSearchGroup]:
    grouped: dict[str, FoodSearchGroup] = {}

    def add_candidates(candidates: Iterable[FoodCandidate]) -> None:
        for group in group_food_candidates(candidates):
            existing = grouped.get(group.key)
            if existing is None:
                grouped[group.key] = group
                continue
            existing.candidates.extend(group.candidates)
            existing.candidate_count += group.candidate_count
            if normalize_query(existing.brand or "") != normalize_query(group.brand or ""):
                existing.brand = None

    candidates = search_foods(db, query, user_id=user_id, limit=max(limit * 3, limit))
    add_candidates(candidates)
    if len(grouped) < limit:
        seen_ids = {(candidate.kind, candidate.id) for candidate in candidates}
        diverse_candidates = search_foods(
            db,
            query,
            user_id=user_id,
            limit=max((limit - len(grouped)) * 2, limit),
            exclude_exact_name=True,
        )
        add_candidates(candidate for candidate in diverse_candidates if (candidate.kind, candidate.id) not in seen_ids)
    return list(grouped.values())[:limit]


def resolve_barcode(db: Session, barcode: str, *, user_id: UUID | None = None) -> FoodResolutionResponse:
    cleaned = validate_barcode(barcode)
    if user_id is not None:
        user_foods = db.scalars(select(UserFood).where(UserFood.user_id == user_id, UserFood.barcode == cleaned)).all()
        user_candidates = _deduplicate_barcode_matches([user_food_candidate(food) for food in user_foods])
        if len(user_candidates) == 1:
            return FoodResolutionResponse(status="resolved", query=cleaned, food=user_candidates[0])
        if user_candidates:
            return FoodResolutionResponse(status="ambiguous", query=cleaned, candidates=user_candidates)
    foods = db.scalars(
        select(FoodCatalogItem)
        .where(FoodCatalogItem.is_active.is_(True), FoodCatalogItem.barcode == cleaned)
        .order_by(FoodCatalogItem.quality_score.desc(), FoodCatalogItem.id)
    ).all()
    candidates = _deduplicate_barcode_matches([catalogue_candidate(food) for food in foods])
    if len(candidates) == 1:
        return FoodResolutionResponse(status="resolved", query=cleaned, food=candidates[0])
    if candidates:
        return FoodResolutionResponse(status="ambiguous", query=cleaned, candidates=candidates)
    return FoodResolutionResponse(status="not_found", query=cleaned)


def find_by_barcode(db: Session, barcode: str, *, user_id: UUID | None = None) -> FoodCandidate | None:
    try:
        result = resolve_barcode(db, barcode, user_id=user_id)
    except ValueError:
        return None
    return result.food if result.status == "resolved" else None


def create_custom_food(db: Session, payload: CustomFoodRequest) -> FoodCandidate:
    if db.get(User, payload.user_id) is None:
        raise LookupError("User not found")
    food = UserFood(
        user_id=payload.user_id, display_name=payload.display_name.strip(), normalized_name=normalize_query(payload.display_name),
        brand=payload.brand.strip() if payload.brand else None, normalized_brand=normalize_query(payload.brand) if payload.brand else None,
        barcode=validate_barcode(payload.barcode) if payload.barcode else None,
        calories_per_100g=payload.calories_per_100g, protein_per_100g=payload.protein_per_100g,
        carbohydrates_per_100g=payload.carbohydrates_per_100g, fat_per_100g=payload.fat_per_100g,
        fiber_per_100g=payload.fiber_per_100g, sugars_per_100g=payload.sugars_per_100g,
    )
    try:
        db.add(food)
        db.commit()
        db.refresh(food)
    except Exception:
        db.rollback()
        raise
    return user_food_candidate(food)


def update_custom_food(db: Session, food_id: UUID, payload: CustomFoodRequest) -> FoodCandidate:
    food = db.get(UserFood, food_id)
    if food is None or food.user_id != payload.user_id:
        raise LookupError("Custom food not found")
    food.display_name = payload.display_name.strip()
    food.normalized_name = normalize_query(payload.display_name)
    food.brand = payload.brand.strip() if payload.brand else None
    food.normalized_brand = normalize_query(payload.brand) if payload.brand else None
    food.barcode = validate_barcode(payload.barcode) if payload.barcode else None
    food.calories_per_100g = payload.calories_per_100g
    food.protein_per_100g = payload.protein_per_100g
    food.carbohydrates_per_100g = payload.carbohydrates_per_100g
    food.fat_per_100g = payload.fat_per_100g
    food.fiber_per_100g = payload.fiber_per_100g
    food.sugars_per_100g = payload.sugars_per_100g
    try:
        db.commit()
        db.refresh(food)
    except Exception:
        db.rollback()
        raise
    return user_food_candidate(food)


def list_custom_foods(db: Session, user_id: UUID) -> list[FoodCandidate]:
    return [user_food_candidate(food) for food in db.scalars(select(UserFood).where(UserFood.user_id == user_id).order_by(UserFood.display_name)).all()]


def create_food_alias(db: Session, payload: FoodAliasRequest) -> None:
    if bool(payload.food_catalog_item_id) == bool(payload.user_food_id):
        raise ValueError("Exactly one food target is required")
    if db.get(User, payload.user_id) is None:
        raise LookupError("User not found")
    if payload.food_catalog_item_id and db.get(FoodCatalogItem, payload.food_catalog_item_id) is None:
        raise LookupError("Catalogue food not found")
    if payload.user_food_id:
        food = db.get(UserFood, payload.user_food_id)
        if food is None or food.user_id != payload.user_id:
            raise LookupError("User food not found")
    normalized_alias = normalize_query(payload.alias)
    if not normalized_alias:
        raise ValueError("Alias must contain letters or numbers")
    existing = db.scalar(
        select(FoodAlias).where(
            FoodAlias.user_id == payload.user_id,
            FoodAlias.normalized_alias == normalized_alias,
        )
    )
    if existing is not None:
        raise ValueError("Alias already exists")
    alias = FoodAlias(user_id=payload.user_id, alias=payload.alias.strip(), normalized_alias=normalized_alias, food_catalog_item_id=payload.food_catalog_item_id, user_food_id=payload.user_food_id)
    try:
        db.add(alias)
        db.commit()
    except Exception:
        db.rollback()
        raise


def resolve_food(
    db: Session,
    query: str,
    *,
    user_id: UUID | None = None,
    alias_query: str | None = None,
    exact_name: str | None = None,
    brand: str | None = None,
    variant: str | None = None,
) -> FoodResolutionResponse:
    normalized = normalize_query(query)
    if not normalized:
        return FoodResolutionResponse(status="not_found", query=query)
    if user_id is not None:
        alias_keys = list(dict.fromkeys(normalize_query(value) for value in (alias_query, query) if value))
        alias = db.scalar(select(FoodAlias).where(FoodAlias.user_id == user_id, FoodAlias.normalized_alias.in_(alias_keys)))
        if alias and alias.user_food_id:
            food = db.get(UserFood, alias.user_food_id)
            if food:
                return FoodResolutionResponse(status="resolved", query=query, food=user_food_candidate(food))
        if alias and alias.food_catalog_item_id:
            food = db.get(FoodCatalogItem, alias.food_catalog_item_id)
            if food and food.is_active:
                return FoodResolutionResponse(status="resolved", query=query, food=catalogue_candidate(food))
        exact_normalized_name = normalize_query(exact_name or query)
        user_conditions = [UserFood.user_id == user_id, UserFood.normalized_name == exact_normalized_name]
        if brand:
            user_conditions.append(UserFood.normalized_brand == normalize_query(brand))
        user_foods = db.scalars(select(UserFood).where(*user_conditions)).all()
        if len(user_foods) == 1:
            return FoodResolutionResponse(status="resolved", query=query, food=user_food_candidate(user_foods[0]))
        if len(user_foods) > 1:
            return FoodResolutionResponse(status="ambiguous", query=query, candidates=[user_food_candidate(food) for food in user_foods])
    barcode_match = find_by_barcode(db, query, user_id=user_id)
    if barcode_match:
        return FoodResolutionResponse(status="resolved", query=query, food=barcode_match)
    exact_normalized_name = normalize_query(exact_name or query)
    exact_conditions = [FoodCatalogItem.is_active.is_(True), FoodCatalogItem.normalized_name == exact_normalized_name]
    if brand:
        exact_conditions.append(FoodCatalogItem.normalized_brand == normalize_query(brand))
    if variant:
        exact_conditions.append(FoodCatalogItem.normalized_variant == normalize_query(variant))
    exact_matches = db.scalars(
        select(FoodCatalogItem)
        .where(*exact_conditions)
        .order_by(FoodCatalogItem.quality_score.desc())
        .limit(40)
    ).all()
    exact_candidates = _deduplicate_equivalent([catalogue_candidate(food) for food in exact_matches])
    if len(exact_candidates) == 1:
        return FoodResolutionResponse(status="resolved", query=query, food=exact_candidates[0])
    if len(exact_candidates) > 1:
        return FoodResolutionResponse(status="ambiguous", query=query, candidates=exact_candidates[:20])
    candidates = search_foods(db, query, user_id=user_id, limit=20)
    return FoodResolutionResponse(status="ambiguous", query=query, candidates=candidates) if candidates else FoodResolutionResponse(status="not_found", query=query)
