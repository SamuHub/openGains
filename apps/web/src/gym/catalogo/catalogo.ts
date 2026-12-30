import type { Ejercicio, IndiceLigas, Taxonomia } from "@opengains/core";
import MiniSearch from "minisearch";

export const BASE_MEDIA = "/catalogo/";

export interface Catalogo {
  lista: Ejercicio[];
  porId: Map<string, Ejercicio>;
  taxonomia: Taxonomia;
  /** Ejercicios en 3D. Es opcional: sin los datos de pipeline/tresd.py, la app funciona igual. */
  tresd: IndiceTresd | null;
  /** Cómo se mide la liga de cada ejercicio. También es opcional: sin pipeline/ligas, no hay ligas. */
  ligas: IndiceLigas | null;
  /** Los de movilidad que se quitaron: tienen nombre para el historial, pero no salen en ninguna lista. */
  retirados: Set<string>;
  buscar: (texto: string) => string[];
  variantes: (e: Ejercicio) => Ejercicio[];
}

/** Un ejercicio en 3D: su movimiento, el peso de cada músculo y los errores comunes. */
export interface Tresd {
  clip: string;
  musculos: number[];
  errores: { id: string; zona: string; texto: string }[];
  /** Otra vista o versión de una ficha que ya tiene este mismo 3D. */
  repetido?: boolean;
}
export interface IndiceTresd {
  base: string;
  /** Carpeta de las miniaturas, con una por cuerpo y movimiento. */
  minis: string;
  ejercicios: Record<string, Tresd>;
}

/** Primero los propios y los que tienen 3D, y después el resto. */
export const rango = (e: Pick<Ejercicio, "id" | "origen">, tresd: IndiceTresd | null) =>
  e.origen === "usuario" || tresd?.ejercicios[e.id] ? 0 : 1;

/** Ficha que sobra: otra tiene ya el mismo 3D. Solo sale en las listas de quien la use. */
export const repetida = (id: string, tresd: IndiceTresd | null) => !!tresd?.ejercicios[id]?.repetido;

interface Retirado { id: string; nombre: string; registro: Ejercicio["registro"] }
const deRetirado = (r: Retirado): Ejercicio => ({
  ...r, origen: "fuerza", alias: [], tipo: "movilidad", principal: [], secundarios: [], regiones_extra: [], articulaciones: [],
  material: "Peso corporal", dificultad: null, unilateral: false, estilo: null, descripcion: null, pasos: [], consejos: [], media: null, atribucion: "",
});

/** Minúsculas y sin acentos, para que «biceps» encuentre «bíceps» y al revés. */
export const plegar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

let promesa: Promise<Catalogo> | null = null;

export function cargarCatalogo(): Promise<Catalogo> {
  promesa ??= (async () => {
    const [c, taxonomia, tresd, ligas] = await Promise.all([
      fetch(`${BASE_MEDIA}catalogo.json`).then((r) => {
        if (!r.ok) throw new Error(`No se pudo cargar el catálogo (${r.status}).`);
        return r.json() as Promise<{ ejercicios: Ejercicio[]; retirados?: Retirado[] }>;
      }),
      fetch(`${BASE_MEDIA}taxonomia.json`).then((r) => r.json() as Promise<Taxonomia>),
      fetch(`${BASE_MEDIA}tresd.json`).then((r) => (r.ok ? r.json() as Promise<IndiceTresd> : null)).catch(() => null),
      fetch(`${BASE_MEDIA}ligas.json`).then((r) => (r.ok ? r.json() as Promise<IndiceLigas> : null)).catch(() => null),
    ]);
    const lista = c.ejercicios;
    const retirados = (c.retirados ?? []).map(deRetirado);
    const porId = new Map([...retirados, ...lista].map((e) => [e.id, e]));
    const primeros = (a: Ejercicio, b: Ejercicio) => rango(a, tresd) - rango(b, tresd);
    const musc = (ids: string[]) => ids.map((m) => taxonomia.musculos[m]?.nombre ?? "").join(" ");
    const ms = new MiniSearch<Ejercicio>({
      fields: ["nombre", "alias", "musculos", "material"],
      storeFields: [],
      extractField: (doc, campo) => {
        if (campo === "alias") return doc.alias.join(" ");
        if (campo === "musculos") return musc(doc.principal);
        return (doc as unknown as Record<string, string>)[campo] ?? "";
      },
      processTerm: (t) => plegar(t),
      searchOptions: { boost: { nombre: 3, alias: 2 }, prefix: true, fuzzy: 0.2, combineWith: "AND" },
    });
    ms.addAll(lista);
    // La ficha que se queda de cada 3D: buscar por el nombre de una repetida, que no sale en la lista, lleva a esta.
    const principal = new Map(Object.entries(tresd?.ejercicios ?? {}).filter(([, t]) => !t.repetido).map(([id, t]) => [t.clip, id]));
    const conPrincipal = (id: string) => (repetida(id, tresd) ? [principal.get(tresd!.ejercicios[id]!.clip) ?? id, id] : [id]);
    const grupos = new Map<string, Ejercicio[]>();
    for (const e of lista) if (e.grupo) grupos.set(e.grupo, [...(grupos.get(e.grupo) ?? []), e]);
    return {
      lista, porId, taxonomia, tresd, ligas, retirados: new Set(retirados.map((e) => e.id)),
      buscar: (texto) => {
        const t = texto.trim();
        if (!t) return [];
        let r = ms.search(t);
        if (!r.length) r = ms.search(t, { combineWith: "OR" });
        // Dentro de cada grupo se mantiene el orden por parecido (sort es estable).
        return [...new Set(r.flatMap((x) => conPrincipal(x.id as string)))].map((id) => porId.get(id)!).sort(primeros).map((e) => e.id);
      },
      variantes: (e) => (e.grupo ? (grupos.get(e.grupo) ?? []).filter((x) => x.id !== e.id && !repetida(x.id, tresd)).sort(primeros) : []),
    };
  })();
  promesa.catch(() => { promesa = null; });
  return promesa;
}

export const urlMedia = (ruta: string) => BASE_MEDIA + ruta;

/**
 * Catálogo base + ejercicios propios del perfil (van primero en búsquedas que coincidan).
 * Los propios borrados siguen accesibles por id (para el historial) pero no salen en listas ni búsquedas.
 */
export function conPropios(base: Catalogo, todos: (Ejercicio & { borrado?: 0 | 1 })[]): Catalogo {
  if (!todos.length) return base;
  const propios = todos.filter((e) => !e.borrado);
  const porId = new Map(base.porId);
  for (const e of todos) porId.set(e.id, e);
  return {
    ...base, porId, lista: [...propios, ...base.lista],
    buscar: (texto) => {
      const t = plegar(texto.trim());
      const mios = t ? propios.filter((e) => plegar(`${e.nombre} ${e.alias.join(" ")}`).includes(t)).map((e) => e.id) : [];
      return [...mios, ...base.buscar(texto)];
    },
  };
}

export const NOMBRE_REGISTRO: Record<Ejercicio["registro"], string> = {
  peso_reps: "Peso y repeticiones", reps: "Repeticiones", lastre: "Lastre y repeticiones",
  asistencia: "Asistencia y repeticiones", tiempo: "Tiempo", distancia_tiempo: "Distancia y tiempo",
};
