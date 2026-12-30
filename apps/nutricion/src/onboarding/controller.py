from fastapi import APIRouter, HTTPException
from src.database.core import DbSession
from src.users.dependencies import CurrentUser
from src.users.models import UserResponse
from src.users.service import user_response
from src.onboarding.models import CalculatedPlan, CalculationRequest, CompleteOnboarding, CorrectionRequest, OnboardingDraft, OnboardingState, WeeklyRequest
from src.onboarding import service
from src.realtime.service import realtime_hub

router = APIRouter(prefix='/onboarding', tags=['onboarding'])


@router.get('', response_model=OnboardingState)
def state(user: CurrentUser, db: DbSession) -> OnboardingState:
    return service.state(db, user)


@router.put('/draft', response_model=OnboardingState)
def draft(payload: OnboardingDraft, user: CurrentUser, db: DbSession) -> OnboardingState:
    return service.save_draft(db, user, payload)


@router.post('/calculate', response_model=CalculatedPlan)
def calculate(payload: CalculationRequest, user: CurrentUser) -> CalculatedPlan:
    try:
        return service.calculate(payload, payload.measured_maintenance)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post('/complete', response_model=UserResponse)
async def complete(payload: CompleteOnboarding, user: CurrentUser, db: DbSession) -> UserResponse:
    service.complete(db, user, payload)
    await realtime_hub.publish_invalidation('goals', user.id)
    return user_response(user)


@router.post('/weekly', response_model=OnboardingState)
async def weekly(payload: WeeklyRequest, user: CurrentUser, db: DbSession) -> OnboardingState:
    try:
        result = service.weekly(db, user, payload)
    except PermissionError as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await realtime_hub.publish_invalidation('goals', user.id)
    return result


@router.post('/correction', response_model=OnboardingState)
async def correction(payload: CorrectionRequest, user: CurrentUser, db: DbSession) -> OnboardingState:
    try:
        result = service.correction(db, user, payload)
    except PermissionError as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await realtime_hub.publish_invalidation('goals', user.id)
    return result
