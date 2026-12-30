# Colaborar

Issues and pull requests in English are welcome too.

## Puesta en marcha

Node 20.19 o posterior, npm 10 (el npm 9 de Debian falla con los workspaces: usa `npx -y npm@10 install`) y Python 3.13.

```bash
npm install
npm run datos      # descarga los ejercicios (300 MB) y genera el catálogo
(cd apps/nutricion && python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt)
docker run -d --name opengains-pruebas --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD=pruebas -e POSTGRES_DB=opengains -p 127.0.0.1:55432:5432 postgres:16 -c fsync=off
npm run dev        # http://localhost:5173, con la API en el 8787 y la comida en el 8000
```

`npm run dev` prepara la base y entra solo con la cuenta `yo@ejemplo.es` (`AUTH_DEV_EMAIL` la cambia). Esa base vive en memoria: se vacía al parar el contenedor.

## Pruebas

```bash
npm run typecheck
TEST_DATABASE_URL=postgres://postgres:pruebas@127.0.0.1:55432/opengains npm test    # sin la variable, solo las que no usan Postgres
(cd apps/nutricion && ENVIRONMENT=test .venv/bin/python -m pytest -q)
npm run build && python scripts/e2e/todo.py /tmp/capturas                         # recorridos con navegador, con Playwright y Chromium
```

`scripts/e2e/todo.py /tmp/capturas flujo ligas --claro` lanza solo esos, con el tema claro. Las capturas se miran: un recorrido en verde no dice si algo se ve mal.

## Cómo está hecho

- `packages/core`: las cuentas (progresión, ligas, gasto, carreras) y el protocolo de sincronización, en funciones puras y con pruebas.
- `apps/web`: React, instalable. Escribe primero en el móvil (IndexedDB) y sincroniza después. El sistema visual está en [DESIGN.md](DESIGN.md).
- `apps/api`: Hono y PostgreSQL. Cuentas, sincronización, entregas entre parejas, datos del iPhone y avisos.
- `apps/nutricion`: FastAPI. Alimentos, comidas, plan y peso, en el esquema `nutricion` de la misma base. `importar/` carga los alimentos.
- `pipeline`: genera el catálogo de ejercicios, los datos del 3D y las ligas. Lo que se corrige a mano está en `pipeline/review/` y `pipeline/traducciones/`.

El vocabulario del código está en [GLOSSARY.md](GLOSSARY.md). Si cambias la API de comida, `npm run tipos:nutricion` rehace sus tipos.

## Reglas de la casa

1. La interfaz, los comentarios y la documentación van en español, con frases normales.
2. Lo que se apunta no se pierde: todo tiene que funcionar sin conexión y aguantar que se cierre la app a mitad.
3. Cada persona solo llega a sus datos. Lo compartido entre parejas pasa por `apps/api/src/compartido.ts` y las entregas.
4. Una migración publicada no se edita: se añade otra (`apps/api/src/db.ts`, `apps/nutricion/alembic/versions/`).
5. Nada de imágenes, vídeos o datos sin una licencia que permita publicarlos, ni de datos de personas reales.

## Seguridad

Si encuentras un fallo de seguridad, no abras un issue: usa *Security › Report a vulnerability* en GitHub.
