"""Ayudas comunes a los recorridos e2e: la barra Inicio · Gym · (+) · Comida · Actividad y la consola.

Se importa desde los scripts de esta carpeta (Python pone la carpeta del script en sys.path).
"""
from urllib.parse import urlparse

from playwright.sync_api import expect


def barra(pg):
    return pg.get_by_role("navigation", name="Secciones")


def pestana(pg, nombre):
    """Toca una pestaña de la barra (Inicio, Gym, Comida o Actividad) y espera a que solo quede su pantalla: durante la
    transición conviven dos, con los mismos iconos en la cabecera."""
    enlace = barra(pg).get_by_role("link", name=nombre, exact=True)
    enlace.click()
    expect(enlace).to_have_attribute("aria-current", "page")
    quieta(pg)


def abrir_mas(pg):
    """Abre la hoja del «+» y la devuelve (tras la transición de pantalla, que vuelve a montar la hoja)."""
    quieta(pg)
    barra(pg).get_by_role("button", name="Añadir").click()
    hoja = pg.get_by_role("dialog", name="Añadir")
    expect(hoja).to_be_visible()
    return hoja


# El «+» tiene tres casillas: Entrenar, Comer (con «Código» al lado) y Actividad. Los nombres de antes
# siguen sirviendo: Buscar y Reutilizar (que sale en Buscar sin escribir nada) son Comer, y Deporte es Actividad.
ALIAS_MAS = {"Buscar": "Comer", "Reutilizar": "Comer", "Deporte": "Actividad", "Salir a correr": "Actividad"}


def mas(pg, accion="Entrenar"):
    """Abre la hoja del «+» y elige una acción: Entrenar, Comer, Código o Actividad, o uno de los nombres de antes
    (Buscar, Reutilizar, Deporte, Salir a correr). «Importar» ya no está en el «+»: va a Actividad › Correr."""
    if accion == "Importar":
        pestana(pg, "Actividad")
        pg.get_by_role("tablist", name="Actividad").get_by_role("tab", name="Correr").click()
        pg.get_by_role("link", name="Importar", exact=True).click()
        return
    abrir_mas(pg).get_by_role("link", name=ALIAS_MAS.get(accion, accion), exact=True).click()
    expect(pg.get_by_role("dialog", name="Añadir")).to_have_count(0)  # la hoja se cierra al elegir
    if accion == "Salir a correr":
        quieta(pg)
        pg.get_by_role("link", name="Salir a correr").click()


def teclear(pg, texto):
    """Escribe con el teclado propio de la app (cifras y coma)."""
    teclado = pg.get_by_role("dialog", name="Teclado", exact=False)
    for c in texto:
        teclado.get_by_role("button", name="Coma decimal" if c == "," else c, exact=True).click()


def completar(pg, valores, dia=None):
    """En «Completar medida», escribe cada campo ({"Músculo": "40,1", "Agua": "55,2"…}) con el teclado de la app y guarda."""
    if dia:
        pg.get_by_label("Día").select_option(dia)
    for nombre, valor in valores.items():
        campo = pg.locator(".completar-campo button", has=pg.locator(".completar-nombre", has_text=nombre))
        campo.click()
        teclado = pg.get_by_role("dialog", name="Teclado", exact=False)
        expect(teclado).to_contain_text(nombre)
        for _ in range(len(campo.locator(".completar-valor").inner_text())):
            teclado.get_by_role("button", name="Borrar").click()
        teclear(pg, valor)
    pg.get_by_role("dialog", name="Teclado", exact=False).get_by_role("button", name="Ocultar").click()
    pg.locator(".accion-flotante").click()


def ir_gym(pg, destino=None):
    """Va a Gym y, si se pide, a su pestaña Historial, Ejercicios o Progreso."""
    pestana(pg, "Gym")
    expect(pg.get_by_role("heading", name="Gym", exact=True)).to_be_visible()
    if destino:
        sub_gym(pg, destino)


def sub_gym(pg, destino):
    """Elige una pestaña de Gym y espera a que esté marcada."""
    tab = pg.get_by_role("tablist", name="Gym").get_by_role("tab", name=destino, exact=True)
    tab.click()
    expect(tab).to_have_attribute("aria-selected", "true")


def quieta(pg):
    """Espera a que termine la transición entre pantallas (queda una sola capa)."""
    expect(pg.locator(".capa")).to_have_count(1)


def volver(pg):
    """Toca «Volver» en la cabecera de la pantalla de detalle actual."""
    quieta(pg)
    pg.get_by_role("button", name="Volver").click()


def ir_perfil(pg):
    """Abre el perfil desde la inicial de la cabecera (desde Inicio si la pantalla actual no la tiene)."""
    quieta(pg)  # si no, puede tocar la inicial de la pantalla que se va
    if not pg.locator(".inicial").count():
        pestana(pg, "Inicio")
    pg.locator(".inicial").first.click()
    expect(pg.get_by_role("heading", name="Perfil", exact=True)).to_be_visible()


def ir_copias(pg):
    """Abre Perfil › Copias (estado de la cuenta, exportar e importar)."""
    ir_perfil(pg)
    pg.get_by_role("link", name="Copias", exact=False).click()
    expect(pg.get_by_role("heading", name="Copias", exact=True)).to_be_visible()


def es_502_api(m):
    """Sin la API de Hono, la sincronización da 502 en /api/: ese ruido de consola no cuenta como error."""
    url = (m.location or {}).get("url", "")
    return "status of 502" in m.text and urlparse(url).path.startswith("/api/")


def es_red_cambiada(m):
    """Chromium cancela las peticiones en curso si cambia una interfaz de red de la máquina (un contenedor que se
    reinicia en bucle basta). Es ruido del entorno, no de la app."""
    return "net::ERR_NETWORK_CHANGED" in m.text


def vigilar_consola(pg, errores, prefijo="", activo=lambda: True):
    """Apunta los errores de consola, salvo los 502 de URL bajo /api/ y los cambios de red de la máquina."""
    pg.on("console", lambda m: errores.append(f"{prefijo}consola: {m.text}")
          if m.type == "error" and activo() and not es_502_api(m) and not es_red_cambiada(m) else None)


def entrar(pg, nombre="Ana"):
    """Primer acceso: se entra con el nombre. Con la API de Hono la cuenta ya trae nombre y se salta (recorridos de comida)."""
    campo = pg.get_by_label("¿Cómo te llamas?")
    for intento in range(3):  # arranque en frío de Vite en la Pi o carga cortada por un cambio de red
        try:
            campo.or_(barra(pg)).first.wait_for(timeout=30_000)
            break
        except Exception:
            if intento == 2:
                raise
            pg.reload()
    if campo.is_visible():
        campo.fill(nombre)
        pg.get_by_role("button", name="Entrar").click()
    expect(barra(pg)).to_be_visible()


# PNG de 1×1 para las fotos de alimentos, que en producción vienen de Open Food Facts.
_PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                     "1f15c4890000000d49444154789c6360f8cff00f0005000201a5f3fbd20000000049454e44ae426082")


def sin_fotos_externas(pg):
    """Sirve las fotos de Open Food Facts con una imagen local: el recorrido no depende de internet."""
    pg.route("https://images.openfoodfacts.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=_PNG))
