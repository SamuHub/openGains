"""Comprueba que las ligas son coherentes entre sí. Uso: python3 -I pipeline/ligas/comprobar.py (sale con error si algo falla)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import criterio as C, asignar as A, generar as G  # noqa: E402

cat, t3, an, ligas = G.todo()
E = {e["id"]: e for e in ligas}; X = {x["id"]: x for x in cat}
PESOS = {"male": range(50, 131, 5), "female": range(42, 106, 4)}
malos, n = [], 0

def ok(c, *t):
    global n
    n += 1
    if not c: malos.append(" ".join(map(str, t)))

# 1. Todos tienen liga o un motivo para no tenerla
for e in ligas: ok("mov" in e or e.get("fuera") in C.FUERA, "sin asignar", e)
for d in (A.UNA_MANO, A.UNA_DOS, A.DOS_Y_UNI, A.DOS_POLEAS, A.UNA_POLEA, A.UNA_MAQ, A.DISCOS, A.LANDMINE, A.TRINEO, A.AYUDA, A.MEDIDAS, A.REPS_ID, A.FIJOS, A.FUERA_ID):
    for i in d: ok(i in X or i.startswith("f-"), "no existe", i)  # las f- sin 3D no entran en el catálogo
ok(sum(e.get("nivel") == "medida" for e in ligas) == sum(i in X for i in A.MEDIDAS), "medidas")

con = [e for e in ligas if "mov" in e]
for e in con:
    for s, pcs in PESOS.items():
        ant = None
        for pc in pcs:
            c = [q * (-1 if e["peso"] == "ayuda" else 1) for q in G.cortes(e, an, s, pc)]  # con ayuda, menos kilos es más fuerza
            # 2. Cada liga pide más que la anterior (en repeticiones puede empatar en 1)
            ok(all(a < b or a == b == 1 for a, b in zip(c, c[1:])), "no crece", e["id"], e["mov"], s, pc, [round(q, 1) for q in c])
            if e["u"] == "kg" and not e["fr"]:
                # 3. El corte más bajo es un peso de verdad y pesar más nunca lo baja
                # (en multipower y landmine la barra sola ya puede valer Bronce a quien pesa poco)
                ok(c[0 if not e["tara"] else 2] > 0, "corte sin peso", e["id"], e["mov"], s, pc, round(c[0], 1))
                ok(ant is None or all(a <= b + .01 for a, b in zip(ant, c)), "baja al pesar más", e["id"], s, pc)
                ant = c
    # 4. Con el mismo peso corporal, a una mujer no se le pide más que a un hombre
    if e["u"] == "kg":
        for pc in (55, 65, 75, 90):
            h, m = G.cortes(e, an, "male", pc), G.cortes(e, an, "female", pc)
            if e["peso"] == "ayuda": h, m = m, h
            ok(all(b <= a + .01 for a, b in zip(h, m)), "mujer > hombre", e["id"], e["mov"], pc)

# 5. Relaciones entre ejercicios: en carga total, para varios pesos corporales y los dos sexos
def total(i, s, pc, k=2):
    e = E[i]; return G.cortes(e, an, s, pc)[k] * e["mult"] + e["tara"] + e["fr"] * pc
def orden(por, *ids):
    ids = [i for i in ids if i in E]
    for s, pcs in PESOS.items():
        for pc in pcs:
            v = [total(i, s, pc) for i in ids]
            ok(all(a > b for a, b in zip(v, v[1:])), por, s, pc, list(zip(ids, [round(q) for q in v])))
orden("banca: plano > inclinado > inclinado alto", "f-0025", "f-0047", "t-barbell-high-incline-bench-press")
orden("banca: barra > multipower > mancuernas > aperturas", "f-0025", "f-0748", "f-0289", "f-0308")
orden("banca: normal > cerrado > JM", "f-0025", "f-0030", "f-0052")
orden("banca > militar > elevación lateral > pájaros", "f-0025", "t-barbell-overhead-press", "f-0334", "f-0380")
orden("sentadilla: baja > alta > frontal > sobre la cabeza", "f-1435", "f-0043", "f-0042", "f-0069")
orden("prensa > hack > sentadilla > zancada > búlgara", "f-0739", "f-0743", "f-0043", "f-0054", "f-0099")
orden("peso muerto: parcial > normal > rumano > una pierna", "f-0074", "f-0032", "f-0085", "f-1756")
orden("peso muerto > sentadilla > banca > militar", "f-0032", "f-0043", "f-0025", "t-barbell-overhead-press")
orden("remo libre > remo en polea > con cuerda", "f-0027", "f-0861", "f-1323")
orden("jalón > jalón tras nuca > brazos estirados", "f-0198", "f-0205", "f-0238")
orden("curl barra > mancuernas > Scott > invertido", "f-0031", "f-0294", "f-1647", "f-0429")
orden("tríceps: barra en polea > cuerda > patada", "f-0201", "f-0200", "f-0333")
orden("curl de muñeca: flexión > extensión", "f-0126", "f-0082")
orden("contractor > pájaros en máquina", "f-0596", "f-0602")
orden("cuádriceps e isquios: extensión > curl femoral", "f-0585", "f-0599")
orden("dominada > ancha > muscle-up > una mano", "f-0652", "f-1429", "f-0631", "f-0638")
orden("fondos: paralelas > anillas > imposibles", "f-0251", "f-0677", "f-3289")

# 6. Un lado: entre el 45 % y el 60 % de los dos en máquina o polea; con mancuernas, hasta el 70 % (apoyo de la otra mano)
for mov, (_, f, *_r) in C.MOV.items():
    for uno, dos, mx in (("maq1", "maq", .85), ("disc1", "disc", .60), ("pol1", "pol2", .60), ("db1", "db2", .70), ("sm1", "sm", .60)):
        if uno in f and dos in f and mov != "giro_peso": ok(.42 <= f[uno] / f[dos] <= mx, "un lado", mov, uno, round(f[uno] / f[dos], 2))
    if "pol1" in f and "pol2" not in f and "pol" in f: ok(.42 <= f["pol1"] / f["pol"] <= 1, "un lado", mov, "pol", round(f["pol1"] / f["pol"], 2))
    if "db2" in f and "bar" in f: ok(f["db2"] <= f["bar"], "mancuernas >= barra", mov)
# 7. Sin peso: la versión más dura pide menos repeticiones
def reps(i, s="male", pc=80, k=2): return G.cortes(E[i], an, s, pc)[k]
for por, *ids in (("flexiones", "f-0659", "f-3211", "f-0493", "f-0662", "f-0279", "f-0725"), ("piernas", "t-suspension-squat", "t-bodyweight-squat", "f-3470", "t-bulgarian-split-squat", "f-1759"),
                  ("abdomen colgado", "f-0274", "f-0620", "t-hanging-knee-raises", "f-0475"), ("rueda", "f-0857", "f-0796"), ("remos", "f-2300", "f-0499", "f-2298", "t-suspension-single-arm-row")):
    ids = [i for i in ids if i in E]; v = [reps(i) for i in ids]; ok(all(a > b for a, b in zip(v, v[1:])), por, list(zip(ids, [round(q) for q in v])))

print(f"{n} comprobaciones, {len(malos)} fallos")
for m in malos[:60]: print("  ", m)
sys.exit(bool(malos))
