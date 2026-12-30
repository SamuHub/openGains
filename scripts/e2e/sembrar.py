"""Siembra datos de comida por la API de nutrición (con `npm run dev`) para los recorridos e2e.

Cada recorrido usa una cuenta nueva: la identidad de desarrollo va en la cabecera `X-OpenGains-Email`.
"""
import json
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

MADRID = ZoneInfo("Europe/Madrid")


class Cuenta:
    def __init__(self, base, email):
        self.base, self.email = base, email
        self.uid = self.api("GET", "/users/me")["id"]

    def api(self, metodo, ruta, cuerpo=None):
        req = urllib.request.Request(self.base + "/api/nutricion" + ruta, method=metodo,
                                     data=json.dumps(cuerpo).encode() if cuerpo is not None else None,
                                     headers={"X-OpenGains-Email": self.email, "X-Food-Client": "1", "Content-Type": "application/json"})
        with urllib.request.urlopen(req) as r:
            texto = r.read()
            return json.loads(texto) if texto else None

    def alimento(self, q):
        return self.api("GET", "/foods/search?query=" + urllib.parse.quote(q) + "&limit=5")["results"][0]

    def objetivos(self, desde, calorias=2100, proteina=130, hidratos=250, grasa=64):
        self.api("POST", "/onboarding/complete", {"mode": "manual", "profile": None, "effective_from": desde.isoformat(),
                                                 "goals": {"calories": calorias, "protein": proteina, "carbohydrates": hidratos, "fat": grasa, "fiber": 30}})

    def comida(self, tipo, dia, hora, items):
        logged = datetime.combine(dia, datetime.strptime(hora, "%H:%M").time(), MADRID).isoformat()
        return self.api("POST", "/meals", {"user_id": self.uid, "meal_type": tipo, "logged_at": logged,
                                           "items": [{"food_catalog_item_id": self.alimento(q)["id"], "grams": g, "quantity": g, "unit": "g"} for q, g in items]})


def hoy():
    return datetime.now(MADRID).date()


def ayer():
    return hoy() - timedelta(days=1)
