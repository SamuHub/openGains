"""Genera iconos PWA y pantallas de arranque de iOS a partir de un SVG propio.

Uso: python scripts/iconos.py   (requiere playwright con chromium)
Escribe en apps/web/public/icons y apps/web/public/splash, e inserta los <link> de arranque en index.html.
"""
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
PUB = RAIZ / "apps/web/public"
NEGRO = "#0A0A0A"
# El casco con su cimera, ya centrado en un lienzo de 1024 (docs/marca/logo.svg): se lee de ahí para no copiar el trazado.
CASCO = re.search(r"<g.*</g>", (RAIZ / "docs/marca/logo.svg").read_text(), re.S).group(0)
CAJA = "245 209 534 606"  # el logo sin sus márgenes


def icono(escala: float = 1) -> str:
    """El logo sobre negro, con los márgenes de su lienzo o más pequeño."""
    m = 512 * (1 - escala)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="{NEGRO}"/>'
            f'<g transform="translate({m:g} {m:g}) scale({escala:g})">{CASCO}</g></svg>')


SVG = icono()
# En el maskable, el logo cabe con holgura en el círculo seguro (80 % del lado).
SVG_MASCARA = icono(.88)

# (ancho CSS, alto CSS, densidad) de los iPhone actuales y recientes
PANTALLAS = [(440, 956, 3), (402, 874, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3),
             (390, 844, 3), (375, 812, 3), (414, 896, 2), (375, 667, 2)]


def main():
    (PUB / "icons").mkdir(parents=True, exist_ok=True)
    (PUB / "splash").mkdir(parents=True, exist_ok=True)
    (PUB / "icons/icon.svg").write_text(SVG)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for nombre, tam, svg in [("icon-192.png", 192, SVG), ("icon-512.png", 512, SVG), ("icon-maskable-512.png", 512, SVG_MASCARA),
                                 ("apple-touch-icon.png", 180, SVG)]:
            pg = b.new_page(viewport={"width": tam, "height": tam})
            pg.set_content(f"<style>*{{margin:0}}body>svg{{display:block;width:{tam}px;height:{tam}px}}</style>{svg}")
            pg.screenshot(path=str(PUB / "icons" / nombre))
            pg.close()
        enlaces = []
        for w, h, dpr in PANTALLAS:
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=dpr)
            # Arranque: fondo negro y el logo en el centro (sin el cuadrado del icono).
            pg.set_content(f"<style>*{{margin:0}}body{{background:{NEGRO};height:100vh;display:grid;place-items:center}}"
                           f"svg{{height:120px}}</style><svg viewBox=\"{CAJA}\">{CASCO}</svg>")
            f = f"splash-{w * dpr}x{h * dpr}.png"
            pg.screenshot(path=str(PUB / "splash" / f))
            pg.close()
            enlaces.append(f'    <link rel="apple-touch-startup-image" href="/splash/{f}" media="(device-width: {w}px) and '
                           f'(device-height: {h}px) and (-webkit-device-pixel-ratio: {dpr}) and (orientation: portrait)" />')
        b.close()
    html = RAIZ / "apps/web/index.html"
    t = html.read_text()
    ini, fin = "<!-- SPLASH -->", "<!-- /SPLASH -->"
    bloque = ini + "\n" + "\n".join(enlaces) + "\n    " + fin
    if fin in t:
        t = t[: t.index(ini)] + bloque + t[t.index(fin) + len(fin):]
    else:
        t = t.replace(ini, bloque)
    html.write_text(t)
    print("iconos y", len(enlaces), "pantallas de arranque generados")


if __name__ == "__main__":
    main()
