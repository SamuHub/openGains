#!/usr/bin/env bash
# Mapa de fondo para las rutas: el trozo que elijas del mapa mundial de Protomaps (datos de OpenStreetMap), hasta el zoom 15.
#   scripts/mapa.sh oeste,sur,este,norte [AAAAMMDD] [carpeta]
#   scripts/mapa.sh -4.58,39.88,-3.05,41.17        la Comunidad de Madrid: unos 120 MB
# Queda en mapas/, de donde lo lee la instalación con Docker. Para desarrollar, la carpeta es apps/web/public/mapas.
# Las coordenadas del recuadro se sacan de https://bboxfinder.com. Sin mapa, las rutas se dibujan sin fondo.
set -Eeuo pipefail

VERSION=1.31.2
RECUADRO="${1:-}"
[[ "$RECUADRO" =~ ^-?[0-9.]+(,-?[0-9.]+){3}$ ]] || { echo "Uso: scripts/mapa.sh oeste,sur,este,norte [AAAAMMDD] [carpeta]" >&2; exit 1; }
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
salida="${3:-$raiz/mapas}"
fecha="${2:-}"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/opengains/pmtiles-$VERSION"

# SHA-256 de los archivos de la versión publicada en GitHub.
case "$(uname -m)" in
  aarch64|arm64)
    arq=arm64
    sha256=f8bd47e7ea866863489cad588fbaf2f31f42e5821f7a03f009b3769f05801cb1
    ;;
  x86_64)
    arq=x86_64
    sha256=3ed7dbf4ec2e6dfe5e25b6f70d1ffc932729f93c86db353bf514dd71010a312f
    ;;
  *) echo "Arquitectura no admitida: $(uname -m)" >&2; exit 1 ;;
esac

if [[ ! -x "$cache/pmtiles" ]]; then
  mkdir -p "$cache"
  paquete="go-pmtiles_${VERSION}_Linux_${arq}.tar.gz"
  base="https://github.com/protomaps/go-pmtiles/releases/download/v$VERSION"
  curl -fsSL -o "$cache/$paquete" "$base/$paquete"
  (cd "$cache" && printf '%s  %s\n' "$sha256" "$paquete" | sha256sum -c -)
  tar -xzf "$cache/$paquete" -C "$cache" pmtiles
fi

if [[ -z "$fecha" ]]; then
  fecha="$(curl -fsSL https://build-metadata.protomaps.dev/builds.json | python3 -c 'import json,sys; print(json.load(sys.stdin)[-1]["key"].split(".")[0])')"
fi

mkdir -p "$salida"
"$cache/pmtiles" extract "https://build.protomaps.com/$fecha.pmtiles" "$salida/mapa.pmtiles.tmp" \
  --bbox="$RECUADRO" --maxzoom=15 --download-threads=4
mv "$salida/mapa.pmtiles.tmp" "$salida/mapa.pmtiles"
# La app comprueba este archivo para saber si hay mapa y de qué fecha (las teselas guardadas van por fecha).
printf '{"fecha":"%s","recuadro":[%s],"zoomMax":15}\n' "$fecha" "$RECUADRO" > "$salida/mapa.json"
"$cache/pmtiles" show "$salida/mapa.pmtiles" | sed -n '1,20p'
echo "Mapa de Protomaps $fecha en $salida/mapa.pmtiles"
