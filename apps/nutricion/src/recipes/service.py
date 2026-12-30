from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.entities.models import FoodCatalogItem, FoodEntry, Meal, Recipe, RecipeItem, User, UserFood
from src.foods.models import FoodPortionCandidate
from src.foods.service import normalize_query
from src.recipes.models import (
    RecipeItemRequest,
    RenameSavedMealRequest,
    ReusableMealItem,
    ReusableMealListResponse,
    ReusableMealResponse,
    ReusableView,
    SaveMealFromLogRequest,
    SavedMealRequest,
)


def _food_maps(db: Session, items: list[RecipeItem | FoodEntry]) -> tuple[dict[UUID, FoodCatalogItem], dict[UUID, UserFood]]:
    catalogue_ids = {item.food_catalog_item_id for item in items if item.food_catalog_item_id}
    user_food_ids = {item.user_food_id for item in items if item.user_food_id}
    catalogue = {
        food.id: food
        for food in db.scalars(select(FoodCatalogItem).where(FoodCatalogItem.id.in_(catalogue_ids))).all()
    } if catalogue_ids else {}
    personal = {
        food.id: food
        for food in db.scalars(select(UserFood).where(UserFood.id.in_(user_food_ids))).all()
    } if user_food_ids else {}
    return catalogue, personal


def _resolved_item(
    item: RecipeItem | FoodEntry,
    catalogue: dict[UUID, FoodCatalogItem],
    personal: dict[UUID, UserFood],
) -> ReusableMealItem:
    food = catalogue.get(item.food_catalog_item_id) if item.food_catalog_item_id else personal.get(item.user_food_id)
    unavailable = food is None or (isinstance(food, FoodCatalogItem) and not food.is_active)
    fallback_name = getattr(item, "food_name_snapshot", None) or "Alimento no disponible"
    if unavailable:
        return ReusableMealItem(
            food_catalog_item_id=item.food_catalog_item_id,
            user_food_id=item.user_food_id,
            food_name=fallback_name,
            quantity=item.quantity,
            unit=item.unit,
            grams=item.grams,
            unavailable=True,
        )
    portions = [
        FoodPortionCandidate(
            id=portion.id,
            label=portion.label,
            unit=portion.unit,
            grams_per_unit=portion.amount_g,
            default_quantity=portion.default_quantity,
        )
        for portion in (food.portions if isinstance(food, FoodCatalogItem) else [])
    ]
    return ReusableMealItem(
        food_catalog_item_id=item.food_catalog_item_id,
        user_food_id=item.user_food_id,
        food_name=food.display_name,
        image_url=food.image_url if isinstance(food, FoodCatalogItem) else None,
        brand=food.brand,
        catalogue_type=food.catalogue_type if isinstance(food, FoodCatalogItem) else "custom",
        quantity=item.quantity,
        unit=item.unit,
        grams=item.grams,
        portions=portions,
        calories_per_100g=food.calories_per_100g,
        protein_per_100g=food.protein_per_100g,
        carbohydrates_per_100g=food.carbohydrates_per_100g,
        fat_per_100g=food.fat_per_100g,
        fiber_per_100g=food.fiber_per_100g,
        sugars_per_100g=food.sugars_per_100g,
    )


def _current_calories(items: list[ReusableMealItem]) -> Decimal | None:
    if any(item.unavailable or item.calories_per_100g is None for item in items):
        return None
    return sum((item.calories_per_100g * item.grams / Decimal("100") for item in items), Decimal("0"))


def _generated_name(items: list[ReusableMealItem]) -> str:
    names = [item.food_name for item in items]
    visible = names[:3]
    if not visible:
        return "Comida"
    if len(visible) == 1:
        title = visible[0]
    else:
        title = ", ".join(visible[:-1]) + " y " + visible[-1]
    if len(names) > 3:
        title += f" +{len(names) - 3}"
    return title[:60]


