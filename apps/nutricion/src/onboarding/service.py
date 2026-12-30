from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from sqlalchemy import select
from sqlalchemy.orm import Session
from src.entities.models import NutritionGoal, User, WeightEntry, WeightGoal
from src.onboarding.models import (
    AutomaticPlan, CalculatedPlan, CalculationProfile, CompleteOnboarding, CorrectionRequest, OnboardingDraft, OnboardingState,
    PlanGoals, WeeklyRequest,
)

# Vida diaria sin entrenar sobre el reposo: sentado, de pie o con trabajo físico.
DAILY_ACTIVITY = {'sitting': Decimal('.2'), 'standing': Decimal('.35'), 'physical': Decimal('.5')}
# Un entreno declarado cuenta como una hora de fuerza: (MET 5 − 1) × kg, igual que gastoEntreno de core.
STRENGTH_KCAL_PER_KG = Decimal('4')
PROTEIN_FACTORS = {'lose': Decimal('2'), 'maintain': Decimal('1.6'), 'gain': Decimal('1.8')}
MAX_CORRECTION = 1000
AUTOMATIC_SOURCES = ('plan', 'weekly')


def rounded(value: Decimal) -> Decimal:
    return value.quantize(Decimal('.001'), rounding=ROUND_HALF_UP)


def estimated_maintenance(profile: CalculationProfile, resting: Decimal) -> Decimal:
    trainings = profile.trainings_per_week * STRENGTH_KCAL_PER_KG * profile.weight_kg / 7
    return resting * (1 + DAILY_ACTIVITY[profile.activity]) + trainings


def calculate(profile: CalculationProfile, measured_maintenance: Decimal | None = None) -> CalculatedPlan:
    resting = 10 * profile.weight_kg + Decimal('6.25') * profile.height_cm - 5 * profile.age + (5 if profile.equation == 'male' else -161)
    maintenance = measured_maintenance if measured_maintenance is not None else estimated_maintenance(profile, resting)
    calories = (maintenance * (1 + profile.adjustment)).quantize(Decimal('1'), rounding=ROUND_HALF_UP)
    protein = (profile.weight_kg * PROTEIN_FACTORS[profile.objective]).quantize(Decimal('.1'), rounding=ROUND_HALF_UP)
    fat = (profile.weight_kg * Decimal('.8')).quantize(Decimal('.1'), rounding=ROUND_HALF_UP)
    remaining = calories - 4 * protein - 9 * fat
    carbs = (remaining / 4).quantize(Decimal('.1'), rounding=ROUND_HALF_UP)
    if calories <= 0 or remaining < 0:
        raise ValueError('Estos datos no permiten un reparto válido. Revisa las medidas o introduce tus objetivos manualmente.')
    return CalculatedPlan(resting_calories=rounded(resting), maintenance_calories=rounded(maintenance),
                          goals=PlanGoals(calories=calories, protein=protein, fat=fat, carbohydrates=carbs))


def goal_on(db: Session, user_id, day: date) -> NutritionGoal | None:
    return db.scalar(select(NutritionGoal).where(NutritionGoal.user_id == user_id, NutritionGoal.effective_from <= day)
                     .order_by(NutritionGoal.effective_from.desc()))


def stored_profile(user: User) -> CalculationProfile | None:
    try:
        return CalculationProfile(**user.nutrition_profile) if user.nutrition_profile else None
    except ValueError:
        return None


def state(db: Session, user: User) -> OnboardingState:
    profile = stored_profile(user)
    automatic = None
    if profile:
        stored = user.nutrition_profile
        goal = goal_on(db, user.id, date.today())
        automatic = AutomaticPlan(active=bool(goal and goal.source in AUTOMATIC_SOURCES), correction_kcal=stored.get('correction_kcal', 0),
                                  correction_reviewed_on=stored.get('correction_reviewed_on'), weekly=stored.get('weekly'))
    return OnboardingState(draft=user.onboarding_draft, profile=profile, automatic=automatic)


def save_draft(db: Session, user: User, draft: OnboardingDraft) -> OnboardingState:
    user.onboarding_draft = draft.model_dump(mode='json')
    db.commit()
    return state(db, user)


