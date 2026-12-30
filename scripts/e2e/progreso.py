"""Recorrido de calendario del mes con los días dentro y fuera del objetivo (tocar uno lo abre en
Comida) y Progreso con sus cifras, las calorías por día y por semana, el reparto de la energía y el peso.
Además, «Cuerpo y progreso» desde el icono de báscula de las cabeceras, con la última medida, su cambio,
la evolución, el detalle y el veredicto con la grasa y la masa magra.

Uso: scripts/e2e/todo.py <capturas> progreso
"""
import re
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, pestana, quieta, sin_fotos_externas, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []


def foto(pg, nombre):
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"), full_page=True)
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


email = f"progreso-{TEMA}-{int(time.time())}@ejemplo.es"
c = sembrar.Cuenta(BASE, email)
hoy, ayer = sembrar.hoy(), sembrar.ayer()
hace3 = hoy - timedelta(days=3)
c.objetivos(hoy - timedelta(days=40), calorias=2100)
f = c.api("POST", "/foods/custom", {"user_id": c.uid, "display_name": "Plato de prueba", "calories_per_100g": 400,
                                    "protein_per_100g": 25, "carbohydrates_per_100g": 50, "fat_per_100g": 11})
for dia, gramos in [(hoy, 500), (ayer, 750), (hace3, 525)]:  # 2000 (dentro), 3000 (fuera) y 2100 kcal (dentro)
    logged = datetime.combine(dia, datetime.strptime("13:00", "%H:%M").time(), sembrar.MADRID).isoformat()
    c.api("POST", "/meals", {"user_id": c.uid, "meal_type": "lunch", "logged_at": logged,
                             "items": [{"user_food_id": f["id"], "grams": gramos, "quantity": gramos, "unit": "g"}]})
for dias, kg, grasa in [(34, 79.0, 22.0), (20, 78.4, 21.5), (6, 77.9, 21.0)]:
    c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": (hoy - timedelta(days=dias)).isoformat(), "weight_kg": kg, "body_fat_pct": grasa})


def largo(d):
    meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    semana = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
    return f"{semana[d.weekday()]}, {d.day} de {meses[d.month - 1]} de {d.year}"


