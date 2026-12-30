from datetime import datetime, time
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from src.foods.models import FoodPortionCandidate
from src.meals.models import MealType


ReusableView = Literal["favorites", "recent", "frequent"]


class RecipeItemRequest(BaseModel):
    food_catalog_item_id: UUID | None = None
    user_food_id: UUID | None = None
    quantity: Decimal = Field(gt=0, le=10000)
    unit: str = Field(min_length=1, max_length=32)
    grams: Decimal = Field(gt=0, le=10000)


class SavedMealRequest(BaseModel):
    user_id: UUID
    name: str = Field(min_length=1, max_length=60)
    meal_type: MealType
    preferred_time: time
    items: list[RecipeItemRequest] = Field(min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def useful_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El nombre no puede estar vacío.")
        return value


class SaveMealFromLogRequest(BaseModel):
    user_id: UUID
    meal_id: UUID
    name: str = Field(min_length=1, max_length=60)
    preferred_time: time
    replace_existing: bool = False

    @field_validator("name")
    @classmethod
    def useful_name(cls, value: str) -> str:
        return SavedMealRequest.useful_name(value)


class RenameSavedMealRequest(BaseModel):
    user_id: UUID
    name: str = Field(min_length=1, max_length=60)

    @field_validator("name")
    @classmethod
    def useful_name(cls, value: str) -> str:
        return SavedMealRequest.useful_name(value)


class ReusableMealItem(BaseModel):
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
    calories_per_100g: Decimal | None = None
    protein_per_100g: Decimal | None = None
    carbohydrates_per_100g: Decimal | None = None
    fat_per_100g: Decimal | None = None
    fiber_per_100g: Decimal | None = None
    sugars_per_100g: Decimal | None = None
    unavailable: bool = False


class ReusableMealResponse(BaseModel):
    id: UUID
    kind: Literal["favorite", "recent", "frequent"]
    name: str
    meal_type: MealType
    preferred_time: time | None = None
    source_logged_at: datetime | None = None
    calories: Decimal | None = None
    item_count: int
    occurrence_count: int = 1
    needs_review: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None
    last_used_at: datetime | None = None
    use_count: int = 0
    items: list[ReusableMealItem]


class ReusableMealListResponse(BaseModel):
    meals: list[ReusableMealResponse]


CreateRecipeRequest = SavedMealRequest
RecipeResponse = ReusableMealResponse
