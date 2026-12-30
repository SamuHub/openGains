from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.entities.models import FoodCatalogItem, FoodEntry, FoodPortion, Meal, User, UserFood, UserFoodUsage
from src.foods.models import FoodPortionCandidate
from src.meals.models import (
    CreateMealRequest,
    DayMealsResponse,
    MealDetailResponse,
    MealEntryResponse,
    MealItemRequest,
    MealListItem,
    UpdateMealRequest,
)


TOTAL_KEYS = ("calories", "protein", "carbohydrates", "fat")


AMOUNT_TOLERANCE_G = Decimal("0.01")


def _canonical_grams(db: Session, food: FoodCatalogItem | UserFood, item: MealItemRequest) -> Decimal:
    if item.portion_id is not None:
        if not isinstance(food, FoodCatalogItem):
            raise ValueError("Custom foods do not define catalogue portions")
        portion = db.get(FoodPortion, item.portion_id)
        if portion is None or portion.food_catalog_item_id != food.id:
            raise ValueError("Portion does not belong to the selected food")
        if item.unit != portion.unit:
            raise ValueError("Portion unit does not match the selected portion")
        grams = item.quantity * portion.amount_g
    elif item.unit == "g":
        grams = item.quantity
    elif item.unit == "kg":
        grams = item.quantity * Decimal("1000")
    else:
        raise ValueError("This food has no known conversion for the selected unit")
    if grams > Decimal("10000"):
        raise ValueError("Food amount cannot exceed 10000 grams")
    if abs(item.grams - grams) > AMOUNT_TOLERANCE_G:
        raise ValueError("Gram equivalent does not match the selected quantity")
    return grams


def _entry_values(food: FoodCatalogItem | UserFood, grams: Decimal) -> dict[str, Decimal]:
    factor = grams / Decimal("100")
    return {key: getattr(food, f"{key}_per_100g") * factor for key in TOTAL_KEYS}


def _add_entries(
    db: Session,
    meal: Meal,
    user_id: UUID,
    items: list[MealItemRequest],
    *,
    previously_used: set[UUID] | None = None,
) -> None:
    previously_used = previously_used or set()
    for item in items:
        if bool(item.food_catalog_item_id) == bool(item.user_food_id):
            raise ValueError("Each entry needs exactly one food")
        food = (
            db.get(FoodCatalogItem, item.food_catalog_item_id)
            if item.food_catalog_item_id
            else db.get(UserFood, item.user_food_id)
        )
        if food is None or (isinstance(food, UserFood) and food.user_id != user_id):
            raise LookupError("Food not found")
        grams = _canonical_grams(db, food, item)
        values = _entry_values(food, grams)
        db.add(
            FoodEntry(
                meal_id=meal.id,
                food_catalog_item_id=item.food_catalog_item_id,
                user_food_id=item.user_food_id,
                food_name_snapshot=food.display_name,
                quantity=item.quantity,
                unit=item.unit,
                grams=grams,
                calories_snapshot=values["calories"],
                protein_snapshot=values["protein"],
                carbohydrates_snapshot=values["carbohydrates"],
                fat_snapshot=values["fat"],
                fiber_snapshot=(
                    food.fiber_per_100g * grams / Decimal("100")
                    if food.fiber_per_100g is not None
                    else None
                ),
                sugars_snapshot=(
                    food.sugars_per_100g * grams / Decimal("100")
                    if food.sugars_per_100g is not None
                    else None
                ),
            )
        )
        if item.food_catalog_item_id and item.food_catalog_item_id not in previously_used:
            usage = db.get(UserFoodUsage, {"user_id": user_id, "food_catalog_item_id": item.food_catalog_item_id})
            now = datetime.now(UTC)
            if usage is None:
                db.add(
                    UserFoodUsage(
                        user_id=user_id,
                        food_catalog_item_id=item.food_catalog_item_id,
                        use_count=1,
                        last_used_at=now,
                    )
                )
            else:
                usage.use_count += 1
                usage.last_used_at = now


