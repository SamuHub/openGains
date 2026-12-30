from datetime import UTC, date, datetime, time, timedelta, tzinfo
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.entities.models import FoodEntry, Meal, NutritionGoal
from src.progress.models import ProgressDay, ProgressSummary, StreakResponse
from src.settings import get_settings


def _date_range(days: int, end_day: date | None = None) -> tuple[date, date]:
    to_day = end_day or date.today()
    return to_day - timedelta(days=days - 1), to_day


def _local_day(moment: datetime, zone: tzinfo | None) -> date:
    """Día de una comida en la zona de la persona (sin zona, el día UTC, como antes)."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(zone or UTC).date()


def _utc_bounds(from_day: date, to_day: date) -> tuple[datetime, datetime]:
    """Margen de un día por cada lado: cubre cualquier zona; luego se filtra por el día local."""
    return (
        datetime.combine(from_day - timedelta(days=1), time.min, tzinfo=UTC),
        datetime.combine(to_day + timedelta(days=2), time.min, tzinfo=UTC),
    )


def calorie_days(
    db: Session, user_id: UUID, days: int, end_day: date | None = None, zone: tzinfo | None = None,
) -> tuple[date, date, list[ProgressDay]]:
    from_day, to_day = _date_range(days, end_day)
    start, end = _utc_bounds(from_day, to_day)
    rows = db.execute(
        select(
            Meal.logged_at,
            func.coalesce(func.sum(FoodEntry.calories_snapshot), 0),
            func.coalesce(func.sum(FoodEntry.protein_snapshot), 0),
            func.coalesce(func.sum(FoodEntry.carbohydrates_snapshot), 0),
            func.coalesce(func.sum(FoodEntry.fat_snapshot), 0),
        )
        .join(FoodEntry, FoodEntry.meal_id == Meal.id)
        .where(Meal.user_id == user_id, Meal.logged_at >= start, Meal.logged_at < end)
        .group_by(Meal.id, Meal.logged_at)
    ).all()
    totals: dict[date, list[Decimal]] = {}
    for logged_at, *values in rows:
        day = _local_day(logged_at, zone)
        if from_day <= day <= to_day:
            current = totals.setdefault(day, [Decimal("0")] * 4)
            for index, value in enumerate(values):
                current[index] += Decimal(value)
    goals = db.scalars(
        select(NutritionGoal)
        .where(NutritionGoal.user_id == user_id, NutritionGoal.effective_from <= to_day)
        .order_by(NutritionGoal.effective_from)
    ).all()
    result = []
    for day in sorted(totals):
        calories, protein, carbohydrates, fat = totals[day]
        goal = next((candidate for candidate in reversed(goals) if candidate.effective_from <= day), None)
        result.append(ProgressDay(
            day=day, calories=calories, protein=protein, carbohydrates=carbohydrates, fat=fat,
            calorie_goal=goal.calories if goal else None,
        ))
    return from_day, to_day, result


def progress_summary(db: Session, user_id: UUID, days: int, end_day: date | None = None, zone: tzinfo | None = None) -> ProgressSummary:
    from_day, to_day, values = calorie_days(db, user_id, days, end_day, zone)
    tolerance = Decimal(str(get_settings().progress_calorie_goal_tolerance))
    if not values:
        return ProgressSummary(from_day=from_day, to_day=to_day, logged_days=0, calorie_goal_tolerance=tolerance)
    average_calories = sum((value.calories for value in values), Decimal("0")) / len(values)
    average_protein = sum((value.protein for value in values), Decimal("0")) / len(values)
    days_with_goal = [value for value in values if value.calorie_goal is not None and value.calorie_goal > 0]
    adherent_days = sum(1 for value in days_with_goal if abs(value.calories - value.calorie_goal) <= value.calorie_goal * tolerance)
    return ProgressSummary(
        from_day=from_day,
        to_day=to_day,
        logged_days=len(values),
        average_calories=average_calories,
        average_protein=average_protein,
        adherence_percent=(Decimal(adherent_days * 100) / len(days_with_goal)) if days_with_goal else None,
        calorie_goal_tolerance=tolerance,
    )


def nutrition_streak(db: Session, user_id: UUID, end_day: date | None = None, zone: tzinfo | None = None) -> StreakResponse:
    today = end_day or date.today()
    moments = db.scalars(
        select(Meal.logged_at).where(Meal.user_id == user_id, Meal.logged_at < _utc_bounds(today, today)[1])
    ).all()
    logged_days = sorted({day for day in (_local_day(moment, zone) for moment in moments) if day <= today}, reverse=True)
    if not logged_days or logged_days[0] < today - timedelta(days=1):
        return StreakResponse(days=0)

    through_day = logged_days[0]
    expected = through_day
    streak = 0
    for logged_day in logged_days:
        if logged_day != expected:
            break
        streak += 1
        expected -= timedelta(days=1)
    return StreakResponse(days=streak, through_day=through_day)
