import { numero } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useRef, useState } from "react";
import { db } from "../db/db";
import { descargar, exportarCSV, exportarTodo, importarTodo } from "../db/exportar";
import { useEstado } from "../estado";
import { useCuerpo } from "../gym/tresd/cuerpo";
import { urlMini } from "../gym/tresd/datos";
import { estadoAlmacenamiento, pedirPersistencia, soportaWakeLock } from "../lib/dispositivo";
import { useSync, volverAEntrar } from "../sync/sync";
import { useAvisos } from "../ui/Avisos";
import { ConPunto } from "../ui/Cabecera";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";

const CACHE_MEDIA = "opengains-media-v1";
const mb = (b: number | null) => (b == null ? "–" : b >= 1073741824 ? `${numero(b / 1073741824, 1)} GB` : `${numero(b / 1048576, 0)} MB`);

function Pantalla({ titulo, clase, children }: { titulo: string; clase: string; children: ReactNode }) {
  const volver = useVolver("/perfil");
  return (
    <main className={`pagina perfil ${clase}`}>
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle"><ConPunto texto={titulo} /></h1>
      {children}
    </main>
  );
}

/** Perfil › Copias: dónde se guardan los datos, copia en JSON, importarla y las series en CSV. */
export function Copias() {
  const { perfilId, catalogo } = useEstado();
  const avisar = useAvisos();
  const fichero = useRef<HTMLInputElement>(null);
  return (
    <Pantalla titulo="Copias" clase="copias">
      <EstadoCuenta />
      <div className="botones-col">
        <button className="btn btn-sec btn-ancho" onClick={async () => {
          descargar(`opengains-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportarTodo()), "application/json");
          await db.meta.put({ clave: "ultimaExportacion", valor: Date.now() });
        }}><Icono n="descargar" />Exportar copia (JSON)</button>
        <button className="btn btn-sec btn-ancho" onClick={() => fichero.current?.click()}><Icono n="subir" />Importar copia</button>
        <button className="btn btn-sec btn-ancho" onClick={async () => descargar(`opengains-series-${new Date().toISOString().slice(0, 10)}.csv`,
          await exportarCSV((id) => catalogo.porId.get(id)?.nombre ?? id), "text/csv;charset=utf-8")}><Icono n="descargar" />Exportar series (CSV)</button>
        <input ref={fichero} type="file" accept="application/json,.json" hidden onChange={async (ev) => {
          const f = ev.target.files?.[0];
          ev.target.value = "";
          if (!f) return;
          try {
            const r = await importarTodo(JSON.parse(await f.text()), perfilId);
            if (r.cambiaPerfil) { location.reload(); return; }
            avisar({ texto: `Importado: ${r.nuevos} registros nuevos y ${r.actualizados} actualizados.`, ms: 6000 });
          } catch (e) {
            avisar({ texto: e instanceof Error ? e.message : "No se pudo leer el archivo.", ms: 6000 });
          }
        }} />
      </div>
    </Pantalla>
  );
}

/** Perfil › Sin conexión: almacenamiento persistente, espacio usado y descarga de las imágenes del catálogo. */
export function SinConexion() {
  const { catalogo } = useEstado();
  const cuerpo = useCuerpo();
  const avisar = useAvisos();
  const [refresco, setRefresco] = useState(0);
  const alm = useLiveQuery(() => estadoAlmacenamiento(), [refresco]);
  const [progreso, setProgreso] = useState<{ hecho: number; total: number } | null>(null);

  const descargarMedia = async () => {
    const urls = [...new Set(catalogo.lista.flatMap((e) => urlMini(e.id, catalogo.tresd, cuerpo) ?? []))];
    const cache = await caches.open(CACHE_MEDIA);
    const faltan: string[] = [];
    for (const u of urls) if (!(await cache.match(u))) faltan.push(u);
    setProgreso({ hecho: 0, total: faltan.length });
    let hecho = 0, fallos = 0;
    for (let i = 0; i < faltan.length; i += 8) {
      await Promise.all(faltan.slice(i, i + 8).map((u) => cache.add(u).catch(() => { fallos++; })));
      hecho = Math.min(faltan.length, i + 8);
      setProgreso({ hecho, total: faltan.length });
    }
    setProgreso(null);
    setRefresco((r) => r + 1);
    avisar({ texto: fallos ? `Faltan ${fallos} imágenes. Vuelve a intentarlo con conexión.` : "Imágenes guardadas en el móvil." });
  };

  return (
    <Pantalla titulo="Sin conexión" clase="sin-conexion">
      <ul className="estado-lista">
        <li><Icono n={alm?.persistente ? "check" : "aviso"} className={alm?.persistente ? "ok" : "alerta"} />
          <span>{alm?.persistente ? "Almacenamiento persistente activado: el navegador no borrará tus datos." :
            "El navegador puede borrar los datos si falta espacio. Instala la app y vuelve a pedirlo, y exporta copias."}</span></li>
        <li><Icono n="info" className="tenue" /><span>Usado: {mb(alm?.usado ?? null)} de {mb(alm?.cuota ?? null)} disponibles.</span></li>
        {!soportaWakeLock() && <li><Icono n="aviso" className="alerta" /><span>Este navegador no puede mantener la pantalla encendida durante el entreno.</span></li>}
      </ul>
      <div className="botones-col">
        {!alm?.persistente && <button className="btn btn-sec btn-ancho" onClick={async () => {
          const ok = await pedirPersistencia();
          avisar({ texto: ok ? "Almacenamiento persistente activado." : "El navegador lo ha denegado. En iPhone suele concederse con la app instalada." });
          setRefresco((r) => r + 1);
        }}>Pedir almacenamiento persistente</button>}
        {progreso ? (
          <div className="progreso" role="progressbar" aria-valuenow={progreso.hecho} aria-valuemax={progreso.total} aria-label="Descargando imágenes">
            <span className="sec">Descargando {progreso.hecho} de {progreso.total}…</span>
            <div className="barra"><i style={{ transform: `scaleX(${progreso.total ? progreso.hecho / progreso.total : 1})` }} /></div>
          </div>
        ) : (
          <button className="btn btn-sec btn-ancho" onClick={descargarMedia}>Guardar todas las miniaturas (≈4 MB)</button>
        )}
      </div>
      <p className="sec">Las imágenes de los ejercicios que abres se guardan solas para usarlas sin conexión.</p>
    </Pantalla>
  );
}

function EstadoCuenta() {
  const { conexion, email, ultima } = useSync();
  if (conexion === "conectado" && email) {
    return <p className="sec">Se guarda en este móvil y en tu cuenta ({email}){ultima ? `. Última copia: ${new Date(ultima).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}` : ""}.</p>;
  }
  if (conexion === "sesion") {
    return (
      <div className="botones-col">
        <p className="sec">Tu sesión ha caducado. Los cambios siguen en el móvil hasta que vuelvas a entrar.</p>
        <button className="btn btn-sec btn-ancho" onClick={volverAEntrar}>Volver a entrar</button>
      </div>
    );
  }
  if (conexion === "sin_conexion") return <p className="sec">Sin conexión. Los cambios se guardan en el móvil y se subirán al volver.</p>;
  return <p className="sec">Todo se guarda solo en este móvil. Exporta de vez en cuando una copia.</p>;
}

