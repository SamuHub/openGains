from __future__ import annotations

from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class FoodPortionCandidate(BaseModel):
    id: UUID
    label: str = Field(min_length=1, max_length=128)
    unit: str = Field(min_length=1, max_length=32)
    grams_per_unit: Decimal = Field(gt=0, le=10000)
    default_quantity: Decimal | None = Field(default=None, gt=0, le=10000)


class FoodCandidate(BaseModel):
    id: UUID
    kind: Literal["catalogue", "user_food"]
    source: str | None = None
    image_url: str | None = None
    display_name: str
    brand: str | None = None
    barcode: str | None = None
    catalogue_type: Literal["generic", "product", "custom"] = "generic"
    variant_description: str | None = None
    serving_description: str | None = None
    portions: list[FoodPortionCandidate] = Field(default_factory=list)
    calories_per_100g: Decimal
    protein_per_100g: Decimal
    carbohydrates_per_100g: Decimal
    fat_per_100g: Decimal
    fiber_per_100g: Decimal | None = None
    sugars_per_100g: Decimal | None = None


class FoodSearchGroup(BaseModel):
    key: str
    display_name: str
    brand: str | None = None
    candidates: list[FoodCandidate]
    candidate_count: int
    has_more: bool = False


class FoodSearchResponse(BaseModel):
    query: str
    results: list[FoodCandidate]
    groups: list[FoodSearchGroup]
    next_cursor: str | None = None


class FoodResolutionRequest(BaseModel):
    query: str = Field(min_length=1, max_length=256)
    user_id: UUID | None = None


class FoodResolutionResponse(BaseModel):
    status: Literal["resolved", "ambiguous", "not_found"]
    query: str
    food: FoodCandidate | None = None
    candidates: list[FoodCandidate] = Field(default_factory=list)


class CustomFoodRequest(BaseModel):
    user_id: UUID
    display_name: str = Field(min_length=1, max_length=256)
    brand: str | None = Field(default=None, max_length=256)
    barcode: str | None = Field(default=None, max_length=32)
    calories_per_100g: Decimal = Field(ge=0, le=2000)
    protein_per_100g: Decimal = Field(ge=0, le=2000)
    carbohydrates_per_100g: Decimal = Field(ge=0, le=2000)
    fat_per_100g: Decimal = Field(ge=0, le=2000)
    fiber_per_100g: Decimal | None = Field(default=None, ge=0, le=2000)
    sugars_per_100g: Decimal | None = Field(default=None, ge=0, le=2000)


class FoodAliasRequest(BaseModel):
    user_id: UUID
    alias: str = Field(min_length=1, max_length=256)
    food_catalog_item_id: UUID | None = None
    user_food_id: UUID | None = None
