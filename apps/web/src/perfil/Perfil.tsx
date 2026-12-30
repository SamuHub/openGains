import { guardarTema, preferenciaTema, type PreferenciaTema } from "../lib/tema";
import { duracion, numero, parsear } from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { type Ajustes, ajustesPorDefecto, db } from "../db/db";
import { useDuenoDelMovil } from "../lib/peso";
import { consultaNutricion } from "../servicios/consultas";
import { useEstado } from "../estado";
import { activarPerfil } from "../db/acciones";
import { HojaPersonas } from "../ui/Personas";
import { useSync } from "../sync/sync";
import { estadoAlmacenamiento, puedeVibrar } from "../lib/dispositivo";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { Segmentado } from "../ui/Segmentado";
import { ConPunto } from "../ui/Cabecera";
import { FilaRecordatorio, HojaRecordatorio } from "./Recordatorio";
import { FilaSaludIphone, HojaSaludIphone } from "./SaludIphone";
import { useCuerpo, useSexoDe } from "../gym/tresd/cuerpo";
import { Cuenta } from "../cuenta/Cuenta";

export function Perfil() {
  const { perfilId, ajustes, catalogo, cambiarPerfil } = useEstado();
  const nav = useNavigate();
  const volver = useVolver("/");
  const perfil = useLiveQuery(() => db.perfiles.get(perfilId), [perfilId]);
  const alm = useLiveQuery(() => estadoAlmacenamiento(), []);
  // `?hoja=salud` abre la conexión con Salud del iPhone (desde Actividad › Movimiento).
  const [q] = useSearchParams();
  const [hoja, setHoja] = useState<null | "descanso" | "peso" | "nombre" | "dias" | "series" | "gimnasio" | "persona" | "salud" | "recordatorio">(() => (q.get("hoja") === "salud" ? "salud" : null));
  const [tema, setTema] = useState<PreferenciaTema>(preferenciaTema);
  // Sobre lo guardado, no sobre los ajustes en uso: en estos el peso puede venir de nutrición.
  const guardar = async (c: Partial<Ajustes>) =>
    db.ajustes.put({ ...ajustesPorDefecto(perfilId), ...(await db.ajustes.get(perfilId)), ...c, actualizado: Date.now() });
  // El peso de la dueña del móvil es el de nutrición (uno solo), que se añade en «Cuerpo y progreso».
  const esDueno = useDuenoDelMovil() === perfilId;
  const yo = useQuery({ ...consultaNutricion("/users/me"), enabled: esDueno });
  useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: yo.data?.id ?? "" } } }), enabled: esDueno && !!yo.data });

  const cuerpo = useCuerpo(), sexo = useSexoDe()(perfilId, ajustes);

  const cambiarTema = (t: PreferenciaTema) => { setTema(t); guardarTema(t); };
  // Los pasos de Salud son de la cuenta: solo la dueña del móvil, con la API detrás.
  const sync = useSync();
  const conCuenta = sync.conexion === "conectado" && !!sync.perfilCuenta;

  return (
    <main className="pagina perfil">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle"><ConPunto texto="Perfil" /></h1>

      <section className="perfil-identidad" aria-label="Persona">
        <button className="perfil-nombre" onClick={() => setHoja("nombre")} aria-label={`Nombre: ${perfil?.nombre ?? ""}`}>
          <span className="perfil-letra" aria-hidden="true">{perfil?.nombre.trim().charAt(0).toLocaleUpperCase("es-ES")}</span>
          <span className="perfil-texto">{perfil?.nombre}</span>
        </button>
        <button className="perfil-cambiar" onClick={() => setHoja("persona")}><Icono n="usuarios" />Cambiar de persona</button>
      </section>

      <section className="grupo">
        <h2 className="h2"><ConPunto texto="Entreno" /></h2>
        <ul className="ajustes">
          {esDueno ? (
            <>
              <li><Link to="/progreso"><span>Peso corporal</span><span className="valor num">{ajustes.pesoCorporal ? `${numero(ajustes.pesoCorporal)} kg` : "Sin indicar"}<Icono n="der" className="tenue" /></span></Link></li>
              <li><button onClick={() => setHoja("peso")}><span>Peso corporal en ejercicios</span><span className="valor num">{Math.round(ajustes.pctPesoCorporal * 100)} %</span></button></li>
            </>
          ) : (
            <li><button onClick={() => setHoja("peso")}><span>Peso corporal</span><span className="valor num">{ajustes.pesoCorporal ? `${numero(ajustes.pesoCorporal)} kg` : "Sin indicar"}</span></button></li>
          )}
          <li><div className="fila-ajuste"><span>Ligas</span>
            <Segmentado className="seg-peq" etiqueta="Con quién se comparan tus ligas" valor={sexo} onElegir={(s) => void guardar({ sexo: s })}
              opciones={[["male", "Hombre"], ["female", "Mujer"]]} /></div></li>
          <li><button onClick={() => setHoja("descanso")}><span>Descanso por defecto</span><span className="valor num">{duracion(ajustes.descanso)}</span></button></li>
          <li><button onClick={() => setHoja("dias")}><span>Días por semana</span><span className="valor num">{ajustes.objetivoDias}</span></button></li>
          <li><button onClick={() => setHoja("series")}><span>Series por músculo y semana</span><span className="valor num">{ajustes.objetivoSeries}</span></button></li>
          <li><button onClick={() => setHoja("gimnasio")}><span>Mi gimnasio</span><span className="valor">{ajustes.materiales ? `${ajustes.materiales.length} materiales` : "Todo el material"}</span></button></li>
        </ul>
      </section>

      <section className="grupo">
        <h2 className="h2"><ConPunto texto="Avisos" /></h2>
        <ul className="ajustes">
          <li><label className="interruptor"><span>Voz en el descanso y la carrera</span>
            <input type="checkbox" role="switch" checked={ajustes.voz} onChange={(e) => guardar({ voz: e.target.checked })} /></label></li>
          <li><label className="interruptor"><span>Sonido al terminar el descanso</span>
            <input type="checkbox" role="switch" checked={ajustes.sonido} onChange={(e) => guardar({ sonido: e.target.checked })} /></label></li>
          <li><label className="interruptor"><span>Vibración{!puedeVibrar() && <span className="sec"> (este navegador no vibra)</span>}</span>
            <input type="checkbox" role="switch" checked={ajustes.vibracion} disabled={!puedeVibrar()} onChange={(e) => guardar({ vibracion: e.target.checked })} /></label></li>
          {esDueno && conCuenta && <FilaRecordatorio onAbrir={() => setHoja("recordatorio")} />}
        </ul>
      </section>

      <section className="grupo">
        <h2 className="h2"><ConPunto texto="Apariencia" /></h2>
        <ul className="ajustes">
          <li><div className="fila-ajuste"><span>Tema</span>
            <Segmentado className="seg-peq" etiqueta="Tema" valor={tema} onElegir={cambiarTema}
              opciones={[["sistema", "Auto"], ["claro", "Claro"], ["oscuro", "Oscuro"]]} /></div></li>
          <li><div className="fila-ajuste"><span>Ejercicios en 3D</span>
            <Segmentado className="seg-peq" etiqueta="Cuerpo de los ejercicios en 3D" valor={cuerpo} onElegir={(c) => void guardar({ cuerpo: c })}
              opciones={[["male", "Hombre"], ["female", "Mujer"]]} /></div></li>
        </ul>
      </section>

      {esDueno && conCuenta && <FilaSaludIphone onAbrir={() => setHoja("salud")} />}

      <section className="grupo">
        <h2 className="h2"><ConPunto texto="Datos" /></h2>
        <ul className="ajustes">
          <li><Link to="/perfil/datos"><span>Copias</span><span className="valor">{conCuenta ? "En tu cuenta" : "Solo en el móvil"}<Icono n="der" className="tenue" /></span></Link></li>
          <li><Link to="/perfil/sin-conexion"><span>Sin conexión</span><span className="valor">{alm?.persistente ? "Protegido" : "Sin proteger"}<Icono n="der" className="tenue" /></span></Link></li>
        </ul>
      </section>

      {esDueno && <Cuenta />}

      <Link to="/perfil/acerca" className="fila-enlace"><span>Acerca de y créditos</span><Icono n="der" className="tenue" /></Link>

      <HojaDescanso abierta={hoja === "descanso"} onCerrar={() => setHoja(null)} valor={ajustes.descanso} onGuardar={(d) => guardar({ descanso: d })} />
      <HojaOpciones abierta={hoja === "dias"} onCerrar={() => setHoja(null)} titulo="Objetivo de días por semana"
        ayuda="Para la racha: cuenta cada semana en la que entrenas al menos estos días." opciones={[1, 2, 3, 4, 5, 6, 7]}
        valor={ajustes.objetivoDias} onElegir={(n) => guardar({ objetivoDias: n })} />
      <HojaOpciones abierta={hoja === "series"} onCerrar={() => setHoja(null)} titulo="Series por músculo y semana"
        ayuda="Objetivo de series efectivas (1 si es principal, 0,5 si es secundario). Entre 10 y 20 es lo habitual para ganar músculo."
        opciones={[6, 8, 10, 12, 15, 20]} valor={ajustes.objetivoSeries} onElegir={(n) => guardar({ objetivoSeries: n })} />
      <HojaGimnasio abierta={hoja === "gimnasio"} onCerrar={() => setHoja(null)} valor={ajustes.materiales}
        materiales={[...new Set(catalogo.taxonomia.materiales.flatMap((m) => m.split(", ")))].filter((m) => m !== "Peso corporal").sort((a, b) => a.localeCompare(b, "es"))}
        onGuardar={(m) => guardar({ materiales: m })} />
      {/* La dueña del móvil solo cambia aquí el porcentaje: su peso es el de nutrición. */}
      <HojaPeso abierta={hoja === "peso"} onCerrar={() => setHoja(null)} ajustes={ajustes} conPeso={!esDueno} onGuardar={(c) => void guardar(c)} />
      <HojaPersonas abierta={hoja === "persona"} onCerrar={() => setHoja(null)} titulo="¿Quién entrena?" boton="Entrar" excluir={[perfilId]}
        onElegir={async (id) => { await activarPerfil(id); setHoja(null); cambiarPerfil(id); nav("/"); }} />
      <HojaSaludIphone abierta={hoja === "salud"} onCerrar={() => setHoja(null)} />
      {esDueno && conCuenta && <HojaRecordatorio abierta={hoja === "recordatorio"} onCerrar={() => setHoja(null)} />}
      <HojaNombre abierta={hoja === "nombre"} onCerrar={() => setHoja(null)} valor={perfil?.nombre ?? ""}
        onGuardar={(n) => db.perfiles.update(perfilId, { nombre: n, actualizado: Date.now() })} />
    </main>
  );
}

