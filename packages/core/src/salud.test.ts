import { describe, expect, it } from "vitest";
import { diaEnZona, leerLoteHealthySync, normalizarTipo, pesadasPorDia, zonaValida } from "./salud";

const AHORA = Date.parse("2026-12-12T18:00:00Z");
const pasos = (id: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, type: "step_count", value: valor, unit: "count",
  start_at: "2026-12-12T09:00:00.000Z", end_at: "2026-12-12T09:10:00.000Z",
  source_name: "iPhone de Ana", source_bundle_id: "com.apple.health.ABC", metadata: {}, ...extra,
});
const lote = (extra: Record<string, unknown> = {}) => ({
  device_id: "iphone-1", export_id: "11111111-1111-4111-8111-111111111111", generated_at: "2026-12-12T10:00:00.000Z",
  timezone: "Europe/Madrid", source: "ios-healthkit", schema_version: 2,
  date_range: { start: "2026-12-11T10:00:00.000Z", end: "2026-12-12T10:00:00.000Z" },
  metrics: [], workouts: [], deletions: [], ...extra,
});

describe("envío de HealthySync", () => {
  it("guarda pasos y distancia, con la fuente y las horas en milisegundos", () => {
    const r = leerLoteHealthySync(lote({
      metrics: [
        pasos("healthkit:A", 812),
        { ...pasos("healthkit:B", 0.64), type: "distance_walking_running", unit: "km" },
        { ...pasos("healthkit:C", 640), type: "distance_walking_running", unit: "m", source_bundle_id: null },
      ],
    }), null, AHORA)!;
    expect(r.dispositivo).toBe("iphone-1");
    expect(r.ignorados).toBe(0);
    expect(r.muestras).toEqual([
      { id: "healthkit:A", tipo: "pasos", valor: 812, inicio: Date.parse("2026-12-12T09:00:00Z"), fin: Date.parse("2026-12-12T09:10:00Z"), fuente: "com.apple.health.ABC", diario: false },
      expect.objectContaining({ id: "healthkit:B", tipo: "metros", valor: 640 }),
      expect.objectContaining({ id: "healthkit:C", tipo: "metros", valor: 640, fuente: "iPhone de Ana" }),
    ]);
  });

  it("reconoce los resúmenes diarios", () => {
    const r = leerLoteHealthySync(lote({
      metrics: [pasos("daily:step_count:2026-12-11", 9400, {
        start_at: "2026-12-10T23:00:00Z", end_at: "2026-12-11T23:00:00Z", source_name: "Apple Health", source_bundle_id: undefined,
        metadata: { aggregation: "daily_sum", aggregation_period: "day" },
      })],
    }), null, AHORA)!;
    expect(r.muestras[0]).toMatchObject({ diario: true, valor: 9400, fuente: "Apple Health" });
  });

  it("ignora otros tipos, entrenos y muestras que no se entienden sin rechazar el lote", () => {
    const r = leerLoteHealthySync(lote({
      metrics: [
        pasos("ok", 10),
        { ...pasos("pulso", 70), type: "heart_rate", unit: "count/min" },
        pasos("unidad", 10, { unit: "km" }),
        pasos("negativo", -1),
        pasos("enorme", 1e7),
        pasos("al-reves", 10, { start_at: "2026-12-12T10:00:00Z", end_at: "2026-12-12T09:00:00Z" }),
        pasos("futuro", 10, { start_at: "2027-03-01T10:00:00Z", end_at: "2027-03-01T10:05:00Z" }),
        pasos("sin-fecha", 10, { start_at: "ayer" }),
        "nada",
      ],
      workouts: [{ id: "healthkit:W", activity_type: "running" }],
    }), null, AHORA)!;
    expect(r.muestras.map((m) => m.id)).toEqual(["ok"]);
    expect(r.ignorados).toBe(9);
    // Cuenta lo que llega, guardado o no, para saber qué manda de verdad el iPhone.
    expect(r.tipos).toEqual(expect.arrayContaining([
      { tipo: "step_count", unidad: "count", veces: 1, guardado: true },
      { tipo: "step_count", unidad: "count", veces: 5, guardado: false },
      { tipo: "heart_rate", unidad: "count/min", veces: 1, guardado: false },
      { tipo: "step_count", unidad: "km", veces: 1, guardado: false },
      { tipo: "?", unidad: "?", veces: 1, guardado: false },
      { tipo: "workout:running", unidad: "", veces: 1, guardado: false },
    ]));
    expect(r.tipos).toHaveLength(6);
  });

  it("acepta el tipo en cualquier forma, guarda los pisos y lee la zona horaria", () => {
    expect(["step_count", "stepCount", "HKQuantityTypeIdentifierStepCount"].map(normalizarTipo)).toEqual(["stepcount", "stepcount", "stepcount"]);
    const r = leerLoteHealthySync(lote({
      timezone: "America/New_York",
      metrics: [
        { ...pasos("a", 120), type: "stepCount" },
        { ...pasos("b", 3), type: "HKQuantityTypeIdentifierFlightsClimbed" },
        { ...pasos("c", 4), type: "flights_climbed" },
        { ...pasos("d", 5000), type: "flights_climbed" }, // más pisos de los creíbles
      ],
    }), null, AHORA)!;
    expect(r.zona).toBe("America/New_York");
    expect(r.muestras.map((m) => [m.id, m.tipo, m.valor])).toEqual([["a", "pasos", 120], ["b", "pisos", 3], ["c", "pisos", 4]]);
    expect(leerLoteHealthySync(lote({ timezone: "Marte/Olympus" }), null, AHORA)!.zona).toBeNull();
    expect(zonaValida("Europe/Madrid")).toBe(true);
    expect(zonaValida(3)).toBe(false);
  });

  it("da el día de un instante en la zona del iPhone", () => {
    const enMadrid = diaEnZona("Europe/Madrid"), enNuevaYork = diaEnZona("America/New_York");
    const t = Date.parse("2026-12-12T23:30:00Z"); // 00:30 del 13 en Madrid, 18:30 del 12 en Nueva York
    expect(enMadrid(t)).toBe("2026-12-13");
    expect(enNuevaYork(t)).toBe("2026-12-12");
    expect(enMadrid(Date.parse("2026-12-12T22:59:59Z"))).toBe("2026-12-12");
  });

  it("un id repetido vale la última vez; los borrados de entrenos no cuentan", () => {
    const r = leerLoteHealthySync(lote({
      metrics: [pasos("x", 1), pasos("x", 2)],
      deletions: [{ id: "a", kind: "metric" }, { id: "a", kind: "metric" }, { id: "w", kind: "workout" }, { kind: "metric" }],
    }), null, AHORA)!;
    expect(r.muestras).toHaveLength(1);
    expect(r.muestras[0]!.valor).toBe(2);
    expect(r.borrados).toEqual(["a"]);
  });

  it("la prueba de conexión (lote vacío) es válida; el dispositivo puede venir en la cabecera", () => {
    expect(leerLoteHealthySync(lote(), null, AHORA)).toEqual({ dispositivo: "iphone-1", zona: "Europe/Madrid", muestras: [], borrados: [], ignorados: 0, tipos: [] });
    expect(leerLoteHealthySync({ metrics: [] }, "cabecera", AHORA)?.dispositivo).toBe("cabecera");
  });

  it("rechaza envíos mal formados", () => {
    expect(leerLoteHealthySync(null, null, AHORA)).toBeNull();
    expect(leerLoteHealthySync([], "x", AHORA)).toBeNull();
    expect(leerLoteHealthySync({ metrics: [] }, null, AHORA)).toBeNull();
    expect(leerLoteHealthySync(lote({ schema_version: 3 }), null, AHORA)).toBeNull();
    expect(leerLoteHealthySync(lote({ metrics: {} }), null, AHORA)).toBeNull();
    expect(leerLoteHealthySync(lote({ metrics: Array.from({ length: 2001 }, (_, i) => pasos(`m${i}`, 1)) }), null, AHORA)).toBeNull();
  });
});

