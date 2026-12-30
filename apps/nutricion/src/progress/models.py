from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field


class ProgressDay(BaseModel):
    day: date
    calories: Decimal
    protein: Decimal
    carbohydrates: Decimal = Decimal("0")
    fat: Decimal = Decimal("0")
    calorie_goal: Decimal | None = None


class ProgressSummary(BaseModel):
    from_day: date
    to_day: date
    logged_days: int
    average_calories: Decimal | None = None
    average_protein: Decimal | None = None
    adherence_percent: Decimal | None = None
    calorie_goal_tolerance: Decimal


class StreakResponse(BaseModel):
    days: int
    through_day: date | None = None


class ProgressRequest(BaseModel):
    user_id: UUID
    days: int = Field(default=7, ge=1, le=366)
