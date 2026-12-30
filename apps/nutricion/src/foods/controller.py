from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from src.database.core import DbSession
from src.users.dependencies import CurrentUser, authorize_user
from src.foods.models import CustomFoodRequest, FoodAliasRequest, FoodCandidate, FoodResolutionRequest, FoodResolutionResponse, FoodSearchResponse
from src.foods.service import create_custom_food, create_food_alias, group_food_candidates, list_custom_foods, resolve_barcode, resolve_food, search_foods, update_custom_food

router = APIRouter(prefix="/foods", tags=["foods"])


@router.get("/search", response_model=FoodSearchResponse)
def search(
    query: Annotated[str, Query(min_length=1, max_length=256)],
    current_user: CurrentUser,
    db: DbSession,
    user_id: UUID | None = None,
    cursor: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=40)] = 20,
) -> FoodSearchResponse:
    user_id = authorize_user(current_user, user_id)
    requested = cursor + limit
    available = search_foods(db, query, user_id=user_id, limit=requested + 1)
    candidates = available[cursor:requested]
    groups = group_food_candidates(candidates)
    next_cursor = str(requested) if len(available) > requested else None
    if next_cursor:
        following_group = group_food_candidates([available[requested]])[0]
        for group in groups:
            if group.key == following_group.key:
                group.has_more = True
                group.candidate_count += 1
    return FoodSearchResponse(query=query, results=candidates, groups=groups, next_cursor=next_cursor)


@router.get("/barcodes/{barcode}", response_model=FoodResolutionResponse)
def barcode_lookup(barcode: str, current_user: CurrentUser, db: DbSession, user_id: UUID | None = None) -> FoodResolutionResponse:
    user_id = authorize_user(current_user, user_id)
    try:
        return resolve_barcode(db, barcode, user_id=user_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@router.post("/resolve", response_model=FoodResolutionResponse)
def resolve(payload: FoodResolutionRequest, current_user: CurrentUser, db: DbSession) -> FoodResolutionResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    return resolve_food(db, payload.query, user_id=payload.user_id)


@router.post("/custom", response_model=FoodCandidate, status_code=status.HTTP_201_CREATED)
def create_custom(payload: CustomFoodRequest, current_user: CurrentUser, db: DbSession) -> FoodCandidate:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        return create_custom_food(db, payload)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@router.get("/custom", response_model=list[FoodCandidate])
def list_custom(user_id: UUID, current_user: CurrentUser, db: DbSession) -> list[FoodCandidate]:
    user_id = authorize_user(current_user, user_id)
    return list_custom_foods(db, user_id)


@router.put("/custom/{food_id}", response_model=FoodCandidate)
def update_custom(food_id: UUID, payload: CustomFoodRequest, current_user: CurrentUser, db: DbSession) -> FoodCandidate:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        return update_custom_food(db, food_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@router.post("/aliases", status_code=status.HTTP_201_CREATED)
def create_alias(payload: FoodAliasRequest, current_user: CurrentUser, db: DbSession) -> None:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        create_food_alias(db, payload)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
