from datetime import UTC, datetime, time
from decimal import Decimal

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.database.core import Base
from src.entities.models import FoodCatalogItem, User
from src.meals.models import CreateMealRequest, MealItemRequest
from src.meals.service import create_meal, delete_meal
from src.recipes.models import SaveMealFromLogRequest
from src.recipes.service import create_from_meal, list_reusable_meals, mark_saved_meal_used


def food(source_id: str, name: str, calories: str) -> FoodCatalogItem:
    return FoodCatalogItem(
        source="test",
        source_id=source_id,
        display_name=name,
        normalized_name=name.casefold(),
        calories_per_100g=Decimal(calories),
        protein_per_100g=Decimal("10"),
        carbohydrates_per_100g=Decimal("10"),
        fat_per_100g=Decimal("2"),
        is_active=True,
    )


def log(db: Session, user: User, item: FoodCatalogItem, grams: str, hour: int = 8, meal_type: str = "breakfast"):
    return create_meal(db, CreateMealRequest(
        user_id=user.id,
        meal_type=meal_type,
        logged_at=datetime(2026, 9, hour, hour, tzinfo=UTC),
        items=[MealItemRequest(
            food_catalog_item_id=item.id,
            quantity=Decimal(grams),
            unit="g",
            grams=Decimal(grams),
        )],
    ))


def test_saved_meal_is_independent_and_uses_current_nutrition() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Ana", email="ana@example.com")
        oats = food("oats", "Avena", "100")
        db.add_all([user, oats])
        db.commit()
        meal = log(db, user, oats, "50")

        saved = create_from_meal(db, SaveMealFromLogRequest(
            user_id=user.id,
            meal_id=meal.id,
            name="  Desayuno Lunes  ",
            preferred_time=time(8, 30),
        ))
        assert saved.name == "Desayuno Lunes"
        assert saved.preferred_time == time(8, 30)
        assert saved.calories == Decimal("50")

        oats.calories_per_100g = Decimal("120")
        db.commit()
        refreshed = list_reusable_meals(db, user.id).meals[0]
        assert refreshed.calories == Decimal("60")
        assert refreshed.items[0].grams == Decimal("50")

        used = mark_saved_meal_used(db, saved.id, user.id)
        assert used.use_count == 1
        replacement = create_from_meal(db, SaveMealFromLogRequest(
            user_id=user.id,
            meal_id=meal.id,
            name="DESAYUNO   LUNES",
            preferred_time=time(9),
            replace_existing=True,
        ))
        assert replacement.id == saved.id
        assert replacement.use_count == 1
        assert replacement.preferred_time == time(9)
        delete_meal(db, meal.id, user.id)
        assert list_reusable_meals(db, user.id).meals[0].id == saved.id


def test_recent_is_distinct_and_frequent_requires_two_exact_matches() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Ana", email="ana@example.com")
        oats = food("oats", "Avena", "100")
        db.add_all([user, oats])
        db.commit()
        first = log(db, user, oats, "50", 1)
        latest = log(db, user, oats, "50", 2)
        log(db, user, oats, "55", 3)

        recent = list_reusable_meals(db, user.id, "recent").meals
        assert len(recent) == 2
        assert recent[0].items[0].grams == Decimal("55")
        same = next(item for item in recent if item.items[0].grams == Decimal("50"))
        assert same.id == latest.id
        assert same.occurrence_count == 2

        frequent = list_reusable_meals(db, user.id, "frequent").meals
        assert len(frequent) == 1
        assert frequent[0].occurrence_count == 2
        delete_meal(db, first.id, user.id)
        assert list_reusable_meals(db, user.id, "frequent").meals == []


def test_unavailable_saved_food_requires_review() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Ana", email="ana@example.com")
        oats = food("oats", "Avena", "100")
        db.add_all([user, oats])
        db.commit()
        meal = log(db, user, oats, "50")
        saved = create_from_meal(db, SaveMealFromLogRequest(
            user_id=user.id, meal_id=meal.id, name="Avena", preferred_time=time(8),
        ))
        oats.is_active = False
        db.commit()

        result = list_reusable_meals(db, user.id).meals[0]
        assert result.id == saved.id
        assert result.needs_review is True
        assert result.calories is None
        assert result.items[0].unavailable is True