def _meal_response(db: Session, meal: Meal) -> MealDetailResponse:
    entries = db.scalars(select(FoodEntry).where(FoodEntry.meal_id == meal.id).order_by(FoodEntry.created_at)).all()
    catalogue_ids = [entry.food_catalog_item_id for entry in entries if entry.food_catalog_item_id]
    user_food_ids = [entry.user_food_id for entry in entries if entry.user_food_id]
    catalogue_foods = {
        food.id: food
        for food in db.scalars(select(FoodCatalogItem).where(FoodCatalogItem.id.in_(catalogue_ids))).all()
    } if catalogue_ids else {}
    user_foods = {
        food.id: food
        for food in db.scalars(select(UserFood).where(UserFood.id.in_(user_food_ids))).all()
    } if user_food_ids else {}
    totals = {key: sum((Decimal(getattr(entry, f"{key}_snapshot")) for entry in entries), Decimal("0")) for key in TOTAL_KEYS}

    def entry_food(entry: FoodEntry) -> FoodCatalogItem | UserFood | None:
        if entry.food_catalog_item_id:
            return catalogue_foods.get(entry.food_catalog_item_id)
        if entry.user_food_id:
            return user_foods.get(entry.user_food_id)
        return None

    def entry_response(entry: FoodEntry) -> MealEntryResponse:
        food = entry_food(entry)
        catalogue_food = food if isinstance(food, FoodCatalogItem) else None
        return MealEntryResponse(
            id=entry.id,
            food_catalog_item_id=entry.food_catalog_item_id,
            user_food_id=entry.user_food_id,
            food_name=entry.food_name_snapshot,
            image_url=catalogue_food.image_url if catalogue_food else None,
            brand=food.brand if food else None,
            catalogue_type=catalogue_food.catalogue_type if catalogue_food else "custom" if isinstance(food, UserFood) else None,
            quantity=entry.quantity,
            unit=entry.unit,
            grams=entry.grams,
            portions=[
                FoodPortionCandidate(id=portion.id, label=portion.label, unit=portion.unit, grams_per_unit=portion.amount_g, default_quantity=portion.default_quantity)
                for portion in catalogue_food.portions
            ] if catalogue_food else [],
            calories=entry.calories_snapshot,
            protein=entry.protein_snapshot,
            carbohydrates=entry.carbohydrates_snapshot,
            fat=entry.fat_snapshot,
            fiber=entry.fiber_snapshot,
            sugars=entry.sugars_snapshot,
        )

    first_food = entry_food(entries[0]) if entries else None
    return MealDetailResponse(
        id=meal.id,
        meal_type=meal.meal_type,
        logged_at=meal.logged_at,
        preview_image_url=first_food.image_url if isinstance(first_food, FoodCatalogItem) else None,
        item_count=len(entries),
        **totals,
        items=[entry_response(entry) for entry in entries],
    )


def _existing_meal(db: Session, payload: CreateMealRequest) -> MealDetailResponse | None:
    """Repetición de una comida ya creada con el mismo id del móvil: se devuelve la guardada."""
    if payload.id is None:
        return None
    existing = db.get(Meal, payload.id)
    if existing is None:
        return None
    if existing.user_id != payload.user_id:
        raise FileExistsError("Meal id already in use")
    return _meal_response(db, existing)


def create_meal(db: Session, payload: CreateMealRequest) -> MealDetailResponse:
    if db.get(User, payload.user_id) is None:
        raise LookupError("User not found")
    if (existing := _existing_meal(db, payload)) is not None:
        return existing
    try:
        if any(item.entry_id for item in payload.items):
            raise ValueError("New meals cannot reference existing entries")
        meal = Meal(user_id=payload.user_id, meal_type=payload.meal_type, logged_at=payload.logged_at)
        if payload.id is not None:
            meal.id = payload.id
        db.add(meal)
        db.flush()
        _add_entries(db, meal, payload.user_id, payload.items)
        db.commit()
        return _meal_response(db, meal)
    except IntegrityError:
        db.rollback()
        # Dos envíos a la vez con el mismo id: el segundo devuelve lo que guardó el primero.
        if (existing := _existing_meal(db, payload)) is not None:
            return existing
        raise
    except Exception:
        db.rollback()
        raise


