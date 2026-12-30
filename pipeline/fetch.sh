#!/usr/bin/env bash
# Descarga en data-sources/ (fuera de git) lo que usa el catálogo, en los commits fijados en sources.json: los movimientos en
# 3D (unos 300 MB) y, de exercises-dataset, solo su fichero de datos y su licencia. Uso: pipeline/fetch.sh
set -euo pipefail
cd "$(dirname "$0")/.." && mkdir -p data-sources
dato() { python3 -I -c 'import json,sys; print(json.load(open("pipeline/sources.json"))[sys.argv[1]][sys.argv[2]])' "$1" "$2"; }

fuerza="data-sources/$(dato fuerza dir)" commit="$(dato fuerza commit)"
if [[ "$(cat "$fuerza/COMMIT" 2>/dev/null)" != "$commit" ]]; then
  mkdir -p "$fuerza/data"
  base="$(dato fuerza repo | sed 's#github.com#raw.githubusercontent.com#')/$commit"
  for f in data/exercises.json LICENSE; do curl -fsSL --retry 3 -o "$fuerza/$f" "$base/$f"; done
  echo "$commit" > "$fuerza/COMMIT"
fi
echo "ok  $fuerza @ ${commit:0:7}"

tresd="data-sources/$(dato tresd dir)" commit="$(dato tresd commit)"
if [[ "$(git -C "$tresd" rev-parse --verify -q HEAD 2>/dev/null)" != "$commit" || ! -f "$tresd/data/catalog.json" ]]; then
  [[ -d "$tresd/.git" ]] || git clone --quiet --filter=blob:none --no-checkout --depth 1 "$(dato tresd repo)" "$tresd"
  git -C "$tresd" sparse-checkout set --no-cone /data/ /LICENSE
  git -C "$tresd" fetch --quiet --depth 1 --filter=blob:none origin "$commit"
  git -C "$tresd" -c advice.detachedHead=false checkout --quiet "$commit"
fi
echo "ok  $tresd @ ${commit:0:7}"
