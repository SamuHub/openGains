import json
from decimal import Decimal
from pathlib import Path

import pytest
from sqlalchemy import select

from src.entities.models import FoodCatalogItem, NutritionGoal, WeightEntry
from src.main import app


PROFILE = dict(objective='lose', adjustment=-.15, age=30, equation='male', height_cm=180, weight_kg=80, target_weight_kg=75, activity='sitting', trainings_per_week=4)
GOALS = dict(calories=2400, protein=160, fat=64, carbohydrates=296, fiber=30)


def identify(client, name='ana'):
    client.headers['X-OpenGains-Email'] = f'{name}@example.com'
    response = client.get('users/me')
    assert response.status_code == 200
    return response.json()


def test_no_auth_and_cross_account_access_are_rejected(accounts):
    client, _ = accounts
    assert client.get('foods/search?query=arroz').status_code == 401
    owner = identify(client)['id']
    other = identify(client, 'bea')['id']
    for path in (f'meals?user_id={owner}&day=2026-09-07', f'weight?user_id={owner}',
                 f'goals/current?user_id={owner}&day=2026-09-07', f'foods/custom?user_id={owner}',
                 f'foods/search?user_id={owner}&query=test', f'recipes?user_id={owner}',
                 f'progress/summary?user_id={owner}', f'progress/streak?user_id={owner}'):
        assert client.get(path).status_code == 403, path
    assert client.put('goals', json=dict(user_id=owner, effective_from='2026-09-07', **GOALS)).status_code == 403
    assert client.get(f'weight?user_id={other}').json() == []
    assert client.patch('users/me', json={'display_name': 'Changed'}, headers={'X-Food-User': owner}).status_code == 401
    assert client.get('users/me').json()['display_name'] == 'bea'


def test_barcode_endpoint_validates_and_returns_explicit_resolution_states(accounts):
    client, factory = accounts
    owner = identify(client)['id']
    assert client.get(f'foods/barcodes/12345?user_id={owner}').status_code == 422
    assert client.get(f'foods/barcodes/8412345678905?user_id={owner}').json()['status'] == 'not_found'
    with factory() as db:
        db.add(FoodCatalogItem(
            source='test', source_id='barcode', barcode='8412345678905', display_name='Yogur', normalized_name='yogur',
            calories_per_100g=100, protein_per_100g=10, carbohydrates_per_100g=10, fat_per_100g=2, is_active=True,
        ))
        db.commit()
    response = client.get(f'foods/barcodes/8412345678905?user_id={owner}')
    assert response.status_code == 200
    assert response.json()['status'] == 'resolved'


def test_saved_meal_api_supports_library_and_explicit_reuse(accounts):
    client, factory = accounts
    user_id = identify(client)['id']
    with factory() as db:
        item = FoodCatalogItem(
            source='test', source_id='saved-oats', display_name='Avena', normalized_name='avena',
            calories_per_100g=100, protein_per_100g=10, carbohydrates_per_100g=12, fat_per_100g=2, is_active=True,
        )
        db.add(item)
        db.commit()
        item_id = str(item.id)
    meal = client.post('meals', json={
        'user_id': user_id, 'meal_type': 'breakfast', 'logged_at': '2026-09-08T08:30:00+02:00',
        'items': [{'food_catalog_item_id': item_id, 'quantity': 50, 'unit': 'g', 'grams': 50}],
    })
    assert meal.status_code == 201, meal.text
    saved = client.post('recipes/from-meal', json={
        'user_id': user_id, 'meal_id': meal.json()['id'], 'name': 'Desayuno lunes',
        'preferred_time': '08:30', 'replace_existing': False,
    })
    assert saved.status_code == 201, saved.text
    assert saved.json()['calories'] == '50.000000'
    library = client.get(f'recipes?user_id={user_id}&view=favorites').json()['meals']
    assert library[0]['name'] == 'Desayuno lunes'
    used = client.post(f"recipes/{saved.json()['id']}/use?user_id={user_id}")
    assert used.status_code == 200
    assert used.json()['use_count'] == 1


