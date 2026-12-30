from datetime import date, tzinfo
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Query, status

from src.database.core import DbSession
from src.users.dependencies import CurrentUser, authorize_user
from src.progress.models import ProgressDay, ProgressSummary, StreakResponse
from src.progress.service import calorie_days, nutrition_streak, progress_summary

router = APIRouter(prefix="/progress", tags=["progress"])

TimezoneQuery = Query(default=None, max_length=64, description="Zona IANA de la persona (Europe/Madrid) para agrupar por su día local")


def _zone(name: str | None) -> tzinfo | None:
    if not name:
        return None
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Zona horaria desconocida") from exc


@router.get("/calories", response_model=list[ProgressDay])
def calories(
    current_user: CurrentUser, db: DbSession,
    user_id: UUID,
    days: int = Query(default=7, ge=1, le=366),
    end_day: date | None = None,
    timezone: str | None = TimezoneQuery,
) -> list[ProgressDay]:
    user_id = authorize_user(current_user, user_id)
    return calorie_days(db, user_id, days, end_day, _zone(timezone))[2]


@router.get("/summary", response_model=ProgressSummary)
def summary(
    current_user: CurrentUser, db: DbSession,
    user_id: UUID,
    days: int = Query(default=7, ge=1, le=366),
    end_day: date | None = None,
    timezone: str | None = TimezoneQuery,
) -> ProgressSummary:
    user_id = authorize_user(current_user, user_id)
    return progress_summary(db, user_id, days, end_day, _zone(timezone))


@router.get("/streak", response_model=StreakResponse)
def streak(
    current_user: CurrentUser, db: DbSession,
    user_id: UUID,
    end_day: date | None = None,
    timezone: str | None = TimezoneQuery,
) -> StreakResponse:
    user_id = authorize_user(current_user, user_id)
    return nutrition_streak(db, user_id, end_day, _zone(timezone))
