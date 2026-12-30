import { describe, expect, it } from "vitest";
import { type BloqueCompartido, porEntregar, unirHistorial } from "./sync";
import type { Sesion } from "./tipos";

const sesion = (id: string, perfilId: string, x: Partial<Sesion> = {}): Sesion =>
  ({ id, perfilId, nombre: id, inicio: 1, fin: 2, estado: "terminada", parejaId: "juntos", actualizado: 1, ...x });
const entregar = (sesiones: Sesion[], entregadas: string[] = []) =>
  porEntregar(sesiones, "ana", new Set(["ana", "luis"]), new Set(entregadas)).map((s) => s.id);

describe("porEntregar", () => {
  it("entrega la sesión terminada de la otra persona, una sola vez", () => {
    const juntos = [sesion("a", "ana"), sesion("l", "luis")];
    expect(entregar(juntos)).toEqual(["l"]);
    expect(entregar(juntos, ["l"])).toEqual([]);
  });

  it("la entrega aunque la propia se haya borrado", () => {
    expect(entregar([sesion("a", "ana", { borrado: 1 }), sesion("l", "luis")])).toEqual(["l"]);
  });

  it("no entrega lo que sigue en curso, lo borrado, a quien no tiene cuenta ni entrenos de otros", () => {
    expect(entregar([sesion("a", "ana"), sesion("l", "luis", { estado: "activa" })])).toEqual([]);
    expect(entregar([sesion("a", "ana"), sesion("l", "luis", { borrado: 1 })])).toEqual([]);
    expect(entregar([sesion("a", "ana"), sesion("e", "eva")])).toEqual([]);
    expect(entregar([sesion("l", "luis")])).toEqual([]);
  });
});

describe("unirHistorial", () => {
  const vez = (sesionId: string, fecha: number, ejercicioId = "banca"): BloqueCompartido => ({ sesionId, ejercicioId, fecha, series: [] });
  const unir = (locales: BloqueCompartido[], sesiones: string[], bloques: BloqueCompartido[], antesDe = 100) =>
    unirHistorial(locales, { pesoCorporal: null, pctPesoCorporal: null, sexo: null, sesiones, bloques }, "banca", antesDe).map((b) => `${b.sesionId}@${b.fecha}`);

  it("junta lo del servidor con lo que solo está en el móvil, por fecha y sin repetir", () => {
    expect(unir([vez("juntos", 20), vez("sin-aceptar", 40)], ["sola", "juntos"], [vez("sola", 30), vez("juntos", 21)]))
      .toEqual(["juntos@21", "sola@30", "sin-aceptar@40"]);
  });

  it("lo que esa persona borró en su cuenta no vuelve por la copia de este móvil", () => {
    expect(unir([vez("borrada", 20)], ["borrada"], [])).toEqual([]);
  });

  it("solo ese ejercicio y lo anterior al entreno", () => {
    expect(unir([], ["a", "b", "c"], [vez("a", 10, "remo"), vez("b", 10), vez("c", 100)])).toEqual(["b@10"]);
  });
});
