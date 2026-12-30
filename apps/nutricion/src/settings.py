from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Self

from pydantic import BeforeValidator, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def parse_csv(value: str | list[str]) -> list[str]:
    if isinstance(value, list):
        return value
    return [item.strip() for item in value.split(",") if item.strip()]


CorsOrigins = Annotated[list[str], BeforeValidator(parse_csv)]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        extra="ignore",
        enable_decoding=False,
    )

    app_title: str = "OpenGains: comida"
    environment: str = "production"
    cf_access_team_domain: str = ""
    cf_access_aud: str = ""
    auth_dev_email: str = ""
    database_url: str
    auto_create_tables: bool = False
    backend_cors_origins: CorsOrigins = Field(default_factory=list)
    progress_calorie_goal_tolerance: float = Field(default=0.10, ge=0, le=1)

    @field_validator("environment")
    @classmethod
    def validate_environment(cls, value: str) -> str:
        if value not in {"production", "development", "test"}:
            raise ValueError("ENVIRONMENT debe ser production, development o test.")
        return value

    @field_validator("cf_access_team_domain")
    @classmethod
    def normalize_team_domain(cls, value: str) -> str:
        return value.strip().removeprefix("https://").removeprefix("http://").rstrip("/")

    @model_validator(mode="after")
    def require_complete_access(self) -> Self:
        if bool(self.cf_access_team_domain) != bool(self.cf_access_aud.strip()):
            raise ValueError("Para entrar con Cloudflare Access hacen falta CF_ACCESS_TEAM_DOMAIN y CF_ACCESS_AUD.")
        return self

    @property
    def uses_access(self) -> bool:
        return bool(self.cf_access_team_domain)

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