def daily_meals(db: Session, user_id: UUID, day: date, timezone_offset_minutes: int = 0) -> DayMealsResponse:
    start = datetime.combine(day, time.min, tzinfo=UTC) + timedelta(minutes=timezone_offset_minutes)
    end = start + timedelta(days=1)
    preview_image = (
        select(FoodCatalogItem.image_url)
        .select_from(FoodEntry)
        .outerjoin(FoodCatalogItem, FoodEntry.food_catalog_item_id == FoodCatalogItem.id)
        .where(FoodEntry.meal_id == Meal.id)
        .order_by(FoodEntry.created_at)
        .limit(1)
        .correlate(Meal)
        .correlate_except(FoodEntry)
        .scalar_subquery()
    )
    item_count = (
        select(func.count(FoodEntry.id))
        .where(FoodEntry.meal_id == Meal.id)
        .correlate(Meal)
        .correlate_except(FoodEntry)
        .scalar_subquery()
    )
    rows = db.execute(
        select(
            Meal,
            *(
                func.coalesce(func.sum(getattr(FoodEntry, f"{key}_snapshot")), 0).label(key)
                for key in TOTAL_KEYS
            ),
            preview_image.label("preview_image_url"),
            item_count.label("item_count"),
        )
        .outerjoin(FoodEntry, FoodEntry.meal_id == Meal.id)
        .where(Meal.user_id == user_id, Meal.logged_at >= start, Meal.logged_at < end)
        .group_by(Meal.id)
        .order_by(Meal.logged_at)
    ).all()
    names: dict[UUID, list[str]] = {row[0].id: [] for row in rows}
    if names:
        for meal_id, name in db.execute(
            select(FoodEntry.meal_id, FoodEntry.food_name_snapshot)
            .where(FoodEntry.meal_id.in_(names))
            .order_by(FoodEntry.created_at)
        ):
            names[meal_id].append(name)
    result = []
    totals = {key: Decimal("0") for key in TOTAL_KEYS}
    for row in rows:
        meal = row[0]
        values = {key: Decimal(row[index + 1]) for index, key in enumerate(TOTAL_KEYS)}
        totals = {key: totals[key] + values[key] for key in TOTAL_KEYS}
        result.append(MealListItem(
            id=meal.id, meal_type=meal.meal_type, logged_at=meal.logged_at, **values,
            preview_image_url=row[5], item_count=int(row[6]), food_names=names[meal.id],
        ))
    return DayMealsResponse(meals=result, **totals)


def get_meal(db: Session, meal_id: UUID, user_id: UUID) -> MealDetailResponse:
    meal = db.scalar(select(Meal).where(Meal.id == meal_id, Meal.user_id == user_id))
    if meal is None:
        raise LookupError("Meal not found")
    return _meal_response(db, meal)


def update_meal(db: Session, meal_id: UUID, user_id: UUID, payload: UpdateMealRequest) -> MealDetailResponse:
    meal = db.scalar(select(Meal).where(Meal.id == meal_id, Meal.user_id == user_id))
    if meal is None:
        raise LookupError("Meal not found")
    try:
        meal.meal_type = payload.meal_type
        meal.logged_at = payload.logged_at
        existing_entries = {
            entry.id: entry
            for entry in db.scalars(select(FoodEntry).where(FoodEntry.meal_id == meal.id)).all()
        }
        previously_used = {
            entry.food_catalog_item_id for entry in existing_entries.values() if entry.food_catalog_item_id
        }
        retained_ids: set[UUID] = set()
        new_items: list[MealItemRequest] = []
        for item in payload.items:
            if item.entry_id is None:
                new_items.append(item)
                continue
            if item.entry_id in retained_ids:
                raise ValueError("A meal entry cannot be included twice")
            entry = existing_entries.get(item.entry_id)
            if entry is None:
                raise ValueError("Meal entry does not belong to this meal")
            if item.food_catalog_item_id is not None and item.food_catalog_item_id != entry.food_catalog_item_id:
                raise ValueError("An existing meal entry cannot change its food")
            if item.user_food_id is not None and item.user_food_id != entry.user_food_id:
                raise ValueError("An existing meal entry cannot change its food")
            food = (
                db.get(FoodCatalogItem, entry.food_catalog_item_id)
                if entry.food_catalog_item_id
                else db.get(UserFood, entry.user_food_id)
            )
            if food is None:
                raise LookupError("Food not found")
            if item.portion_id is None and item.unit == entry.unit and item.unit not in {"g", "kg"}:
                grams = item.quantity * Decimal(entry.grams) / Decimal(entry.quantity)
                if abs(item.grams - grams) > AMOUNT_TOLERANCE_G:
                    raise ValueError("Gram equivalent does not match the saved portion")
            else:
                grams = _canonical_grams(db, food, item)
            ratio = grams / Decimal(entry.grams)
            for key in (*TOTAL_KEYS, "fiber", "sugars"):
                field = f"{key}_snapshot"
                current = getattr(entry, field)
                if current is not None:
                    setattr(entry, field, Decimal(current) * ratio)
            entry.grams = grams
            entry.quantity = item.quantity
            entry.unit = item.unit
            retained_ids.add(entry.id)
        for entry_id, entry in existing_entries.items():
            if entry_id not in retained_ids:
                db.delete(entry)
        _add_entries(db, meal, user_id, new_items, previously_used=previously_used)
        db.commit()
        return _meal_response(db, meal)
    except Exception:
        db.rollback()
        raise


def delete_meal(db: Session, meal_id: UUID, user_id: UUID) -> None:
    meal = db.scalar(select(Meal).where(Meal.id == meal_id, Meal.user_id == user_id))
    if meal is None:
        raise LookupError("Meal not found")
    try:
        db.execute(delete(FoodEntry).where(FoodEntry.meal_id == meal.id))
        db.delete(meal)
        db.commit()
    except Exception:
        db.rollback()
        raise
