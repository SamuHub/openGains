import {
  type Borrador, borradorCambiado, errorBorrador, fechaLocal, type ItemBorrador, itemsPeticion, momentoLocal, numero, nutrientesItem,
  type Operacion, parsear, type ResumenPendiente, TIPOS_COMIDA, tipoPorHora, totalesBorrador,
} from "@opengains/core";
import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { clienteConsultas, refrescarNutricion } from "../servicios/consultas";
import { ErrorNutricion, mensajeDeEstado, nutricion, pedir } from "../servicios/nutricion";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { AccionFlotante } from "../ui/AccionFlotante";
import { Opciones } from "../ui/Opciones";
import { Teclado } from "../ui/Teclado";
import { useVolver } from "../ui/volver";
import { useBorradorGuardado } from "./borrador";
import { encolarComida, esperable } from "./cola";
import { DetalleAlimento, type FichaAlimento } from "./DetalleAlimento";
import { type DetalleComida, useComida, useYo } from "./datos";
import { diaValido, fechaLarga, ICONO_COMIDA } from "./Dia";
import { HojaFavorita } from "./Reutilizar";
import { useEnUnaLinea } from "../ui/Cabecera";
import { Rueda } from "../ui/Rueda";

const horaAhora = () => new Date().toTimeString().slice(0, 5);
const n = (v: string | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

/** Borrador a partir de una comida guardada: cada entrada conserva su instantánea. */
export function borradorDeComida(c: DetalleComida): Borrador {
  const t = new Date(c.logged_at);
  return {
    comida: c.id,
    tipo: c.meal_type,
    dia: fechaLocal(t),
    hora: t.toTimeString().slice(0, 5),
    items: c.items.map((e) => ({
      clave: e.id,
      entrada: e.id,
      alimento: {
        id: (e.food_catalog_item_id ?? e.user_food_id)!, tipo: e.food_catalog_item_id ? "catalogue" : "user_food",
        nombre: e.food_name, detalle: e.brand, imagen: e.image_url,
      },
      gramos: n(e.grams),
      instantanea: { gramosBase: n(e.grams), valores: { kcal: n(e.calories), proteina: n(e.protein), hidratos: n(e.carbohydrates), grasa: n(e.fat) } },
    })),
  };
}

/** Lo que el día pinta de una comida que espera en la cola. */
function resumenDe(b: Borrador): ResumenPendiente {
  const t = totalesBorrador(b.items);
  return { tipo: b.tipo, momento: momentoLocal(b.dia, b.hora), kcal: t.kcal, proteina: t.proteina, hidratos: t.hidratos, grasa: t.grasa, nombres: b.items.map((i) => i.alimento.nombre) };
}

const sinRed = () => { if (!navigator.onLine) throw new ErrorNutricion(0, mensajeDeEstado(0)); };

/** Borrador vacío de una comida nueva en el día elegido, con la hora actual. */
export function borradorNuevo(dia: string): Borrador {
  const hora = horaAhora();
  return { comida: null, tipo: tipoPorHora(hora), dia, hora, items: [] };
}

/**
 * Ajustar comida: `/comida/ajustar?dia=…` para una nueva y
 * `/comida/ajustar/:id` para editar. El borrador vive en el móvil por cuenta y comida hasta guardar o descartar.
 */
export function Ajustar() {
  const { id } = useParams();
  const yo = useYo();
  const [eliminada, setEliminada] = useState(false);
  const comida = useComida(yo.data?.id, id, !eliminada);
  const volver = useVolver("/comida");
  if (yo.isPending || (id && comida.isPending)) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  const e = yo.error ?? comida.error;
  if (!yo.data || e) {
    return (
      <main className="pagina ajustar">
        <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
        <p className="vacio-linea" role="alert"><Icono n="aviso" />{e instanceof ErrorNutricion ? e.message : "No se ha podido cargar la comida."}</p>
      </main>
    );
  }
  return <Editor key={id ?? "nueva"} uid={yo.data.id} guardada={comida.data ? borradorDeComida(comida.data) : null} onEliminada={setEliminada} />;
}

function Editor({ uid, guardada, onEliminada }: { uid: string; guardada: Borrador | null; onEliminada: (si: boolean) => void }) {
  const [q] = useSearchParams();
  const ir = useNavigate();
  const avisar = useAvisos();
  const volver = useVolver("/comida");
  const claveComida = guardada?.comida ?? "nueva";
  const [local, fijarLocal] = useBorradorGuardado(uid, claveComida);
  const inicial = useMemo(() => guardada ?? borradorNuevo(diaValido(q.get("dia"))), [guardada, q]);
  // Al guardar o eliminar, la pantalla baja tal como estaba (con «Guardando…»), aunque el borrador ya se haya vaciado.
  // El botón de guardar sigue a la vista desde que se toca hasta salir, aunque la recarga deje ya sin cambios pendientes.
  const [salida, setSalida] = useState<Borrador | null>(null);
  const [guardando, setGuardando] = useState(false);
  const b = salida ?? local ?? inicial;
  const cambiar = (x: Borrador) => fijarLocal(x);
  const cambiado = borradorCambiado(b, guardada);
  const totales = totalesBorrador(b.items);
  const [foco, setFoco] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [descartar, setDescartar] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [favorita, setFavorita] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const item = b.items.find((i) => i.clave === foco) ?? null;
  const [ficha, setFicha] = useState<FichaAlimento | null>(null);
  const verFicha = (i: ItemBorrador) => {
    const s = i.instantanea;
    const por100 = s && s.gramosBase > 0
      ? { kcal: (s.valores.kcal * 100) / s.gramosBase, proteina: (s.valores.proteina * 100) / s.gramosBase, hidratos: (s.valores.hidratos * 100) / s.gramosBase, grasa: (s.valores.grasa * 100) / s.gramosBase }
      : i.por100;
    if (por100) setFicha({ nombre: i.alimento.nombre, detalle: i.alimento.detalle, imagen: i.alimento.imagen, por100, gramos: i.gramos });
  };

  // Si el borrador local ya no difiere de lo guardado, no hace falta conservarlo.
  useEffect(() => { if (local && guardada && !borradorCambiado(local, guardada)) fijarLocal(null); }, [local, guardada, fijarLocal]);

  const salir = () => { setDescartar(false); fijarLocal(null); volver(); };
  const atras = () => (cambiado ? setDescartar(true) : salir());

  const abrirTeclado = (i: ItemBorrador) => { setFoco(i.clave); setTexto(i.gramos === null ? "" : numero(i.gramos, 1).replace(".", "")); };
  const fijarGramos = (clave: string, g: number | null) => cambiar({ ...b, items: b.items.map((i) => (i.clave === clave ? { ...i, gramos: g } : i)) });
  const tecla = (t: string) => {
    const nuevo = t === "borrar" ? texto.slice(0, -1) : t === "," ? (texto.includes(",") ? texto : `${texto || "0"},`) : texto === "0" ? t : texto + t;
    if (nuevo.replace(",", "").length > 6) return;
    setTexto(nuevo);
  };
  const ajuste = (d: number) => {
    const g = Math.max(0, (parsear(texto) ?? 0) + d);
    setTexto(numero(g, 1).replace(".", ""));
  };
  const aplicar = () => {
    if (!foco) return;
    const g = parsear(texto);
    fijarGramos(foco, g !== null && g > 0 ? Math.min(g, 10_000) : null);
    setFoco(null);
  };

  const quitar = (i: ItemBorrador) => {
    const pos = b.items.indexOf(i);
    const sin = { ...b, items: b.items.filter((x) => x !== i) };
    cambiar(sin);
    if (foco === i.clave) setFoco(null);
    avisar({
      texto: `Quitado: ${i.alimento.nombre}`,
      accion: { etiqueta: "Deshacer", fn: () => { const items = [...sin.items]; items.splice(pos, 0, i); cambiar({ ...sin, items }); } },
    });
  };

  /**
   * Al guardar o eliminar: refresca lo de nutrición (menos la comida eliminada, que ya no existe) y vuelve al día.
   * Si la operación ha ido a la cola no se espera al refresco: sin conexión no llegaría.
   */
  const terminar = async (dia: string, eliminada?: string, esperar = true, quedarse = false) => {
    const deEsa = (k: readonly unknown[]) => !!eliminada && JSON.stringify(k).includes(eliminada);
    const refresco = refrescarNutricion({ incluir: (k) => !deEsa(k) });
    if (esperar) await refresco;
    if (!quedarse) setSalida(b);
    fijarLocal(null);
    if (quedarse) { setOcupado(false); setGuardando(false); }
    setFoco(null);
    if (!quedarse) ir(dia === fechaLocal() ? "/comida" : `/comida?dia=${dia}`, { replace: true });
  };

  /** Guarda la comida y vuelve al día; con `luego`, se queda en la pantalla y lo ejecuta (guardar como favorita). */
  const guardar = async (luego?: () => void) => {
    const e = errorBorrador(b);
    if (e) { setError(e); return; }
    setOcupado(true);
    setGuardando(true);
    setError(null);
    // Las nuevas llevan su id desde el móvil: si se reenvían desde la cola, el servicio no las duplica.
    const id = b.comida ?? crypto.randomUUID();
    const cuerpo = { meal_type: b.tipo, logged_at: momentoLocal(b.dia, b.hora), items: itemsPeticion(b.items) };
    const op: Operacion = b.comida
      ? { comida: id, tipo: "editar", dia: b.dia, cuerpo, resumen: resumenDe(b) }
      : { comida: id, tipo: "crear", dia: b.dia, cuerpo: { id, user_id: uid, ...cuerpo }, resumen: resumenDe(b) };
    try {
      sinRed();
      if (b.comida) await pedir(nutricion.PUT("/meals/{meal_id}", { params: { path: { meal_id: b.comida }, query: { user_id: uid } }, body: cuerpo }));
      else await pedir(nutricion.POST("/meals", { body: { id, user_id: uid, ...cuerpo } }));
      // Cuenta el uso de la favorita de la que sale; si falla, la comida ya está guardada.
      if (b.favorita) await pedir(nutricion.POST("/recipes/{recipe_id}/use", { params: { path: { recipe_id: b.favorita }, query: { user_id: uid } } })).catch(() => undefined);
      await terminar(b.dia, undefined, true, !!luego);
      luego?.();
    } catch (x) {
      if (esperable(x)) {
        encolarComida(uid, op);
        avisar({ texto: "Sin conexión: se guardará al volver." });
        await terminar(b.dia, undefined, false);
        return;
      }
      setError(x instanceof ErrorNutricion ? x.message : "No se ha podido guardar la comida.");
      setOcupado(false);
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!b.comida) return;
    setOcupado(true);
    // Deja de pedir el detalle antes de borrar: el aviso del WebSocket llega antes de que se vuelva a pintar.
    onEliminada(true);
    await clienteConsultas.cancelQueries({ predicate: (c) => JSON.stringify(c.queryKey).includes(b.comida!) });
    try {
      sinRed();
      await pedir(nutricion.DELETE("/meals/{meal_id}", { params: { path: { meal_id: b.comida }, query: { user_id: uid } } }));
      setBorrar(false);
      avisar({ texto: "Comida eliminada." });
      await terminar(guardada?.dia ?? b.dia, b.comida);
    } catch (x) {
      if (esperable(x)) {
        encolarComida(uid, { comida: b.comida, tipo: "eliminar", dia: guardada?.dia ?? b.dia });
        setBorrar(false);
        avisar({ texto: "Sin conexión: se eliminará al volver." });
        await terminar(guardada?.dia ?? b.dia, b.comida, false);
        return;
      }
      onEliminada(false);
      setBorrar(false);
      setError(x instanceof ErrorNutricion ? x.message : "No se ha podido eliminar la comida.");
      setOcupado(false);
    }
  };

  const titulo = b.comida ? "Editar comida" : "Ajustar comida";
  const [refTitulo, tituloEnLinea] = useEnUnaLinea<HTMLSpanElement>(titulo, 36, 26);
  const buscar = `/comida/buscar?para=${encodeURIComponent(claveComida)}${b.comida ? "" : `&dia=${b.dia}`}`;

  return (
    <main className={`pagina ajustar con-barra${foco ? " con-teclado" : ""}`}>
      <header className="cab-barra ajustar-cab">
        <button className="icono-btn" onClick={atras} disabled={ocupado} aria-label="Volver"><Icono n="izq" /></button>
        <div className="ajustar-titulo">
          <p className="contexto">{fechaLarga(b.dia)}</p>
          <h1 className="titulo-detalle"><span ref={refTitulo} style={{ fontSize: tituloEnLinea.tam }} className={tituloEnLinea.envolver ? undefined : "una-linea"}>{titulo}</span></h1>
        </div>
        {/* Siempre a la vista (si desapareciera, el título cambiaría de ancho): con cambios, primero guarda la comida. */}
        {b.comida && <button className="icono-btn" onClick={() => (cambiado ? void guardar(() => setFavorita(true)) : setFavorita(true))} disabled={ocupado} aria-label="Guardar como favorita"><Icono n="estrella" /></button>}
        {b.comida && <button className="icono-btn" onClick={() => setBorrar(true)} disabled={ocupado} aria-label="Eliminar comida"><Icono n="papelera" /></button>}
      </header>

      <section className="ajustar-modulo" aria-labelledby="momento">
        <div className="ajustar-fila-titulo">
          <h2 id="momento" className="h2">Momento</h2>
          <input className="ajustar-hora num" type="time" aria-label="Hora" value={b.hora} required
            onChange={(e) => e.target.value && cambiar({ ...b, hora: e.target.value })} />
        </div>
        <Opciones opciones={TIPOS_COMIDA.map(([v, t]) => [v, t, ICONO_COMIDA[v]] as const)} valor={b.tipo} onElegir={(tipo) => cambiar({ ...b, tipo })} etiquetadoPor="momento" />
      </section>

      <section className="ajustar-modulo" aria-labelledby="alimentos">
        <div className="ajustar-fila-titulo">
          <h2 id="alimentos" className="h2">Alimentos</h2>
          <span className="ajustar-metodos">
            <Link to={buscar} className="icono-btn" aria-label="Buscar alimento"><Icono n="buscar" /></Link>
            <Link to={buscar.replace("/comida/buscar", "/comida/codigo")} className="icono-btn" aria-label="Escanear código"><Icono n="codigo" /></Link>
            <Link to={buscar.replace("/comida/buscar", "/comida/reutilizar")} className="icono-btn" aria-label="Reutilizar comida"><Icono n="repetir" /></Link>
          </span>
        </div>
        {b.items.length === 0 ? (
          <p className="vacio-linea"><Icono n="comida" />Busca un alimento para empezar.</p>
        ) : (
          <ul className="ajustar-items">
            {b.items.map((i) => {
              const v = nutrientesItem(i);
              return (
                <li key={i.clave} className={foco === i.clave ? "activo" : undefined}>
                  <button type="button" className="ajustar-item-texto" onClick={() => verFicha(i)}>
                    <b>{i.alimento.nombre}</b>
                    <span className="sec">{v ? `${numero(v.kcal, 0)} kcal` : i.alimento.detalle ?? ""}</span>
                  </button>
                  <button type="button" className={`ajustar-cantidad num${i.gramos === null ? " pendiente" : ""}`}
                    aria-label={i.gramos === null ? `Indicar gramos de ${i.alimento.nombre}` : `Cantidad de ${i.alimento.nombre}: ${numero(i.gramos, 1)} g`}
                    onClick={() => abrirTeclado(i)}>
                    {foco === i.clave ? `${texto || "–"} g` : i.gramos === null ? "Indicar g" : `${numero(i.gramos, 1)} g`}
                  </button>
                  <button type="button" className="icono-btn" aria-label={`Quitar ${i.alimento.nombre}`} onClick={() => quitar(i)}><Icono n="papelera" /></button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="ajustar-modulo ajustar-total" aria-labelledby="total">
        <div className="ajustar-fila-titulo">
          <h2 id="total" className="h2">Total de la comida</h2>
          {totales.pendientes > 0 && <span className="sec">{totales.pendientes === 1 ? "1 cantidad pendiente" : `${totales.pendientes} cantidades pendientes`}</span>}
        </div>
        <p className="ajustar-kcal num">{numero(totales.kcal, 0)}<small>kcal</small></p>
        {error && <p className="plan-error" role="alert">{error}</p>}
        <dl className="ajustar-macros">
          <div className="macro-proteina"><dt>Proteína</dt><dd className="num">{numero(totales.proteina, 1)} g</dd></div>
          <div className="macro-carbos"><dt>Carbohidratos</dt><dd className="num">{numero(totales.hidratos, 1)} g</dd></div>
          <div className="macro-grasa"><dt>Grasa</dt><dd className="num">{numero(totales.grasa, 1)} g</dd></div>
        </dl>
      </section>

      <AccionFlotante visible={guardando || (!foco && (cambiado || !b.comida))} onClick={() => void guardar()} disabled={ocupado}
        cifra={<span className="num">{numero(totales.kcal, 0)} kcal</span>}>
        {ocupado ? "Guardando…" : "Guardar comida"}
      </AccionFlotante>

      <AnimatePresence>
        {item && (
          <Teclado key="teclado" titulo={`${item.alimento.nombre}: ${texto || "–"} g`} anterior={null} campo="gramos" siguiente="Aplicar"
            onTecla={tecla} onAjuste={ajuste} onSiguiente={aplicar} onCerrar={() => setFoco(null)}
            rueda={<Rueda valor={parsear(texto) ?? 0} onCambiar={(g) => setTexto(String(g))} etiqueta={`Gramos de ${item.alimento.nombre}`} unidad="g" />} />
        )}
      </AnimatePresence>

      <DetalleAlimento ficha={ficha} onCerrar={() => setFicha(null)} />
      <HojaFavorita uid={uid} comida={favorita ? b.comida : null} nombres={b.items.map((i) => i.alimento.nombre)} hora={b.hora}
        onCerrar={() => setFavorita(false)} />
      <Hoja abierta={descartar} onCerrar={() => setDescartar(false)} titulo="¿Descartar los cambios?">
        <div className="hoja-acciones">
          <button className="btn btn-peligro btn-ancho" onClick={salir}>Descartar</button>
          <button className="btn btn-sec btn-ancho" onClick={() => setDescartar(false)}>Seguir editando</button>
        </div>
      </Hoja>
      <Hoja abierta={borrar} onCerrar={() => setBorrar(false)} titulo="¿Eliminar esta comida?">
        <div className="hoja-acciones">
          <button className="btn btn-peligro btn-ancho" onClick={() => void eliminar()} disabled={ocupado}>Eliminar</button>
          <button className="btn btn-sec btn-ancho" onClick={() => setBorrar(false)}>Cancelar</button>
        </div>
      </Hoja>
    </main>
  );
}