with sync_playwright() as p:
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    vigilar_consola(pg, errores)
    sin_fotos_externas(pg)
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    pestana(pg, "Comida")

    # Calendario
    pg.get_by_role("button", name="Calendario").click()
    hoja = pg.get_by_role("dialog", name="Calendario")
    if ayer.month != hoy.month:
        hoja.get_by_role("button", name="Mes anterior").click()
    # la comida ya no se marca en el calendario; desde Comida sirve para elegir el día.
    fuera = hoja.get_by_role("button", name=largo(ayer), exact=True)
    expect(fuera.locator(".calendario-icono")).to_have_count(0)
    if ayer.month != hoy.month:
        hoja.get_by_role("button", name="Mes siguiente").click()
    dentro = hoja.get_by_role("button", name=largo(hoy), exact=True)
    expect(dentro).to_have_attribute("aria-current", "date")
    expect(hoja.locator(".calendario-leyenda")).not_to_contain_text("Comida")
    expect(hoja.get_by_role("button", name="Mes siguiente")).to_be_disabled()
    foto(pg, "80-calendario")
    if ayer.month != hoy.month:
        hoja.get_by_role("button", name="Mes anterior").click()
    fuera.click()
    expect(pg).to_have_url(f"{BASE}/comida?dia={ayer.isoformat()}")
    expect(hoja.get_by_text("Sin registros.")).to_be_visible()
    hoja.get_by_role("button", name="Cerrar").click()
    expect(hoja).to_have_count(0)

    # Progreso
    pg.get_by_role("tab", name="Progreso").click()
    expect(pg.get_by_role("tab", name="Progreso")).to_have_attribute("aria-selected", "true")
    cifras = pg.locator(".cifras")
    expect(cifras).to_contain_text("2.367 kcal")  # (2000 + 3000 + 2100) / 3
    expect(cifras).to_contain_text("67 %")
    expect(cifras).to_contain_text("2 de 3 días")
    expect(cifras).to_contain_text("3 de 30")
    expect(pg.locator(".g-barra")).to_have_count(3)
    expect(pg.locator(".g-barra.dentro")).to_have_count(2)
    expect(pg.locator(".reparto-barra i")).to_have_count(3)
    expect(pg.get_by_text("Último: 77,9 kg", exact=False)).to_be_visible()
    foto(pg, "81-progreso")

    pg.get_by_role("radio", name="7 días").click()
    expect(cifras).to_contain_text("3 de 7")
    expect(pg.get_by_text("Hace falta más de una medida en este periodo para ver la evolución.")).to_be_visible()
    pg.get_by_role("radio", name="1 año").click()
    expect(pg.get_by_text("Media por semana de los días registrados")).to_be_visible()
    foto(pg, "82-anio")

    # La medida de hoy, completada: Comida › Progreso no tiene su propio «+»
    pg.get_by_role("radio", name="30 días").click()
    expect(pg.get_by_role("button", name="Registrar peso")).to_have_count(0)
    c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": hoy.isoformat(), "weight_kg": 77.2, "body_fat_pct": 20.5, "body_water_pct": 55.4,
                             "muscle_pct": 40.2, "bone_kg": 3.1, "bmr_kcal": 1715, "amr_kcal": 2640})
    pg.reload()
    expect(pg.get_by_role("tab", name="Progreso")).to_have_attribute("aria-selected", "true")
    pg.get_by_role("radio", name="30 días").click()
    expect(pg.get_by_text("Último: 77,2 kg", exact=False)).to_be_visible()
    expect(pg.locator(".grafica svg[aria-label^='Peso:']")).to_be_visible()

    # Cuerpo y progreso. Un plan calculado (perder, 180 cm) para el IMC y el veredicto; ya recalculado hoy.
    perfil = {"objective": "lose", "adjustment": -0.15, "age": 30, "equation": "male", "height_cm": 180, "weight_kg": 77.2,
              "activity": "sitting", "trainings_per_week": 0}
    c.api("POST", "/onboarding/complete", {"mode": "calculate", "profile": perfil, "goals": c.api("POST", "/onboarding/calculate", perfil)["goals"],
                                          "effective_from": hoy.isoformat(), "maintenance_calories": 2100})
    # El icono de báscula está en las cuatro cabeceras, a la izquierda del calendario
    for seccion in ["Inicio", "Gym", "Actividad", "Comida"]:
        pestana(pg, seccion)
        quieta(pg)
        acciones = pg.locator(".cab-seccion-acciones:visible")
        expect(acciones.get_by_role("link", name="Cuerpo y progreso")).to_be_visible()
        expect(acciones.locator(":scope > *").first).to_have_attribute("aria-label", "Cuerpo y progreso")
    pg.locator(".cab-seccion-acciones:visible").get_by_role("link", name="Cuerpo y progreso").click()
    expect(pg).to_have_url(BASE + "/progreso")
    expect(pg.get_by_role("heading", name="Cuerpo y progreso", exact=True)).to_be_visible()
    ultima = pg.locator(".cuerpo-ultima")
    # 77,2 kg con un 20,5 % de grasa: 15,8 kg de grasa y 61,4 de masa magra; frente a 77,9 kg y 21 % hace 6 días
    expect(ultima.locator(".cuerpo-cifra").nth(0)).to_contain_text("77,2 kg−0,7 kg")
    expect(ultima.locator(".cuerpo-cifra").nth(1)).to_contain_text("15,8 kg 20,5 %Estable")
    expect(ultima.locator(".cuerpo-cifra").nth(2)).to_contain_text("61,4 kgEstable")
    detalle = pg.get_by_role("region", name="Detalle")
    for texto in ["Agua55,4 %", "Músculo40,2 %", "Hueso3,1 kg", "IMC23,8", "BMR1.715 kcal", "AMR2.640 kcal"]:
        expect(detalle).to_contain_text(texto)
    # Un punto por medida
    evolucion = pg.get_by_role("region", name="Evolución")
    expect(evolucion.locator(".grafica svg[aria-label^='Peso:']")).to_be_visible()
    expect(evolucion.locator(".g-medidas circle")).to_have_count(3)  # y el de la última, con anillo
    expect(evolucion.locator(".g-punto")).to_have_count(1)
    expect(pg.get_by_role("region", name="Por semana")).to_have_count(0)
    evolucion.get_by_role("radio", name="Grasa").click()
    expect(evolucion.locator(".grafica svg[aria-label^='Grasa:']")).to_be_visible()
    evolucion.scroll_into_view_if_needed()
    pg.wait_for_timeout(900)
    evolucion.screenshot(path=str(OUT / f"{TEMA}-83b-evolucion.png"))
    # Veredicto: cuatro medidas con grasa en 5 semanas; la grasa baja y la masa magra se mantiene
    puntos = pg.locator(".veredicto-puntos")
    expect(puntos).to_contain_text(re.compile(r"Pierdes 1,\d kg de grasa en 5 semanas\."))
    expect(puntos).to_contain_text("Conservas tu masa magra.")
    foto(pg, "83-cuerpo")

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