describe("báscula por Salud", () => {
  const leer = (metrics: unknown[]) => leerLoteHealthySync(lote({ metrics }), null, AHORA)!.muestras.map((m) => [m.id, m.tipo, Number(m.valor.toFixed(3))]);

  it("guarda el peso y la grasa, venga en tanto por ciento o en fracción, y descarta lo imposible", () => {
    expect(leer([
      { ...pasos("p", 84.15), type: "body_mass", unit: "kg" },
      { ...pasos("g1", 21.4), type: "body_fat_percentage", unit: "percent" },
      { ...pasos("g2", 0.214), type: "body_fat_percentage", unit: "percent" },
      { ...pasos("g3", 0.214), type: "HKQuantityTypeIdentifierBodyFatPercentage", unit: "fraction" },
      { ...pasos("mal1", 3), type: "body_mass", unit: "kg" },
      { ...pasos("mal2", 0), type: "body_fat_percentage", unit: "percent" },
      { ...pasos("mal3", 185), type: "body_mass", unit: "lb" },
    ])).toEqual([["p", "peso", 84.15], ["g1", "grasa", 21.4], ["g2", "grasa", 21.4], ["g3", "grasa", 21.4]]);
  });

  const m = (tipo: "peso" | "grasa" | "pasos", valor: number, cuando: string, diario = false) =>
    ({ tipo, valor, inicio: Date.parse(cuando), fin: Date.parse(cuando), diario });
  const porDia = (xs: ReturnType<typeof m>[]) => pesadasPorDia(xs, diaEnZona("Europe/Madrid"));

  it("cuenta la primera pesada del día, con su grasa", () => {
    expect(porDia([
      m("peso", 85.2, "2026-12-26T19:00:00Z"), m("grasa", 22, "2026-12-26T19:00:00Z"),
      m("peso", 84.1, "2026-12-26T07:00:00Z"), m("grasa", 21.3, "2026-12-26T07:00:05Z"),
      m("peso", 84.4, "2026-12-26T23:30:00Z"), // ya es 27 en Madrid
      m("pasos", 900, "2026-12-26T08:00:00Z"),
    ])).toEqual([{ dia: "2026-12-26", kg: 84.1, grasaPct: 21.3 }, { dia: "2026-12-27", kg: 84.4, grasaPct: null }]);
  });

  it("si la primera no midió la grasa, vale la primera que sí", () => {
    expect(porDia([
      m("peso", 84.9, "2026-12-26T07:00:00Z"), m("peso", 84.1, "2026-12-26T07:12:00Z"), m("grasa", 21.3, "2026-12-26T07:12:00Z"),
    ])).toEqual([{ dia: "2026-12-26", kg: 84.1, grasaPct: 21.3 }]);
  });

  it("los resúmenes diarios solo valen sin lecturas sueltas y una grasa sin peso no es una pesada", () => {
    expect(porDia([
      m("peso", 84.6, "2026-12-25T23:00:00Z", true), m("grasa", 21.8, "2026-12-25T23:00:00Z", true), m("peso", 84.1, "2026-12-26T07:00:00Z"),
      m("peso", 84.7, "2026-12-24T23:00:00Z", true), m("grasa", 21.9, "2026-12-24T23:00:00Z", true),
      m("grasa", 21, "2026-12-20T07:00:00Z"),
    ])).toEqual([{ dia: "2026-12-25", kg: 84.7, grasaPct: 21.9 }, { dia: "2026-12-26", kg: 84.1, grasaPct: null }]);
  });
});
