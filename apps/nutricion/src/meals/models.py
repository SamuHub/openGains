from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from src.foods.models import FoodPortionCandidate

MealType = Literal["breakfast", "lunch", "snack", "dinner"]


class MealItemRequest(BaseModel):
    entry_id: UUID | None = None
    food_catalog_item_id: UUID | None = None
    user_food_id: UUID | None = None
    grams: Decimal = Field(gt=0, le=10000)
    quantity: Decimal = Field(gt=0, le=10000)
    unit: str = Field(min_length=1, max_length=32)
    portion_id: UUID | None = None


class CreateMealRequest(BaseModel):
    # Id creado en el móvil: guardar otra vez la misma comida (cola sin conexión) no la duplica.
    id: UUID | None = None
    user_id: UUID
    meal_type: MealType
    logged_at: datetime
    items: list[MealItemRequest] = Field(min_length=1)

    @field_validator("logged_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("logged_at must include a timezone offset")
        return value


class MealResponse(BaseModel):
    id: UUID
    calories: Decimal
    protein: Decimal
    carbohydrates: Decimal
    fat: Decimal


class MealEntryResponse(BaseModel):
    id: UUID
    food_catalog_item_id: UUID | None = None
    user_food_id: UUID | None = None
    food_name: str
    image_url: str | None = None
    brand: str | None = None
    catalogue_type: Literal["generic", "product", "custom"] | None = None
    quantity: Decimal
    unit: str
    grams: Decimal
    portions: list[FoodPortionCandidate] = Field(default_factory=list)
    calories: Decimal
    protein: Decimal
    carbohydrates: Decimal
    fat: Decimal
    fiber: Decimal | None = None
    sugars: Decimal | None = None


class MealListItem(MealResponse):
    meal_type: MealType
    logged_at: datetime
    preview_image_url: str | None = None
    item_count: int
    food_names: list[str] = Field(default_factory=list)


class MealDetailResponse(MealListItem):
    items: list[MealEntryResponse]


class UpdateMealRequest(BaseModel):
    meal_type: MealType
    logged_at: datetime
    items: list[MealItemRequest] = Field(min_length=1)

    @field_validator("logged_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        return CreateMealRequest.require_timezone(value)


class DayMealsResponse(BaseModel):
    meals: list[MealListItem]
    calories: Decimal
    protein: Decimal
    carbohydrates: Decimal
    fat: Decimal
