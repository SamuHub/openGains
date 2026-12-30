"""Prepara los ejercicios en 3D de TalktoFit 3D Exercises para la app.

Uso:  python3 -I pipeline/tresd.py data-sources apps/web/public/catalogo      (después de build.py)

Copia solo los ejercicios emparejados en review/tresd.json y los nuevos de traducciones/tresd-nuevos.json, con los cuerpos
y el equipo que usan. Salida (no va a git):
  tresd.json       ejercicio del catálogo -> movimiento, peso de cada músculo y errores comunes en español
  3d/<commit>/     movimientos, cuerpos, equipo y licencias. La ruta lleva el commit porque se guarda para siempre en el
                   móvil: con otra versión cambia la ruta y llegan los archivos nuevos
  media/3d-<hash>/ miniaturas de pipeline/miniaturas/ (las hace miniaturas.py), con la ruta según su contenido
"""
import hashlib
import json
import shutil
import struct
import sys
from pathlib import Path

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
HERE = Path(__file__).resolve().parent
CUERPOS = ("male", "female")


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def cabecera(clip: Path):
    """Cabecera JSON de un movimiento: «TTF1», dónde empiezan los datos (uint32) y el JSON."""
    b = clip.read_bytes()
    if b[:4] != b"TTF1":
        sys.exit(f"{clip.name} no es un movimiento TTF1")
    return json.loads(b[8:struct.unpack("<I", b[4:8])[0]])


fuente = load(HERE / "sources.json")["tresd"]
repo = SRC / fuente["dir"]
datos = repo / "data"
revision = load(HERE / "review/tresd.json")
repetidos = set(revision["repetidos"])  # otra vista del mismo ejercicio: fuera
pares = {i: c for i, c in revision["ejercicios"].items() if i not in repetidos} | {f"t-{i}": i for i in load(HERE / "traducciones/tresd-nuevos.json")["ejercicios"]}
errores_es = load(HERE / "traducciones/tresd-errores.json")
catalogo = {e["id"] for e in load(OUT / "catalogo.json")["ejercicios"]}
originales = {e["id"]: e for e in load(datos / "catalog.json")}

fallos = [f"{i} no está en el catálogo" for i in pares if i not in catalogo]
fallos += [f"{c} no está en TalktoFit" for c in pares.values() if c not in originales]
por_clip = {}
for i, c in pares.items():
    por_clip.setdefault(c, []).append(i)
# De las fichas que comparten movimiento, solo una es la principal: las demás van en «repetidos».
fallos += [f"{c}: debe haber una sola ficha principal entre {', '.join(f)}" for c, f in por_clip.items()
           if sum(i not in revision["repetidos"] for i in f) != 1]
usados = [originales[c] for c in dict.fromkeys(pares.values()) if c in originales]
fallos += [f"Falta la miniatura {c}/{e['id']}.webp: pipeline/miniaturas.py" for e in usados for c in CUERPOS
           if "--sin-miniaturas" not in sys.argv and not (HERE / "miniaturas" / c / f"{e['id']}.webp").exists()]
fallos += sorted({f"Falta traducir: {m['label']}" for e in usados for m in e["mistakes"] if m["label"] not in errores_es})
if fallos:
    sys.exit("\n".join(fallos))

base = f"3d/{fuente['commit'][:7]}"
shutil.rmtree(OUT / "3d", ignore_errors=True)  # todo lo de esta carpeta sale de aquí
archivos = {f"skins/{c}.jpg" for c in CUERPOS}
for e in usados:
    for cuerpo in CUERPOS:
        clip = f"clips/{e['id']}-{cuerpo}.bin"
        h = cabecera(datos / clip)
        rig = f"rigs/{h['rig']}"
        if hashlib.sha256((datos / f"{rig}.bin").read_bytes()).hexdigest() != h["rigHash"]:
            sys.exit(f"{clip} no corresponde a su cuerpo {h['rig']}")
        equipo = [h[k] for k in ("prop", "stationary") if h.get(k)] + [p[0] for p in h.get("pieces", [])] + h.get("rigid", [])
        archivos |= {clip} | {f"{r}.{x}" for r in [rig, *(f"equipment/{q}" for q in equipo)] for x in ("bin", "json")}
for a in sorted(archivos):
    (OUT / base / a).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(datos / a, OUT / base / a)
# Las dos licencias (MIT) tienen que acompañar a los archivos.
shutil.copyfile(repo / "LICENSE", OUT / base / "LICENSE.txt")
shutil.copyfile(datos / "equipment/gym3d-LICENSE.txt", OUT / base / "gym3d-LICENSE.txt")

# Miniaturas: la ruta cambia si cambia alguna, porque también se guardan para siempre en el móvil.
minis = [HERE / "miniaturas" / c / f"{e['id']}.webp" for e in sorted(usados, key=lambda e: e["id"]) for c in CUERPOS]
minis = [m for m in minis if m.exists()]
base_minis = "media/3d-" + hashlib.sha256(b"".join(hashlib.sha256(m.read_bytes()).digest() for m in minis)).hexdigest()[:8]
for vieja in (OUT / "media").glob("3d-*"):
    shutil.rmtree(vieja)
for m in minis:
    destino = OUT / base_minis / m.parent.name / m.name
    destino.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(m, destino)

salida = dict(version=1, base=base, minis=base_minis, ejercicios={i: dict(
    clip=c, musculos=[m["share"] for m in originales[c]["muscles"]],
    errores=[dict(id=m["id"], zona=m["region"], texto=errores_es[m["label"]]) for m in originales[c]["mistakes"]],
    **(dict(repetido=True) if i in revision["repetidos"] else {}),
) for i, c in pares.items()})
with open(OUT / "tresd.json", "w", encoding="utf-8") as f:
    json.dump(salida, f, ensure_ascii=False, separators=(",", ":"))

mb = sum(p.stat().st_size for p in (OUT / base).rglob("*") if p.is_file()) / 1e6
print(f"3D: {len(pares)} ejercicios del catálogo con {len(usados)} movimientos, {len(archivos)} archivos, {mb:.1f} MB en {base}, y {len(minis)} miniaturas")
pendientes = [c for c in por_clip if c in revision["fallos"]]
print(f"Con fallos conocidos, a la espera de su corrección: {len(pendientes)}")
