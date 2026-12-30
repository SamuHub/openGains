from uuid import UUID
from fastapi import APIRouter, HTTPException
from src.database.core import DbSession
from src.users.dependencies import CurrentUser, authorize_user
from datetime import date
from src.weight.models import WeightGoalRequest, WeightGoalResponse, WeightRequest, WeightResponse
from src.weight.service import current_weight_goal, list_weights, save_weight, save_weight_goal
from src.realtime.service import realtime_hub
router = APIRouter(prefix="/weight", tags=["weight"])


@router.put("", response_model=WeightResponse)
async def save(payload: WeightRequest, current_user: CurrentUser, db: DbSession) -> WeightResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        weight = save_weight(db, payload)
        await realtime_hub.publish_invalidation("weight", current_user.id)
        return weight
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.get("", response_model=list[WeightResponse])
def list_for_user(user_id: UUID, current_user: CurrentUser, db: DbSession) -> list[WeightResponse]:
    user_id = authorize_user(current_user, user_id)
    return list_weights(db, user_id)


@router.put("/goal", response_model=WeightGoalResponse)
async def save_goal(payload: WeightGoalRequest, current_user: CurrentUser, db: DbSession) -> WeightGoalResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        goal = save_weight_goal(db, payload)
        await realtime_hub.publish_invalidation("weight", current_user.id)
        return goal
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.get("/goal", response_model=WeightGoalResponse | None)
def current_goal(user_id: UUID, day: date, current_user: CurrentUser, db: DbSession) -> WeightGoalResponse | None:
    user_id = authorize_user(current_user, user_id)
    return current_weight_goal(db, user_id, day)
