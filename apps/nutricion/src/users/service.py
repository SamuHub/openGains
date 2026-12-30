from sqlalchemy.orm import Session

from src.entities.models import User
from src.users.models import UserResponse


def user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        display_name=user.display_name,
        email=user.email,
        created_at=user.created_at,
        onboarding_complete=user.onboarding_complete,
    )


def rename(db: Session, user: User, name: str) -> User:
    user.display_name = name.strip()
    db.commit()
    return user
