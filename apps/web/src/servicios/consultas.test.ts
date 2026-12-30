import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refrescarNutricion } from "./consultas";

let cliente: QueryClient;
let pedidas: string[];

/** Una consulta con datos en caché que cuenta cada vez que se vuelve a pedir. */
async function cargar(nombre: string, haceMinutos = 0) {
  vi.setSystemTime(Date.now() - haceMinutos * 60_000);
  await cliente.fetchQuery({ queryKey: ["nutricion", nombre], queryFn: async () => nombre });
  vi.setSystemTime(Date.now() + haceMinutos * 60_000);
  cliente.getQueryCache().find({ queryKey: ["nutricion", nombre] })!.setOptions({
    queryKey: ["nutricion", nombre], queryFn: async () => { pedidas.push(nombre); return nombre; },
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  pedidas = [];
});
afterEach(() => {
  cliente.clear();
  vi.useRealTimers();
});

describe("refrescarNutricion", () => {
  it("recarga lo que está en pantalla y lo consultado hace poco, aunque ya no se vea", async () => {
    await cargar("en-pantalla");
    const fuera = new QueryObserver(cliente, { queryKey: ["nutricion", "en-pantalla"], queryFn: async () => { pedidas.push("en-pantalla"); return "x"; }, staleTime: Infinity }).subscribe(() => {});
    await cargar("dia-reciente", 2);
    await cargar("dia-antiguo", 60);
    pedidas = [];

    await refrescarNutricion({ cliente });

    expect(pedidas.sort()).toEqual(["dia-reciente", "en-pantalla"]);
    // Lo antiguo queda invalidado: se pedirá cuando se vuelva a ver.
    expect(cliente.getQueryState(["nutricion", "dia-antiguo"])?.isInvalidated).toBe(true);
    fuera();
  });

  it("deja fuera lo que no se incluye y lo que no cae bajo la clave", async () => {
    await cargar("borrada");
    await cargar("otra");
    await cliente.fetchQuery({ queryKey: ["iphone"], queryFn: async () => 1 });
    pedidas = [];

    await refrescarNutricion({ cliente, incluir: (k) => !JSON.stringify(k).includes("borrada") });

    expect(pedidas).toEqual(["otra"]);
    expect(cliente.getQueryState(["nutricion", "borrada"])?.isInvalidated).toBe(false);
    expect(cliente.getQueryState(["iphone"])?.isInvalidated).toBe(false);
  });
});
