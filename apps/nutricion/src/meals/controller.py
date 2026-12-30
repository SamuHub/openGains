from datetime import date
from uuid import UUID
from fastapi import APIRouter, HTTPException, Query, status
from src.database.core import DbSession
from src.users.dependencies import CurrentUser, authorize_user
from src.meals.models import CreateMealRequest, DayMealsResponse, MealDetailResponse, UpdateMealRequest
from src.meals.service import create_meal, daily_meals, delete_meal, get_meal, update_meal
from src.realtime.service import realtime_hub
router = APIRouter(prefix='/meals', tags=['meals'])


@router.post('', response_model=MealDetailResponse, status_code=status.HTTP_201_CREATED)
async def create(payload: CreateMealRequest, current_user: CurrentUser, db: DbSession) -> MealDetailResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        meal = create_meal(db, payload)
        await realtime_hub.publish_invalidation("meals", current_user.id)
        return meal
    except FileExistsError as exc:
        raise HTTPException(409, str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get('', response_model=DayMealsResponse)
def list_for_day(user_id: UUID, day: date, current_user: CurrentUser, db: DbSession, timezone_offset_minutes: int = Query(default=0, ge=-840, le=840)) -> DayMealsResponse:
    user_id = authorize_user(current_user, user_id)
    return daily_meals(db, user_id, day, timezone_offset_minutes)


@router.get('/{meal_id}', response_model=MealDetailResponse)
def get_one(meal_id: UUID, user_id: UUID, current_user: CurrentUser, db: DbSession) -> MealDetailResponse:
    user_id = authorize_user(current_user, user_id)
    try:
        return get_meal(db, meal_id, user_id)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.put('/{meal_id}', response_model=MealDetailResponse)
async def update(meal_id: UUID, user_id: UUID, payload: UpdateMealRequest, current_user: CurrentUser, db: DbSession) -> MealDetailResponse:
    user_id = authorize_user(current_user, user_id)
    try:
        meal = update_meal(db, meal_id, user_id, payload)
        await realtime_hub.publish_invalidation("meals", current_user.id)
        return meal
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.delete('/{meal_id}', status_code=status.HTTP_204_NO_CONTENT)
async def delete(meal_id: UUID, user_id: UUID, current_user: CurrentUser, db: DbSession) -> None:
    user_id = authorize_user(current_user, user_id)
    try:
        delete_meal(db, meal_id, user_id)
        await realtime_hub.publish_invalidation("meals", current_user.id)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