def test_perfil_de_access(accounts):
    client, _ = accounts
    ana = identify(client)
    assert set(ana) == {'id', 'display_name', 'email', 'created_at', 'onboarding_complete'}
    assert ana['email'] == 'ana@example.com'
    bea = identify(client, 'bea')
    client.headers.pop('X-Food-Client')
    assert client.patch('users/me', json={'display_name': 'ana'}).status_code == 403
    client.headers['X-Food-Client'] = '1'
    assert client.patch('users/me', json={'display_name': '   '}).status_code == 422
    response = client.patch('users/me', json={'display_name': ' ana '})
    assert response.status_code == 200
    assert response.json() == {**bea, 'display_name': 'ana'}
    assert client.get('users/me').json() == response.json()


def test_ruta_de_acceso_retirada(accounts):
    client, _ = accounts
    assert client.post('users/login').status_code == 404


@pytest.mark.parametrize('ruta', json.loads(Path(__file__).with_name('rutas_retiradas.json').read_text()))
def test_rutas_de_registro_retiradas(accounts, ruta):
    client, _ = accounts
    assert client.post(ruta).status_code == 404


def test_onboarding_resume_calculation_atomic_save_and_history(accounts):
    client, factory = accounts
    owner = identify(client)['id']
    draft = dict(mode='calculate', step='activity', **PROFILE)
    assert client.put('onboarding/draft', json=draft).status_code == 200
    assert client.get('onboarding').json()['draft']['step'] == 'activity'
    plan = client.post('onboarding/calculate', json=PROFILE)
    assert plan.status_code == 200, plan.text
    data = plan.json()
    assert Decimal(data['resting_calories']) == Decimal('1780')
    # Sentado (1780 × 1,2) y 4 entrenos de una hora de fuerza a la semana (4 × 4 × 80 / 7)
    assert Decimal(data['maintenance_calories']) == Decimal('2318.857')
    assert Decimal(data['goals']['calories']) == Decimal('1971')
    assert Decimal(data['goals']['carbohydrates']) == Decimal('188.8')
    # Con el gasto medido por la app, ese manda
    medido = client.post('onboarding/calculate', json=dict(PROFILE, measured_maintenance=2600)).json()
    assert Decimal(medido['maintenance_calories']) == Decimal('2600') and Decimal(medido['goals']['calories']) == Decimal('2210')
    payload = dict(mode='calculate', profile=PROFILE, goals=data['goals'], effective_from='2026-09-07')
    assert client.post('onboarding/complete', json=payload).json()['onboarding_complete'] is True
    assert client.post('onboarding/complete', json=payload).status_code == 200
    assert client.get('onboarding').json()['draft'] is None
    assert len(client.get(f'weight?user_id={owner}').json()) == 1
    assert client.get(f'weight/goal?user_id={owner}&day=2026-09-07').json()['target_weight_kg'] == '75.000'
    payload.update(effective_from='2026-09-08', goals=GOALS)
    assert client.post('onboarding/complete', json=payload).status_code == 200
    assert Decimal(client.get(f'goals/current?user_id={owner}&day=2026-09-07').json()['calories']) == Decimal('1971.000')
    with factory() as db:
        assert len(db.scalars(select(NutritionGoal)).all()) == 2
        assert len(db.scalars(select(WeightEntry)).all()) == 1


def test_manual_plan_and_invalid_calculations(accounts):
    client, _ = accounts
    owner = identify(client)['id']
    payload = dict(mode='manual', goals=dict(GOALS, calories=1800), effective_from='2026-09-07')
    assert client.post('onboarding/complete', json=payload).status_code == 200
    assert client.get(f'weight?user_id={owner}').json() == []
    for changes in ({'age': 17}, {'weight_kg': 0}, {'height_cm': -10}, {'adjustment': .15}, {'activity': 'unknown'}, {'activity': 'moderate'},
                    {'trainings_per_week': 15}, {'measured_maintenance': 300}):
        assert client.post('onboarding/calculate', json=dict(PROFILE, **changes)).status_code == 422
    assert client.post('onboarding/calculate', json=dict(PROFILE, height_cm=1, age=120)).status_code == 422
    payload.update(mode='calculate', profile=PROFILE, goals=dict(GOALS, calories=100))
    assert client.post('onboarding/complete', json=payload).status_code == 422
    payload.update(mode='manual', goals=dict(GOALS, carbohydrates=-1))
    assert client.post('onboarding/complete', json=payload).status_code == 422


