from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.entities.models import NutritionGoal, User
from src.goals.models import GoalRequest, GoalResponse


def save_goal(db: Session, payload: GoalRequest) -> GoalResponse:
    if db.get(User, payload.user_id) is None:
        raise LookupError("User not found")
    goal = db.scalar(
        select(NutritionGoal).where(
            NutritionGoal.user_id == payload.user_id,
            NutritionGoal.effective_from == payload.effective_from,
        )
    )
    try:
        if goal is None:
            goal = NutritionGoal(**payload.model_dump(), source="manual")
            db.add(goal)
        else:
            for key, value in payload.model_dump(exclude={"user_id", "effective_from"}).items():
                setattr(goal, key, value)
            # Escritos a mano: dejan de recalcularse cada semana.
            goal.source = "manual"
        db.commit()
        db.refresh(goal)
    except Exception:
        db.rollback()
        raise
    return GoalResponse(
        id=goal.id,
        user_id=goal.user_id,
        effective_from=goal.effective_from,
        calories=goal.calories,
        protein=goal.protein,
        carbohydrates=goal.carbohydrates,
        fat=goal.fat,
        fiber=goal.fiber,
    )


def current_goal(db: Session, user_id: UUID, day: date) -> GoalResponse | None:
    goal = db.scalar(
        select(NutritionGoal)
        .where(NutritionGoal.user_id == user_id, NutritionGoal.effective_from <= day)
        .order_by(NutritionGoal.effective_from.desc())
    )
    return (
        GoalResponse(
            id=goal.id,
            user_id=goal.user_id,
            effective_from=goal.effective_from,
            calories=goal.calories,
            protein=goal.protein,
            carbohydrates=goal.carbohydrates,
            fat=goal.fat,
            fiber=goal.fiber,
        )
        if goal
        else None
    )
