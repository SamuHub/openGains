"""Recorrido de configuración inicial (dos vías), retomar, reparto, Objetivos y Revisar mi plan.
Además: día a día sin entrenar, entrenos por semana, recalculado semanal y revisión con la báscula.

Uso: scripts/e2e/todo.py <capturas> plan
Cada pasada crea dos cuentas nuevas con la cabecera de desarrollo `X-OpenGains-Email`.
"""
import re
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from navegar import entrar, pestana, quieta, vigilar_consola
import sembrar

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
TEMA = sys.argv[3] if len(sys.argv) > 3 else "oscuro"
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []
sello = int(time.time())


def foto(pg, nombre):
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(OUT / f"{TEMA}-{nombre}.png"))
    if pg.evaluate("document.documentElement.scrollWidth") > 390:
        errores.append(f"{nombre}: scroll horizontal")
    print("captura", nombre)


def contexto(p, email, sin_plan=True):
    ctx = p.chromium.launch().new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
        color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"X-OpenGains-Email": email})
    pg = ctx.new_page()
    vigilar_consola(pg, errores, prefijo=email + " ")
    pg.on("pageerror", lambda e: errores.append(f"error: {e}"))
    pg.goto(BASE + "/")
    if TEMA == "claro":
        pg.evaluate("localStorage.setItem('opengains-tema','claro')")
        pg.reload()
    entrar(pg)
    if sin_plan:
        pestana(pg, "Comida")
        expect(pg.get_by_role("heading", name="Crea tu plan")).to_be_visible()
    return pg


def pregunta(pg, texto):
    expect(pg.get_by_role("heading", name=texto, exact=True)).to_be_visible()
    quieta(pg)


def con_borrador(pg, accion):
    with pg.expect_response(lambda r: "/onboarding/draft" in r.url and r.request.method == "PUT") as r:
        accion()
    assert r.value.ok, r.value.status


def campo(pg, nombre):
    return pg.locator(f"input[name={nombre}]")


