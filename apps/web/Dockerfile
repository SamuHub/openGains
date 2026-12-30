# La web, servida por nginx. Se construye desde la raíz: docker build -f apps/web/Dockerfile .
# El catálogo y los movimientos en 3D se descargan de sus repositorios, en los commits de pipeline/sources.json (unos 300 MB).
FROM python:3.13-alpine AS datos
RUN apk add --no-cache bash curl git
WORKDIR /app
COPY pipeline pipeline
RUN mkdir -p packages/core/src \
 && pipeline/fetch.sh \
 && python3 -I pipeline/build.py data-sources catalogo \
 && python3 -I pipeline/tresd.py data-sources catalogo \
 && mkdir -p apps/web/public && mv catalogo apps/web/public/catalogo \
 && python3 -I pipeline/ligas/exportar.py \
 && rm -rf data-sources

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
RUN npm ci --no-audit --no-fund
COPY packages/core packages/core
COPY apps/web apps/web
# De todo el catálogo, para construir solo hacen falta sus JSON: el service worker los guarda de antemano.
COPY --from=datos /app/apps/web/public/catalogo/*.json apps/web/public/catalogo/
RUN npm -w @opengains/web run build && rm -f apps/web/dist/assets/*.map

FROM nginx:stable-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/web/cabeceras.conf /etc/nginx/cabeceras.conf
COPY --from=datos /app/apps/web/public/catalogo /usr/share/nginx/html/catalogo
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
