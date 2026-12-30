"""Genera el catálogo de la app: los ejercicios que tienen 3D (TalktoFit 3D Exercises). Los que también están en
exercises-dataset toman de allí el nombre original, el material, los músculos y los pasos. Sus imágenes y GIF son de Gym
visual, con otras condiciones, y no se usan ni se descargan.

Uso:  python3 -I pipeline/build.py data-sources apps/web/public/catalogo

Salida (no va a git):
  catalogo.json   ejercicios en el esquema común
  taxonomia.json  músculos canónicos, regiones del mapa y materiales
Revisión: pipeline/review/variantes.auto.json (agrupado automático) + variantes.json (correcciones a mano)
"""
import collections
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from taxonomy import MAPEO, MUSCULOS, REGION_EXTRA, norm_termino, resolver_gemelo, resolver_hombro  # noqa: E402

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
HERE = Path(__file__).resolve().parent
REV, TRAD = HERE / "review", HERE / "traducciones"


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


# ----------------------------------------------------------------------------- fuentes
fuerza = load(SRC / "exercises-dataset/data/exercises.json")
revision_3d = load(REV / "tresd.json")
con_3d = {i for i in revision_3d["ejercicios"] if i not in revision_3d["repetidos"]}
fuentes = load(HERE / "sources.json")
originales_3d = {e["id"]: e for e in load(SRC / fuentes["tresd"]["dir"] / "data/catalog.json")}
nuevos_3d = load(TRAD / "tresd-nuevos.json")["ejercicios"]
nombres_f = {}
for p in sorted(TRAD.glob("fuerza-nombres-*.json")):
    nombres_f.update(load(p))

# ----------------------------------------------------------------------------- normalización
MATERIAL = {
    "body weight": "Peso corporal", "body only": "Peso corporal", "dumbbell": "Mancuernas", "cable": "Polea",
    "barbell": "Barra", "olympic barbell": "Barra", "leverage machine": "Máquina", "band": "Banda elástica",
    "resistance band": "Banda elástica", "resistance_band": "Banda elástica", "loop_band": "Banda elástica",
    "smith machine": "Multipower", "kettlebell": "Kettlebell", "weighted": "Lastre", "stability ball": "Fitball",
    "exercise ball": "Fitball", "ez barbell": "Barra Z", "assisted": "Asistido", "sled machine": "Prensa",
    "medicine ball": "Balón medicinal", "rope": "Cuerda", "roller": "Rodillo", "foam roll": "Rodillo",
    "bosu ball": "Bosu", "wheel roller": "Rueda abdominal", "upper body ergometer": "Ergómetro",
    "skierg machine": "Ergómetro", "hammer": "Mazo", "stationary bike": "Bicicleta estática", "tire": "Neumático",
    "trap bar": "Barra hexagonal", "elliptical machine": "Elíptica", "stepmill machine": "Escaladora",
    "flat_bench": "Banco", "suspension_trainer": "TRX", "other": "Otro",
}
SIN_PESO = {"Peso corporal", "Banda elástica", "Fitball", "Bosu", "Rodillo", "Cuerda", "Rueda abdominal", "Asistido",
            "TRX", "Banco", "Otro", "Elíptica", "Escaladora", "Bicicleta estática", "Ergómetro", "Neumático", "Mazo"}
RE_TIEMPO = re.compile(r"\bplank\b|\bhold\b|\bhang\b|l-sit|v-sit|march sit|isometric|handstand$|\blever$|planche$|"
                       r"maltese|\bflag$|farmers walk|stomach vacuum|wall sit", re.I)
RE_DISTANCIA = re.compile(r"\brun\b|\bwalk(ing)?\b(?! lunge)|stationary bike|elliptical|stepmill|ski ergometer|"
                          r"cycle cross trainer|hands bike|wind sprints", re.I)
RE_LASTRE = re.compile(r"pull-?up|chin-?up|\bchin\b|\bdips?\b|muscle.?up", re.I)
RE_UNI = re.compile(r"\bone (arm|leg|hand)|single (arm|leg)|\bunilateral\b|one legged|pistol", re.I)