def complete(db: Session, user: User, payload: CompleteOnboarding) -> None:
    # Lock one user's configuration so retries/concurrent devices cannot duplicate the initial records.
    user = db.scalar(select(User).where(User.id == user.id).with_for_update().execution_options(populate_existing=True))
    try:
        goal = db.scalar(select(NutritionGoal).where(NutritionGoal.user_id == user.id, NutritionGoal.effective_from == payload.effective_from))
        values = dict(payload.goals.model_dump(), source='plan' if payload.mode == 'calculate' else 'manual')
        if goal is None:
            db.add(NutritionGoal(user_id=user.id, effective_from=payload.effective_from, **values))
        else:
            for key, value in values.items():
                setattr(goal, key, value)
        if payload.mode == 'calculate' and payload.profile:
            profile = payload.profile
            # Un plan nuevo empieza sin corrección; su mantenimiento es el punto de partida del recalculado semanal.
            weekly = ({'effective_from': payload.effective_from.isoformat(), 'maintenance_calories': str(payload.maintenance_calories),
                       'previous_calories': None} if payload.maintenance_calories is not None else None)
            user.nutrition_profile = dict(profile.model_dump(mode='json'), correction_kcal=0, weekly=weekly)
            if not user.onboarding_complete:
                weight = db.scalar(select(WeightEntry).where(WeightEntry.user_id == user.id, WeightEntry.measured_on == payload.effective_from))
                if weight is None:
                    db.add(WeightEntry(user_id=user.id, measured_on=payload.effective_from, weight_kg=profile.weight_kg))
            if profile.target_weight_kg is not None:
                weight_goal = db.scalar(select(WeightGoal).where(WeightGoal.user_id == user.id, WeightGoal.effective_from == payload.effective_from))
                if weight_goal is None:
                    db.add(WeightGoal(user_id=user.id, effective_from=payload.effective_from, target_weight_kg=profile.target_weight_kg))
                else:
                    weight_goal.target_weight_kg = profile.target_weight_kg
        user.onboarding_complete = True
        user.onboarding_draft = None
        db.commit()
    except Exception:
        db.rollback()
        raise


def _automatic_goal(db: Session, user: User, day: date) -> tuple[CalculationProfile, NutritionGoal]:
    profile = stored_profile(user)
    goal = goal_on(db, user.id, day)
    if profile is None or goal is None or goal.source not in AUTOMATIC_SOURCES:
        raise PermissionError('Tus objetivos no salen del plan calculado: no se recalculan.')
    return profile, goal


def _save_weekly_goal(db: Session, user: User, day: date, current: NutritionGoal, maintenance: Decimal, adjustment: Decimal) -> Decimal:
    """Calorías del mantenimiento con el ajuste del objetivo. Proteína, grasa y fibra se quedan como estaban (pueden
    estar editadas a mano en el reparto) y los hidratos absorben el cambio."""
    calories = (maintenance * (1 + adjustment)).quantize(Decimal('1'), rounding=ROUND_HALF_UP)
    remaining = calories - 4 * current.protein - 9 * current.fat
    if calories <= 0 or remaining < 0:
        raise ValueError('Con este gasto, la proteína y la grasa superan las calorías. Revisa tu plan.')
    values = dict(calories=calories, protein=current.protein, fat=current.fat, fiber=current.fiber,
                  carbohydrates=(remaining / 4).quantize(Decimal('.1'), rounding=ROUND_HALF_UP), source='weekly')
    goal = db.scalar(select(NutritionGoal).where(NutritionGoal.user_id == user.id, NutritionGoal.effective_from == day))
    if goal is None:
        db.add(NutritionGoal(user_id=user.id, effective_from=day, **values))
    else:
        for key, value in values.items():
            setattr(goal, key, value)
    return calories


def weekly(db: Session, user: User, payload: WeeklyRequest) -> OnboardingState:
    """Recalculado semanal: el mantenimiento medido por la app, más la corrección aceptada, con el ajuste del plan."""
    user = db.scalar(select(User).where(User.id == user.id).with_for_update().execution_options(populate_existing=True))
    try:
        profile, current = _automatic_goal(db, user, payload.effective_from)
        stored = dict(user.nutrition_profile)
        previous = stored.get('weekly') or {}
        # Repetir el de la misma semana no pierde de dónde venía.
        before = previous.get('previous_calories') if previous.get('effective_from') == payload.effective_from.isoformat() else str(current.calories)
        _save_weekly_goal(db, user, payload.effective_from, current, payload.maintenance_calories + stored.get('correction_kcal', 0), profile.adjustment)
        stored['weekly'] = {'effective_from': payload.effective_from.isoformat(), 'maintenance_calories': str(payload.maintenance_calories),
                            'previous_calories': before}
        user.nutrition_profile = stored
        db.commit()
    except Exception:
        db.rollback()
        raise
    return state(db, user)


def correction(db: Session, user: User, payload: CorrectionRequest) -> OnboardingState:
    """Aceptar (o dejar para otra semana, con 0) la corrección del mantenimiento según el peso real."""
    user = db.scalar(select(User).where(User.id == user.id).with_for_update().execution_options(populate_existing=True))
    try:
        profile, current = _automatic_goal(db, user, payload.effective_from)
        stored = dict(user.nutrition_profile)
        if payload.delta_kcal:
            total = max(-MAX_CORRECTION, min(MAX_CORRECTION, stored.get('correction_kcal', 0) + payload.delta_kcal))
            weekly_state = stored.get('weekly')
            base = Decimal(weekly_state['maintenance_calories']) if weekly_state else calculate(profile).maintenance_calories
            _save_weekly_goal(db, user, payload.effective_from, current, base + total, profile.adjustment)
            stored['correction_kcal'] = total
        stored['correction_reviewed_on'] = payload.effective_from.isoformat()
        user.nutrition_profile = stored
        db.commit()
    except Exception:
        db.rollback()
        raise
    return state(db, user)
