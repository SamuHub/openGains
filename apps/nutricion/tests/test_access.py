import hashlib
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from pydantic import ValidationError
from sqlalchemy import select, text
from starlette.websockets import WebSocketDisconnect

from src.auth.access import jwks_client
from src.entities.models import User
from src.settings import Settings

DOMAIN = "equipo.cloudflareaccess.com"
ISSUER = f"https://{DOMAIN}"
AUDIENCE = "nutricion"
EVENTS = "/api/nutricion/events"
ORIGIN = {"Origin": "http://testserver"}


@pytest.fixture(scope="module")
def signing_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
def signed_jwt(monkeypatch, signing_key):
    monkeypatch.setenv("CF_ACCESS_TEAM_DOMAIN", ISSUER + "/")
    monkeypatch.setenv("CF_ACCESS_AUD", AUDIENCE)
    public_key = jwt.algorithms.RSAAlgorithm.to_jwk(signing_key.public_key(), as_dict=True)
    public_key.update(kid="prueba", alg="RS256")

    def fetch_keys(client):
        assert client.uri == ISSUER + "/cdn-cgi/access/certs"
        return {"keys": [public_key]}

    jwks_client.cache_clear()
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", fetch_keys)

    def issue(*, key=signing_key, algorithm="RS256", **claims):
        payload = {"iss": ISSUER, "aud": [AUDIENCE], "exp": int(time.time()) + 60,
                   "email": " Ana@Example.COM ", **claims}
        if payload["exp"] is None:
            del payload["exp"]
        return jwt.encode(payload, key, algorithm=algorithm, headers={"kid": "prueba"})

    yield issue
    jwks_client.cache_clear()


def test_valid_access_creates_and_reuses_account(accounts, signed_jwt, monkeypatch):
    client, factory = accounts
    monkeypatch.setenv("ENVIRONMENT", "production")
    headers = {"Cf-Access-Jwt-Assertion": signed_jwt(), "X-OpenGains-Email": "otra@example.com"}
    first = client.get("users/me", headers=headers)
    assert first.status_code == 200
    user = first.json()
    assert user["email"] == "ana@example.com" and user["display_name"] == "ana"
    assert user["onboarding_complete"] is False
    second = client.get("users/me", headers=headers)
    assert second.status_code == 200 and second.json()["id"] == user["id"]
    with factory() as db:
        stored = db.scalars(select(User)).one()
        assert stored.email == user["email"]


@pytest.mark.parametrize("claims", [
    {"exp": 1}, {"exp": None}, {"exp": []}, {"aud": "otra"}, {"iss": "https://otro.example"},
    {"email": "  "}, {"email": None}, {"algorithm": "RS512"},
])
def test_invalid_claims_or_algorithm_reject_development_identity(accounts, signed_jwt, claims):
    client, _ = accounts
    response = client.get("users/me", headers={
        "Cf-Access-Jwt-Assertion": signed_jwt(**claims), "X-OpenGains-Email": "bea@example.com",
    })
    assert response.status_code == 401


def test_invalid_signature_rejects_development_identity(accounts, signed_jwt):
    client, _ = accounts
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    response = client.get("users/me", headers={
        "Cf-Access-Jwt-Assertion": signed_jwt(key=other_key), "X-OpenGains-Email": "bea@example.com",
    })
    assert response.status_code == 401


@pytest.mark.parametrize("token", ["", "sin-verificar"])
def test_token_sin_dominio_rechaza_identidad_de_desarrollo(accounts, monkeypatch, token):
    client, _ = accounts
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("CF_ACCESS_TEAM_DOMAIN", "")
    monkeypatch.setenv("CF_ACCESS_AUD", "")
    response = client.get("users/me", headers={
        "Cf-Access-Jwt-Assertion": token, "X-OpenGains-Email": "bea@example.com",
    })
    assert response.status_code == 401


def test_production_ignores_both_development_identities(accounts, signed_jwt, monkeypatch):
    client, _ = accounts
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("AUTH_DEV_EMAIL", "ana@example.com")
    assert client.get("users/me").status_code == 401
    assert client.get("users/me", headers={"X-OpenGains-Email": "bea@example.com"}).status_code == 401


@pytest.mark.parametrize("domain,audience", [("", AUDIENCE), (DOMAIN, "")])
def test_access_a_medias_no_arranca(monkeypatch, domain, audience):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("CF_ACCESS_TEAM_DOMAIN", domain)
    monkeypatch.setenv("CF_ACCESS_AUD", audience)
    with pytest.raises(ValidationError, match="CF_ACCESS_TEAM_DOMAIN y CF_ACCESS_AUD"):
        Settings(_env_file=None)


