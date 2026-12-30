from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.auth.access import access_identity
from src.database.core import DbSession
from src.entities.models import User


def require_client_header(request: Request) -> None:
    # Non-simple header + explicit CORS allowlist prevent cross-origin form/CSRF writes.
    if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("X-Food-Client") != "1":
        raise HTTPException(403, "Solicitud no permitida.")


def user_for_email(db: Session, email: str) -> User:
    query = select(User).where(User.email == email)
    user = db.scalar(query)
    if user is None:
        user = User(display_name=email.partition("@")[0], email=email)
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            # Otra petición puede haber creado la cuenta al mismo tiempo.
            db.rollback()
            user = db.scalar(query)
            if user is None:
                raise
    return user


def current_user(request: Request, db: DbSession) -> User:
    require_client_header(request)
    user = user_for_email(db, access_identity(request, db).email)
    expected = request.headers.get("X-Food-User")
    if expected and expected != str(user.id):
        raise HTTPException(401, "La cuenta activa ha cambiado. Vuelve a abrir esta pantalla.")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def authorize_user(user: User, requested_id: UUID | None) -> UUID:
    if requested_id is not None and requested_id != user.id:
        raise HTTPException(403, "No puedes acceder a los datos de otra cuenta.")
    return user.id
