from fastapi import APIRouter

from src.onboarding.controller import router as onboarding_router
from src.health.controller import router as health_router
from src.foods.controller import router as foods_router
from src.meals.controller import router as meals_router
from src.users.controller import router as users_router
from src.recipes.controller import router as recipes_router
from src.goals.controller import router as goals_router
from src.weight.controller import router as weight_router
from src.realtime.controller import router as realtime_router
from src.progress.controller import router as progress_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(foods_router)
api_router.include_router(meals_router)
api_router.include_router(users_router)
api_router.include_router(recipes_router)
api_router.include_router(goals_router)
api_router.include_router(weight_router)
api_router.include_router(realtime_router)
api_router.include_router(progress_router)

api_router.include_router(onboarding_router)
