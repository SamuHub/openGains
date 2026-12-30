from datetime import date
from uuid import UUID
from fastapi import APIRouter, HTTPException
from src.database.core import DbSession
from src.users.dependencies import CurrentUser, authorize_user
from src.goals.models import GoalRequest, GoalResponse
from src.goals.service import current_goal, save_goal
from src.realtime.service import realtime_hub

router = APIRouter(prefix="/goals", tags=["goals"])


@router.put("", response_model=GoalResponse)
async def save(payload: GoalRequest, current_user: CurrentUser, db: DbSession) -> GoalResponse:
    authorize_user(current_user, payload.user_id)
    payload = payload.model_copy(update={"user_id": current_user.id})
    try:
        goal = save_goal(db, payload)
        await realtime_hub.publish_invalidation("goals", current_user.id)
        return goal
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.get("/current", response_model=GoalResponse | None)
def current(user_id: UUID, day: date, current_user: CurrentUser, db: DbSession) -> GoalResponse | None:
    user_id = authorize_user(current_user, user_id)
    return current_goal(db, user_id, day)