def registro_fuerza(x, material):
    n = x["name"].lower()
    if x["body_part"] == "cardio" and RE_DISTANCIA.search(n):
        return "distancia_tiempo"
    if RE_TIEMPO.search(n) and not re.search(r"push-up|reps|raise|clean|snatch", n):
        return "tiempo"
    if material == "Asistido":
        return "asistencia"
    if RE_LASTRE.search(n) and "leg curl" not in n and material in ("Peso corporal", "Lastre"):
        return "lastre"
    return "reps" if material in SIN_PESO else "peso_reps"


def canon(terms, nombre_en):
    out = []
    for t in terms:
        for m in MAPEO.get(norm_termino(t), []):
            out += resolver_hombro(nombre_en) if m == "*hombro" else resolver_gemelo(nombre_en) if m == "*gemelo" else [m]
    return list(dict.fromkeys(out))


def regiones_extra(terms):
    return sorted({r for t in terms for r in REGION_EXTRA.get(norm_termino(t), [])})


# ----------------------------------------------------------------------------- construcción
ejercicios = []

for x in fuerza:
    if f"f-{x['id']}" not in con_3d:
        continue
    material = MATERIAL.get(x["equipment"], x["equipment"])
    prim_t, sec_t = [x["target"]], (x.get("secondary_muscles") or [])
    prim = canon(prim_t, x["name"])
    sec = [m for m in canon(sec_t, x["name"]) if m not in prim]
    ejercicios.append(dict(
        id=f"f-{x['id']}", origen="fuerza", nombre=nombres_f[x["id"]], alias=[x["name"]], tipo="fuerza",
        registro=registro_fuerza(x, material), principal=prim, secundarios=sec,
        regiones_extra=regiones_extra(prim_t + sec_t),
        articulaciones=[], material=material, dificultad=None, unilateral=bool(RE_UNI.search(x["name"])), estilo=None,
        descripcion=None, pasos=(x.get("instruction_steps") or {}).get("es") or [], consejos=[],
        media=None, atribucion="TalktoFit 3D Exercises (MIT) y exercises-dataset (MIT)"))

# Los que solo están en 3D: sin GIF; su imagen es la miniatura que pone tresd.py.
MUSCULO_3D = {
    "Chest": "pecho", "Front Delts": "deltoide_anterior", "Side Delts": "deltoide_lateral", "Rear Delts": "deltoide_posterior",
    "Traps": "trapecio", "Upper Back": "espalda_alta", "Lats": "dorsal", "Lower Back": "lumbar", "Biceps": "biceps",
    "Triceps": "triceps", "Forearms": "antebrazo", "Core": "abdomen", "Obliques": "oblicuos", "Glutes": "gluteo",
    "Abductors": "gluteo_medio", "Hip Flexors": "flexores_cadera", "Adductors": "aductores", "Quads": "cuadriceps",
    "Hamstrings": "isquiotibiales", "Calves": "gemelos", "Tibialis": "tibial", "Neck": "cuello",
}
for i, n in nuevos_3d.items():
    if n["material"] not in MATERIAL.values():
        sys.exit(f"{i}: material desconocido, {n['material']}")
    musculos = originales_3d[i]["muscles"]  # del que más trabaja al que menos
    prim = [MUSCULO_3D[musculos[0]["name"]]]
    sec = [m for m in dict.fromkeys(MUSCULO_3D[x["name"]] for x in musculos[1:] if x["share"] >= 0.5) if m not in prim]
    ejercicios.append(dict(
        id=f"t-{i}", origen="tresd", nombre=n["nombre"], alias=[originales_3d[i]["name"].lower()], tipo="fuerza",
        registro=n["registro"], principal=prim, secundarios=sec, regiones_extra=[], articulaciones=[], material=n["material"],
        dificultad=None, unilateral=n.get("unilateral", False), estilo=None, descripcion=None, pasos=n["pasos"], consejos=[],
        media=None, atribucion="TalktoFit 3D Exercises (MIT)"))

