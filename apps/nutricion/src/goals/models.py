from datetime import date
from decimal import Decimal
from uuid import UUID
from pydantic import BaseModel, Field

class GoalRequest(BaseModel):
    user_id: UUID
    effective_from: date
    calories: Decimal = Field(gt=0)
    protein: Decimal = Field(ge=0)
    carbohydrates: Decimal = Field(ge=0)
    fat: Decimal = Field(ge=0)
    fiber: Decimal | None = Field(default=None, ge=0)

class GoalResponse(GoalRequest):
    id: UUID
