from fastapi import APIRouter, HTTPException, status

from src.database.core import DbSession
from src.health.models import HealthResponse
from src.health.service import database_is_ready

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@router.get("/ready", response_model=HealthResponse)
def ready(db: DbSession) -> HealthResponse:
    if not database_is_ready(db):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not ready.",
        )
    return HealthResponse(status="ok")
