from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.entities.models import User, WeightEntry, WeightGoal
from src.weight.models import COMPOSITION_FIELDS, HEALTH_FIELDS, WeightGoalRequest, WeightGoalResponse, WeightRequest, WeightResponse


def save_weight(db: Session, payload: WeightRequest) -> WeightResponse:
    if db.get(User, payload.user_id) is None:
        raise LookupError("User not found")
    entry = db.scalar(
        select(WeightEntry).where(
            WeightEntry.user_id == payload.user_id,
            WeightEntry.measured_on == payload.measured_on,
        )
    )
    try:
        if entry is None:
            entry = WeightEntry(**payload.model_dump())
            db.add(entry)
        else:
            # En una medida de Salud, el peso y la grasa los manda Salud: solo se completa el resto.
            fixed = HEALTH_FIELDS if entry.source == "health" else ()
            for field in ("weight_kg", *COMPOSITION_FIELDS):
                if field in payload.model_fields_set and field not in fixed:
                    setattr(entry, field, getattr(payload, field))
        db.commit()
        db.refresh(entry)
    except Exception:
        db.rollback()
        raise
    return weight_response(entry)


def weight_response(entry: WeightEntry) -> WeightResponse:
    return WeightResponse(
        id=entry.id,
        user_id=entry.user_id,
        measured_on=entry.measured_on,
        weight_kg=entry.weight_kg,
        source=entry.source,
        **{field: getattr(entry, field) for field in COMPOSITION_FIELDS},
    )


def list_weights(db: Session, user_id: UUID) -> list[WeightResponse]:
    entries = db.scalars(
        select(WeightEntry).where(WeightEntry.user_id == user_id).order_by(WeightEntry.measured_on)
    ).all()
    return [weight_response(entry) for entry in entries]


def current_weight_goal(db: Session, user_id: UUID, day: date) -> WeightGoalResponse | None:
    goal = db.scalar(
        select(WeightGoal)
        .where(WeightGoal.user_id == user_id, WeightGoal.effective_from <= day)
        .order_by(WeightGoal.effective_from.desc(), WeightGoal.created_at.desc())
    )
    return (
        WeightGoalResponse(
            id=goal.id,
            user_id=goal.user_id,
            effective_from=goal.effective_from,
            target_weight_kg=goal.target_weight_kg,
        )
        if goal
        else None
    )


def save_weight_goal(db: Session, payload: WeightGoalRequest) -> WeightGoalResponse:
    if db.get(User, payload.user_id) is None:
        raise LookupError("User not found")
    goal = db.scalar(
        select(WeightGoal)
        .where(
            WeightGoal.user_id == payload.user_id,
            WeightGoal.effective_from == payload.effective_from,
        )
        .order_by(WeightGoal.created_at.desc())
    )
    try:
        if goal is None:
            goal = WeightGoal(**payload.model_dump())
            db.add(goal)
        else:
            goal.target_weight_kg = payload.target_weight_kg
        db.commit()
        db.refresh(goal)
    except Exception:
        db.rollback()
        raise
    return WeightGoalResponse(
        id=goal.id,
        user_id=goal.user_id,
        effective_from=goal.effective_from,
        target_weight_kg=goal.target_weight_kg,
    )