def _response_for_recipe(
    db: Session,
    recipe: Recipe,
    raw_items: list[RecipeItem],
    catalogue: dict[UUID, FoodCatalogItem] | None = None,
    personal: dict[UUID, UserFood] | None = None,
) -> ReusableMealResponse:
    if catalogue is None or personal is None:
        catalogue, personal = _food_maps(db, raw_items)
    items = [_resolved_item(item, catalogue, personal) for item in sorted(raw_items, key=lambda value: value.position)]
    needs_review = any(item.unavailable for item in items)
    return ReusableMealResponse(
        id=recipe.id,
        kind="favorite",
        name=recipe.name,
        meal_type=recipe.meal_type,
        preferred_time=recipe.preferred_time,
        calories=_current_calories(items),
        item_count=len(items),
        needs_review=needs_review,
        created_at=recipe.created_at,
        updated_at=recipe.updated_at,
        last_used_at=recipe.last_used_at,
        use_count=recipe.use_count,
        items=items,
    )


def _replace_items(db: Session, recipe: Recipe, items: list[RecipeItemRequest]) -> None:
    db.execute(delete(RecipeItem).where(RecipeItem.recipe_id == recipe.id))
    for position, item in enumerate(items):
        if bool(item.food_catalog_item_id) == bool(item.user_food_id):
            raise ValueError("Cada alimento necesita exactamente un origen.")
        food = db.get(FoodCatalogItem, item.food_catalog_item_id) if item.food_catalog_item_id else db.get(UserFood, item.user_food_id)
        if food is None or (isinstance(food, FoodCatalogItem) and not food.is_active):
            raise LookupError("Uno de los alimentos ya no está disponible.")
        if isinstance(food, UserFood) and food.user_id != recipe.user_id:
            raise LookupError("Alimento no encontrado.")
        db.add(RecipeItem(
            recipe_id=recipe.id,
            position=position,
            food_catalog_item_id=item.food_catalog_item_id,
            user_food_id=item.user_food_id,
            quantity=item.quantity,
            unit=item.unit,
            grams=item.grams,
        ))


def _normalized_name(name: str) -> str:
    normalized = normalize_query(name)
    if not normalized:
        raise ValueError("El nombre debe incluir letras o números.")
    return normalized


def _name_owner(db: Session, user_id: UUID, name: str) -> Recipe | None:
    return db.scalar(select(Recipe).where(Recipe.user_id == user_id, Recipe.normalized_name == _normalized_name(name)))


def create_saved_meal(db: Session, payload: SavedMealRequest, *, replace_existing: bool = False) -> ReusableMealResponse:
    if db.get(User, payload.user_id) is None:
        raise LookupError("Cuenta no encontrada.")
    existing = _name_owner(db, payload.user_id, payload.name)
    if existing and not replace_existing:
        raise FileExistsError("Ya existe una comida guardada con ese nombre.")
    try:
        normalized_name = _normalized_name(payload.name)
        recipe = existing or Recipe(
            user_id=payload.user_id,
            name=payload.name,
            normalized_name=normalized_name,
            meal_type=payload.meal_type,
            preferred_time=payload.preferred_time,
        )
        if not existing:
            db.add(recipe)
            db.flush()
        recipe.name = payload.name
        recipe.normalized_name = normalized_name
        recipe.meal_type = payload.meal_type
        recipe.preferred_time = payload.preferred_time
        recipe.updated_at = datetime.now(UTC)
        _replace_items(db, recipe, payload.items)
        db.commit()
        db.refresh(recipe)
        raw_items = db.scalars(select(RecipeItem).where(RecipeItem.recipe_id == recipe.id)).all()
        return _response_for_recipe(db, recipe, list(raw_items))
    except Exception:
        db.rollback()
        raise


