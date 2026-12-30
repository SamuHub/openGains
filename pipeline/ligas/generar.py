"""Genera las ligas de cada ejercicio y comprueba que son coherentes.

Uso: python3 -I pipeline/ligas/generar.py            (desde la raíz; escribe pipeline/ligas/salida/ligas.json)
"""
import json, sys
from bisect import bisect_right
from pathlib import Path
AQUI = Path(__file__).resolve().parent; sys.path.insert(0, str(AQUI))
import criterio as C, asignar as A  # noqa: E402
RAIZ = AQUI.parents[1]; CAT = RAIZ / "apps/web/public/catalogo"
carga = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))

# --- anclas suavizadas: que pesar más nunca baje el corte
CENTRO = {"male": [56, 62.5, 70, 78.5, 88, 99, 112.5, 128], "female": [45, 49.5, 54.5, 60, 66, 72.5, 80, 92]}
CLASES = {"male": ["59kg", "66kg", "74kg", "83kg", "93kg", "105kg", "120kg", "120+kg"], "female": ["47kg", "52kg", "57kg", "63kg", "69kg", "76kg", "84kg", "84+kg"]}

def creciente(vals, pesos):
    """Regresión monótona (PAVA) ponderada por el tamaño de la muestra."""
    b = []
    for v, w in zip(vals, pesos):
        b.append([v, w, 1])
        while len(b) > 1 and b[-2][0] > b[-1][0]:
            v2, w2, n2 = b.pop(); v1, w1, n1 = b.pop(); b.append([(v1 * w1 + v2 * w2) / (w1 + w2), w1 + w2, n1 + n2])
    return [round(v, 2) for v, _, n in b for _ in range(n)]

def anclas():
    out = {}
    for l, sx in carga(AQUI / "anclas.json")["anclas"].items():
        out[l] = {}
        for s, filas in sx.items():
            filas = sorted(filas, key=lambda r: CLASES[s].index(r["clase"]))
            cols = [creciente([r["p"][k] for r in filas], [r["n"] for r in filas]) for k in range(6)]
            out[l][s] = {"pc": [CENTRO[s][CLASES[s].index(r["clase"])] for r in filas], "p": [list(z) for z in zip(*cols)], "n": sum(r["n"] for r in filas)}
    return out

def corte_ancla(an, l, s, pc):
    t = an[l][s]; xs = t["pc"]
    if pc <= xs[0]: return t["p"][0]
    if pc >= xs[-1]: return t["p"][-1]
    i = bisect_right(xs, pc); a = (pc - xs[i-1]) / (xs[i] - xs[i-1])
    return [u + (v - u) * a for u, v in zip(t["p"][i-1], t["p"][i])]

def fuera(x, a):
    i = x["id"]
    if A.REPS_ID.get(i) or i in A.FIJOS: return None
    if x["material"] == "Banda elástica": return "banda"
    if i in A.FUERA_ID: return A.FUERA_ID[i]
    if x["registro"] == "distancia_tiempo": return "cardio"
    for k, p in A.FUERA:
        if p.search(a): return k

