import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clavesAfectadas, ESPERA_CIERRE_MS, type Entorno, esperaReconexion, type SocketMinimo, vigilarInvalidaciones } from "./tiempoReal";

class SocketFalso implements SocketMinimo {
  onopen: SocketMinimo["onopen"] = null;
  onmessage: SocketMinimo["onmessage"] = null;
  onclose: SocketMinimo["onclose"] = null;
  cerrado: number | null = null;
  constructor(readonly url: string) {}
  close(code = 1000) { this.cerrado = code; this.onclose?.({ code } as CloseEvent); }
  abrir() { this.onopen?.({} as Event); }
  recibir(datos: unknown) { this.onmessage?.({ data: typeof datos === "string" ? datos : JSON.stringify(datos) } as MessageEvent); }
  /** El servidor o la red cortan la conexión. */
  cortar(code: number) { this.onclose?.({ code } as CloseEvent); }
}

let sockets: SocketFalso[];
let activa: boolean;
let avisarCambio: () => void;
let cliente: QueryClient;
let parar: () => void;

const entorno: Entorno = {
  url: "ws://localhost/api/nutricion/events",
  crearSocket: (u) => { const s = new SocketFalso(u); sockets.push(s); return s; },
  activa: () => activa,
  alCambiar: (fn) => { avisarCambio = fn; return () => {}; },
};

/** Una pantalla que usa una consulta de nutrición; devuelve la función para dejar de usarla. */
const usar = (queryKey: unknown[]) =>
  new QueryObserver(cliente, { queryKey, queryFn: async () => 1, staleTime: Infinity }).subscribe(() => {});

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  activa = true;
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  parar = vigilarInvalidaciones(cliente, entorno);
});
afterEach(() => {
  parar();
  cliente.clear();
  vi.useRealTimers();
});

describe("clavesAfectadas", () => {
  it("un cambio de comidas invalida comidas y progreso; uno desconocido, todo lo de nutrición", () => {
    expect(clavesAfectadas("meals")).toContainEqual(["nutricion", "meals"]);
    expect(clavesAfectadas("meals")).toContainEqual(["nutricion", "progress"]);
    expect(clavesAfectadas("weight")).toContainEqual(["nutricion", "weight"]);
    expect(clavesAfectadas("otro")).toEqual([["nutricion"]]);
  });
});

describe("vigilarInvalidaciones", () => {
  it("no abre el socket sin consultas de nutrición en uso", () => {
    const baja = usar(["gym", "algo"]);
    expect(sockets).toHaveLength(0);
    baja();
  });

  it("lo abre al usar una consulta de nutrición e invalida lo que dice el aviso", () => {
    const baja = usar(["nutricion", "meals", { day: "2026-12-11" }]);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.url).toBe("ws://localhost/api/nutricion/events");
    const invalidar = vi.spyOn(cliente, "invalidateQueries");
    sockets[0]!.abrir();
    expect(invalidar).not.toHaveBeenCalled(); // la primera apertura no repite consultas recién hechas
    sockets[0]!.recibir({ type: "invalidate", scope: "meals" });
    expect(invalidar.mock.calls.map((c) => c[0]?.queryKey)).toEqual(clavesAfectadas("meals"));
    invalidar.mockClear();
    sockets[0]!.recibir("no es json");
    sockets[0]!.recibir({ type: "otra-cosa", scope: "meals" });
    expect(invalidar).not.toHaveBeenCalled();
    baja();
  });

  it("varias pantallas comparten un solo socket", () => {
    const a = usar(["nutricion", "meals"]);
    const b = usar(["nutricion", "goals", "current"]);
    expect(sockets).toHaveLength(1);
    a(); b();
  });

  it("lo cierra un rato después de dejar de usarse, y no si se vuelve a usar antes", () => {
    let baja = usar(["nutricion", "meals"]);
    sockets[0]!.abrir();
    baja();
    vi.advanceTimersByTime(ESPERA_CIERRE_MS / 2);
    baja = usar(["nutricion", "goals"]);
    vi.advanceTimersByTime(ESPERA_CIERRE_MS);
    expect(sockets[0]!.cerrado).toBeNull();
    baja();
    vi.advanceTimersByTime(ESPERA_CIERRE_MS);
    expect(sockets[0]!.cerrado).toBe(1000);
    expect(sockets).toHaveLength(1); // cerrarlo nosotros no provoca reconexión
  });

  it("reconecta con espera creciente y, al volver, pone al día todo lo de nutrición", () => {
    const baja = usar(["nutricion", "meals"]);
    sockets[0]!.abrir();
    sockets[0]!.cortar(1006);
    vi.advanceTimersByTime(esperaReconexion(0) - 1);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
    sockets[1]!.cortar(1006);
    vi.advanceTimersByTime(esperaReconexion(1));
    expect(sockets).toHaveLength(3);
    const invalidar = vi.spyOn(cliente, "invalidateQueries");
    sockets[2]!.abrir();
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["nutricion"] });
    expect(esperaReconexion(10)).toBe(30_000);
    baja();
  });

  it("tras un cierre por política (1008) no insiste hasta que la app vuelve a primer plano", () => {
    const baja = usar(["nutricion", "meals"]);
    sockets[0]!.cortar(1008);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
    activa = false; avisarCambio();
    activa = true; avisarCambio();
    expect(sockets).toHaveLength(2);
    baja();
  });

  it("en segundo plano o sin red lo cierra y al volver lo abre", () => {
    const baja = usar(["nutricion", "meals"]);
    sockets[0]!.abrir();
    activa = false; avisarCambio();
    vi.advanceTimersByTime(ESPERA_CIERRE_MS);
    expect(sockets[0]!.cerrado).toBe(1000);
    activa = true; avisarCambio();
    expect(sockets).toHaveLength(2);
    baja();
  });
});
