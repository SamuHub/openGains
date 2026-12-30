import { describe, expect, it } from "vitest";
import { claveNutricion, crearClienteConsultas, reintentar } from "./consultas";
import { crearClienteNutricion, ErrorNutricion, fetchConEspera, pedir } from "./nutricion";

const json = (cuerpo: unknown, estado = 200, cabeceras: Record<string, string> = {}) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json", ...cabeceras } });

/** Cliente con un fetch falso que apunta las URL pedidas. */
function cliente(responder: (req: Request) => Response | Promise<Response>) {
  const pedidas: string[] = [];
  const c = crearClienteNutricion({
    base: "http://localhost/api/nutricion",
    fetch: async (entrada) => {
      const req = entrada instanceof Request ? entrada : new Request(String(entrada));
      const url = new URL(req.url);
      pedidas.push(url.pathname + url.search);
      return responder(req);
    },
  });
  return { c, pedidas };
}

describe("pedir", () => {
  it("devuelve los datos y usa la base /api/nutricion con los parámetros tipados", async () => {
    const { c, pedidas } = cliente(() => json({ meals: [] }));
    const datos = await pedir(c.GET("/meals", { params: { query: { user_id: "u1", day: "2026-12-11" } } }));
    expect(datos).toEqual({ meals: [] });
    expect(pedidas).toEqual(["/api/nutricion/meals?user_id=u1&day=2026-12-11"]);
  });

  it("manda X-Food-Client en las escrituras (el servicio rechaza sin ella) y en las lecturas", async () => {
    const cabeceras: (string | null)[] = [];
    const { c } = cliente((req) => { cabeceras.push(req.headers.get("X-Food-Client")); return json({}); });
    await pedir(c.PUT("/weight", { body: { user_id: "u", measured_on: "2026-12-11", weight_kg: 70 } }));
    await pedir(c.GET("/users/me"));
    expect(cabeceras).toEqual(["1", "1"]);
  });

  it("convierte un 404 en ErrorNutricion con el detalle del servidor y el id de petición", async () => {
    const { c } = cliente(() => json({ detail: "Meal not found", request_id: "r-1" }, 404, { "X-Request-ID": "r-1" }));
    const error = await pedir(c.GET("/meals/{meal_id}", { params: { path: { meal_id: "m" }, query: { user_id: "u" } } })).catch((e) => e);
    expect(error).toBeInstanceOf(ErrorNutricion);
    expect(error).toMatchObject({ estado: 404, detalle: "Meal not found", peticion: "r-1", message: "No existe o ya se ha borrado.", definitivo: true });
  });

  it("un 422 conserva la lista de errores de validación", async () => {
    const detalle = [{ loc: ["query", "day"], msg: "Input should be a valid date", type: "date_parsing" }];
    const { c } = cliente(() => json({ detail: detalle, request_id: "r-2" }, 422));
    const error = await pedir(c.GET("/users/me")).catch((e) => e);
    expect(error).toMatchObject({ estado: 422, detalle, peticion: "r-2" });
  });

  it("un 502 sin cuerpo JSON (servicio caído tras el proxy) es un fallo pasajero", async () => {
    const { c } = cliente(() => new Response("", { status: 502 }));
    const error = await pedir(c.GET("/users/me")).catch((e) => e);
    expect(error).toMatchObject({ estado: 502, definitivo: false, message: "El servicio de comida no responde. Inténtalo en un rato." });
  });

  it("con la sesión de Access caducada no sigue la redirección y da 401, no «sin conexión»", async () => {
    const redirecciones: RequestRedirect[] = [];
    const base = (async (_e: RequestInfo | URL, init?: RequestInit) => {
      redirecciones.push(init?.redirect ?? "follow");
      // Así llega una redirección no seguida (opaqueredirect); en Node no se puede crear tal cual.
      const r = new Response(null, { status: 302 });
      Object.defineProperty(r, "type", { value: "opaqueredirect" });
      return r;
    }) as typeof fetch;
    const c = crearClienteNutricion({ base: "http://localhost/api/nutricion", fetch: (req: Request) => fetchConEspera(req, undefined, base) });
    const error = await pedir(c.GET("/users/me")).catch((e: unknown) => e);
    expect(redirecciones).toEqual(["manual"]);
    expect(error).toBeInstanceOf(ErrorNutricion);
    expect((error as ErrorNutricion).estado).toBe(401);
    expect((error as ErrorNutricion).definitivo).toBe(true);
  });

  it("sin red da estado 0", async () => {
    const { c } = cliente(() => { throw new TypeError("Failed to fetch"); });
    const error = await pedir(c.GET("/users/me")).catch((e) => e);
    expect(error).toBeInstanceOf(ErrorNutricion);
    expect(error).toMatchObject({ estado: 0, sinConexion: true });
  });

  it("propaga la cancelación por AbortSignal sin convertirla", async () => {
    const control = new AbortController();
    const { c } = cliente((req) => new Promise((_, rechazar) => {
      req.signal.addEventListener("abort", () => rechazar(new DOMException("Cancelada", "AbortError")));
    }));
    const promesa = pedir(c.GET("/users/me", { signal: control.signal }));
    control.abort();
    await expect(promesa).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("consultas", () => {
  it("la clave sigue los segmentos de la ruta y acaba en los parámetros", () => {
    expect(claveNutricion("/users/me")).toEqual(["nutricion", "users", "me"]);
    expect(claveNutricion("/meals", { query: { day: "2026-12-11" } })).toEqual(["nutricion", "meals", { query: { day: "2026-12-11" } }]);
    expect(claveNutricion("/meals/{meal_id}", { path: { meal_id: "m" } })).toEqual(["nutricion", "meals", "{meal_id}", { path: { meal_id: "m" } }]);
  });

  it("reintenta los fallos pasajeros y nunca los definitivos", () => {
    expect(reintentar(0, new ErrorNutricion(0, ""))).toBe(true);
    expect(reintentar(1, new ErrorNutricion(503, ""))).toBe(true);
    expect(reintentar(2, new ErrorNutricion(503, ""))).toBe(false);
    expect(reintentar(0, new ErrorNutricion(404, ""))).toBe(false);
    expect(reintentar(0, new ErrorNutricion(429, ""))).toBe(true);
  });

  it("el cliente de consultas usa esas reglas por defecto", () => {
    expect(crearClienteConsultas().getDefaultOptions().queries?.retry).toBe(reintentar);
  });
});