def test_development_header_precedes_default_email(accounts, monkeypatch):
    client, _ = accounts
    monkeypatch.setenv("AUTH_DEV_EMAIL", " ANA@Example.com ")
    assert client.get("users/me").json()["email"] == "ana@example.com"
    assert client.get("users/me", headers={"X-OpenGains-Email": "Bea@example.com"}).json()["email"] == "bea@example.com"
    assert client.get("users/me", headers={"X-OpenGains-Email": ""}).status_code == 401


def test_weight_is_isolated_by_email(accounts):
    client, _ = accounts
    client.headers["X-OpenGains-Email"] = "ana@example.com"
    ana = client.get("users/me").json()["id"]
    weight = {"user_id": ana, "measured_on": "2026-09-07", "weight_kg": 72}
    assert client.put("weight", json=weight).status_code == 200
    assert len(client.get("weight", params={"user_id": ana}).json()) == 1
    client.headers["X-OpenGains-Email"] = "bea@example.com"
    bea = client.get("users/me").json()["id"]
    assert client.get("weight", params={"user_id": bea}).json() == []
    assert client.get("weight", params={"user_id": ana}).status_code == 403


def test_websocket_closes_when_access_expires(accounts, signed_jwt):
    client, _ = accounts
    headers = {**ORIGIN, "Cf-Access-Jwt-Assertion": signed_jwt(exp=int(time.time()) + 2)}
    with client.websocket_connect(EVENTS, headers=headers) as socket:
        with pytest.raises(WebSocketDisconnect) as error:
            socket.receive_json()
    assert error.value.code == 1008


def test_websocket_checks_origin_with_development_default(accounts, monkeypatch):
    client, _ = accounts
    monkeypatch.setenv("AUTH_DEV_EMAIL", "ana@example.com")
    with pytest.raises(WebSocketDisconnect) as error, client.websocket_connect(EVENTS, headers={"Origin": "https://otro.example"}):
        pass
    assert error.value.code == 1008
    with client.websocket_connect(EVENTS, headers=ORIGIN) as socket:
        user_id = client.get("users/me").json()["id"]
        response = client.put("weight", json={"user_id": user_id, "measured_on": "2026-09-07", "weight_kg": 72})
        assert response.status_code == 200
        assert socket.receive_json() == {"type": "invalidate", "scope": "weight"}


@pytest.fixture
def own_session(accounts, monkeypatch):
    """Una sesión abierta en la API, con cuentas propias y en producción."""
    client, factory = accounts
    monkeypatch.setenv("ENVIRONMENT", "production")
    with factory() as db:
        db.execute(text("CREATE TABLE sesiones_acceso (hash text PRIMARY KEY, email text NOT NULL, caduca bigint NOT NULL)"))
        for token, seconds in (("abierta", 60), ("caducada", -60)):
            db.execute(text("INSERT INTO sesiones_acceso VALUES (:hash, 'ana@example.com', :caduca)"),
                       {"hash": hashlib.sha256(token.encode()).hexdigest(), "caduca": int((time.time() + seconds) * 1000)})
        db.commit()
    return client


def test_la_sesion_de_la_api_vale_aqui(own_session):
    response = own_session.get("users/me", headers={"Cookie": "sesion=abierta", "X-OpenGains-Email": "bea@example.com"})
    assert response.status_code == 200 and response.json()["email"] == "ana@example.com"


@pytest.mark.parametrize("cookie", ["sesion=caducada", "sesion=inventada", "sesion=", "otra=abierta"])
def test_sin_una_sesion_abierta_no_se_entra(own_session, cookie):
    assert own_session.get("users/me", headers={"Cookie": cookie}).status_code == 401
    with pytest.raises(WebSocketDisconnect), own_session.websocket_connect(EVENTS, headers={**ORIGIN, "Cookie": cookie}):
        pass


def test_la_sesion_abre_los_avisos_en_directo(own_session):
    with own_session.websocket_connect(EVENTS, headers={**ORIGIN, "Cookie": "sesion=abierta"}):
        pass


def test_con_access_la_sesion_propia_no_vale(own_session, signed_jwt):
    assert own_session.get("users/me", headers={"Cookie": "sesion=abierta"}).status_code == 401
