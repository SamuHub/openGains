from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo
from decimal import Decimal

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.database.core import Base
from src.entities.models import FoodEntry, Meal, NutritionGoal, User
from src.progress.service import calorie_days, nutrition_streak, progress_summary


def test_progress_aggregates_logged_days_without_zero_filling(monkeypatch) -> None:
    monkeypatch.setenv("PROGRESS_CALORIE_GOAL_TOLERANCE", "0.1")
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    today = date.today()
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user); db.flush()
        db.add(NutritionGoal(user_id=user.id, effective_from=today - timedelta(days=7), calories=Decimal("2000"), protein=Decimal("120"), carbohydrates=Decimal("200"), fat=Decimal("70")))
        for offset, calories, protein in [(0, "2000", "120"), (2, "1700", "90")]:
            meal = Meal(user_id=user.id, meal_type="lunch", logged_at=datetime.combine(today - timedelta(days=offset), datetime.min.time(), tzinfo=UTC))
            db.add(meal); db.flush()
            db.add(FoodEntry(meal_id=meal.id, food_name_snapshot="Test", quantity=Decimal("1"), unit="g", grams=Decimal("1"), calories_snapshot=Decimal(calories), protein_snapshot=Decimal(protein), carbohydrates_snapshot=Decimal("0"), fat_snapshot=Decimal("0")))
        db.commit()
        _, _, days = calorie_days(db, user.id, 7)
        summary = progress_summary(db, user.id, 7)

    assert len(days) == 2
    assert summary.logged_days == 2
    assert summary.average_calories == Decimal("1850")
    assert summary.adherence_percent == Decimal("50")


def test_streak_counts_consecutive_logged_days_and_allows_today_to_be_pending() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    today = date(2026, 9, 2)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user)
        db.flush()
        for offset in (1, 2, 3, 5):
            db.add(Meal(
                user_id=user.id,
                meal_type="lunch",
                logged_at=datetime.combine(today - timedelta(days=offset), datetime.min.time(), tzinfo=UTC),
            ))
        db.commit()
        streak = nutrition_streak(db, user.id, today)

    assert streak.days == 3
    assert streak.through_day == today - timedelta(days=1)


def test_progress_and_streak_use_the_local_day_when_a_timezone_is_given() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    madrid = ZoneInfo("Europe/Madrid")
    today = date(2026, 12, 11)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user); db.flush()
        # En UTC (SQLite no guarda la zona): 23:30 UTC son las 00:30 del día 11 en Madrid; 22:30 UTC, las 23:30 del 10
        for moment, calories in [(datetime(2026, 12, 10, 23, 30, tzinfo=UTC), "500"), (datetime(2026, 12, 10, 22, 30, tzinfo=UTC), "300")]:
            meal = Meal(user_id=user.id, meal_type="snack", logged_at=moment)
            db.add(meal); db.flush()
            db.add(FoodEntry(meal_id=meal.id, food_name_snapshot="Test", quantity=Decimal("1"), unit="g", grams=Decimal("1"), calories_snapshot=Decimal(calories), protein_snapshot=Decimal("10"), carbohydrates_snapshot=Decimal("20"), fat_snapshot=Decimal("5")))
        db.commit()
        _, _, local = calorie_days(db, user.id, 2, today, madrid)
        _, _, utc = calorie_days(db, user.id, 2, today)
        streak = nutrition_streak(db, user.id, today, madrid)

    assert [(d.day, d.calories, d.carbohydrates, d.fat) for d in local] == [
        (date(2026, 12, 10), Decimal("300"), Decimal("20"), Decimal("5")),
        (date(2026, 12, 11), Decimal("500"), Decimal("20"), Decimal("5")),
    ]
    assert [(d.day, d.calories) for d in utc] == [(date(2026, 12, 10), Decimal("800"))]
    assert streak.days == 2 and streak.through_day == today
