# La API. Se construye desde la raíz: docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY packages/core packages/core
COPY apps/api apps/api
RUN npm -w @opengains/api run build

# Cada fichero lleva dentro sus dependencias: la imagen final no necesita node_modules.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY --from=build /app/apps/api/dist/*.mjs ./
USER node
EXPOSE 8787
CMD ["node", "server.mjs"]
