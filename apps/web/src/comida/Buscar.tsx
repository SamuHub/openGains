import { type AlimentoBuscado, detalleAlimento, numero } from "@opengains/core";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { claveNutricion, clienteConsultas } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import type { components } from "../servicios/nutricion.gen";
import { useAvisos } from "../ui/Avisos";
import { AccionFlotante } from "../ui/AccionFlotante";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { useAnadir } from "./anadir";
import { useYo } from "./datos";
import { DetalleAlimento, type FichaAlimento, Miniatura } from "./DetalleAlimento";
import { ListaReutilizables } from "./Reutilizar";

type Candidato = components["schemas"]["FoodCandidate"];
const POR_PAGINA = 20;

/** Ficha de un resultado de búsqueda. */
export function fichaDe(c: Candidato): FichaAlimento {
  return {
    nombre: c.display_name, detalle: detalleAlimento(c), imagen: c.image_url,
    por100: { kcal: Number(c.calories_per_100g), proteina: Number(c.protein_per_100g), hidratos: Number(c.carbohydrates_per_100g), grasa: Number(c.fat_per_100g) },
    fibra100: c.fiber_per_100g == null ? null : Number(c.fiber_per_100g),
    azucares100: c.sugars_per_100g == null ? null : Number(c.sugars_per_100g),
    porciones: [c.serving_description, ...(c.portions ?? []).map((p) => `${p.label} (${numero(Number(p.grams_per_unit), 1)} g)`)].filter((x): x is string => !!x),
  };
}

/** Resultados de búsqueda paginados por cursor. */
function useBusqueda(uid: string | undefined, texto: string) {
  const query = texto.trim();
  return useInfiniteQuery({
    queryKey: claveNutricion("/foods/search", { query, user_id: uid }),
    queryFn: ({ pageParam, signal }) =>
      pedir(nutricion.GET("/foods/search", { params: { query: { query, user_id: uid, cursor: pageParam, limit: POR_PAGINA } }, signal })),
    initialPageParam: 0,
    getNextPageParam: (ultima) => (ultima.next_cursor ? Number(ultima.next_cursor) : undefined),
    enabled: !!uid && query.length >= 2,
    staleTime: 5 * 60_000,
  });
}

/**
 * Buscar alimentos (PRODUCT_SPEC §9): `/comida/buscar?para=<borrador>&dia=…`. Tocar un resultado abre su ficha; solo
 * su «+» lo selecciona. «Añadir» lleva la selección al borrador de Ajustar comida, sin cantidad. Mientras no se escribe
 * nada, salen las comidas para reutilizar, salvo que ya haya alimentos elegidos.
 */
