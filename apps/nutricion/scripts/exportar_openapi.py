"""Escribe en la salida estándar el OpenAPI del servicio de nutrición, sin arrancarlo ni conectarse a la base.

Uso (desde apps/nutricion): .venv/bin/python scripts/exportar_openapi.py > openapi.json
Lo usa scripts/tipos-nutricion.mjs para generar los tipos de la web.
"""
import json
import os
import sys
from pathlib import Path

# Importar la app solo crea el motor de SQLAlchemy; la conexión no se abre hasta el arranque.
os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("DATABASE_URL", "sqlite://")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.main import app  # noqa: E402

json.dump(app.openapi(), sys.stdout, ensure_ascii=False, indent=2, sort_keys=True)
sys.stdout.write("\n")
