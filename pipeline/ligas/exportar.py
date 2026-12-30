"""Escribe las ligas para la app y los casos de prueba del núcleo.

Uso: python3 -I pipeline/ligas/exportar.py
 → apps/web/public/catalogo/ligas.json (no va a git, como el resto del catálogo)
 → packages/core/src/ligas.casos.json (sí va: comprueba que TypeScript y Python dan lo mismo)
"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); sys.dont_write_bytecode = True
import criterio as C, generar as G  # noqa: E402

POR_DEFECTO = {"f": 1, "c": 0, "fr": 0, "mult": 1, "tara": 0}

def medida(e, an):
    out = {"u": e["u"], "nivel": e["nivel"]}
    if e["peso"] and C.PESO[e["peso"]][0]: out["peso"] = e["peso"]
    if e["tipo"] == "escala": return out | {"esc": [G.cortes(e, an, s, 70) for s in ("male", "female")]}
    return out | {"ancla": e["ancla"]} | {k: e[k] for k, v in POR_DEFECTO.items() if e[k] != v}

def valor(e, kg, r, s, pc):
    """La misma cuenta que valorLiga en core/ligas.ts, escrita aparte para poder compararlas."""
    if e["tipo"] == "escala": return s if e["u"] == "s" else r
    propio = e["fr"] * pc
    if e["mult"] == 0: return propio * (1 + r / 30)
    n = r if propio else min(r, 12)
    return max(0, e["mult"] * kg + e["tara"] + propio) * (1 if n <= 1 else 1 + n / 30)

def rango(e, an, sexo, pc, v):
    if e["tipo"] == "escala": t = G.cortes(e, an, sexo, pc)
    else: t = [e["f"] * (x + e["c"] * pc) for x in G.corte_ancla(an, e["ancla"], sexo, pc)]
    k = sum(v >= x - 1e-9 for x in t)
    if k == 6: return 18
    a = t[k - 1] if k else t[0] / 2
    return k * 3 + max(0, min(2, int((v - a) / (t[k] - a) * 3 + 1e-9)))

if __name__ == "__main__":
    cat, _, an, ligas = G.todo()
    con = [e for e in ligas if "mov" in e]; medidas = {e["id"]: medida(e, an) for e in con}
    limpio = {a: {s: {k: t[k] for k in ("pc", "p")} for s, t in sx.items()} for a, sx in an.items()}
    pesos = {k: v[0] for k, v in C.PESO.items() if v[0]}
    datos = {"anclas": limpio, "pesos": pesos, "ejercicios": medidas}
    sal = G.CAT / "ligas.json"; sal.write_text(json.dumps(datos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # Un ejercicio de cada forma de medir: así los casos no crecen con el catálogo.
    vistos, elegidos = set(), []
    for e in con:
        clave = (e["tipo"], e["u"], e["peso"], e.get("ancla"), bool(e.get("c")), bool(e.get("fr")))
        if clave not in vistos: vistos.add(clave); elegidos.append(e)
    casos = [[e["id"], s, pc, kg, r, seg, rango(e, an, s, pc, v)]
             for e in elegidos for s, pc in (("male", 75), ("male", 101.3), ("female", 58.4))
             for kg, r, seg in ((5, 8, 20), (22.5, 1, 45), (60, 5, 90), (90, 15, 150), (180, 3, 400)) if (v := valor(e, kg, r, seg, pc)) > 0]
    usa = {medidas[e["id"]].get("ancla") for e in elegidos}
    (G.RAIZ / "packages/core/src/ligas.casos.json").write_text(json.dumps({"anclas": {a: t for a, t in limpio.items() if a in usa}, "pesos": {},
        "ejercicios": {e["id"]: medidas[e["id"]] for e in elegidos}, "casos": casos}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{sal}: {len(medidas)} ejercicios con liga, {sal.stat().st_size / 1e3:.0f} KB; {len(casos)} casos de {len(elegidos)} ejercicios")