with sync_playwright() as p:
    # Vía calculada
    pg = contexto(p, f"plan-calc-{TEMA}-{sello}@ejemplo.es")
    foto(pg, "01-comida-sin-plan")
    pg.get_by_role("link", name="Calcular mi plan").click()
    pregunta(pg, "¿Qué quieres conseguir?")
    foto(pg, "02-objetivo")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Perder grasa").click())
    pregunta(pg, "¿A qué ritmo?")
    foto(pg, "03-ritmo")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Moderado").click())
    pregunta(pg, "¿Cuántos años tienes?")
    campo(pg, "age").fill("17")
    pg.get_by_role("button", name="Continuar").click()
    expect(pg.get_by_text("El plan es para mayores de 18 años.")).to_be_visible()
    foto(pg, "04-edad-error")
    campo(pg, "age").fill("34")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Continuar").click())
    pregunta(pg, "¿Qué variante de la fórmula usamos?")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Hombre").click())
    pregunta(pg, "¿Cuánto mides?")
    campo(pg, "height_cm").fill("178")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Continuar").click())
    pregunta(pg, "¿Cuánto pesas?")

    # Salir y retomar: el paso pendiente se conserva
    pg.reload()
    pg.goto(BASE + "/comida")
    expect(pg.get_by_text("Paso 6 de 9")).to_be_visible()
    foto(pg, "05-seguir")
    pg.get_by_role("link", name="Seguir con tu plan").click()
    pregunta(pg, "¿Cuánto pesas?")
    campo(pg, "weight_kg").fill("82")
    campo(pg, "target_weight_kg").fill("76,5")
    foto(pg, "06-peso")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Continuar").click())
    pregunta(pg, "¿Cómo es tu día a día?")
    foto(pg, "07-actividad")
    con_borrador(pg, lambda: pg.get_by_role("button", name="Sentado").click())
    pregunta(pg, "¿Cuántos días entrenas?")
    foto(pg, "07b-entrenos")
    pg.get_by_role("button", name="3 o 4 días").click()
    pregunta(pg, "Tu plan")
    # 10·82 + 6,25·178 − 5·34 + 5 = 1767,5 → ×1,2 + 4 entrenos × 4 × 82 / 7 = 2308,4 → −15 % = 1962; P 164, G 65,6, H 178,9
    expect(campo(pg, "calorias")).to_have_value("1962")
    expect(campo(pg, "proteina")).to_have_value("164")
    expect(campo(pg, "grasa")).to_have_value("65,6")
    expect(campo(pg, "hidratos")).to_have_value("178,9")
    expect(pg.get_by_text("Tu mantenimiento estimado es de 2.308 kcal.")).to_be_visible()
    foto(pg, "08-resumen")
    campo(pg, "proteina").fill("170")
    expect(campo(pg, "hidratos")).to_have_value("172,9")
    campo(pg, "grasa").fill("400")
    expect(pg.get_by_text("Las proteínas y grasas superan tus calorías. Revisa el reparto.")).to_be_visible()
    foto(pg, "09-resumen-negativo")
    campo(pg, "grasa").fill("65,6")
    pg.get_by_role("button", name="Empezar").click()
    expect(pg.get_by_role("heading", name="Comida", exact=True)).to_be_visible()
    expect(pg.get_by_text("Aún no hay comidas registradas.")).to_be_visible()
    foto(pg, "10-comida-con-plan")

    # Objetivos: editar a mano y guardar desde hoy
    pg.get_by_role("tablist", name="Comida").get_by_role("tab", name="Plan").click()  # Comida › Plan
    pregunta(pg, "Objetivos")
    expect(campo(pg, "proteina")).to_have_value("170")
    expect(campo(pg, "porkilo")).to_have_value("2,07")  # 170 g con los 82 kg del plan
    expect(pg.get_by_role("button", name="Guardar desde hoy")).to_have_count(0)
    foto(pg, "11-objetivos")
    campo(pg, "porkilo").fill("2")
    expect(campo(pg, "proteina")).to_have_value("164")
    expect(campo(pg, "porkilo")).to_have_value("2")
    campo(pg, "proteina").fill("172,2")
    expect(campo(pg, "porkilo")).to_have_value("2,1")
    campo(pg, "fibra").fill("35")
    pg.get_by_role("button", name="Guardar desde hoy").click()
    expect(pg.get_by_text("Objetivos guardados desde hoy.")).to_be_visible()
    expect(pg.get_by_role("button", name="Guardar desde hoy")).to_have_count(0)
    expect(campo(pg, "proteina")).to_have_value("172,2")
    foto(pg, "12-objetivos-guardados")

    # Revisar mi plan: empieza con el perfil guardado
    pg.get_by_role("link", name="Revisar mi plan").click()
    pregunta(pg, "¿Qué quieres conseguir?")
    expect(pg.get_by_role("button", name="Perder grasa")).to_have_attribute("aria-pressed", "true")
    expect(pg.get_by_text("Revisar mi plan")).to_be_visible()
    foto(pg, "13-revisar")
    pg.get_by_role("button", name="Salir").click()
    pregunta(pg, "Objetivos")
    pg.context.browser.close()

    # Vía manual
    pg = contexto(p, f"plan-manual-{TEMA}-{sello}@ejemplo.es")
    pg.get_by_role("link", name="Ya conozco mis objetivos").click()
    pregunta(pg, "Tus objetivos")
    expect(campo(pg, "fibra")).to_have_value("30")
    for n, v in [("calorias", "2000"), ("proteina", "150"), ("hidratos", "200"), ("grasa", "60")]:
        campo(pg, n).fill(v)
    expect(campo(pg, "calorias")).to_have_value("2000")  # en manual no se recalcula
    expect(pg.get_by_text("Tus macros suman unas 1.940 kcal. Puedes guardarlos así.")).to_be_visible()
    foto(pg, "14-manual")
    pg.get_by_role("button", name="Empezar").click()
    expect(pg.get_by_text("Aún no hay comidas registradas.")).to_be_visible()
    pg.context.browser.close()

    # Recalculado semanal y revisión con la báscula. Plan calculado hace 5 semanas y sin recalcular desde
    # entonces; 4 semanas comiendo 1800 kcal y bajando 0,1 kg por semana: el gasto real es de unas 1910 kcal.
    # Los otros 3 días solo tienen el desayuno (400 kcal) y no cuentan.
    email = f"plan-semana-{TEMA}-{sello}@ejemplo.es"
    c = sembrar.Cuenta(BASE, email)
    hoy = sembrar.hoy()
    perfil = {"objective": "lose", "adjustment": -0.15, "age": 30, "equation": "male", "height_cm": 180, "weight_kg": 80,
              "activity": "sitting", "trainings_per_week": 0}
    calculado = c.api("POST", "/onboarding/calculate", perfil)
    c.api("POST", "/onboarding/complete", {"mode": "calculate", "profile": perfil, "goals": calculado["goals"],
                                          "effective_from": (hoy - timedelta(days=35)).isoformat(), "maintenance_calories": 2136})
    plato = c.api("POST", "/foods/custom", {"user_id": c.uid, "display_name": "Plato de prueba", "calories_per_100g": 400,
                                            "protein_per_100g": 20, "carbohydrates_per_100g": 50, "fat_per_100g": 10})
    for d in range(1, 29):
        gramos = 450 if d < 26 else 100
        logged = datetime.combine(hoy - timedelta(days=d), datetime.strptime("13:00", "%H:%M").time(), sembrar.MADRID).isoformat()
        c.api("POST", "/meals", {"user_id": c.uid, "meal_type": "lunch", "logged_at": logged,
                                 "items": [{"user_food_id": plato["id"], "grams": gramos, "quantity": gramos, "unit": "g"}]})  # 1800 kcal o 400
    for d, kg in [(27, 80.0), (20, 79.9), (13, 79.8), (6, 79.7)]:
        c.api("PUT", "/weight", {"user_id": c.uid, "measured_on": (hoy - timedelta(days=d)).isoformat(), "weight_kg": kg})

    pg = contexto(p, email, sin_plan=False)
    # Sin registros en el móvil se estima: (797 + 1125 − 150 + 5) × 1,2 = 2132 kcal de mantenimiento → −15 % = 1812
    expect(pg.get_by_text(re.compile(r"^Objetivo de esta semana: 1\.812 kcal \(−\d"))).to_be_visible()
    foto(pg, "15-recalculado")
    pestana(pg, "Comida")
    revision = pg.locator(".revision-plan")
    expect(revision).to_contain_text("Bajas 0,1 kg por semana: tu gasto real es de unas 1.910 kcal.")
    expect(revision.locator(".revision-cambio")).to_have_text("−200 kcal al día")
    quieta(pg)
    foto(pg, "16-revision")
    with pg.expect_response(lambda r: "/onboarding/correction" in r.url) as r:
        revision.get_by_role("button", name="Ajustar").click()
    assert r.value.ok, r.value.status
    expect(revision).to_have_count(0)
    objetivo = c.api("GET", f"/goals/current?user_id={c.uid}&day={hoy.isoformat()}")
    assert round(float(objetivo["calories"])) == 1642, objetivo  # (2132 − 200) × 0,85
    estado = c.api("GET", "/onboarding")["automatic"]
    assert estado["correction_kcal"] == -200 and estado["weekly"]["effective_from"] == hoy.isoformat(), estado
    pg.context.browser.close()

print("\n".join(errores) if errores else "sin errores")
sys.exit(1 if errores else 0)
