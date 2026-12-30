from fastapi import APIRouter

from src.database.core import DbSession
from src.users import service
from src.users.dependencies import CurrentUser
from src.users.models import DisplayNameRequest, UserResponse

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserResponse)
def me(user: CurrentUser) -> UserResponse:
    return service.user_response(user)


@router.patch("/me", response_model=UserResponse)
def rename(payload: DisplayNameRequest, user: CurrentUser, db: DbSession) -> UserResponse:
    return service.user_response(service.rename(db, user, payload.display_name))
