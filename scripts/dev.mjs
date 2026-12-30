import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const raiz = new URL("../", import.meta.url);
const nutricion = new URL("apps/nutricion/", raiz);
const python = fileURLToPath(new URL(".venv/bin/python", nutricion));
const procesos = new Set();
let cerrando = false;

function parar(codigo) {
  if (cerrando) return;
  cerrando = true;
  process.exitCode = codigo;
  // Cada grupo incluye también los hijos de npm y del recargador de Uvicorn.
  for (const hijo of procesos) {
    if (!hijo.pid) continue;
    try {
      process.kill(-hijo.pid, "SIGTERM");
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  }
}

function lanzar(nombre, comando, args, cwd, env = process.env) {
  const hijo = spawn(comando, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  procesos.add(hijo);
  for (const canal of ["stdout", "stderr"]) {
    const lineas = createInterface({ input: hijo[canal], crlfDelay: Infinity });
    lineas.on("line", (linea) => process[canal].write(`[${nombre}] ${linea}\n`));
  }
  hijo.on("error", (error) => {
    console.error(`[${nombre}] No se pudo iniciar: ${error.message}`);
    procesos.delete(hijo);
    parar(1);
  });
  hijo.on("exit", (codigo) => {
    procesos.delete(hijo);
    parar(codigo ?? 1);
  });
}

process.on("SIGINT", () => parar(130));
process.on("SIGTERM", () => parar(143));

// La base de CONTRIBUTING.md, si no se indica otra en BASE_DATOS (usuario:clave@equipo:puerto/base).
const base = process.env.BASE_DATOS ?? "postgres:pruebas@127.0.0.1:55432/opengains";
const comun = { TZ: "Europe/Madrid", ENVIRONMENT: "development", AUTH_DEV_EMAIL: "yo@ejemplo.es", ...process.env };

lanzar("vite", "npm", ["-w", "@opengains/web", "run", "dev", "--", ...process.argv.slice(2)], raiz);
lanzar("api", "npm", ["-w", "@opengains/api", "run", "dev"], raiz, { ...comun, DATABASE_URL: `postgres://${base}` });
if (existsSync(python)) {
  const env = { ...comun, DATABASE_URL: `postgresql+psycopg2://${base}` };
  execFileSync(python, ["-m", "alembic", "upgrade", "head"], { cwd: nutricion, env, stdio: "inherit" });
  lanzar("comida", python, ["-m", "uvicorn", "src.main:app", "--port", "8000", "--reload"], nutricion, env);
} else {
  console.warn("[comida] No arranca: falta su entorno de Python. Créalo desde la raíz con:");
  console.warn("[comida] (cd apps/nutricion && python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt)");
}
