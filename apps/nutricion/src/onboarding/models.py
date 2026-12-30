from datetime import date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

Objective = Literal['lose', 'maintain', 'gain']
# El día a día sin entrenar: los entrenos y los deportes se suman aparte, con lo registrado.
Activity = Literal['sitting', 'standing', 'physical']


class CalculationProfile(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    objective: Objective
    adjustment: Decimal
    age: int = Field(ge=18, le=120)
    equation: Literal['male', 'female']
    height_cm: Decimal = Field(gt=0, le=300)
    weight_kg: Decimal = Field(gt=0, le=600)
    target_weight_kg: Decimal | None = Field(default=None, gt=0, le=600)
    activity: Activity
    # Solo para estimar el mantenimiento mientras no hay dos semanas de registros.
    trainings_per_week: int = Field(default=0, ge=0, le=14)

    @model_validator(mode='after')
    def valid_intensity(self):
        choices = {'lose': {Decimal('-.1'), Decimal('-.15'), Decimal('-.2')},
                   'maintain': {Decimal('0')}, 'gain': {Decimal('.05'), Decimal('.1')}}
        if self.adjustment not in choices[self.objective]:
            raise ValueError('Selecciona una intensidad válida para tu objetivo.')
        return self


class CalculationRequest(CalculationProfile):
    # Gasto medio medido por la app con los registros de las últimas semanas; sin él, se estima.
    measured_maintenance: Decimal | None = Field(default=None, gt=500, lt=10000)


class PlanGoals(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    calories: Decimal = Field(gt=0, le=100000)
    protein: Decimal = Field(ge=0, le=10000)
    fat: Decimal = Field(ge=0, le=10000)
    carbohydrates: Decimal = Field(ge=0, le=10000)
    fiber: Decimal | None = Field(default=Decimal('30'), ge=0, le=10000)


class CalculatedPlan(BaseModel):
    resting_calories: Decimal
    maintenance_calories: Decimal
    goals: PlanGoals


class DraftGoals(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra='forbid')
    calories: Decimal | Literal[''] | None = None
    protein: Decimal | Literal[''] | None = None
    carbohydrates: Decimal | Literal[''] | None = None
    fat: Decimal | Literal[''] | None = None
    fiber: Decimal | Literal[''] | None = None


class OnboardingDraft(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra='forbid')
    mode: Literal['calculate', 'manual'] | None = None
    step: Literal['mode', 'objective', 'adjustment', 'age', 'equation', 'height', 'weight', 'activity', 'training', 'summary'] = 'mode'
    objective: Objective | None = None
    adjustment: Decimal | None = None
    age: int | None = None
    equation: Literal['male', 'female'] | None = None
    height_cm: Decimal | None = None
    weight_kg: Decimal | None = None
    target_weight_kg: Decimal | None = None
    activity: Activity | None = None
    trainings_per_week: int | None = Field(default=None, ge=0, le=14)
    goals: DraftGoals | None = None


class WeeklyState(BaseModel):
    effective_from: date
    maintenance_calories: Decimal
    previous_calories: Decimal | None = None


class AutomaticPlan(BaseModel):
    # El objetivo vigente sale del plan o de su recalculado: se recalcula cada semana.
    active: bool
    correction_kcal: int = 0
    correction_reviewed_on: date | None = None
    weekly: WeeklyState | None = None


class OnboardingState(BaseModel):
    draft: OnboardingDraft | None
    profile: CalculationProfile | None
    automatic: AutomaticPlan | None = None


class CompleteOnboarding(BaseModel):
    mode: Literal['calculate', 'manual']
    profile: CalculationProfile | None = None
    goals: PlanGoals
    effective_from: date
    # El mantenimiento con el que se calculó el plan: es el punto de partida del recalculado semanal.
    maintenance_calories: Decimal | None = Field(default=None, gt=0, lt=20000)

    @model_validator(mode='after')
    def valid_calculated_plan(self):
        if self.mode == 'calculate':
            if self.profile is None:
                raise ValueError('Completa los datos del cálculo.')
            if self.goals.calories < 4 * self.goals.protein + 9 * self.goals.fat:
                raise ValueError('Proteínas y grasas superan tus calorías. Revisa el reparto antes de guardar.')
        return self


class WeeklyRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    effective_from: date
    maintenance_calories: Decimal = Field(gt=500, lt=10000)


class CorrectionRequest(BaseModel):
    # Lo que se suma al mantenimiento tras comparar el peso real con lo comido; 0 es «ahora no».
    effective_from: date
    delta_kcal: int = Field(ge=-200, le=200)