function HojaDescanso({ abierta, onCerrar, valor, onGuardar }: { abierta: boolean; onCerrar: () => void; valor: number; onGuardar: (d: number) => void }) {
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Descanso por defecto">
      <p className="sec hoja-ayuda">Arranca solo al marcar una serie. Cada ejercicio puede tener el suyo.</p>
      <div className="opciones-rejilla">
        {[30, 45, 60, 90, 120, 150, 180, 240, 300].map((d) => (
          <button key={d} className="chip" aria-pressed={valor === d} onClick={() => { onGuardar(d); onCerrar(); }}>{duracion(d)}</button>
        ))}
      </div>
    </Hoja>
  );
}

function HojaGimnasio({ abierta, onCerrar, valor, materiales, onGuardar }: {
  abierta: boolean; onCerrar: () => void; valor: string[] | null; materiales: string[]; onGuardar: (m: string[] | null) => void;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set(valor ?? materiales));
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Mi gimnasio" alta>
      <p className="sec hoja-ayuda">Marca el material que tienes. En Ejercicios podrás ocultar lo que no puedes hacer (el peso corporal siempre cuenta).</p>
      <ul className="checks">
        {materiales.map((m) => (
          <li key={m}><label><input type="checkbox" checked={sel.has(m)} onChange={(e) => {
            const n = new Set(sel); if (e.target.checked) n.add(m); else n.delete(m); setSel(n);
          }} />{m}</label></li>
        ))}
      </ul>
      <button className="btn btn-primario btn-ancho" onClick={() => { onGuardar([...sel]); onCerrar(); }}>Guardar mi gimnasio</button>
      {valor && <button className="btn btn-sec btn-ancho" onClick={() => { onGuardar(null); onCerrar(); }}>No filtrar por material</button>}
    </Hoja>
  );
}