def test_every_personal_route_requires_identity():
    from fastapi.routing import APIRoute
    from src.users.dependencies import current_user
    for route in app.routes:
        if not isinstance(route, APIRoute) or route.path in {'/health', '/ready'}:
            continue
        def contains_current(dependencies):
            return any(dependency.call is current_user or contains_current(dependency.dependencies) for dependency in dependencies)
        assert contains_current(route.dependant.dependencies), route.path


def test_events_require_identity_and_emit_only_for_owner(accounts):
    client, _ = accounts
    other = identify(client, 'bea')['id']
    owner = identify(client)['id']
    with client.websocket_connect('/api/nutricion/events', headers={'origin': 'http://testserver'}) as socket:
        response = client.put('weight', headers={'X-OpenGains-Email': 'bea@example.com'},
                              json=dict(user_id=other, measured_on='2026-09-07', weight_kg=72))
        assert response.status_code == 200
        assert client.put('goals', json=dict(user_id=owner, effective_from='2026-09-07', **GOALS)).status_code == 200
        assert socket.receive_json() == {'type': 'invalidate', 'scope': 'goals'}


def test_unfinished_draft_can_keep_invalid_input_without_applying_it(accounts):
    client, _ = accounts
    identify(client)
    draft = dict(mode='manual', step='summary', goals=dict(GOALS, calories='', carbohydrates=-12))
    assert client.put('onboarding/draft', json=draft).status_code == 200
    assert client.get('onboarding').json()['draft']['goals']['calories'] == ''
    assert client.get('users/me').json()['onboarding_complete'] is False
    assert client.post('onboarding/complete', json=dict(mode='manual', goals=draft['goals'], effective_from='2026-09-07')).status_code == 422


@pytest.mark.parametrize('equation,expected_resting', [('male', '1780'), ('female', '1614')])
@pytest.mark.parametrize('activity,factor', [('sitting', '1.2'), ('standing', '1.35'), ('physical', '1.5')])
@pytest.mark.parametrize('trainings', [0, 3])
@pytest.mark.parametrize('objective,adjustment,protein', [('lose', '-.1', '160'), ('lose', '-.15', '160'), ('lose', '-.2', '160'), ('maintain', '0', '128'), ('gain', '.05', '144'), ('gain', '.1', '144')])
def test_calculation_variants_and_macro_energy(equation, expected_resting, activity, factor, trainings, objective, adjustment, protein):
    from decimal import ROUND_HALF_UP
    from src.onboarding.models import CalculationProfile
    from src.onboarding.service import calculate, rounded
    result = calculate(CalculationProfile(**dict(PROFILE, equation=equation, activity=activity, trainings_per_week=trainings,
                                                 objective=objective, adjustment=adjustment)))
    maintenance = Decimal(expected_resting) * Decimal(factor) + trainings * 4 * Decimal(80) / 7
    assert result.resting_calories == Decimal(expected_resting)
    assert result.maintenance_calories == rounded(maintenance)
    assert result.goals.calories == (maintenance * (1 + Decimal(adjustment))).quantize(Decimal('1'), rounding=ROUND_HALF_UP)
    assert result.goals.protein == Decimal(protein)
    assert result.goals.fat == Decimal('64')
    assert abs(result.goals.calories - (4 * result.goals.protein + 9 * result.goals.fat + 4 * result.goals.carbohydrates)) <= Decimal('.2')


def plan_automatico(client, effective_from='2026-09-07', maintenance=2318.857):
    owner = identify(client)['id']
    goals = client.post('onboarding/calculate', json=PROFILE).json()['goals']
    payload = dict(mode='calculate', profile=PROFILE, goals=dict(goals, protein=150), effective_from=effective_from, maintenance_calories=maintenance)
    assert client.post('onboarding/complete', json=payload).status_code == 200
    return owner