def asigna(x):
    a = (x["alias"][0] if x["alias"] else x["nombre"]).lower().replace("в°", "°"); i, r = x["id"], x["registro"]
    base = {"id": i}
    f = fuera(x, a)
    if A.REPS_ID.get(i): r = "reps"
    if f: return base | {"fuera": f}
    if i in A.MEDIDAS and r == "lastre": return base | {"mov": "medida", "tipo": "carga", "u": "kg", "peso": "lastre", "ancla": A.MEDIDAS[i], "f": 1, "c": 0, "fr": 1, "mult": 1, "tara": 0, "nivel": "medida", "matiz": ""}
    if i in A.AYUDA or r == "lastre" or x["material"] == "Lastre" and "pull up" in a:
        if i in A.AYUDA: mov, k, imp = ("fondos" if "dip" in a else "dominada"), 1, "ayuda"
        else:
            mov, k = next((m, k) for p, m, k in A.LASTRE if p.search(a)); imp = "lastre"
            if i == "f-3290": mov, k = "dominada_una", 1
        if mov in C.ESCALAS: return base | {"mov": mov, "tipo": "escala", "u": "reps", "peso": None, "nivel": "aproximada"}
        anc, ff, c, fr, niv, fu, pq = C.CUERPO[mov]
        if "chin" in a and mov == "dominada": anc = "chinup"
        return base | {"mov": mov, "tipo": "carga", "u": "kg", "peso": imp, "ancla": anc, "f": round(ff * k, 3), "c": c, "fr": fr, "mult": C.PESO[imp][1], "tara": 0,
                       "nivel": niv if k == 1 and imp == "lastre" else "aproximada", "matiz": "" if k == 1 else "variante más dura" if k < 1 else "variante algo más fácil"}
    if r == "tiempo":
        m = next((m for p, m in A.TIEMPO if p.search(a)), None)
        return base | ({"mov": m, "tipo": "escala", "u": "s", "peso": None, "nivel": C.TIEMPOS[m][2]} if m else {"error": a})
    if r == "reps":
        if i in A.REPS_ID and A.REPS_ID[i]: q = A.REPS_ID[i]; m, k, fo = (q[0], 1, q[1]) if isinstance(q, tuple) else (q, 1, None)
        else: m, k, fo = next(((m, k, fo) for p, m, k, fo in A.REPS if m and p.search(a)), (None, None, None))
        if not m: return base | {"error": a}
        if m in C.ESCALAS: return base | {"mov": m, "tipo": "escala", "u": "reps", "peso": None, "nivel": "aproximada"}
        anc, ff, c, fr, niv, fu, pq = C.CUERPO[m]
        if fo: fr, ff = fo[0], fo[1]
        elif k != 1: ff = ff * k
        return base | {"mov": m, "tipo": "carga", "u": "reps", "peso": "nada", "ancla": anc, "f": round(ff, 3), "c": c, "fr": fr, "mult": 0, "tara": 0, "nivel": niv if not fo and k == 1 else "aproximada", "matiz": ""}
    imp = A.material(x, a)
    if i in A.MEDIDAS: return base | {"mov": "medida", "tipo": "carga", "u": "kg", "peso": "bar", "ancla": A.MEDIDAS[i], "f": 1, "c": 0, "fr": 0, "mult": 1, "tara": 0, "nivel": "medida", "matiz": ""}
    m, k, n = A.FIJOS[i] if i in A.FIJOS else next(((m, k, n) for p, m, k, n in A.KG if m and p.search(a)), (None, 1, ""))
    if m == "remo_maquina": m = "remo_barra" if imp.startswith(("disc", "land")) and "supported" not in a and "hammer" not in a else "remo_polea"
    if not m: return base | {"error": a}
    if m == "remo_polea" and imp.startswith("disc"): imp_f = "maq" + imp[4:]
    else: imp_f = imp.replace("trin", "disc")
    anc, fs, nivs, fu, pq = C.MOV[m]
    ff = fs.get(imp_f)
    if ff is None and imp_f[-1] == "1":
        b = fs.get(imp_f[:-1] + ("2" if imp_f == "db1" else "")) or fs.get(imp_f[:-1]); ff = b and b * (.55 if imp_f in ("maq1", "disc1", "sm1") else .5)
    if ff is None: ff = {"db2": fs.get("dbg"), "dbg": fs.get("db2") and fs["db2"] * .6, "pol2": fs.get("pol"), "pol": fs.get("pol2"), "disc": fs.get("maq"), "maq": fs.get("disc"), "land": fs.get("bar"), "plato": fs.get("dbg"), "hex": fs.get("bar")}.get(imp_f)
    if ff is None: return base | {"error": f"{a} · {m} sin {imp_f}"}
    k2, n2 = A.inestable(a, m)
    return base | {"mov": m, "tipo": "carga", "u": "kg", "peso": imp, "ancla": anc, "f": round(ff * k * k2, 3), "c": 0, "fr": 0, "mult": C.PESO[imp][1], "tara": C.PESO[imp][2],
                   "nivel": nivs.get(imp_f, "aproximada") if .85 <= k * k2 <= 1.1 else "aproximada", "matiz": ", ".join([q for q in [n] if q] + n2)}

def cortes(e, an, s, pc):
    """Lo que hay que apuntar para entrar en cada liga: kilos a una repetición, repeticiones o segundos."""
    if e["tipo"] == "escala":
        if e["mov"] in C.TIEMPOS: return C.TIEMPOS[e["mov"]][0 if s == "male" else 1]
        h, m = C.ESCALAS[e["mov"]][:2]
        return h if s == "male" else [max(1, round(v * m)) for v in h]
    t = [e["f"] * (v + e["c"] * pc) for v in corte_ancla(an, e["ancla"], s, pc)]
    if e["mult"] == 0: return [max(1, 30 * (v / (e["fr"] * pc) - 1)) for v in t]
    return [(v - e["fr"] * pc - e["tara"]) / e["mult"] for v in t]

def todo():
    cat = carga(CAT / "catalogo.json")["ejercicios"]; t3 = carga(CAT / "tresd.json")["ejercicios"]; an = anclas()
    return cat, t3, an, [asigna(x) for x in cat]

if __name__ == "__main__":
    cat, t3, an, ligas = todo()
    malos = [e for e in ligas if "error" in e]
    print("sin asignar:", len(malos)); [print("  ", e["id"], e["error"]) for e in malos]
    (AQUI / "salida").mkdir(exist_ok=True)
    (AQUI / "salida/ligas.json").write_text(json.dumps({"anclas": an, "ejercicios": ligas}, ensure_ascii=False), encoding="utf-8")