function HojaOpciones({ abierta, onCerrar, titulo, ayuda, opciones, valor, onElegir }: {
  abierta: boolean; onCerrar: () => void; titulo: string; ayuda: string; opciones: number[]; valor: number; onElegir: (n: number) => void;
}) {
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={titulo}>
      <p className="sec hoja-ayuda">{ayuda}</p>
      <div className="opciones-rejilla">
        {opciones.map((n) => <button key={n} className="chip" aria-pressed={valor === n} onClick={() => { onElegir(n); onCerrar(); }}>{n}</button>)}
      </div>
    </Hoja>
  );
}

function HojaPeso({ abierta, onCerrar, ajustes, conPeso, onGuardar }: {
  abierta: boolean; onCerrar: () => void; ajustes: Ajustes; conPeso: boolean; onGuardar: (c: Partial<Ajustes>) => void | Promise<void>;
}) {
  const [peso, setPeso] = useState(ajustes.pesoCorporal ? String(ajustes.pesoCorporal).replace(".", ",") : "");
  const [pct, setPct] = useState(String(Math.round(ajustes.pctPesoCorporal * 100)));
  // Al abrir, los valores en uso (el peso puede haber llegado de nutrición después).
  useEffect(() => {
    if (!abierta) return;
    setPeso(ajustes.pesoCorporal ? String(ajustes.pesoCorporal).replace(".", ",") : "");
    setPct(String(Math.round(ajustes.pctPesoCorporal * 100)));
  }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={conPeso ? "Peso corporal" : "Peso corporal en ejercicios"}>
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        const porcentaje = Math.min(100, Math.max(0, Number(pct) || 0)) / 100;
        void onGuardar(conPeso ? { pesoCorporal: parsear(peso), pctPesoCorporal: porcentaje } : { pctPesoCorporal: porcentaje });
        onCerrar();
      }}>
        {conPeso && (
          <label className="campo"><span>Peso (kg)</span>
            <input className="entrada" name="peso" autoComplete="off" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} placeholder="78,5…" /></label>
        )}
        <label className="campo"><span>Porcentaje que cuenta en ejercicios con peso corporal</span>
          <input className="entrada" name="porcentaje" autoComplete="off" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} /></label>
        <p className="sec">Se usa para el volumen de dominadas, fondos y demás. Con lastre se suma y con asistencia se resta.</p>
        <button className="btn btn-primario btn-ancho" type="submit">Guardar</button>
      </form>
    </Hoja>
  );
}

