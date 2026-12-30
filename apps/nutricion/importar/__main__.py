"""Descarga alimentos con licencia abierta y los guarda en el catálogo, para buscarlos por nombre o por código de barras.

    docker compose run --rm alimentos                 todo: 1,6 GB de descarga, que se borran al terminar
    docker compose run --rm alimentos --fuente usda   solo los básicos del USDA (10 MB, con los nombres en inglés)

De Open Food Facts entran los productos que se venden en los países de --paises. Se puede repetir para ponerlo al día: actualiza
lo que ya estaba y no toca lo que cada persona ha apuntado.
"""
from __future__ import annotations

import argparse
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

from importar.catalogo import FoodEtl, SourcePaths, SourceValidationError
from src.settings import get_settings

OFF = "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"
USDA = (
    "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip",
    "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-04-30.zip",
)


def descargar(url: str, carpeta: Path) -> Path:
    destino = carpeta / url.rsplit("/", 1)[1]
    if destino.is_file():
        print(f"{destino.name}: ya estaba", flush=True)
        return destino
    parcial = destino.with_suffix(".parte")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "opengains-importar/1"}), timeout=60) as r, parcial.open("wb") as f:
        total, leido, aviso = int(r.headers.get("Content-Length") or 0), 0, 0
        while trozo := r.read(1 << 20):
            f.write(trozo)
            leido += len(trozo)
            if leido - aviso >= 100 << 20:
                aviso = leido
                print(f"{destino.name}: {leido >> 20} de {total >> 20} MB", flush=True)
    if total and leido != total:
        raise SourceValidationError(f"{destino.name} ha llegado a medias: {leido} de {total} bytes")
    parcial.rename(destino)
    print(f"{destino.name}: descargado", flush=True)
    return destino


def main() -> int:
    parser = argparse.ArgumentParser(prog="importar", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fuente", choices=("todo", "off", "usda"), default="todo")
    parser.add_argument("--paises", default="en:spain,en:european-union", help="etiquetas de país de Open Food Facts, separadas por comas")
    parser.add_argument("--carpeta", type=Path, help="dónde dejar las descargas y conservarlas; sin ella, se borran al terminar")
    args = parser.parse_args()

    carpeta = args.carpeta or Path(tempfile.mkdtemp(prefix="alimentos-"))
    carpeta.mkdir(parents=True, exist_ok=True)
    paises = frozenset(p.strip().casefold() for p in args.paises.split(",") if p.strip())
    try:
        # Primero lo pequeño: a los pocos segundos ya hay algo que buscar.
        for fuente in ("usda", "off") if args.fuente == "todo" else (args.fuente,):
            rutas = SourcePaths(
                open_food_facts=descargar(OFF, carpeta) if fuente == "off" else None,
                usda=tuple(descargar(u, carpeta) for u in USDA) if fuente == "usda" else (),
            )
            r = FoodEtl(database_url=get_settings().database_url, paths=rutas, countries=paises).run(fuente)
            print(f"{fuente}: {r.inserted} nuevos, {r.updated} actualizados, {r.skipped} de fuera, {r.invalid} sin datos suficientes", flush=True)
    except (SourceValidationError, OSError) as e:
        print(f"No se ha podido: {e}", file=sys.stderr)
        return 2
    finally:
        if not args.carpeta:
            shutil.rmtree(carpeta, ignore_errors=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
