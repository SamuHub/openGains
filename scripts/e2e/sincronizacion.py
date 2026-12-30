"""Sincronización y entrega del Modo Pareja entre móviles, con la API de verdad detrás.

Tres «móviles» (contextos con su propio almacenamiento): el de Luis, el de Ana y un segundo móvil de Ana.
La identidad la pone la cabecera X-OpenGains-Email, que la API acepta en desarrollo y pruebas si no llega un token de Access.

Va en su propia base, vacía.
Uso: scripts/e2e/todo.py <capturas> sincronizacion
"""
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from navegar import ir_copias, ir_gym, ir_perfil, mas

expect.set_options(timeout=15_000)
BASE, OUT = sys.argv[1], Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
errores: list[str] = []


def movil(nav, email):
    ctx = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                          color_scheme="dark", locale="es-ES", timezone_id="Europe/Madrid", extra_http_headers={"x-opengains-email": email})
    pg = ctx.new_page()
    pg.on("console", lambda m: errores.append(f"{email} consola: {m.text}") if m.type == "error" else None)
    pg.on("pageerror", lambda e: errores.append(f"{email} error: {e}"))
    return pg


def foto(pg, nombre):
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / f"{nombre}.png"), full_page=True)
    print("captura", nombre)


def teclear(pg, texto):
    for ch in texto:
        pg.locator(".teclas button", has_text=ch).first.click()


def apuntar(pg, fila, kg, reps):
    fila.locator(".celda").nth(0).click()
    teclear(pg, kg)
    pg.get_by_role("button", name="Siguiente: repeticiones").click()
    teclear(pg, reps)
    pg.get_by_role("button", name="Ocultar").click()


def entrar(pg, nombre):
    pg.goto(BASE + "/")
    pg.get_by_label("¿Cómo te llamas?").fill(nombre)
    pg.get_by_role("button", name="Entrar").click()
    expect(pg.locator(".inicial")).to_be_visible()
    pg.wait_for_timeout(1500)  # une la cuenta y baja el directorio


# Cardio: una actividad con su trazado, escritos en IndexedDB como lo hará la grabación.
PONER_CARRERA = """async () => {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const dueno = await new Promise((ok) => { const r = db.transaction("meta").objectStore("meta").get("perfilDelMovil"); r.onsuccess = () => ok(r.result.valor); });
  const ahora = Date.now();
  await new Promise((ok, mal) => {
    const t = db.transaction(["actividades", "trazados"], "readwrite");
    t.objectStore("actividades").put({ id: "carrera-1", perfilId: dueno, deporte: "carrera", inicio: ahora - 1800000, fin: ahora, duracion: 1800,
      enMovimiento: 1750, distancia: 5000, desnivel: 20, kcal: 300, fuente: "gps", nota: "", sensacion: null, parciales: [], mejoresMarcas: [], actualizado: ahora });
    t.objectStore("trazados").put({ id: "carrera-1", perfilId: dueno, actualizado: ahora,
      puntos: { v: 1, n: 2, t: "_ibE_ibE", lat: "_ibE_ibE", lon: "_ibE_ibE", ele: null, huecos: [] } });
    t.oncomplete = ok; t.onerror = () => mal(t.error);
  });
  db.close();
}"""
# El peso de Luis en sus ajustes del gym (sin el servicio de nutrición no se pasa a él).
PONER_PESO = """async () => {
  const db = await new Promise((ok, mal) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  await new Promise((ok, mal) => {
    const t = db.transaction(["ajustes", "meta"], "readwrite"), a = t.objectStore("ajustes");
    t.objectStore("meta").get("perfilDelMovil").onsuccess = (e) => {
      a.get(e.target.result.valor).onsuccess = (x) => a.put({ ...x.target.result, pesoCorporal: 80, sexo: "male", actualizado: Date.now() });
    };
    t.oncomplete = ok; t.onerror = () => mal(t.error);
  });
  db.close();
}"""
CONTAR_CARRERAS = """async () => {
  const db = await new Promise((ok) => { const r = indexedDB.open("opengains"); r.onsuccess = () => ok(r.result); });
  const contar = (t) => new Promise((ok) => { const r = db.transaction(t).objectStore(t).count(); r.onsuccess = () => ok(r.result); });
  const n = [await contar("actividades"), await contar("trazados")];
  db.close();
  return n;
}"""


