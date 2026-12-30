from pathlib import Path

import pytest
from pydantic import ValidationError

from src.settings import Settings


def test_settings_loads_the_nutrition_service_env_file() -> None:
    assert Settings.model_config["env_file"] == Path(__file__).resolve().parents[1] / ".env"


def test_sin_entorno_es_produccion_con_cuentas_propias(monkeypatch):
    for variable in ("ENVIRONMENT", "CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD"):
        monkeypatch.delenv(variable)
    settings = Settings(_env_file=None)
    assert settings.is_production and not settings.uses_access


def test_rechaza_entorno_desconocido(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "prod")
    with pytest.raises(ValidationError, match="ENVIRONMENT debe ser production, development o test"):
        Settings(_env_file=None)
