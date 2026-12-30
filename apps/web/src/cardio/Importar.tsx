import {
  duracion, ErrorImportar, leerActividad, numero, prepararImportacion, TAM_MAX_ARCHIVO_CARDIO, uuidv7, type ActividadImportada, type Deporte,
} from "@opengains/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { db } from "../db/db";
import { useEstado } from "../estado";
import { sincronizar } from "../sync/sync";
import { Icono } from "../ui/Icono";
import { Opciones } from "../ui/Opciones";
import { useVolver } from "../ui/volver";
import { nombreDeporte } from "./formato";

const DEPORTES = ([["carrera", "ruta"], ["caminata", "pasos"]] as const).map(([id, icono]) => [id, nombreDeporte(id), icono] as const);

async function leer(archivo: File) {
  if (archivo.size > TAM_MAX_ARCHIVO_CARDIO) throw new ErrorImportar("El archivo supera los 16 MB.");
  return leerActividad(archivo.name, new Uint8Array(await archivo.arrayBuffer()));
}

export function Importar() {
  const [params] = useSearchParams();
  const compartido = params.get("archivo");
  const { perfilId, ajustes } = useEstado();
  const nav = useNavigate();
  const volver = useVolver("/cardio");
  const [datos, setDatos] = useState<ActividadImportada | null>(null);
  const [deporte, setDeporte] = useState<Deporte>("carrera");
  const [error, setError] = useState(params.get("error") === "tamano" ? "El archivo supera los 16 MB." : params.has("error") ? "No se pudo recibir el archivo." : "");
  const [ocupado, setOcupado] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [id, setId] = useState(() => compartido ?? uuidv7());

  function mostrar(r: ActividadImportada) {
    setDatos(r);
    setDeporte(r.deporte ?? "carrera");
  }

  useEffect(() => {
    if (!compartido) return;
    let vigente = true;
    setOcupado(true);
    void db.archivosCardio.get(compartido).then((fila) => {
      if (!fila) throw new ErrorImportar("El archivo compartido ya no está disponible.");
      return leer(fila.fichero);
    }).then((r) => { if (vigente) mostrar(r); }).catch((e) => {
      if (vigente) setError(e instanceof ErrorImportar ? e.message : "No se pudo abrir el archivo.");
    }).finally(() => { if (vigente) setOcupado(false); });
    return () => { vigente = false; };
  }, [compartido]);

  const vista = useMemo(() => {
    if (!datos) return null;
    try {
      return prepararImportacion(datos, id, perfilId, deporte, ajustes.pesoCorporal, Date.now());
    } catch (e) {
      return e instanceof ErrorImportar ? e.message : "No se pudo preparar la actividad.";
    }
  }, [datos, id, perfilId, deporte, ajustes.pesoCorporal]);
  const actividad = vista && typeof vista !== "string" ? vista.actividad : null;

  async function elegir(archivo: File) {
    setOcupado(true);
    setError("");
    setDatos(null);
    try { mostrar(await leer(archivo)); setId(uuidv7()); }
    catch (e) { setError(e instanceof ErrorImportar ? e.message : "No se pudo abrir el archivo."); }
    finally { setOcupado(false); }
  }

  async function guardar() {
    if (!vista || typeof vista === "string" || ocupado) return;
    setOcupado(true);
    setError("");
    try {
      const ahora = Date.now();
      await db.transaction("rw", [db.actividades, db.trazados, db.archivosCardio], async () => {
        if (!(await db.actividades.get(id))) {
          await db.actividades.add({ ...vista.actividad, actualizado: ahora });
          await db.trazados.add({ ...vista.trazado, actualizado: ahora });
        }
        if (compartido) await db.archivosCardio.delete(compartido);
      });
      void sincronizar();
      nav(`/cardio/${id}`, { replace: true });
    } catch {
      setError("No se pudo guardar la actividad. Inténtalo de nuevo.");
      setOcupado(false);
    }
  }

  return (
    <main className="pagina">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle">Importar actividad</h1>
      <input ref={input} type="file" accept=".gpx,.tcx,.fit,application/gpx+xml,application/vnd.garmin.tcx+xml,application/vnd.ant.fit" hidden
        onChange={(e) => {
          const archivo = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (archivo) void elegir(archivo);
        }} aria-label="Archivo GPX, TCX o FIT" />
      {actividad && (
        <section className="tarjeta cardio-modulo">
          <h2 className="h2">{actividad.nota || new Date(actividad.inicio).toLocaleDateString("es-ES")}</h2>
          <dl className="cardio-cifras">
            <div><dt>Distancia</dt><dd className="num">{numero(actividad.distancia / 1000)} <small>km</small></dd></div>
            <div><dt>En movimiento</dt><dd className="num">{duracion(actividad.enMovimiento)}</dd></div>
          </dl>
          <span id="importar-deporte" className="solo-lector">Deporte</span>
          <Opciones opciones={DEPORTES} valor={deporte} onElegir={setDeporte} etiquetadoPor="importar-deporte" />
        </section>
      )}
      {error ? <p role="alert">{error}</p> : typeof vista === "string" && <p role="alert">{vista}</p>}
      <div className="cardio-importar-mandos">
        {actividad && <button className="btn btn-primario" disabled={ocupado} onClick={guardar}>Guardar actividad</button>}
        <button className={`btn ${actividad ? "btn-sec" : "btn-primario"}`} disabled={ocupado} onClick={() => input.current?.click()}>
          <Icono n="subir" />{actividad ? "Elegir otro archivo" : "Elegir archivo GPX, TCX o FIT"}
        </button>
      </div>
    </main>
  );
}