def anadir_banca(pg):
    pg.get_by_role("button", name="Añadir ejercicio").click()
    pg.locator(".hoja").get_by_role("searchbox").fill("press de banca con barra")
    pg.locator(".hoja .fila-ej-btn", has_text="Press de banca con barra").first.click()
    pg.get_by_role("button", name="Añadir 1 ejercicio").click()


with sync_playwright() as p:
    nav = p.chromium.launch()

    # ---- Luis entra en su móvil y entrena solo
    luis = movil(nav, "luis@ejemplo.es")
    entrar(luis, "Luis")
    mas(luis, "Entrenar")
    luis.get_by_role("button", name="Empezar entreno vacío").click()
    anadir_banca(luis)
    banca = luis.locator(".ej").first
    apuntar(luis, banca.locator(".fila-serie:not(.cab)").first, "50", "5")
    banca.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    luis.get_by_role("button", name="Terminar").click()
    luis.get_by_role("button", name="Terminar y descartarlas").click()
    expect(luis.get_by_text("Entreno terminado")).to_be_visible()
    luis.get_by_role("button", name="Hecho").click()
    luis.wait_for_timeout(1500)

    # ---- Ana entra en el suyo y elige a Luis del directorio
    ana = movil(nav, "ana@ejemplo.es")
    entrar(ana, "Ana")
    ir_copias(ana)
    expect(ana.get_by_text("en tu cuenta (ana@ejemplo.es)", exact=False)).to_be_visible()
    foto(ana, "70-perfil-con-cuenta")
    mas(ana, "Entrenar")
    ana.get_by_role("button", name="Entrenar en pareja").click()
    ana.locator(".hoja").get_by_role("button", name="Luis").click()
    expect(ana.get_by_role("status").filter(has_text="Con Luis")).to_be_visible()
    ana.get_by_role("button", name="Empezar entreno vacío").click()
    anadir_banca(ana)
    tarjeta = ana.locator(".tarjeta-pareja").first
    apuntar(ana, tarjeta.locator(".fila-serie:not(.cab)").first, "60", "8")
    tarjeta.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    tarjeta.get_by_role("radio", name="Luis").click()
    # Aún no han entrenado juntos: de Luis no llega nada, ni su liga ni lo que hizo solo
    expect(tarjeta.locator(".ant").first).to_have_text("–")
    expect(tarjeta.locator(".chip-liga")).to_have_count(0)
    apuntar(ana, tarjeta.locator(".fila-serie:not(.cab)").first, "40", "10")
    tarjeta.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    ana.get_by_role("button", name="Terminar").click()
    ana.get_by_role("button", name="Terminar y descartarlas").click()
    expect(ana.get_by_text("Entreno terminado")).to_be_visible()
    ana.get_by_role("button", name="Hecho").click()
    ana.evaluate(PONER_CARRERA)
    ana.wait_for_timeout(2500)  # sube lo de Ana y entrega lo de Luis
    ana.reload()  # escrito por fuera de Dexie: se sube al abrir
    expect(ana.locator(".inicial")).to_be_visible()
    ana.wait_for_timeout(2000)

    # ---- a Luis le llega, pendiente de aceptar (las entregas están en Gym)
    luis.reload()
    ir_gym(luis)
    expect(luis.get_by_text("apuntó un entreno contigo")).to_be_visible()
    expect(luis.locator(".entrega")).to_contain_text("Ana")
    expect(luis.locator(".entrega")).to_contain_text("1 serie")
    foto(luis, "71-entrega-pendiente")
    luis.get_by_role("button", name="Añadir a mi historial").click()
    expect(luis.get_by_text("Añadido a tu historial.")).to_be_visible()
    luis.wait_for_timeout(1500)
    ir_gym(luis, "Rutinas")
    expect(luis.locator(".fila-sesion")).to_have_count(2)
    luis.locator(".fila-sesion").first.click()
    expect(luis.locator(".det-ej .hist-series li")).to_have_count(1)
    expect(luis.locator(".det-ej .hist-series li").first).to_contain_text("40 × 10")
    # Se entrega una sola vez: al recargar ya no está pendiente.
    luis.goto(BASE + "/gym")
    luis.wait_for_timeout(1500)
    expect(luis.locator(".entrega")).to_have_count(0)

    # ---- segundo móvil de Ana: sin pedir nombre, con su historial
    ana2 = movil(nav, "ana@ejemplo.es")
    ana2.goto(BASE + "/")
    expect(ana2.locator(".inicial")).to_be_visible()
    ana2.wait_for_timeout(1500)
    ir_gym(ana2, "Rutinas")
    expect(ana2.locator(".fila-sesion")).to_have_count(1)
    ana2.locator(".fila-sesion").first.click()
    expect(ana2.locator(".det-ej .hist-series li")).to_have_count(1)
    expect(ana2.locator(".det-ej .hist-series li").first).to_contain_text("60 × 8")
    ir_perfil(ana2)
    expect(ana2.locator("main.perfil")).to_contain_text("Ana")
    assert ana2.evaluate(CONTAR_CARRERAS) == [1, 1], "la actividad de cardio no ha llegado al segundo móvil"
    assert luis.evaluate(CONTAR_CARRERAS) == [0, 0], "la actividad de Ana ha llegado a Luis"
    foto(ana2, "72-segundo-movil")

    # ---- un cambio en un móvil llega al otro
    ana2.get_by_role("button", name="Nombre").click()
    ana2.locator("#nombre-perfil").fill("Ana G.")
    ana2.get_by_role("button", name="Guardar", exact=True).click()
    ana2.wait_for_timeout(300)
    ana2.reload()  # sincroniza al abrir
    ana2.wait_for_timeout(1500)
    ana.reload()
    ana.wait_for_timeout(1500)
    ir_perfil(ana)
    expect(ana.locator("main.perfil")).to_contain_text("Ana G.")

    # ---- Luis entrena solo en su móvil después de aceptar el entreno de Ana
    luis.goto(BASE + "/")
    mas(luis, "Entrenar")
    luis.get_by_role("button", name="Empezar entreno vacío").click()
    anadir_banca(luis)
    banca = luis.locator(".ej").first
    apuntar(luis, banca.locator(".fila-serie:not(.cab)").first, "55", "6")
    banca.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    luis.get_by_role("button", name="Terminar").click()
    if luis.get_by_role("button", name="Terminar y descartarlas").count():
        luis.get_by_role("button", name="Terminar y descartarlas").click()
    expect(luis.get_by_text("Entreno terminado")).to_be_visible()
    luis.get_by_role("button", name="Hecho").click()
    luis.evaluate(PONER_PESO)
    luis.reload()  # escrito por fuera de Dexie: se sube al abrir
    luis.wait_for_timeout(2000)

    # ---- un día en que solo entrena Luis: su parte le llega aunque Ana no guarde nada
    mas(ana, "Entrenar")
    ana.get_by_role("button", name="Entrenar en pareja").click()
    ana.locator(".hoja").get_by_role("button", name="Luis").click()
    ana.get_by_role("button", name="Empezar entreno vacío").click()
    anadir_banca(ana)
    tarjeta = ana.locator(".tarjeta-pareja").first
    tarjeta.get_by_role("radio", name="Luis").click()
    # Ya han entrenado juntos: Ana ve su última vez, el récord a un paso y su liga
    expect(tarjeta.locator(".ant > [aria-hidden]")).to_have_text(["55 × 67"])  # el 6, tachado, y el 7 del récord
    expect(tarjeta.locator(".chip-liga")).to_be_visible()
    foto(ana, "73-cara-de-luis-con-liga")
    apuntar(ana, tarjeta.locator(".fila-serie:not(.cab)").first, "45", "9")
    tarjeta.locator(".fila-serie:not(.cab)").first.get_by_role("button", name="Marcar serie como hecha").click()
    ana.get_by_role("button", name="Terminar").click()
    ana.get_by_role("button", name="Terminar y descartarlas").click()
    ana.wait_for_timeout(1000)
    ana.goto(BASE + "/gym")
    ana.wait_for_timeout(2500)
    luis.reload()
    ir_gym(luis)
    expect(luis.locator(".entrega")).to_have_count(1)
    expect(luis.locator(".entrega")).to_contain_text("1 serie")

    nav.close()

if errores:
    print("\n".join(errores))
    sys.exit(1)
print("OK")