def create_from_meal(db: Session, payload: SaveMealFromLogRequest) -> ReusableMealResponse:
    meal = db.scalar(select(Meal).where(Meal.id == payload.meal_id, Meal.user_id == payload.user_id))
    if meal is None:
        raise LookupError("Registro de comida no encontrado.")
    entries = db.scalars(select(FoodEntry).where(FoodEntry.meal_id == meal.id).order_by(FoodEntry.created_at, FoodEntry.id)).all()
    if not entries or any(bool(item.food_catalog_item_id) == bool(item.user_food_id) for item in entries):
        raise ValueError("La comida contiene alimentos que deben revisarse antes de guardarla.")
    return create_saved_meal(db, SavedMealRequest(
        user_id=payload.user_id,
        name=payload.name,
        meal_type=meal.meal_type,
        preferred_time=payload.preferred_time,
        items=[RecipeItemRequest(
            food_catalog_item_id=item.food_catalog_item_id,
            user_food_id=item.user_food_id,
            quantity=item.quantity,
            unit=item.unit,
            grams=item.grams,
        ) for item in entries],
    ), replace_existing=payload.replace_existing)


def get_saved_meal(db: Session, recipe_id: UUID, user_id: UUID) -> ReusableMealResponse:
    recipe = db.scalar(select(Recipe).where(Recipe.id == recipe_id, Recipe.user_id == user_id))
    if recipe is None:
        raise LookupError("Comida guardada no encontrada.")
    items = db.scalars(select(RecipeItem).where(RecipeItem.recipe_id == recipe.id)).all()
    return _response_for_recipe(db, recipe, list(items))


def update_saved_meal(db: Session, recipe_id: UUID, user_id: UUID, payload: SavedMealRequest) -> ReusableMealResponse:
    recipe = db.scalar(select(Recipe).where(Recipe.id == recipe_id, Recipe.user_id == user_id))
    if recipe is None:
        raise LookupError("Comida guardada no encontrada.")
    collision = _name_owner(db, user_id, payload.name)
    if collision and collision.id != recipe.id:
        raise FileExistsError("Ya existe una comida guardada con ese nombre.")
    try:
        recipe.name = payload.name
        recipe.normalized_name = _normalized_name(payload.name)
        recipe.meal_type = payload.meal_type
        recipe.preferred_time = payload.preferred_time
        recipe.updated_at = datetime.now(UTC)
        _replace_items(db, recipe, payload.items)
        db.commit()
        return get_saved_meal(db, recipe.id, user_id)
    except Exception:
        db.rollback()
        raise


def rename_saved_meal(db: Session, recipe_id: UUID, user_id: UUID, payload: RenameSavedMealRequest) -> ReusableMealResponse:
    recipe = db.scalar(select(Recipe).where(Recipe.id == recipe_id, Recipe.user_id == user_id))
    if recipe is None:
        raise LookupError("Comida guardada no encontrada.")
    collision = _name_owner(db, user_id, payload.name)
    if collision and collision.id != recipe.id:
        raise FileExistsError("Ya existe una comida guardada con ese nombre.")
    try:
        recipe.name = payload.name
        recipe.normalized_name = _normalized_name(payload.name)
        recipe.updated_at = datetime.now(UTC)
        db.commit()
        return get_saved_meal(db, recipe.id, user_id)
    except Exception:
        db.rollback()
        raise


def mark_saved_meal_used(db: Session, recipe_id: UUID, user_id: UUID) -> ReusableMealResponse:
    recipe = db.scalar(select(Recipe).where(Recipe.id == recipe_id, Recipe.user_id == user_id))
    if recipe is None:
        raise LookupError("Comida guardada no encontrada.")
    recipe.last_used_at = datetime.now(UTC)
    recipe.use_count += 1
    db.commit()
    return get_saved_meal(db, recipe.id, user_id)


def delete_saved_meal(db: Session, recipe_id: UUID, user_id: UUID) -> None:
    recipe = db.scalar(select(Recipe).where(Recipe.id == recipe_id, Recipe.user_id == user_id))
    if recipe is None:
        raise LookupError("Comida guardada no encontrada.")
    try:
        db.delete(recipe)
        db.commit()
    except Exception:
        db.rollback()
        raise


def _decimal_key(value: Decimal) -> str:
    return format(value.normalize(), "f")


