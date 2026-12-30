"""Recorrido de pestaña Comida con datos sembrados por la API.

Uso: scripts/e2e/todo.py <capturas> dia
"""
import sys
import time
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, pestana, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
EMAIL = f"dia-{TEMA}-{int(time.time())}@ejemplo.es"
errores: list[str] = []


def foto(pg, nombre):
    pg.wait_for_timeout(800)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


c = sembrar.Cuenta(BASE, EMAIL)
hoy, ayer = sembrar.hoy(), sembrar.ayer()
c.objetivos(hoy - timedelta(days=7))
c.comida("breakfast", hoy, "08:15", [("avena", 60), ("yogur", 125), ("plátano", 120)])
c.comida("lunch", hoy, "14:10", [("arroz", 90), ("pechuga de pollo", 150), ("aceite de oliva", 10)])
c.comida("snack", hoy, "17:30", [("pan integral", 60), ("queso fresco", 60)])
c.comida("dinner", hoy, "00:30", [("merluza", 180)])  # justo tras la medianoche local: es de hoy
c.comida("dinner", ayer, "23:30", [("merluza", 200), ("patata", 200)])  # tarde: sigue siendo ayer
dia = c.api("GET", f"/meals?user_id={c.uid}&day={hoy}&timezone_offset_minutes=-60")
print("hoy:", len(dia["meals"]), "comidas,", dia["calories"], "kcal;", [m.get("food_names") for m in dia["meals"]])

with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": EMAIL})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pestana(pg, "Comida")
    expect(pg.get_by_role("heading", name="Comidas del día")).to_be_visible()
    expect(pg.get_by_role("heading", name="Desayuno", exact=False)).to_be_visible()
    expect(pg.get_by_text("Racha de 2 días")).to_be_visible()
    foto(pg, "20-dia")
    pg.screenshot(path=str(OUT / f"{TEMA}-20b-dia-completo.png"), full_page=True)
    pg.get_by_role("button", name=str(ayer.day), exact=False).first.click()
    expect(pg).to_have_url(f"{BASE}/comida?dia={ayer.isoformat()}")
    expect(pg.get_by_role("heading", name="Cena", exact=False)).to_be_visible()
    expect(pg.get_by_role("heading", name="Desayuno", exact=False)).to_have_count(0)
    foto(pg, "22-ayer")
    nav.close()

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
