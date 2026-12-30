"""Hace las miniaturas de los ejercicios en 3D con el mismo reproductor de la app.

Uso:  python3 pipeline/miniaturas.py http://localhost:5173 [parte/partes] [--todas]

Necesita Playwright (como los recorridos de scripts/e2e), «npm run dev» y los datos: la primera vez,
«python3 -I pipeline/tresd.py data-sources apps/web/public/catalogo --sin-miniaturas». Deja un WebP con fondo transparente
por ejercicio y cuerpo en pipeline/miniaturas/, que sí va a git: así «npm run datos» no necesita navegador. Solo hace las
que faltan, salvo con --todas (por ejemplo, al subir el commit de sources.json). Después, «npm run datos».
"""
import base64
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
BASE = sys.argv[1]
PARTE, PARTES = map(int, next((a for a in sys.argv[2:] if "/" in a), "1/1").split("/"))
indice = json.loads((HERE.parent / "apps/web/public/catalogo/tresd.json").read_text(encoding="utf-8"))
# Fotograma de cada una, como parte del movimiento. A mitad suele estar el punto de más esfuerzo.
fotograma = json.loads((HERE / "review/miniaturas.json").read_text(encoding="utf-8"))["fotograma"]
clips = {e["clip"]: e["musculos"] for e in indice["ejercicios"].values()}
faltan = [(c, s) for c in sorted(clips) for s in ("male", "female")
          if "--todas" in sys.argv or not (HERE / "miniaturas" / s / f"{c}.webp").exists()][PARTE - 1::PARTES]

with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = nav.new_context(viewport={"width": 300, "height": 300}, device_scale_factor=2, reduced_motion="reduce").new_page()
    pg.route("**/__miniaturas", lambda r: r.fulfill(content_type="text/html", body="<canvas style='width:192px;height:192px'></canvas>"))
    pg.goto(BASE + "/__miniaturas")
    pg.evaluate("""async (base) => {
      const { ExercisePlayer } = await import('/src/gym/tresd/jugador/index.ts');
      window.j = new ExercisePlayer(document.querySelector('canvas'), { data: base, accent: '#D7261E' });
      j.pause();
      await new Promise((r) => setTimeout(r, 300)); // que mida el lienzo
      window.hacer = async (clip, cuerpo, musculos, donde) => {
        await j.load(clip, cuerpo, musculos);
        j.seek(Math.round(j.frames * donde));
        j.renderer.render(j.scene, j.camera);
        const c = Object.assign(document.createElement('canvas'), { width: 192, height: 192 }), x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(j.canvas, 0, 0, 192, 192);
        return c.toDataURL('image/webp', 0.82).split(',')[1];
      };
    }""", "/catalogo/" + indice["base"])
    for n, (clip, cuerpo) in enumerate(faltan, 1):
        datos = pg.evaluate("a => hacer(...a)", [clip, cuerpo, clips[clip], fotograma.get(clip, 0.5)])
        destino = HERE / "miniaturas" / cuerpo / f"{clip}.webp"
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(base64.b64decode(datos))
        if n % 50 == 0:
            print(f"{n} de {len(faltan)}", flush=True)
    nav.close()
print(f"{len(faltan)} miniaturas")
