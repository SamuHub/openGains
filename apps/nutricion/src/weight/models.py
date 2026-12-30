from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field

# Campos de la báscula. Son opcionales y en una medida que ya existe solo cambian los que llegan en la petición:
# guardar solo el peso no borra la composición de ese día; un null explícito sí la borra.
COMPOSITION_FIELDS = ("body_fat_pct", "body_water_pct", "muscle_pct", "bone_kg", "bmr_kcal", "amr_kcal")
# Lo que trae Salud: en una medida suya no se cambia desde aquí.
HEALTH_FIELDS = ("weight_kg", "body_fat_pct")


class WeightRequest(BaseModel):
    user_id: UUID
    measured_on: date
    weight_kg: Decimal = Field(gt=0, le=1000)
    body_fat_pct: Decimal | None = Field(default=None, gt=0, lt=100, max_digits=5, decimal_places=2)
    body_water_pct: Decimal | None = Field(default=None, gt=0, lt=100, max_digits=5, decimal_places=2)
    muscle_pct: Decimal | None = Field(default=None, gt=0, lt=100, max_digits=5, decimal_places=2)
    bone_kg: Decimal | None = Field(default=None, gt=0, lt=30, max_digits=5, decimal_places=2)
    bmr_kcal: int | None = Field(default=None, gt=0, lt=10000)
    amr_kcal: int | None = Field(default=None, gt=0, lt=20000)


class WeightResponse(WeightRequest):
    id: UUID
    source: Literal["health"] | None = None

class WeightGoalRequest(BaseModel):
    user_id: UUID
    effective_from: date
    target_weight_kg: Decimal = Field(gt=0, le=1000)

class WeightGoalResponse(WeightGoalRequest):
    id: UUID