# nombres repetidos -> sufijo. El nombre limpio, para el que tiene 3D, que es el que sale primero.
principal_3d = con_3d
vistos = collections.Counter()
for e in sorted(ejercicios, key=lambda e: e["id"] not in principal_3d):
    vistos[e["nombre"]] += 1
    if vistos[e["nombre"]] > 1:
        e["nombre"] += f" (v. {vistos[e['nombre']]})"

por_nombre = {e["nombre"]: e for e in ejercicios}
for e in ejercicios:  # el sufijo también puede venir de la traducción
    limpio = re.sub(r" \(v\. \d+\)$", "", e["nombre"])
    otro = por_nombre.get(limpio)
    if limpio == e["nombre"] or e["id"] not in principal_3d or (otro and otro["id"] in principal_3d):
        continue
    if otro:
        otro["nombre"] = e["nombre"]
    e["nombre"] = limpio

# ----------------------------------------------------------------------------- variantes (semiautomático)
QUITAR = r"\b(barbell|dumbbells?|cable|lever|smith( machine)?|band|resistance band|kettlebells?|ez[- ]?bar(bell)?|olympic|" \
         r"weighted|assisted|self assisted|sled|medicine ball|exercise ball|stability ball|bosu ball|bodyweight|machine|" \
         r"seated|standing|lying|kneeling|incline|decline|one arm|single arm|two arm|alternate|alternating|close[- ]grip|" \
         r"wide[- ]grip|reverse[- ]grip|narrow|wide|neutral grip|parallel grip|hammer grip|palms? (in|up|down)|on|with|" \
         r"the|a|v\. ?\d|\(.*?\)|male|female|biceps|bicep|tricep|triceps)\b"


def clave(nombre_en):
    k = re.sub(QUITAR, " ", nombre_en.lower())
    k = re.sub(r"[^a-z ]", " ", k)
    return " ".join(k.split())


grupos = collections.defaultdict(list)
for e in ejercicios:
    grupos[clave(e["alias"][0])].append(e)
manual = load(REV / "variantes.json") if (REV / "variantes.json").exists() else {"mover": {}}
auto = {}
for k, es in sorted(grupos.items()):
    if len(es) < 2 or not k:
        continue
    base = min(es, key=lambda e: (len(e["alias"][0]), e["id"]))
    gid = "g-" + k.replace(" ", "-")
    auto[gid] = {"base": base["id"], "ejercicios": {e["id"]: e["nombre"] for e in es}}
    for e in es:
        e["grupo"] = gid
for eid, gid in manual.get("mover", {}).items():  # correcciones a mano: {"f-0025": "g-bench-press"}
    for e in ejercicios:
        if e["id"] == eid:
            e["grupo"] = gid
with open(REV / "variantes.auto.json", "w", encoding="utf-8") as f:
    json.dump(auto, f, ensure_ascii=False, indent=1)
    f.write("\n")

# ----------------------------------------------------------------------------- salida
OUT.mkdir(parents=True, exist_ok=True)
taxonomia = dict(
    musculos={k: dict(nombre=v[0], regiones=v[1], zona=v[2], patron=v[3]) for k, v in MUSCULOS.items()},
    materiales=sorted({e["material"] for e in ejercicios}),
)
with open(OUT / "taxonomia.json", "w", encoding="utf-8") as f:
    json.dump(taxonomia, f, ensure_ascii=False, separators=(",", ":"))
with open(OUT / "catalogo.json", "w", encoding="utf-8") as f:
    json.dump(dict(version=1, ejercicios=ejercicios), f, ensure_ascii=False, separators=(",", ":"))

print(f"{len(ejercicios)} ejercicios")
print("registro:", dict(collections.Counter(e["registro"] for e in ejercicios)))
print("grupos de variantes:", len(auto), "con", sum(len(g["ejercicios"]) for g in auto.values()), "ejercicios")
print("unilaterales:", sum(e["unilateral"] for e in ejercicios))
print("tamaño catalogo.json:", round((OUT / "catalogo.json").stat().st_size / 1024), "KB")
