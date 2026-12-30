import { describe, expect, it } from "vitest";
import paseo from "./ejemplos/paseo.tcx?raw";
import retiro from "./ejemplos/retiro.gpx?raw";
import {
  acumulados, codificarTrazado, decodificarTrazado, desnivel, distanciasAcumuladas, ErrorImportar, haversine, leerActividad, leerFit,
  leerGpx, leerTcx, limpiar, mejoresMarcas, parciales, type PuntoGps, resumirActividad, suavizar, tramos,
} from ".";

/** Recta hacia el norte a `v` m/s, un punto por segundo desde t0. */
const recta = (segundos: number, v: number, t0 = 0, lat0 = 40.4): PuntoGps[] =>
  Array.from({ length: segundos + 1 }, (_, i) => ({ t: t0 + i * 1000, lat: lat0 + (i * v) / 111_195.08, lon: -3.7 }));

describe("geometría", () => {
  it("un grado de latitud mide unos 111,2 km y la distancia se acumula", () => {
    expect(haversine({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111_195.08, 1);
    expect(haversine({ lat: 40.4169, lon: -3.7035 }, { lat: 40.4169, lon: -3.7035 })).toBe(0);
    const d = distanciasAcumuladas(recta(10, 3));
    expect(d[0]).toBe(0);
    expect(d.at(-1)).toBeCloseTo(30, 3);
  });
});

describe("limpieza", () => {
  it("quita puntos imprecisos, tiempos repetidos y saltos sueltos, y ordena por tiempo", () => {
    const r = recta(6, 3);
    const sucio: PuntoGps[] = [r[3]!, r[0]!, r[1]!, { ...r[1]!, lat: r[1]!.lat + 0.0001 }, { ...r[2]!, lat: r[2]!.lat + 0.01 }, r[4]!, { ...r[5]!, precision: 80 }, r[6]!];
    expect(limpiar(sucio).map((p) => p.t)).toEqual([0, 1000, 3000, 4000, 6000]);
  });

  it("acepta la nueva posición si el salto se repite (el GPS se había quedado atrás)", () => {
    const r = recta(8, 3);
    const movidos = r.map((p, i) => (i >= 3 ? { ...p, lat: p.lat + 0.005 } : p));
    expect(limpiar(movidos).map((p) => p.t)).toEqual([0, 1000, 2000, 5000, 6000, 7000, 8000]);
  });

  it("el suavizado quita el zigzag sin mover los extremos", () => {
    const zig = recta(20, 3).map((p, i) => ({ ...p, lon: p.lon + (i % 2 ? 1 : -1) * 0.00005 }));
    const s = suavizar(zig, 3);
    expect(s[0]).toEqual(zig[0]);
    expect(s.at(-1)).toEqual(zig.at(-1));
    expect(distanciasAcumuladas(s).at(-1)!).toBeLessThan(distanciasAcumuladas(zig).at(-1)! * 0.6);
  });
});

describe("movimiento", () => {
  it("la pausa automática y las manuales no cuentan ni distancia ni tiempo", () => {
    const corre = recta(60, 3);
    const quieto = Array.from({ length: 30 }, (_, i) => ({ t: 61_000 + i * 1000, lat: corre.at(-1)!.lat + (i % 2) * 0.000005, lon: -3.7 }));
    const sigue = recta(60, 3, 91_000, corre.at(-1)!.lat);
    const despues = recta(30, 3, 200_000, sigue.at(-1)!.lat); // tras una pausa manual de 151 a 200 s
    const puntos = [...corre, ...quieto, ...sigue.slice(1), ...despues.slice(1)];
    const { distancia, tiempo } = acumulados(tramos(puntos, { pausas: [[151_000, 200_000]] }));
    expect(tiempo.at(-1)).toBeGreaterThanOrEqual(150);
    expect(tiempo.at(-1)).toBeLessThanOrEqual(156);
    expect(distancia.at(-1)).toBeGreaterThan(3 * 148);
    expect(distancia.at(-1)).toBeLessThan(3 * 156);
  });

  it("el desnivel ignora el ruido por debajo del umbral", () => {
    expect(desnivel([600, 601, 600, 602, 601, 600], 4)).toEqual({ subida: 0, bajada: 0 });
    expect(desnivel([600, 605, 603, 610, null, 600, 601], 4)).toEqual({ subida: 10, bajada: 10 });
    expect(desnivel([600, 604, 606, 607, 605, 608, 611], 4)).toEqual({ subida: 11, bajada: 0 }); // la cuesta no pierde el umbral
  });
});

describe("parciales y mejores marcas", () => {
  // 2.500 m: 1.000 m a 5:00/km, 1.000 m a 4:00/km y 500 m a 6:00/km
  const distancia: number[] = [], tiempo: number[] = [];
  for (let m = 0; m <= 2500; m += 10) {
    distancia.push(m);
    tiempo.push(m <= 1000 ? m * 0.3 : m <= 2000 ? 300 + (m - 1000) * 0.24 : 540 + (m - 2000) * 0.36);
  }

  it("parte por km con el resto al final", () => {
    expect(parciales(distancia, tiempo).map((p) => [p.km, p.metros, Math.round(p.segundos), Math.round(p.ritmo)])).toEqual([
      [1, 1000, 300, 300], [2, 1000, 240, 240], [3, 500, 180, 360],
    ]);
  });

  it("encuentra el tramo más rápido de cada distancia aunque empiece a mitad de un km", () => {
    const m = mejoresMarcas(distancia, tiempo);
    expect(m.map((x) => [x.distancia, Math.round(x.segundos * 10) / 10])).toEqual([[400, 96], [1000, 240]]);
    expect(m[1]!.desde).toBe(300);
  });
});

describe("trazado codificado", () => {
  it("ida y vuelta sin perder precisión, con tiempos grandes y altitudes que faltan", () => {
    const puntos: PuntoGps[] = [
      { t: 1_795_000_000_000, lat: 40.4168, lon: -3.703812, ele: 650.4 },
      { t: 1_795_000_001_000, lat: 40.416805, lon: -3.70379, ele: null },
      { t: 1_795_000_003_500, lat: 40.41679, lon: -3.703795, ele: 649.9 },
    ];
    const c = codificarTrazado(puntos, [[1_795_000_001_000, 1_795_000_003_500]]);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
    const { puntos: vuelta, huecos } = decodificarTrazado(c);
    expect(vuelta.map((p) => [p.t, p.lat, p.lon, p.ele])).toEqual([
      [1_795_000_000_000, 40.4168, -3.703812, 650.4], [1_795_000_001_000, 40.416805, -3.70379, 650.4], [1_795_000_003_500, 40.41679, -3.703795, 649.9],
    ]);
    expect(huecos).toEqual([[1_795_000_001_000, 1_795_000_003_500]]);
    expect(decodificarTrazado(codificarTrazado(puntos.map(({ ele: _, ...p }) => p))).puntos[0]!.ele).toBeNull();
  });

  it("una hora de carrera a 1 Hz ocupa poco", () => {
    const hora = recta(3600, 3, 1_795_000_000_000).map((p, i) => ({ ...p, ele: 650 + Math.sin(i / 60) * 10 }));
    const c = codificarTrazado(hora);
    expect(c.t.length + c.lat.length + c.lon.length + c.ele!.length).toBeLessThan(40_000);
    expect(() => decodificarTrazado({ ...c, lat: c.lat.slice(0, 10) })).toThrow();
  });
});

describe("importar", () => {
  it("GPX de Garmin: deporte, nombre con entidades y una carrera con semáforo y salto del GPS", () => {
    const a = leerGpx(retiro);
    expect(a.deporte).toBe("carrera");
    expect(a.nombre).toBe("Madrid Carrera & Retiro");
    expect(a.puntos.length).toBe(811);
    expect(a.huecos).toEqual([]);
    const r = resumirActividad(a.puntos, { pesoKg: 70 })!;
    expect(r.puntos.length).toBe(810); // sin el salto
    expect(r.distancia).toBeGreaterThan(5200 * 0.98);
    expect(r.distancia).toBeLessThan(5200 * 1.02);
    expect(r.enMovimiento).toBeGreaterThan(1560 - 25);
    expect(r.enMovimiento).toBeLessThan(1560 + 25);
    expect(r.duracion).toBe(1620);
    expect(r.ritmoMedio! / 60).toBeCloseTo(5, 0);
    // Sube 12 m en la primera vuelta y 9,5 en la segunda; baja 12
    expect(r.desnivel.subida).toBeGreaterThan(18);
    expect(r.desnivel.subida).toBeLessThan(25);
    expect(r.desnivel.bajada).toBeGreaterThan(9);
    expect(r.desnivel.bajada).toBeLessThan(15);
    expect(r.parciales.map((p) => p.km)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.parciales.slice(0, 5).every((p) => Math.abs(p.ritmo - 300) < 25)).toBe(true);
    expect(r.mejoresMarcas.map((m) => m.distancia)).toEqual([400, 1000, 5000]);
    expect(r.kcal).toBeCloseTo((r.distancia / 1000) * 70, 6);
  });

  it("TCX de Garmin: caminata en dos vueltas con el hueco entre ellas", () => {
    const a = leerTcx(paseo);
    expect(a.deporte).toBe("caminata");
    expect(a.nombre).toBe("Paseo por el Retiro");
    expect(a.huecos).toHaveLength(1);
    expect((a.huecos[0]![1] - a.huecos[0]![0]) / 1000).toBe(125);
    const r = resumirActividad(a.puntos, { pausas: a.huecos })!;
    expect(r.distancia).toBeGreaterThan(1200 * 0.95);
    expect(r.distancia).toBeLessThan(1200 * 1.05);
    expect(r.enMovimiento).toBeLessThan(r.duracion - 120);
  });

  it("FIT: registros con hora normal y comprimida, deporte de la sesión y pausas del cronómetro", () => {
    const a = leerFit(fitDePrueba());
    expect(a.deporte).toBe("carrera");
    expect(a.puntos.map((p) => (p.t - Date.UTC(2026, 10, 22, 8, 30)) / 1000)).toEqual([0, 1, 2, 40, 41]);
    expect(a.puntos[0]!.lat).toBeCloseTo(40.4168, 6);
    expect(a.puntos[0]!.lon).toBeCloseTo(-3.7038, 6);
    expect(a.puntos[0]!.ele).toBeCloseTo(650.4, 6);
    expect(a.puntos[2]!.ele).toBeNull();
    expect(a.huecos.map(([x, y]) => [(x - Date.UTC(2026, 10, 22, 8, 30)) / 1000, (y - Date.UTC(2026, 10, 22, 8, 30)) / 1000])).toEqual([[3, 40]]);
    expect(leerActividad("actividad.FIT", fitDePrueba()).puntos).toHaveLength(5);
  });

  it("elige el lector por la extensión o el contenido y avisa de lo que no entiende", () => {
    const bytes = (s: string) => new TextEncoder().encode(s);
    expect(leerActividad("sin-extension", bytes(retiro)).deporte).toBe("carrera");
    expect(leerActividad("x.tcx", bytes(paseo)).deporte).toBe("caminata");
    expect(() => leerActividad("notas.txt", bytes("hola"))).toThrow(ErrorImportar);
    expect(() => leerGpx("<gpx><trk><trkseg></trkseg></trk></gpx>")).toThrow("El archivo no tiene un recorrido con hora en cada punto.");
    const roto = fitDePrueba().slice(0, 40);
    roto[4] = 200;
    expect(() => leerFit(roto)).toThrow(ErrorImportar);
  });
});

/** FIT mínimo escrito a mano: cabecera de 14 bytes, definiciones y datos (el CRC no se comprueba). */
function fitDePrueba(): Uint8Array {
  const b: number[] = [];
  const u8 = (x: number) => b.push(x & 0xff);
  const u16 = (x: number) => { u8(x); u8(x >> 8); };
  const u32 = (x: number) => { u16(x & 0xffff); u16(Math.floor(x / 65536)); };
  const s32 = (x: number) => u32(x < 0 ? x + 2 ** 32 : x);
  const semi = (g: number) => Math.round((g * 2 ** 31) / 180);
  const def = (local: number, global: number, campos: [number, number, number][]) => {
    u8(0x40 | local); u8(0); u8(0); u16(global); u8(campos.length);
    for (const c of campos) c.forEach(u8);
  };
  const hora = Date.UTC(2026, 10, 22, 8, 30) / 1000 - 631_065_600;
  def(0, 20, [[253, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85], [78, 4, 0x86]]);
  def(1, 20, [[0, 4, 0x85], [1, 4, 0x85], [2, 2, 0x84]]); // sin hora: para las cabeceras comprimidas
  def(2, 21, [[253, 4, 0x86], [0, 1, 0x00], [1, 1, 0x00]]);
  def(3, 18, [[5, 1, 0x00]]);
  const registro = (t: number, lat: number, lon: number, ele: number | null) => {
    u8(0); u32(hora + t); s32(semi(lat)); s32(semi(lon)); u32(ele === null ? 0xffffffff : Math.round((ele + 500) * 5));
  };
  registro(0, 40.4168, -3.7038, 650.4);
  registro(1, 40.41681, -3.7038, 650.6);
  u8(0x80 | (1 << 5) | ((hora + 2) % 32)); s32(semi(40.41682)); s32(semi(-3.7038)); u16(0xffff); // hora comprimida y sin altitud
  u8(2); u32(hora + 3); u8(0); u8(4); // cronómetro parado
  u8(2); u32(hora + 40); u8(0); u8(1); // y en marcha
  registro(40, 40.41683, -3.7038, 651);
  registro(41, 40.41684, -3.7038, 651.2);
  u8(3); u8(1); // sesión de carrera
  const datos = new Uint8Array(14 + b.length + 2);
  const v = new DataView(datos.buffer);
  v.setUint8(0, 14); v.setUint8(1, 0x20); v.setUint16(2, 2132, true); v.setUint32(4, b.length, true);
  datos.set([..."FIT".split("").map((c) => c.charCodeAt(0))], 9);
  datos[8] = ".".charCodeAt(0);
  datos.set(b, 14);
  return datos;
}
