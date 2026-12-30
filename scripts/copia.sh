#!/usr/bin/env bash
# Copia de la base en copias/: cuentas, entrenos, comida, peso y catálogo de alimentos.
#   scripts/copia.sh            hace una copia
#   Para restaurarla:
#   docker compose stop api nutricion && docker compose exec -T db pg_restore -U opengains -d opengains --clean --if-exists < copias/…dump && docker compose start api nutricion
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
umask 077; mkdir -p copias
f="copias/$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$f.parte"' EXIT
docker compose exec -T db pg_dump -U opengains -d opengains -Fc > "$f.parte"
docker compose exec -T db pg_restore --list < "$f.parte" > /dev/null
mv "$f.parte" "$f"; echo "$f"
