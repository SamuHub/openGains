/** Llena una instalación vacía con una persona inventada y nueve semanas de entrenos, carreras, comidas y peso:
 *  docker compose exec api node demo.mjs */
import { randomBytes } from "node:crypto";
import {
  codificarTrazado, crearActividadManual, type DatosDeporte, distanciasAcumuladas, fechaLocal, type PuntoGps, type RegistroSync, registroValido,
  resumirActividad, type RutinaEjercicio, type TablaSync, uuidv7,
} from "@opengains/core";
import { cifrarClave } from "./acceso";
import { conectar, migrar } from "./db";
import { guardar } from "./registros";

const SEMANAS = 9, DIA = 86_400_000;
const EMAIL = "demo@example.com", NOMBRE = "Alex", clave = randomBytes(6).toString("base64url");

const sql = conectar(process.env.DATABASE_URL ?? "");
await migrar(sql);
const [{ hay }] = await sql<[{ hay: boolean }]>`select to_regclass('nutricion.users') is not null as hay`;
if (!hay) { console.error("Falta la parte de comida: espera a que arranque el servicio «nutricion» y repite."); process.exit(1); }
if ((await sql`select 1 from credenciales union all select 1 from cuentas union all select 1 from nutricion.users`).length) {
  console.error("Aquí ya hay cuentas: la demo solo se carga en una instalación vacía."); process.exit(1);
}