export function Buscar() {
  const [q] = useSearchParams();
  const volver = useVolver("/comida");
  const yo = useYo();
  const uid = yo.data?.id;
  const { anadir: llevar, anadirItems, listo } = useAnadir(uid, q.get("para") ?? "nueva", q.get("dia"));
  const [texto, setTexto] = useState("");
  const diferido = useDeferredValue(texto);
  const [consulta, setConsulta] = useState("");
  useEffect(() => { const t = setTimeout(() => setConsulta(diferido), 250); return () => clearTimeout(t); }, [diferido]);
  const busqueda = useBusqueda(uid, consulta);
  const [elegidos, setElegidos] = useState<Candidato[]>([]);
  const [ficha, setFicha] = useState<Candidato | null>(null);
  const avisar = useAvisos();
  const [recordadas, setRecordadas] = useState<string[]>([]);
  const plana = (t: string) => t.trim().toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const puedeRecordar = (c: Candidato) => consulta.trim().length >= 2 && plana(consulta) !== plana(c.display_name) && !recordadas.includes(plana(consulta));
  /** Alias: al buscar lo mismo, este alimento saldrá el primero. */
  const recordar = async (c: Candidato) => {
    if (!uid) return;
    const alias = consulta.trim();
    try {
      await pedir(nutricion.POST("/foods/aliases", { body: {
        user_id: uid, alias, ...(c.kind === "user_food" ? { user_food_id: c.id } : { food_catalog_item_id: c.id }),
      } }));
      setRecordadas((l) => [...l, plana(alias)]);
      setFicha(null);
      avisar({ texto: `Al buscar «${alias}» saldrá primero.` });
      await clienteConsultas.invalidateQueries({ queryKey: claveNutricion("/foods/search") });
    } catch (x) {
      avisar({ texto: x instanceof ErrorNutricion && x.estado === 422 ? `«${alias}» ya lleva a otro alimento.` : "No se ha podido recordar la búsqueda." });
    }
  };
  // Una página puede repetir un resultado de la anterior (el servidor ordena cada petición por su cuenta): se quita.
  const resultados = [...new Map((busqueda.data?.pages.flatMap((p) => p.results) ?? []).map((c) => [c.id, c])).values()];
  const elegido = (c: Candidato) => elegidos.some((e) => e.id === c.id);
  const alternar = (c: Candidato) => setElegidos((l) => (l.some((e) => e.id === c.id) ? l.filter((e) => e.id !== c.id) : [...l, c]));

  const anadir = () => llevar(elegidos as AlimentoBuscado[]);

  const corta = consulta.trim().length < 2;
  return (
    <main className={`pagina buscar${elegidos.length ? " con-barra" : ""}`}>
      <header className="cab-barra buscar-cab">
        <button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
        <label className="buscar-campo">
          <Icono n="buscar" />
          <span className="solo-lector">Buscar alimento</span>
          <input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoFocus placeholder="Buscar alimento"
            value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
      </header>

      {corta ? (uid && !elegidos.length ? <ListaReutilizables uid={uid} anadirItems={anadirItems} listo={listo} /> : null)
        : busqueda.isPending ? <div aria-busy="true"><span className="solo-lector">Buscando…</span></div>
        : busqueda.error ? (
          <p className="vacio-linea vacio-error" role="alert">
            <Icono n="aviso" />
            <span>{busqueda.error instanceof ErrorNutricion ? busqueda.error.message : "No se ha podido buscar."}</span>
            <button className="btn-texto" onClick={() => void busqueda.refetch()}>Reintentar</button>
          </p>
        ) : resultados.length === 0 ? (
          <p className="vacio-linea"><Icono n="buscar" />Sin resultados para «{consulta.trim()}».</p>
        ) : (
          <>
            <ul className="resultados lista-tarjeta" aria-label="Resultados">
              {resultados.map((c) => {
                const si = elegido(c);
                const det = detalleAlimento(c);
                return (
                  <li key={c.id}>
                    <button type="button" className="resultado" onClick={() => setFicha(c)}>
                      <Miniatura imagen={c.image_url} nombre={c.display_name} />
                      <span className="resultado-texto">
                        <b>{c.display_name}</b>
                        <span className="sec">{[det, `${numero(Number(c.calories_per_100g), 0)} kcal/100 g`].filter(Boolean).join(" · ")}</span>
                      </span>
                    </button>
                    <button type="button" className={`elegir${si ? " si" : ""}`} aria-pressed={si}
                      aria-label={si ? `Quitar ${c.display_name} de la selección` : `Elegir ${c.display_name}`} onClick={() => alternar(c)}>
                      <Icono n={si ? "check" : "mas"} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {busqueda.hasNextPage && (
              <button className="btn btn-sec btn-ancho buscar-mas" onClick={() => void busqueda.fetchNextPage()} disabled={busqueda.isFetchingNextPage}>
                {busqueda.isFetchingNextPage ? "Cargando…" : "Más resultados"}
              </button>
            )}
          </>
        )}

      <AccionFlotante visible={elegidos.length > 0} onClick={anadir} disabled={!listo}
        cifra={(
          <span className="grupo-miniaturas" aria-hidden="true">
            {elegidos.slice(0, 3).map((c) => <Miniatura key={c.id} imagen={c.image_url} nombre={c.display_name} />)}
            {elegidos.length > 3 && <span className="miniatura sin-foto num">+{elegidos.length - 3}</span>}
          </span>
        )}>
        Añadir {elegidos.length === 1 ? "1 alimento" : `${elegidos.length} alimentos`}
      </AccionFlotante>

      <DetalleAlimento ficha={ficha ? fichaDe(ficha) : null} onCerrar={() => setFicha(null)}>
        {ficha && (
          <button className={`btn btn-ancho ${elegido(ficha) ? "btn-sec" : "btn-primario"}`} onClick={() => { alternar(ficha); setFicha(null); }}>
            {elegido(ficha) ? "Quitar de la selección" : "Elegir"}
          </button>
        )}
        {ficha && puedeRecordar(ficha) && (
          <button className="btn btn-sec btn-ancho ficha-recordar" onClick={() => void recordar(ficha)}>Recordar «{consulta.trim()}» para este</button>
        )}
      </DetalleAlimento>
    </main>
  );
}
