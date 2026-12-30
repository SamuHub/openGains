from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class DisplayNameRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)

    @field_validator("display_name")
    @classmethod
    def nonblank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Escribe tu nombre.")
        return value.strip()


class UserResponse(BaseModel):
    id: UUID
    display_name: str
    email: str
    created_at: datetime
    onboarding_complete: bool