// Siempre la misma persona y los mismos números; solo cambian las fechas.
let semilla = 7;
const azar = () => { semilla = (Math.imul(semilla, 1103515245) + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const entre = (a: number, b: number) => a + azar() * (b - a);
const una = <T>(l: readonly T[]) => l[Math.floor(azar() * l.length)]!;

const ahora = Date.now(), perfilId = uuidv7();
/** El día `dia` (0 = lunes) de la semana `s` (la última es la actual), a una hora, en la zona de la instalación (TZ). */
const cuando = (s: number, dia: number, hora: number, minuto = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - (SEMANAS - 1 - s) * 7 + dia);
  return d.setHours(hora, minuto, 0, 0);
};
const registros: RegistroSync[] = [];
const poner = (tabla: TablaSync, datos: Record<string, unknown>, actualizado: number, id = datos.id as string) => {
  const r = { tabla, id, actualizado, datos: { ...datos, actualizado } };
  if (!registroValido(r)) throw new Error(`Registro de ${tabla} que la app no aceptaría`);
  registros.push(r);
};

// ---- Peso: baja poco a poco, con sus vaivenes ----
const pesoEn = (t: number) => 78.4 + 3.6 * Math.max(0, Math.min(1, (ahora - t) / (SEMANAS * 7 * DIA)));

poner("perfiles", { id: perfilId, nombre: NOMBRE, creado: cuando(0, 0, 9) }, ahora);
poner("ajustes", {
  perfilId, descanso: 120, pesoCorporal: 78.4, pctPesoCorporal: 1, sonido: true, vibracion: true, objetivoDias: 3, objetivoSeries: 12, materiales: null,
  voz: false, cuerpo: "male", sexo: "male",
}, ahora, perfilId);

// ---- Gimnasio: tres días, con las cargas subiendo cada dos semanas ----
type Plan = { id: string; kg: number; sube: number; reps: number; descanso: number };
const RUTINAS: { nombre: string; dia: number; ejercicios: Plan[] }[] = [
  { nombre: "Empuje", dia: 0, ejercicios: [
    { id: "f-0025", kg: 70, sube: 2.5, reps: 8, descanso: 150 }, { id: "f-0405", kg: 20, sube: 1, reps: 10, descanso: 120 },
    { id: "f-0334", kg: 8, sube: 0.5, reps: 12, descanso: 75 }, { id: "f-0201", kg: 25, sube: 1.25, reps: 12, descanso: 75 }] },
  { nombre: "Tirón", dia: 2, ejercicios: [
    { id: "f-0652", kg: 0, sube: 2.5, reps: 7, descanso: 150 }, { id: "f-0027", kg: 60, sube: 2.5, reps: 10, descanso: 120 },
    { id: "t-cable-bar-face-pull", kg: 17.5, sube: 1.25, reps: 15, descanso: 75 }, { id: "f-0294", kg: 12, sube: 0.5, reps: 10, descanso: 75 }] },
  { nombre: "Pierna", dia: 4, ejercicios: [
    { id: "f-0043", kg: 90, sube: 5, reps: 6, descanso: 180 }, { id: "f-0085", kg: 80, sube: 5, reps: 8, descanso: 150 },
    { id: "f-0739", kg: 140, sube: 10, reps: 12, descanso: 120 }, { id: "f-0605", kg: 50, sube: 2.5, reps: 12, descanso: 60 }] },
];
const rutinas = RUTINAS.map((r, orden) => {
  const id = uuidv7(cuando(0, 0, 9) + orden);
  const ejercicios: RutinaEjercicio[] = r.ejercicios.map((e) => ({ ejercicioId: e.id, series: 3, repsMin: e.reps - 2, repsMax: e.reps + 2, kg: null, segundos: null, descanso: e.descanso }));
  poner("rutinas", { id, perfilId, carpetaId: null, nombre: r.nombre, ejercicios, orden }, cuando(0, 0, 9));
  return { ...r, id };
});
for (let s = 0; s < SEMANAS; s++) for (const r of rutinas) {
  if (s === 4 && r.nombre === "Pierna") continue; // una semana floja, como todo el mundo
  const inicio = cuando(s, r.dia, 18, Math.floor(entre(0, 50))), fin = inicio + Math.floor(entre(52, 71)) * 60_000;
  if (fin > ahora) continue;
  const sesionId = uuidv7(inicio);
  poner("sesiones", { id: sesionId, perfilId, nombre: r.nombre, inicio, fin, estado: "terminada", valoracion: una([3, 4, 4, 5]), rutinaId: r.id }, fin);
  let t = inicio + 4 * 60_000;
  for (const [orden, e] of r.ejercicios.entries()) {
    const bloqueId = uuidv7(inicio + orden + 1), kg = e.kg + e.sube * Math.floor(s / 2);
    poner("bloques", { id: bloqueId, sesionId, perfilId, ejercicioId: e.id, orden, fecha: inicio, descanso: e.descanso }, fin);
    const series = [1, 2, 3].map((n) => ({ tipo: "normal", kg, reps: Math.max(1, e.reps + (s % 2) * 2 + 1 - n) }));
    if (orden === 0 && e.kg) series.unshift({ tipo: "calentamiento", kg: Math.round(kg / 5) * 2.5, reps: 10 });
    for (const [n, serie] of series.entries()) {
      t += (e.descanso + 40) * 1000;
      poner("series", { id: uuidv7(t), sesionId, bloqueId, orden: n, ...serie, segundos: null, metros: null, hecha: 1, hechaEn: Math.min(t, fin) }, fin);
    }
  }
}
for (const ejercicioId of ["f-0025", "f-0043", "f-0652"]) {
  const c = `${perfilId}|${ejercicioId}`;
  poner("prefs", { clave: c, perfilId, ejercicioId, favorito: 1, nota: ejercicioId === "f-0025" ? "Banco en el tercer agujero, pies firmes." : "", descanso: null }, cuando(1, 0, 20), c);
}

// ---- Carreras por el jardín del Turia (Valencia): de ida y vuelta, cada vez un poco más lejos y más deprisa ----
const CAMINO: [number, number][] = [
  [39.4811, -0.3941], [39.4825, -0.3890], [39.4829, -0.3838], [39.4817, -0.3790], [39.4801, -0.3752], [39.4789, -0.3707], [39.4762, -0.3668],
  [39.4727, -0.3645], [39.4693, -0.3617], [39.4659, -0.3590], [39.4622, -0.3571], [39.4585, -0.3555], [39.4556, -0.3527], [39.4541, -0.3490],
];
const tramos = distanciasAcumuladas(CAMINO.map(([lat, lon]) => ({ lat, lon })));
/** El punto del camino a `m` metros, suavizado (Catmull-Rom) y desplazado un poco a la derecha de la marcha. */
function enCamino(m: number, lado: number) {
  const i = Math.max(0, Math.min(CAMINO.length - 2, tramos.findLastIndex((x) => x <= m))), u = Math.min(1, (m - tramos[i]!) / (tramos[i + 1]! - tramos[i]!));
  const p = (n: number) => CAMINO[Math.max(0, Math.min(CAMINO.length - 1, n))]!;
  const eje = (k: 0 | 1) => {
    const [a, b, c, d] = [p(i - 1)[k], p(i)[k], p(i + 1)[k], p(i + 2)[k]] as const;
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
  };
  return { lat: eje(0) + lado * 0.00004, lon: eje(1) + lado * 0.00003 };
}
for (let s = 0; s < SEMANAS; s++) for (const [dia, hora, base] of [[1, 19, 4300], [6, 10, 5600]] as const) {
  if (s === 4 && dia === 6) continue;
  const inicio = cuando(s, dia, hora, Math.floor(entre(0, 40))), meta = base + s * (dia === 6 ? 380 : 180);
  const puntos: PuntoGps[] = [];
  const velocidad = 1000 / (356 - s * 4 + (dia === 6 ? 8 : 0)), ondas = entre(0, 6); // de 5:56 a 5:24 por kilómetro
  let m = 0, v = velocidad * 0.85;
  for (let t = inicio; m < meta; t += 3000) {
    const ida = m < meta / 2, lugar = enCamino(ida ? m : meta - m, Math.max(-1, Math.min(1, (meta / 2 - m) / 80)));
    puntos.push({ t, lat: lugar.lat + entre(-1, 1) * 0.000008, lon: lugar.lon + entre(-1, 1) * 0.00001, ele: 14 - (ida ? m : meta - m) / 700 + Math.sin(m / 400 + ondas) * 1.5, precision: Math.round(entre(3, 7)) });
    v += (velocidad * (1 + 0.05 * Math.sin(m / 700 + ondas)) - v) * 0.4;
    m += v * 3;
  }
  if (puntos.at(-1)!.t > ahora) continue;
  const r = resumirActividad(puntos, { pesoKg: pesoEn(inicio) }), id = uuidv7(inicio);
  if (!r) throw new Error("La carrera de ejemplo no tiene recorrido");
  poner("actividades", {
    id, perfilId, deporte: "carrera", inicio: r.inicio, fin: r.fin, duracion: r.duracion, enMovimiento: r.enMovimiento, distancia: r.distancia, desnivel: r.desnivel.subida,
    kcal: r.kcal, fuente: "gps", nota: "", sensacion: una([3, 4, 4, 5]), parciales: r.parciales, mejoresMarcas: r.mejoresMarcas,
  }, r.fin);
  poner("trazados", { id, perfilId, puntos: codificarTrazado(puntos) }, r.fin);
}
// ---- Sábados: fútbol sala y, de vez en cuando, escalada ----
for (let s = 0; s < SEMANAS; s++) {
  const inicio = cuando(s, 5, 12), goles = Math.floor(entre(0, 4));
  const d: DatosDeporte = s % 3 === 2
    ? { perfilId, deporte: "bloque", intensidad: 2, inicio, minutos: 90, detalle: { bloques: { verde: 5, amarillo: 4 + Math.floor(s / 3), azul: 1 + Math.floor(s / 2) } } }
    : { perfilId, deporte: "futbol", intensidad: 3, inicio, minutos: 60, detalle: { modo: "partido", formato: "sala", resultado: una(["ganado", "ganado", "empatado", "perdido"] as const), goles } };
  const a = crearActividadManual(d, uuidv7(inicio), pesoEn(inicio), inicio);
  if (a.fin < ahora) poner("actividades", { ...a }, a.fin);
}

// ---- Comida: alimentos corrientes con valores redondos, por 100 g ----
//                       kcal  prot  hidr  grasa fibra azúc  ración
const ALIMENTOS: Record<string, [number, number, number, number, number, number, [string, string, number]?]> = {
  "Copos de avena":      [372, 13.5, 58.7, 7, 10, 1],
  "Leche semidesnatada": [47, 3.4, 4.8, 1.6, 0, 4.8],
  "Yogur natural":       [61, 3.5, 4.7, 3.3, 0, 4.7, ["unidad", "unit", 125]],
  "Queso fresco batido": [46, 8, 3.5, 0.1, 0, 3.5],
  "Plátano":             [89, 1.1, 20, 0.3, 2.6, 15, ["unidad", "unit", 120]],
  "Manzana":             [52, 0.3, 11.5, 0.2, 2.4, 10, ["unidad", "unit", 180]],
  "Pan integral":        [247, 10, 41, 3.4, 7, 4, ["rebanada", "slice", 35]],
  "Tomate":              [18, 0.9, 2.7, 0.2, 1.2, 2.6],
  "Aceite de oliva":     [884, 0, 0, 100, 0, 0, ["cucharada", "spoon", 10]],
  "Huevo":               [143, 12.6, 0.7, 9.5, 0, 0.4, ["unidad", "unit", 60]],
  "Pechuga de pollo":    [110, 23, 0, 1.5, 0, 0],
  "Ternera magra":       [130, 21, 0, 5, 0, 0],
  "Merluza":             [80, 17, 0, 1.3, 0, 0],
  "Salmón":              [200, 20, 0, 13, 0, 0],
  "Atún al natural":     [110, 25, 0, 1, 0, 0, ["lata", "package", 56]],
  "Arroz blanco cocido": [130, 2.7, 28, 0.3, 0.4, 0.1],
  "Pasta cocida":        [150, 5.5, 29, 1, 2, 0.6],
  "Patata cocida":       [86, 1.7, 18, 0.1, 1.8, 0.9],
  "Lentejas cocidas":    [116, 9, 15, 0.4, 7.9, 1.8],
  "Garbanzos cocidos":   [140, 8, 18, 2.6, 7, 1],
  "Brócoli":             [34, 2.8, 4, 0.4, 2.6, 1.7],
  "Calabacín":           [17, 1.2, 2, 0.3, 1, 1.7],
  "Lechuga":             [15, 1.4, 1.5, 0.2, 1.3, 0.8],
  "Nueces":              [654, 15, 7, 65, 6.7, 2.6],
};
type Plato = [alimento: string, gramos: number];
const CARTA: Record<"breakfast" | "lunch" | "snack" | "dinner", { hora: number; platos: Plato[][] }> = {
  breakfast: { hora: 8, platos: [
    [["Copos de avena", 60], ["Leche semidesnatada", 250], ["Plátano", 120]],
    [["Pan integral", 70], ["Tomate", 80], ["Aceite de oliva", 10], ["Huevo", 120]],
    [["Queso fresco batido", 250], ["Copos de avena", 50], ["Manzana", 180]]] },
  lunch: { hora: 14, platos: [
    [["Pechuga de pollo", 200], ["Arroz blanco cocido", 220], ["Brócoli", 150], ["Aceite de oliva", 10]],
    [["Lentejas cocidas", 300], ["Pan integral", 35], ["Lechuga", 80], ["Atún al natural", 112], ["Aceite de oliva", 10]],
    [["Pasta cocida", 250], ["Ternera magra", 160], ["Tomate", 120], ["Aceite de oliva", 8]],
    [["Garbanzos cocidos", 250], ["Calabacín", 200], ["Huevo", 120], ["Aceite de oliva", 10]]] },
  snack: { hora: 17, platos: [
    [["Yogur natural", 250], ["Nueces", 20]], [["Queso fresco batido", 250], ["Plátano", 120]], [["Pan integral", 70], ["Atún al natural", 56], ["Tomate", 60]]] },
  dinner: { hora: 21, platos: [
    [["Salmón", 170], ["Patata cocida", 200], ["Lechuga", 100], ["Aceite de oliva", 5]],
    [["Merluza", 250], ["Patata cocida", 250], ["Calabacín", 200], ["Aceite de oliva", 12]],
    [["Huevo", 180], ["Pan integral", 70], ["Tomate", 150], ["Aceite de oliva", 8]]] },
};
const plano = (s: string) => s.normalize("NFKD").replace(/[^\x20-\x7f]/g, "").toLowerCase();

await sql.begin(async (tx) => {
  await tx`insert into credenciales (email, clave) values (${EMAIL}, ${await cifrarClave(clave)})`;
  await tx`insert into cuentas (email, perfil_id, nombre) values (${EMAIL}, ${perfilId}, ${NOMBRE})`;
  await guardar(tx, perfilId, registros);

  // El plan sale de la misma cuenta que hace la app: hombre, 29 años, 178 cm, 82 kg y un 10 % menos de lo que gasta.
  const usuario = crypto.randomUUID(), desde = fechaLocal(new Date(cuando(0, 0, 9)));
  const plan = { objective: "lose", adjustment: "-0.1", age: 29, equation: "male", height_cm: "178", weight_kg: "82", target_weight_kg: "76", activity: "sitting", trainings_per_week: 3, correction_kcal: 0, weekly: null };
  await tx`insert into nutricion.users (id, display_name, email, onboarding_complete, nutrition_profile) values (${usuario}, ${NOMBRE}, ${EMAIL}, true, ${tx.json(plan)})`;
  await tx`insert into nutricion.nutrition_goals (id, user_id, effective_from, calories, protein, carbohydrates, fat, fiber, source)
    values (gen_random_uuid(), ${usuario}, ${desde}, 2062, 164, 203.9, 65.6, 30, 'plan')`;
  await tx`insert into nutricion.weight_goals (id, user_id, effective_from, target_weight_kg) values (gen_random_uuid(), ${usuario}, ${desde}, 76)`;

  const ids = new Map<string, string>();
  for (const [nombre, [kcal, prot, hidr, grasa, fibra, azucar, racion]] of Object.entries(ALIMENTOS)) {
    const id = crypto.randomUUID(), norma = plano(nombre);
    ids.set(nombre, id);
    await tx`insert into nutricion.food_catalog_items (id, source, source_id, display_name, normalized_name, catalogue_type, quality_score, is_active,
        calories_per_100g, protein_per_100g, carbohydrates_per_100g, fat_per_100g, fiber_per_100g, sugars_per_100g)
      values (${id}, 'demo', ${norma}, ${nombre}, ${norma}, 'generic', 95, true, ${kcal}, ${prot}, ${hidr}, ${grasa}, ${fibra}, ${azucar})`;
    if (racion) await tx`insert into nutricion.food_portions (id, food_catalog_item_id, label, unit, amount_g, default_quantity) values (gen_random_uuid(), ${id}, ${racion[0]}, ${racion[1]}, ${racion[2]}, 1)`;
  }

  const comidas = [], entradas = [], pesadas = [], usos = new Map<string, { veces: number; ultima: number }>();
  for (let s = 0; s < SEMANAS; s++) for (let dia = 0; dia < 7; dia++) {
    const pesada = cuando(s, dia, 7, 30);
    if ((dia === 0 || dia === 3) && pesada < ahora) {
      const kg = pesoEn(pesada) + entre(-0.2, 0.2);
      pesadas.push({ id: crypto.randomUUID(), user_id: usuario, measured_on: fechaLocal(new Date(pesada)), weight_kg: kg.toFixed(1), body_fat_pct: (19.5 - (82 - kg) * 0.7).toFixed(1) });
    }
    for (const [tipo, { hora, platos }] of Object.entries(CARTA)) {
      const t = cuando(s, dia, hora, Math.floor(entre(0, 40)));
      if (t > ahora) continue;
      const comida = crypto.randomUUID();
      comidas.push({ id: comida, user_id: usuario, meal_type: tipo, logged_at: new Date(t) });
      for (const [nombre, gramos] of una(platos)) {
        const g = nombre === "Aceite de oliva" ? gramos : Math.round((gramos * entre(0.9, 1.12)) / 5) * 5, por = (x: number) => (x * g / 100).toFixed(3);
        const [kcal, prot, hidr, grasa, fibra, azucar] = ALIMENTOS[nombre]!, id = ids.get(nombre)!;
        entradas.push({
          id: crypto.randomUUID(), meal_id: comida, food_catalog_item_id: id, food_name_snapshot: nombre, quantity: g, unit: "g", grams: g, calories_snapshot: por(kcal),
          protein_snapshot: por(prot), carbohydrates_snapshot: por(hidr), fat_snapshot: por(grasa), fiber_snapshot: por(fibra), sugars_snapshot: por(azucar),
        });
        usos.set(id, { veces: (usos.get(id)?.veces ?? 0) + 1, ultima: t });
      }
    }
  }
  await tx`insert into nutricion.weight_entries ${tx(pesadas)}`;
  await tx`insert into nutricion.meals ${tx(comidas)}`;
  for (let i = 0; i < entradas.length; i += 500) await tx`insert into nutricion.food_entries ${tx(entradas.slice(i, i + 500))}`;
  await tx`insert into nutricion.user_food_usage ${tx([...usos].map(([id, u]) => ({ user_id: usuario, food_catalog_item_id: id, last_used_at: new Date(u.ultima), use_count: u.veces })))}`;
  for (const nombre of ["Copos de avena", "Pechuga de pollo", "Plátano"]) await tx`insert into nutricion.food_favorites (user_id, food_catalog_item_id) values (${usuario}, ${ids.get(nombre)!})`;
});
await sql.end();
console.log(`Cuenta de ejemplo cargada.\n  Email: ${EMAIL}\n  Contraseña: ${clave}`);
