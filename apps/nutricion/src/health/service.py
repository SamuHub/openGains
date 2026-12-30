from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from src.settings import get_settings


def database_is_ready(db: Session) -> bool:
    try:
        if get_settings().is_production:
            return bool(db.execute(text(
                "SELECT current_schema() = 'nutricion' AND to_regclass('nutricion.users') IS NOT NULL"
            )).scalar())
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return False
    return True
