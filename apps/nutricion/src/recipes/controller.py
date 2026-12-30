from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from src.database.core import DbSession
from src.realtime.service import realtime_hub
from src.meals.models import MealType
from src.recipes.models import (
    RenameSavedMealRequest,
    ReusableMealListResponse,
    ReusableMealResponse,
    ReusableView,
    SaveMealFromLogRequest,
    SavedMealRequest,
)
from src.recipes.service import (
    create_from_meal,
    create_saved_meal,
    delete_saved_meal,
    get_saved_meal,
    list_reusable_meals,
    mark_saved_meal_used,
    rename_saved_meal,
    update_saved_meal,
)
from src.users.dependencies import CurrentUser, authorize_user


router = APIRouter(prefix="/recipes", tags=["recipes"])


def _domain_error(exc: Exception) -> HTTPException:
    if isinstance(exc, FileExistsError):
        return HTTPException(status.HTTP_409_CONFLICT, str(exc))
    if isinstance(exc, LookupError):
        return HTTPException(status.HTTP_404_NOT_FOUND, str(exc))
    return HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc))


@router.post("", response_model=ReusableMealResponse, status_code=status.HTTP_201_CREATED)
async def create(payload: SavedMealRequest, current_user: CurrentUser, db: DbSession) -> ReusableMealResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        result = create_saved_meal(db, payload)
        await realtime_hub.publish_invalidation("recipes", current_user.id)
        return result
    except (FileExistsError, LookupError, ValueError) as exc:
        raise _domain_error(exc) from exc


@router.post("/from-meal", response_model=ReusableMealResponse, status_code=status.HTTP_201_CREATED)
async def create_from_log(payload: SaveMealFromLogRequest, current_user: CurrentUser, db: DbSession) -> ReusableMealResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        result = create_from_meal(db, payload)
        await realtime_hub.publish_invalidation("recipes", current_user.id)
        return result
    except (FileExistsError, LookupError, ValueError) as exc:
        raise _domain_error(exc) from exc


@router.get("", response_model=ReusableMealListResponse)
def list_for_user(
    user_id: UUID,
    current_user: CurrentUser,
    db: DbSession,
    view: ReusableView = "favorites",
    query: str | None = Query(default=None, max_length=60),
    meal_type: MealType | None = Query(default=None),
) -> ReusableMealListResponse:
    user_id = authorize_user(current_user, user_id)
    return list_reusable_meals(db, user_id, view, query, meal_type)


@router.get("/{recipe_id}", response_model=ReusableMealResponse)
def get_one(recipe_id: UUID, user_id: UUID, current_user: CurrentUser, db: DbSession) -> ReusableMealResponse:
    user_id = authorize_user(current_user, user_id)
    try:
        return get_saved_meal(db, recipe_id, user_id)
    except LookupError as exc:
        raise _domain_error(exc) from exc


@router.put("/{recipe_id}", response_model=ReusableMealResponse)
async def update(recipe_id: UUID, payload: SavedMealRequest, current_user: CurrentUser, db: DbSession) -> ReusableMealResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        result = update_saved_meal(db, recipe_id, current_user.id, payload)
        await realtime_hub.publish_invalidation("recipes", current_user.id)
        return result
    except (FileExistsError, LookupError, ValueError) as exc:
        raise _domain_error(exc) from exc


@router.patch("/{recipe_id}/name", response_model=ReusableMealResponse)
async def rename(recipe_id: UUID, payload: RenameSavedMealRequest, current_user: CurrentUser, db: DbSession) -> ReusableMealResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        result = rename_saved_meal(db, recipe_id, current_user.id, payload)
        await realtime_hub.publish_invalidation("recipes", current_user.id)
        return result
    except (FileExistsError, LookupError, ValueError) as exc:
        raise _domain_error(exc) from exc


@router.post("/{recipe_id}/use", response_model=ReusableMealResponse)
async def use(recipe_id: UUID, user_id: UUID, current_user: CurrentUser, db: DbSession) -> ReusableMealResponse:
    user_id = authorize_user(current_user, user_id)
    try:
        result = mark_saved_meal_used(db, recipe_id, user_id)
        await realtime_hub.publish_invalidation("recipes", current_user.id)
        return result
    except LookupError as exc:
        raise _domain_error(exc) from exc


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove(recipe_id: UUID, user_id: UUID, current_user: CurrentUser, db: DbSession) -> None:
    user_id = authorize_user(current_user, user_id)
    try:
        delete_saved_meal(db, recipe_id, user_id)
        await realtime_hub.publish_invalidation("recipes", current_user.id)
    except LookupError as exc:
        raise _domain_error(exc) from exc
