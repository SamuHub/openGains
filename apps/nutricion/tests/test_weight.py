from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.database.core import Base
from src.entities.models import User, WeightEntry
from src.weight.models import WeightGoalRequest, WeightRequest
from src.weight.service import current_weight_goal, list_weights, save_weight, save_weight_goal


def test_weight_goal_is_versioned_and_current_goal_is_returned() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        user = User(display_name="Test", email="test@example.com")
        db.add(user)
        db.commit()
        first = save_weight_goal(db, WeightGoalRequest(user_id=user.id, effective_from=date(2026, 9, 1), target_weight_kg=Decimal("75")))
        save_weight_goal(db, WeightGoalRequest(user_id=user.id, effective_from=date(2026, 9, 15), target_weight_kg=Decimal("72")))
        current = current_weight_goal(db, user.id, date(2026, 9, 20))

    assert first.target_weight_kg == Decimal("75")
    assert current and current.target_weight_kg == Decimal("72")


def _db_con_usuario():
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    db = Session(engine)
    user = User(display_name="Test", email="test@example.com")
    db.add(user)
    db.commit()
    return db, user


def test_la_composicion_de_la_bascula_se_guarda_y_se_lee() -> None:
    db, user = _db_con_usuario()
    with db:
        guardada = save_weight(db, WeightRequest(
            user_id=user.id, measured_on=date(2026, 12, 21), weight_kg=Decimal("78.4"), body_fat_pct=Decimal("18.6"),
            body_water_pct=Decimal("57.1"), muscle_pct=Decimal("41.2"), bone_kg=Decimal("3.4"), bmr_kcal=1780, amr_kcal=2650,
        ))
        save_weight(db, WeightRequest(user_id=user.id, measured_on=date(2026, 12, 14), weight_kg=Decimal("79")))
        lista = list_weights(db, user.id)

    assert guardada.body_fat_pct == Decimal("18.6") and guardada.bmr_kcal == 1780
    assert [m.measured_on for m in lista] == [date(2026, 12, 14), date(2026, 12, 21)]
    assert lista[0].body_fat_pct is None and lista[0].amr_kcal is None
    assert lista[1].body_water_pct == Decimal("57.1") and lista[1].bone_kg == Decimal("3.4") and lista[1].amr_kcal == 2650


def test_guardar_solo_el_peso_conserva_la_composicion_y_un_null_la_borra() -> None:
    db, user = _db_con_usuario()
    dia = date(2026, 12, 21)
    with db:
        save_weight(db, WeightRequest(user_id=user.id, measured_on=dia, weight_kg=Decimal("78.4"), body_fat_pct=Decimal("18.6"), muscle_pct=Decimal("41.2")))
        solo_peso = save_weight(db, WeightRequest(user_id=user.id, measured_on=dia, weight_kg=Decimal("78.2")))
        sin_grasa = save_weight(db, WeightRequest(user_id=user.id, measured_on=dia, weight_kg=Decimal("78.2"), body_fat_pct=None))
        medidas = list_weights(db, user.id)

    assert solo_peso.weight_kg == Decimal("78.2") and solo_peso.body_fat_pct == Decimal("18.6") and solo_peso.muscle_pct == Decimal("41.2")
    assert sin_grasa.body_fat_pct is None and sin_grasa.muscle_pct == Decimal("41.2")
    assert len(medidas) == 1


def test_en_una_medida_de_salud_solo_se_completa_lo_que_salud_no_trae() -> None:
    db, user = _db_con_usuario()
    dia = date(2026, 12, 26)
    with db:
        db.add(WeightEntry(user_id=user.id, measured_on=dia, weight_kg=Decimal("84.1"), body_fat_pct=Decimal("21.3"), source="health"))
        db.commit()
        completada = save_weight(db, WeightRequest(
            user_id=user.id, measured_on=dia, weight_kg=Decimal("90"), body_fat_pct=None, muscle_pct=Decimal("39.8"), amr_kcal=2700,
        ))
        a_mano = save_weight(db, WeightRequest(user_id=user.id, measured_on=date(2026, 12, 20), weight_kg=Decimal("85")))

    assert completada.weight_kg == Decimal("84.1") and completada.body_fat_pct == Decimal("21.3")
    assert completada.muscle_pct == Decimal("39.8") and completada.amr_kcal == 2700
    assert completada.source == "health" and a_mano.source is None


@pytest.mark.parametrize("campo,valor", [
    ("body_fat_pct", 0), ("body_fat_pct", 100), ("body_water_pct", -1), ("muscle_pct", 120),
    ("bone_kg", 0), ("bone_kg", 30), ("bmr_kcal", 0), ("amr_kcal", 20000), ("body_fat_pct", "18.655"),
])
def test_la_composicion_fuera_de_rango_se_rechaza(campo: str, valor: object) -> None:
    with pytest.raises(ValidationError):
        WeightRequest(user_id=uuid4(), measured_on=date(2026, 12, 21), weight_kg=Decimal("78"), **{campo: valor})


def test_la_base_de_datos_rechaza_porcentajes_imposibles() -> None:
    db, user = _db_con_usuario()
    with db:
        db.add(WeightEntry(user_id=user.id, measured_on=date(2026, 12, 21), weight_kg=Decimal("78"), body_fat_pct=Decimal("100")))
        with pytest.raises(IntegrityError):
            db.commit()
