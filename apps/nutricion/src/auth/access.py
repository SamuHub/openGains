import hashlib
import time
from dataclasses import dataclass
from functools import lru_cache

import jwt
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.requests import HTTPConnection

from src.settings import get_settings


@dataclass(frozen=True)
class AccessIdentity:
    email: str
    expires_at: int | None


@lru_cache(maxsize=1)
def jwks_client(domain: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"https://{domain}/cdn-cgi/access/certs")


def session_identity(connection: HTTPConnection, db: Session) -> AccessIdentity | None:
    """La sesión abierta en la API (apps/api/src/acceso.ts), que está en la misma base."""
    token = connection.cookies.get("sesion")
    if not token:
        return None
    row = db.execute(
        text("SELECT email, caduca FROM sesiones_acceso WHERE hash = :hash AND caduca > :ahora"),
        {"hash": hashlib.sha256(token.encode()).hexdigest(), "ahora": int(time.time() * 1000)},
    ).one_or_none()
    return AccessIdentity(row.email, row.caduca // 1000) if row else None


def access_identity(connection: HTTPConnection, db: Session) -> AccessIdentity:
    """Las mismas dos maneras de saber quién llama que en apps/api/src/auth.ts."""
    settings = get_settings()
    token = connection.headers.get("Cf-Access-Jwt-Assertion")
    email = ""
    expires_at = None
    if token is not None:
        domain = settings.cf_access_team_domain
        if not domain or not settings.cf_access_aud.strip():
            raise HTTPException(401, "Vuelve a iniciar sesión.")
        try:
            key = jwks_client(domain).get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token, key, algorithms=["RS256"], audience=settings.cf_access_aud,
                issuer=f"https://{domain}", options={"require": ["exp"]},
            )
            expires_at = int(claims["exp"])
            email = claims.get("email")
        except (jwt.PyJWTError, ValueError, TypeError, OverflowError) as exc:
            raise HTTPException(401, "Vuelve a iniciar sesión.") from exc
    elif settings.environment in {"development", "test"}:
        email = connection.headers.get("X-OpenGains-Email", settings.auth_dev_email)

    if token is None and not email and not settings.uses_access:
        if identity := session_identity(connection, db):
            return identity

    if not isinstance(email, str) or not email.strip():
        raise HTTPException(401, "Vuelve a iniciar sesión.")
    return AccessIdentity(email.strip().lower(), expires_at)
