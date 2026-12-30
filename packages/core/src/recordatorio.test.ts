import { describe, expect, it } from "vitest";
import { instanteLocal, proximoAviso, tocaPesarse } from "./recordatorio";
import { zonaValida } from "./salud";

const iso = (t: number) => new Date(t).toISOString();
const madrid = (dia: string, hora: string) => instanteLocal(dia, hora, "Europe/Madrid");

describe("próximo aviso para pesarse", () => {
  it("el próximo lunes a las 8:00 de Madrid, en invierno y en verano", () => {
    // Martes 22 de diciembre de 2026 a mediodía: el lunes 28 a las 8:00 (7:00 UTC, invierno).
    expect(iso(proximoAviso({ dia: 1, hora: "08:00" }, Date.parse("2026-12-22T11:00:00Z")))).toBe("2026-12-28T07:00:00.000Z");
    // En verano, las 8:00 de Madrid son las 6:00 UTC.
    expect(iso(proximoAviso({ dia: 1, hora: "08:00" }, Date.parse("2027-06-15T11:00:00Z")))).toBe("2027-06-21T06:00:00.000Z");
  });

  it("hoy mismo si aún no ha llegado la hora, y la semana siguiente si ya pasó", () => {
    const lunes = "2026-12-21";
    expect(proximoAviso({ dia: 1, hora: "08:00" }, madrid(lunes, "07:59"))).toBe(madrid(lunes, "08:00"));
    expect(proximoAviso({ dia: 1, hora: "08:00" }, madrid(lunes, "08:00"))).toBe(madrid("2026-12-28", "08:00"));
    expect(proximoAviso({ dia: 0, hora: "21:30" }, madrid(lunes, "08:00"))).toBe(madrid("2026-12-27", "21:30"));
  });

  it("con los cambios de hora de Madrid", () => {
    // El domingo 28 de marzo de 2027 se pasa de las 2:00 a las 3:00: a las 9:00 ya es verano (7:00 UTC).
    expect(iso(proximoAviso({ dia: 0, hora: "09:00" }, Date.parse("2027-03-27T12:00:00Z")))).toBe("2027-03-28T07:00:00.000Z");
    // Las 2:30 de ese día no existen: el aviso sale a las 3:30 de verano.
    expect(iso(madrid("2027-03-28", "02:30"))).toBe("2027-03-28T01:30:00.000Z");
    // El 31 de octubre de 2027 se vuelve a las 2:00: a las 9:00 ya es invierno (8:00 UTC); las 2:30 son las segundas.
    expect(iso(proximoAviso({ dia: 0, hora: "09:00" }, Date.parse("2027-10-30T12:00:00Z")))).toBe("2027-10-31T08:00:00.000Z");
    expect(iso(madrid("2027-10-31", "02:30"))).toBe("2027-10-31T01:30:00.000Z");
  });

  it("en otra zona, con su hora", () => {
    expect(iso(proximoAviso({ dia: 1, hora: "08:00" }, Date.parse("2026-12-22T11:00:00Z"), "Atlantic/Canary"))).toBe("2026-12-28T08:00:00.000Z");
    expect(zonaValida("Europe/Madrid")).toBe(true);
    expect(zonaValida("Marte/Olympus")).toBe(false);
  });
});

describe("toca pesarse", () => {
  it("el día elegido hasta que hay medida de ese día", () => {
    expect(tocaPesarse({ dia: 1 }, "2026-12-21", "2026-12-14")).toBe(true);
    expect(tocaPesarse({ dia: 1 }, "2026-12-21", null)).toBe(true);
    expect(tocaPesarse({ dia: 1 }, "2026-12-21", "2026-12-21")).toBe(false);
    expect(tocaPesarse({ dia: 1 }, "2026-12-22", "2026-12-14")).toBe(false);
  });
});
