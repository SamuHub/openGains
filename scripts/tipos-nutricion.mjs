// Genera apps/web/src/servicios/nutricion.gen.ts desde el OpenAPI de FastAPI (apps/nutricion).
// Uso: npm run tipos:nutricion            regenera el archivo
//      npm run tipos:nutricion -- --comprobar   falla si el archivo no está al día
// Necesita el venv de apps/nutricion (ver CONTRIBUTING.md).
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const nutricion = `${raiz}apps/nutricion`;
const destino = `${raiz}apps/web/src/servicios/nutricion.gen.ts`;

const esquema = JSON.parse(execFileSync(`${nutricion}/.venv/bin/python`, ["-I", "scripts/exportar_openapi.py"], {
  cwd: nutricion, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
}));
const ast = await openapiTS(esquema, { alphabetize: true });
const cabecera = "// Generado por scripts/tipos-nutricion.mjs desde el OpenAPI de apps/nutricion. No editar a mano.\n\n";
const texto = cabecera + astToString(ast);

if (process.argv.includes("--comprobar")) {
  let actual = "";
  try { actual = readFileSync(destino, "utf8"); } catch { /* no existe */ }
  if (actual !== texto) {
    console.error("nutricion.gen.ts no está al día con el OpenAPI de apps/nutricion: ejecuta npm run tipos:nutricion");
    process.exit(1);
  }
  console.log("nutricion.gen.ts al día.");
} else {
  writeFileSync(destino, texto);
  console.log(`Escrito ${destino}`);
}