function HojaNombre({ abierta, onCerrar, valor, onGuardar }: { abierta: boolean; onCerrar: () => void; valor: string; onGuardar: (n: string) => void }) {
  const [n, setN] = useState(valor);
  useEffect(() => { if (abierta) setN(valor); }, [abierta, valor]);
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Tu nombre">
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (n.trim()) onGuardar(n.trim()); onCerrar(); }}>
        <label className="solo-lector" htmlFor="nombre-perfil">Nombre</label>
        <input id="nombre-perfil" name="nombre" autoComplete="nickname" className="entrada" value={n} onChange={(e) => setN(e.target.value)} enterKeyHint="done" />
        <button className="btn btn-primario btn-ancho" type="submit">Guardar</button>
      </form>
    </Hoja>
  );
}

/** La licencia pide que quien use la app pueda llegar a su código: si la cambias, enlaza aquí el tuyo. */
const REPO = "https://github.com/SamuHub/OpenGains";

export function AcercaDe() {
  const volver = useVolver("/perfil");
  return (
    <main className="pagina acerca">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle"><ConPunto texto="Acerca de" /></h1>
      <p>OpenGains registra entrenos, comida y actividad. No tiene anuncios ni analíticas: tus datos están en tu móvil y en el servidor de quien la instaló.</p>
      <p>Es software libre, con licencia AGPL 3.0: <a href={REPO} rel="noopener" target="_blank">código fuente</a>.</p>
      <h2 className="h2"><ConPunto texto="Créditos de los datos" /></h2>
      <ul className="creditos">
        <li><b>Ejercicios en 3D: <a href="https://github.com/cihataykas/talktofit-3d-exercises" rel="noopener" target="_blank">TalktoFit 3D Exercises</a></b><span className="sec">© 2026 Mustafa Cihat Aykaş. Máquinas y bancos de gym3d, © 2026 devteamdrew. Licencia MIT.</span></li>
        <li><b>Músculos y pasos de parte de los ejercicios: <a href="https://github.com/hasaneyldrm/exercises-dataset" rel="noopener" target="_blank">exercises-dataset</a></b><span className="sec">© Hasan Emir Yıldırım. Licencia MIT.</span></li>
        <li><b>Ligas: <a href="https://fitnessvolt.com/strength-standards/" rel="noopener" target="_blank">FitnessVolt Strength Standards</a></b><span className="sec">Percentiles de Symmetric Strength. Licencia CC BY 4.0. Adaptados: se suavizan por peso corporal, y las relaciones con los demás ejercicios son propias.</span></li>
        <li><b>Alimentos: <a href="https://es.openfoodfacts.org/" rel="noopener" target="_blank">Open Food Facts</a></b><span className="sec">© Colaboradores de Open Food Facts. Licencia ODbL 1.0.</span></li>
        <li><b>Alimentos genéricos: <a href="https://fdc.nal.usda.gov/" rel="noopener" target="_blank">USDA FoodData Central</a></b><span className="sec">Dominio público.</span></li>
        <li><b>Mapa: <a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap</a></b><span className="sec">© Colaboradores de OpenStreetMap, licencia ODbL 1.0. Teselas de Protomaps.</span></li>
        <li><b>Three.js</b><span className="sec">© Three.js Authors. Licencia MIT.</span></li>
        <li><b>Mapa corporal: body-muscles</b><span className="sec">© 2024 Ivan Vulović. Licencia Apache 2.0.</span></li>
        <li><b>Tipografías League Spartan y Hanken Grotesk</b><span className="sec">© The League Spartan Project Authors y © The Hanken Grotesk Project Authors. SIL Open Font License 1.1.</span></li>
        <li><b>Iconos: Lucide</b><span className="sec">Licencia ISC.</span></li>
      </ul>
      <p className="sec">Las traducciones al español de los nombres y de los errores de los ejercicios en 3D son propias. El 1RM se estima con la fórmula de Epley.</p>
    </main>
  );
}