def test_el_plan_calculado_se_recalcula_cada_semana_con_el_gasto_medido(accounts):
    client, factory = accounts
    owner = plan_automatico(client)
    estado = client.get('onboarding').json()
    assert estado['automatic'] == {'active': True, 'correction_kcal': 0, 'correction_reviewed_on': None,
                                   'weekly': {'effective_from': '2026-09-07', 'maintenance_calories': '2318.857', 'previous_calories': None}}
    r = client.post('onboarding/weekly', json=dict(effective_from='2026-09-14', maintenance_calories=2500))
    assert r.status_code == 200, r.text
    assert r.json()['automatic']['weekly'] == {'effective_from': '2026-09-14', 'maintenance_calories': '2500', 'previous_calories': '1971.000'}
    goal = client.get(f'goals/current?user_id={owner}&day=2026-09-14').json()
    # 2500 × 0,85; la proteína editada en el reparto (150) y la grasa se quedan, los hidratos absorben el cambio
    assert Decimal(goal['calories']) == Decimal('2125') and Decimal(goal['protein']) == Decimal('150') and Decimal(goal['fat']) == Decimal('64')
    assert Decimal(goal['carbohydrates']) == Decimal('237.3')
    # Repetirlo la misma semana no pierde de dónde venía
    again = client.post('onboarding/weekly', json=dict(effective_from='2026-09-14', maintenance_calories=2520)).json()
    assert again['automatic']['weekly']['previous_calories'] == '1971.000'
    assert Decimal(client.get(f'goals/current?user_id={owner}&day=2026-09-07').json()['calories']) == Decimal('1971')
    with factory() as db:
        assert [g.source for g in db.scalars(select(NutritionGoal).order_by(NutritionGoal.effective_from))] == ['plan', 'weekly']


def test_la_correccion_por_peso_se_acepta_o_se_deja(accounts):
    client, _ = accounts
    owner = plan_automatico(client)
    client.post('onboarding/weekly', json=dict(effective_from='2026-10-05', maintenance_calories=2500))
    r = client.post('onboarding/correction', json=dict(effective_from='2026-10-05', delta_kcal=-150))
    assert r.status_code == 200, r.text
    assert r.json()['automatic']['correction_kcal'] == -150 and r.json()['automatic']['correction_reviewed_on'] == '2026-10-05'
    assert Decimal(client.get(f'goals/current?user_id={owner}&day=2026-10-05').json()['calories']) == Decimal('1998')  # 2350 × 0,85
    # La semana siguiente, el recalculado lleva la corrección
    client.post('onboarding/weekly', json=dict(effective_from='2026-10-12', maintenance_calories=2400))
    assert Decimal(client.get(f'goals/current?user_id={owner}&day=2026-10-12').json()['calories']) == Decimal('1913')  # 2250 × 0,85
    # «Ahora no» solo marca la semana como revisada
    dejada = client.post('onboarding/correction', json=dict(effective_from='2026-10-19', delta_kcal=0)).json()
    assert dejada['automatic']['correction_kcal'] == -150 and dejada['automatic']['correction_reviewed_on'] == '2026-10-19'
    assert client.post('onboarding/correction', json=dict(effective_from='2026-10-19', delta_kcal=250)).status_code == 422


def test_los_objetivos_a_mano_no_se_recalculan(accounts):
    client, _ = accounts
    owner = plan_automatico(client)
    assert client.post('onboarding/weekly', json=dict(effective_from='2026-09-14', maintenance_calories=600)).status_code == 422
    assert client.put('goals', json=dict(user_id=owner, effective_from='2026-09-20', **GOALS)).status_code == 200
    assert client.get('onboarding').json()['automatic']['active'] is False
    assert client.post('onboarding/weekly', json=dict(effective_from='2026-09-21', maintenance_calories=2500)).status_code == 409
    assert client.post('onboarding/correction', json=dict(effective_from='2026-09-21', delta_kcal=-100)).status_code == 409
    # Un plan nuevo calculado vuelve a activarlo, sin corrección
    plan_automatico(client, effective_from='2026-09-28')
    assert client.get('onboarding').json()['automatic']['active'] is True


def test_sin_plan_calculado_no_hay_recalculado(accounts):
    client, _ = accounts
    identify(client)
    assert client.post('onboarding/complete', json=dict(mode='manual', goals=GOALS, effective_from='2026-09-07')).status_code == 200
    assert client.get('onboarding').json()['automatic'] is None
    assert client.post('onboarding/weekly', json=dict(effective_from='2026-09-14', maintenance_calories=2500)).status_code == 409