def _meal_signature(meal: Meal, entries: list[FoodEntry]) -> tuple[object, ...]:
    parts = sorted((
        "catalogue" if entry.food_catalog_item_id else "personal" if entry.user_food_id else "missing",
        str(entry.food_catalog_item_id or entry.user_food_id or entry.food_name_snapshot),
        _decimal_key(entry.quantity),
        entry.unit,
        _decimal_key(entry.grams),
    ) for entry in entries)
    return (meal.meal_type, *parts)


def _derived_meals(db: Session, user_id: UUID, view: ReusableView) -> list[ReusableMealResponse]:
    rows = db.execute(
        select(Meal, FoodEntry)
        .join(FoodEntry, FoodEntry.meal_id == Meal.id)
        .where(Meal.user_id == user_id)
        .order_by(Meal.logged_at.desc(), FoodEntry.created_at, FoodEntry.id)
    ).all()
    grouped: dict[UUID, tuple[Meal, list[FoodEntry]]] = {}
    for meal, entry in rows:
        grouped.setdefault(meal.id, (meal, []))[1].append(entry)
    all_entries = [entry for _, entry in rows]
    catalogue, personal = _food_maps(db, all_entries)
    signatures: dict[tuple[object, ...], list[tuple[Meal, list[FoodEntry]]]] = defaultdict(list)
    for meal, entries in grouped.values():
        signatures[_meal_signature(meal, entries)].append((meal, entries))
    result: list[ReusableMealResponse] = []
    for occurrences in signatures.values():
        occurrences.sort(key=lambda value: value[0].logged_at, reverse=True)
        if view == "frequent" and len(occurrences) < 2:
            continue
        meal, raw_items = occurrences[0]
        items = [_resolved_item(item, catalogue, personal) for item in raw_items]
        result.append(ReusableMealResponse(
            id=meal.id,
            kind="frequent" if view == "frequent" else "recent",
            name=_generated_name(items),
            meal_type=meal.meal_type,
            source_logged_at=meal.logged_at,
            calories=_current_calories(items),
            item_count=len(items),
            occurrence_count=len(occurrences),
            needs_review=any(item.unavailable for item in items),
            items=items,
        ))
    if view == "frequent":
        result.sort(key=lambda value: (value.occurrence_count, value.source_logged_at), reverse=True)
    else:
        result.sort(key=lambda value: value.source_logged_at, reverse=True)
    return result


def list_reusable_meals(
    db: Session,
    user_id: UUID,
    view: ReusableView = "favorites",
    query: str | None = None,
    meal_type: str | None = None,
) -> ReusableMealListResponse:
    if view == "favorites":
        recipes = db.scalars(select(Recipe).where(Recipe.user_id == user_id)).all()
        recipe_ids = [recipe.id for recipe in recipes]
        raw_items = db.scalars(select(RecipeItem).where(RecipeItem.recipe_id.in_(recipe_ids))).all() if recipe_ids else []
        by_recipe: dict[UUID, list[RecipeItem]] = defaultdict(list)
        for item in raw_items:
            by_recipe[item.recipe_id].append(item)
        catalogue, personal = _food_maps(db, list(raw_items))
        meals = [_response_for_recipe(db, recipe, by_recipe[recipe.id], catalogue, personal) for recipe in recipes]
        meals.sort(key=lambda value: (value.last_used_at or value.created_at, value.name.casefold()), reverse=True)
    else:
        meals = _derived_meals(db, user_id, view)
    if meal_type:
        meals = [meal for meal in meals if meal.meal_type == meal_type]
    normalized_query = normalize_query(query or "")
    if normalized_query:
        meals = [meal for meal in meals if normalized_query in normalize_query(" ".join([meal.name, *(item.food_name for item in meal.items)]))]
    return ReusableMealListResponse(meals=meals)


# Compatibility wrappers used by older callers.
create_recipe = create_saved_meal


def list_recipes(db: Session, user_id: UUID) -> list[ReusableMealResponse]:
    return list_reusable_meals(db, user_id).meals
