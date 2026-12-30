import { itemsDeReutilizable, nombrePropuesto, numero } from "@opengains/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { consultaNutricion } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import type { components } from "../servicios/nutricion.gen";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { useVolver } from "../ui/volver";
import { useAnadir } from "./anadir";
import { nuevaClave } from "./borrador";
import { useYo } from "./datos";
import { Miniatura } from "./DetalleAlimento";

type Reutilizable = components["schemas"]["ReusableMealResponse"];
type Vista = "favorites" | "recent" | "frequent";
const VISTAS = [["favorites", "Favoritas"], ["recent", "Recientes"], ["frequent", "Frecuentes"]] as const;
/** Hora de la favorita o, en recientes y frecuentes, la de la última vez. */
const horaDe = (r: Reutilizable) =>
  r.preferred_time?.slice(0, 5) ?? (r.source_logged_at ? new Date(r.source_logged_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : null);
const TIPO: Record<Reutilizable["meal_type"], string> = { breakfast: "Desayuno", lunch: "Comida", snack: "Merienda", dinner: "Cena" };

/**
 * Reutilizar (PRODUCT_SPEC §18): `/comida/reutilizar?para=<borrador>&dia=…`, desde Ajustar comida. Tocar una comida lleva
 * sus alimentos, con las cantidades guardadas y la nutrición actual, a Ajustar comida. Desde el «+», la misma lista
 * sale en Buscar mientras no se escribe nada.
 */
export function Reutilizar() {
  const [q] = useSearchParams();
  const volver = useVolver("/comida");
  const yo = useYo();
  const uid = yo.data?.id;
  const { anadirItems, listo } = useAnadir(uid, q.get("para") ?? "nueva", q.get("dia"));
  const [texto, setTexto] = useState("");
  const consulta = useDeferredValue(texto.trim());

  return (
    <main className="pagina reutilizar">
      <header className="cab-barra buscar-cab">
        <button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
        <label className="buscar-campo">
          <Icono n="buscar" />
          <span className="solo-lector">Buscar comida</span>
          <input type="search" enterKeyHint="search" autoComplete="off" placeholder="Buscar comida" maxLength={60}
            value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
      </header>
      <h1 className="solo-lector">Reutilizar</h1>
      {uid && <ListaReutilizables uid={uid} consulta={consulta} anadirItems={anadirItems} listo={listo} />}
    </main>
  );
}

/** Favoritas, recientes y frecuentes, con la estrella y el menú de cada favorita. La usan Reutilizar y Buscar. */
export function ListaReutilizables({ uid, consulta = "", anadirItems, listo }: {
  uid: string; consulta?: string; anadirItems: ReturnType<typeof useAnadir>["anadirItems"]; listo: boolean;
}) {
  const [vista, setVista] = useState<Vista>("favorites");
  const lista = useQuery({
    ...consultaNutricion("/recipes", { params: { query: { user_id: uid, view: vista, ...(consulta ? { query: consulta } : {}) } } }),
    placeholderData: keepPreviousData,
  });
  const [estrella, setEstrella] = useState<Reutilizable | null>(null);
  const [menu, setMenu] = useState<Reutilizable | null>(null);

  const usar = (r: Reutilizable) =>
    anadirItems(itemsDeReutilizable(r.items, nuevaClave), {
      tipo: r.meal_type, ...(r.preferred_time ? { hora: r.preferred_time.slice(0, 5) } : {}), ...(r.kind === "favorite" ? { favorita: r.id } : {}),
    });
  const comidas = lista.data?.meals ?? [];

  return (
    <>
      <Segmentado opciones={VISTAS} valor={vista} onElegir={setVista} etiqueta="Comidas" rol="tab" className="reutilizar-vistas" />

      {lista.isPending ? <div aria-busy="true"><span className="solo-lector">Cargando…</span></div>
        : lista.error ? (
          <p className="vacio-linea vacio-error" role="alert">
            <Icono n="aviso" />
            <span>{lista.error instanceof ErrorNutricion ? lista.error.message : "No se han podido cargar las comidas."}</span>
            <button className="btn-texto" onClick={() => void lista.refetch()}>Reintentar</button>
          </p>
        ) : comidas.length === 0 ? (
          <p className="vacio-linea">
            <Icono n={vista === "favorites" ? "estrella" : "repetir"} />
            {consulta ? `Sin resultados para «${consulta}».`
              : vista === "favorites" ? "Aún no hay favoritas. Guárdalas con la estrella."
              : vista === "frequent" ? "Aún no hay comidas repetidas." : "Aún no hay comidas registradas."}
          </p>
        ) : (
          <ul className="reutilizables" aria-label={VISTAS.find(([v]) => v === vista)![1]} aria-busy={lista.isPlaceholderData}>
            {comidas.map((r) => (
              <li key={`${r.kind}-${r.id}`} className="tarjeta">
                <button type="button" className="reutilizable" onClick={() => usar(r)} disabled={!listo}>
                  <span className="reutilizable-cab">
                    <b>{r.name}</b>
                    <strong className="num">{numero(Number(r.calories), 0)} <small>kcal</small></strong>
                  </span>
                  <span className="sec">
                    {[TIPO[r.meal_type], horaDe(r), r.kind === "frequent" ? `${r.occurrence_count} veces` : null,
                      r.item_count === 1 ? "1 alimento" : `${r.item_count} alimentos`].filter(Boolean).join(" · ")}
                  </span>
                  <span className="grupo-miniaturas" aria-hidden="true">
                    {r.items.slice(0, 6).map((i, k) => <Miniatura key={k} imagen={i.image_url} nombre={i.food_name} />)}
                    {r.items.length > 6 && <span className="miniatura sin-foto num">+{r.items.length - 6}</span>}
                  </span>
                  {r.needs_review && <span className="reutilizable-aviso"><Icono n="aviso" />Necesita revisión</span>}
                </button>
                {r.kind === "favorite"
                  ? <button type="button" className="icono-btn" aria-label={`Opciones de ${r.name}`} onClick={() => setMenu(r)}><Icono n="puntos" /></button>
                  : <button type="button" className="icono-btn" aria-label={`Guardar ${r.name} como favorita`} onClick={() => setEstrella(r)}><Icono n="estrella" /></button>}
              </li>
            ))}
          </ul>
        )}

      <HojaFavorita uid={uid} comida={estrella?.id ?? null} nombres={estrella?.items.map((i) => i.food_name) ?? []}
        hora={estrella ? horaDe(estrella) : null} onCerrar={() => setEstrella(null)} onGuardada={() => setVista("favorites")} />
      <MenuFavorita uid={uid} favorita={menu} onCerrar={() => setMenu(null)} />
    </>
  );
}

/** Guardar una comida registrada como favorita: nombre propuesto y, si ya existe, la opción de reemplazarla. */
export function HojaFavorita({ uid, comida, nombres, hora, onCerrar, onGuardada }: {
  uid: string; comida: string | null; nombres: string[]; hora: string | null; onCerrar: () => void; onGuardada?: () => void;
}) {
  const avisar = useAvisos();
  const [nombre, setNombre] = useState("");
  const [existe, setExiste] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const propuesto = nombrePropuesto(nombres);
  useEffect(() => { if (comida) { setNombre(propuesto); setExiste(false); setError(null); } }, [comida, propuesto]);

  const guardar = async (reemplazar: boolean) => {
    if (!comida || !nombre.trim()) return;
    setOcupado(true);
    setError(null);
    try {
      await pedir(nutricion.POST("/recipes/from-meal", { body: {
        user_id: uid, meal_id: comida, name: nombre.trim(), preferred_time: (hora ?? new Date().toTimeString()).slice(0, 5), replace_existing: reemplazar,
      } }));
      avisar({ texto: "Guardada en favoritas." });
      onCerrar();
      onGuardada?.();
    } catch (x) {
      if (x instanceof ErrorNutricion && x.estado === 409) setExiste(true);
      else setError(x instanceof ErrorNutricion ? x.message : "No se ha podido guardar.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Hoja abierta={!!comida} onCerrar={onCerrar} titulo="Guardar como favorita" conCerrar>
      <form className="hoja-form" onSubmit={(e) => { e.preventDefault(); void guardar(false); }}>
        <label className="campo">
          <span>Nombre</span>
          <input className="entrada" value={nombre} maxLength={80} autoComplete="off" required
            onChange={(e) => { setNombre(e.target.value); setExiste(false); }} />
        </label>
        {existe && <p className="plan-error" role="alert">Ya hay una favorita con ese nombre.</p>}
        {error && <p className="plan-error" role="alert">{error}</p>}
        <div className="hoja-acciones">
          {existe
            ? <button type="button" className="btn btn-primario btn-ancho" onClick={() => void guardar(true)} disabled={ocupado}>Reemplazarla</button>
            : <button type="submit" className="btn btn-primario btn-ancho" disabled={ocupado || !nombre.trim()}>Guardar</button>}
        </div>
      </form>
    </Hoja>
  );
}

/** Renombrar o eliminar una favorita. */
function MenuFavorita({ uid, favorita, onCerrar }: { uid: string; favorita: Reutilizable | null; onCerrar: () => void }) {
  const avisar = useAvisos();
  const [nombre, setNombre] = useState("");
  const [borrar, setBorrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (favorita) { setNombre(favorita.name); setBorrar(false); setError(null); } }, [favorita]);

  const hacer = async (fn: () => Promise<unknown>, texto: string) => {
    setOcupado(true);
    setError(null);
    try {
      await fn();
      avisar({ texto });
      onCerrar();
    } catch (x) {
      setError(x instanceof ErrorNutricion && x.estado === 409 ? "Ya hay una favorita con ese nombre."
        : x instanceof ErrorNutricion ? x.message : "No se ha podido guardar.");
    } finally {
      setOcupado(false);
    }
  };
  const renombrar = () => favorita && hacer(() => pedir(nutricion.PATCH("/recipes/{recipe_id}/name", {
    params: { path: { recipe_id: favorita.id } }, body: { user_id: uid, name: nombre.trim() },
  })), "Favorita renombrada.");
  const eliminar = () => favorita && hacer(() => pedir(nutricion.DELETE("/recipes/{recipe_id}", {
    params: { path: { recipe_id: favorita.id }, query: { user_id: uid } },
  })), "Favorita eliminada.");

  return (
    <Hoja abierta={!!favorita} onCerrar={onCerrar} titulo={borrar ? "¿Eliminar esta favorita?" : "Favorita"} conCerrar={!borrar}>
      {borrar ? (
        <div className="hoja-acciones">
          <button className="btn btn-peligro btn-ancho" onClick={() => void eliminar()} disabled={ocupado}>Eliminar</button>
          <button className="btn btn-sec btn-ancho" onClick={() => setBorrar(false)}>Cancelar</button>
        </div>
      ) : (
        <form className="hoja-form" onSubmit={(e) => { e.preventDefault(); void renombrar(); }}>
          <label className="campo">
            <span>Nombre</span>
            <input className="entrada" value={nombre} maxLength={80} autoComplete="off" required onChange={(e) => setNombre(e.target.value)} />
          </label>
          {error && <p className="plan-error" role="alert">{error}</p>}
          <div className="hoja-acciones">
            <button type="submit" className="btn btn-primario btn-ancho" disabled={ocupado || !nombre.trim() || nombre.trim() === favorita?.name}>Renombrar</button>
            <button type="button" className="btn btn-sec btn-ancho peligro" onClick={() => setBorrar(true)}>Eliminar favorita</button>
          </div>
        </form>
      )}
    </Hoja>
  );
}
