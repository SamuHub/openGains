import { useAjustesConPeso, useMigrarPeso } from "./lib/peso";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Navigate, BrowserRouter, Link, type Location, Route, Routes, useLocation, useNavigate } from "react-router";
import { useRegisterSW } from "virtual:pwa-register/react";
import { type Catalogo, cargarCatalogo, conPropios } from "./gym/catalogo/catalogo";
import { asegurarPerfil, entrarConNombre, faltaNombre, sesionActiva } from "./db/acciones";
import { iniciarSincronizacion, prepararCuenta, sincronizar, useSync, volverAEntrar } from "./sync/sync";
import { ajustesPorDefecto, db } from "./db/db";
import { ProveedorEstado, useEstado } from "./estado";
import { ProveedorCuerpo } from "./gym/tresd/cuerpo";
import { duracion, numero } from "@opengains/core";
import { Ficha } from "./gym/Ficha";
import { Entreno } from "./gym/Entreno";
import { Vitrina } from "./gym/ligas/Vitrina";
import { DetalleSesion } from "./gym/DetalleSesion";
import { Gym, RedirigirGym } from "./gym/Gym";
import { Progreso } from "./progreso/Progreso";
import { RecalculoSemanal } from "./comida/PlanSemanal";
import { Completar } from "./cuerpo/Completar";
import { Hoy } from "./hoy/Hoy";
import { Comida } from "./comida/Comida";
import { Objetivos } from "./comida/Objetivos";
import { Plan } from "./comida/Plan";
import { Ajustar } from "./comida/Ajustar";
import { Buscar } from "./comida/Buscar";
import { Codigo } from "./comida/Codigo";
import { Reutilizar } from "./comida/Reutilizar";
import { EditarPropio, Propios } from "./comida/Propios";
import { RedirigirProgreso } from "./comida/Progreso";
import { Actividad } from "./cardio/Actividad";
import { Cardio } from "./cardio/Cardio";
import { Carrera } from "./cardio/Carrera";
import { Deporte } from "./cardio/Deporte";
import { Importar } from "./cardio/Importar";
import { PaginaDeporte } from "./cardio/PaginaDeporte";
import { ProveedorGrabacion, useGrabacion } from "./cardio/Grabacion";
import { Perfil, AcercaDe } from "./perfil/Perfil";
import { Copias, SinConexion } from "./perfil/Datos";
import { Resumen } from "./gym/Resumen";
import { Repaso } from "./repaso/Repaso";
import { Entrenar } from "./gym/Entrenar";
import { RutinaEditor } from "./gym/RutinaEditor";
import { EjercicioEditor } from "./gym/EjercicioEditor";
import { ProveedorNutricion } from "./servicios/Proveedor";
import { ProveedorAvisos } from "./ui/Avisos";
import { Hoja } from "./ui/Hoja";
import { Marca } from "./ui/Logo";
import { Icono, type NombreIcono } from "./ui/Icono";
import { transicion } from "./ui/movimiento";
import { esPantallaCompleta, Pantallas } from "./ui/Pantallas";

export function App() {
  const [perfilId, setPerfilId] = useState<string | null>(null);
  const [base, setBase] = useState<Catalogo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Con cuenta, el perfil del móvil es el suyo (se adopta antes de pintar nada).
    asegurarPerfil().then(prepararCuenta).then(setPerfilId, (e) => setError(String(e)));
    cargarCatalogo().then(setBase, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  const propios = useLiveQuery(async () => (perfilId ? db.ejerciciosUsuario.where("perfilId").equals(perfilId).toArray() : []), [perfilId]);
  const catalogo = useMemo(() => (base && propios ? conPropios(base, propios) : null), [base, propios]);
  const ajustesGuardados = useLiveQuery(async () => (perfilId ? { ...ajustesPorDefecto(perfilId), ...(await db.ajustes.get(perfilId)) } : null), [perfilId]);
  // Un solo peso: la dueña del móvil usa el de nutrición; su peso local se pasa allí una vez.
  const ajustes = useAjustesConPeso(perfilId, ajustesGuardados ?? null) ?? ajustesGuardados;
  useMigrarPeso(perfilId, ajustesGuardados ?? null);
  const perfilRef = useRef<string | null>(null);
  perfilRef.current = perfilId;
  useEffect(() => (perfilId ? iniciarSincronizacion(() => perfilRef.current) : undefined), [perfilId !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const { conexion } = useSync();
  const pedirNombre = useLiveQuery(async () => (perfilId ? faltaNombre(perfilId) : undefined), [perfilId]);

  // Móvil nuevo y sin sesión: antes que el nombre, la cuenta.
  const sinCuenta = !!pedirNombre && conexion === "sesion";
  useEffect(() => { if (sinCuenta) volverAEntrar(); }, [sinCuenta]);

  if (error) {
    return (
      <main className="pantalla-error">
        <h1>No se ha podido abrir la app</h1>
        <p>{error}</p>
        <p className="sec">Si no tienes conexión, ábrela una vez con conexión para que se guarde en el móvil.</p>
        <button className="btn btn-primario" onClick={() => location.reload()}>Reintentar</button>
      </main>
    );
  }
  if (!perfilId || !catalogo || !ajustes || pedirNombre === undefined || sinCuenta) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  if (pedirNombre) return <Bienvenida onEntrar={async (n) => { setPerfilId(await entrarConNombre(n, perfilId)); void sincronizar(); }} />;

  return (
    <ProveedorEstado valor={{ perfilId, catalogo, ajustes, cambiarPerfil: setPerfilId }}>
      <ProveedorNutricion>
        <ProveedorCuerpo>
          <MotionConfig reducedMotion="user">
            <ProveedorAvisos>
              <BrowserRouter>
                <ProveedorGrabacion>
                  <Pantallas>{(location) => <Rutas location={location} />}</Pantallas>
                  <Pestanas />
                </ProveedorGrabacion>
                <AvisoActualizacion />
                <AvisoSesion />
                <RecalculoSemanal />
                <IrDesdeAviso />
              </BrowserRouter>
            </ProveedorAvisos>
          </MotionConfig>
        </ProveedorCuerpo>
      </ProveedorNutricion>
    </ProveedorEstado>
  );
}

/** Cada pantalla pinta las rutas con su propia ubicación, para que la que sale conserve lo que mostraba. */
function Rutas({ location }: { location: Location }) {
  return (
    <Routes location={location}>
      <Route index element={<Hoy />} />
      <Route path="gym" element={<Gym />} />
      <Route path="comida" element={<Comida />} />
      <Route path="comida/objetivos" element={<Objetivos />} />
      <Route path="comida/plan" element={<Plan />} />
      <Route path="comida/ajustar" element={<Ajustar />} />
      <Route path="comida/ajustar/:id" element={<Ajustar />} />
      <Route path="comida/buscar" element={<Buscar />} />
      <Route path="comida/codigo" element={<Codigo />} />
      <Route path="comida/reutilizar" element={<Reutilizar />} />
      <Route path="comida/progreso" element={<RedirigirProgreso />} />
      <Route path="comida/propios" element={<Propios />} />
      <Route path="comida/propios/nuevo" element={<EditarPropio />} />
      <Route path="comida/propios/:id" element={<EditarPropio />} />
      <Route path="cardio" element={<Cardio />} />
      <Route path="cardio/grabar" element={<Carrera />} />
      <Route path="cardio/importar" element={<Importar />} />
      <Route path="cardio/deporte" element={<Deporte />} />
      <Route path="cardio/deportes/:deporte" element={<PaginaDeporte />} />
      <Route path="cardio/:id" element={<Actividad />} />
      <Route path="historial" element={<RedirigirGym ver="rutinas" />} />
      <Route path="historial/:id" element={<DetalleSesion />} />
      <Route path="ejercicios" element={<RedirigirGym ver="ejercicios" />} />
      <Route path="ejercicios/nuevo" element={<EjercicioEditor />} />
      <Route path="ejercicios/:id" element={<Ficha />} />
      <Route path="ejercicios/:id/editar" element={<EjercicioEditor />} />
      <Route path="entrenar" element={<Entrenar />} />
      <Route path="rutinas/:id" element={<RutinaEditor />} />
      <Route path="ligas" element={<Vitrina />} />
      <Route path="estadisticas" element={<RedirigirGym ver="progreso" />} />
      <Route path="progreso" element={<Progreso />} />
      <Route path="progreso/completar" element={<Completar />} />
      {/* «Pesarse» ya no existe: los avisos antiguos la abrían. */}
      <Route path="pesarse" element={<Navigate to="/progreso" replace />} />
      <Route path="perfil" element={<Perfil />} />
      <Route path="perfil/acerca" element={<AcercaDe />} />
      <Route path="perfil/datos" element={<Copias />} />
      <Route path="perfil/sin-conexion" element={<SinConexion />} />
      <Route path="entreno/:id" element={<Entreno />} />
      <Route path="resumen/:id" element={<Resumen />} />
      <Route path="repaso/:tipo/:inicio" element={<Repaso />} />
    </Routes>
  );
}

type Seccion = "inicio" | "gym" | "comida" | "cardio";
const RUTAS_GYM = /^\/(gym|historial|ejercicios|ligas|estadisticas|entrenar|rutinas|entreno|resumen)(\/|$)/;

/** Pestaña a la que pertenece una ruta; las que no son de ninguna (perfil) conservan la anterior. */
function seccionDe(ruta: string): Seccion | null {
  if (ruta === "/") return "inicio";
  if (RUTAS_GYM.test(ruta)) return "gym";
  if (/^\/comida(\/|$)/.test(ruta)) return "comida";
  if (/^\/cardio(\/|$)/.test(ruta)) return "cardio";
  return null;
}

/** La barra de pestañas queda fuera de las transiciones: no se mueve al cambiar de pantalla. */
function Pestanas() {
  const { pathname } = useLocation();
  const ultima = useRef<Seccion>("inicio");
  const seccion = seccionDe(pathname) ?? ultima.current;
  ultima.current = seccion;
  const [mas, setMas] = useState(false);
  const cerrar = useCallback(() => setMas(false), []);
  useEffect(() => setMas(false), [pathname]);
  return (
    <>
      <AnimatePresence initial={false}>
        {/* Al abrir una pantalla completa se queda debajo hasta que la nueva termina de subir. */}
        {!esPantallaCompleta(pathname) && <BarraPestanas key="pestanas" seccion={seccion} masAbierta={mas} onMas={() => setMas(true)} />}
      </AnimatePresence>
      <HojaMas abierta={mas} onCerrar={cerrar} />
    </>
  );
}

/** Pestaña: la activa, en tinta; las demás, en gris. */
const Pestana = ({ to, icono, texto, activa }: { to: string; icono: NombreIcono; texto: string; activa: boolean }) => (
  <Link to={to} className={activa ? "active" : undefined} aria-current={activa ? "page" : undefined}>
    <Icono n={icono} tam={22} />{texto}
  </Link>
);

/** Al tocar un aviso con la app ya abierta, el service worker pide ir a su pantalla. */
function IrDesdeAviso() {
  const nav = useNavigate();
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const ir = (e: MessageEvent) => {
      if (e.data?.type === "IR" && typeof e.data.url === "string" && e.data.url.startsWith("/")) void nav(e.data.url);
    };
    navigator.serviceWorker.addEventListener("message", ir);
    return () => navigator.serviceWorker.removeEventListener("message", ir);
  }, [nav]);
  return null;
}

function BarraPestanas({ seccion, masAbierta, onMas }: { seccion: Seccion; masAbierta: boolean; onMas: () => void }) {
  const { perfilId } = useEstado();
  const nav = useNavigate();
  const activa = useLiveQuery(() => sesionActiva(perfilId), [perfilId]);
  const { grabacion, cifras } = useGrabacion();
  const km = numero((cifras?.distancia ?? 0) / 1000, 2);
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    if (!activa) return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [activa]);

  return (
    <motion.nav className="pestanas" aria-label="Secciones" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { delay: transicion.pagina.duration, duration: 0 } }}>
      <Pestana to="/" icono="casa" texto="Inicio" activa={seccion === "inicio"} />
      <Pestana to="/gym" icono="gym" texto="Gym" activa={seccion === "gym"} />
      {grabacion ? (
        <button className="pestana-activa" onClick={() => nav("/cardio/grabar")} aria-label={`Volver a la carrera en curso, ${km} km`}>
          <span className="num">{km} km</span>
        </button>
      ) : activa ? (
        <button className="pestana-activa" onClick={() => nav(`/entreno/${activa.id}`)} aria-label={`Volver al entreno en curso, ${duracion((ahora - activa.inicio) / 1000)}`}>
          <span className="num">{duracion((ahora - activa.inicio) / 1000)}</span>
        </button>
      ) : (
        <button className="pestana-entrenar" onClick={onMas} aria-label="Añadir" aria-haspopup="dialog" aria-expanded={masAbierta}>
          <Icono n="mas" tam={28} />
        </button>
      )}
      <Pestana to="/comida" icono="comida" texto="Comida" activa={seccion === "comida"} />
      <Pestana to="/cardio" icono="ruta" texto="Actividad" activa={seccion === "cardio"} />
    </motion.nav>
  );
}

/** Casilla del «+»: icono en cuadrado, nombre y flecha. */
const Casilla = ({ to, icono, texto, onCerrar, className = "" }: { to: string; icono: NombreIcono; texto: string; onCerrar: () => void; className?: string }) => (
  <Link to={to} className={`mas-casilla ${className}`} onClick={onCerrar}>
    <span className="cuadro-icono"><Icono n={icono} /></span><span>{texto}</span><Icono n="flecha" className="mas-flecha" />
  </Link>
);

/**
 * Hoja del «+»: una casilla por área, siempre en el mismo orden. «Comer» abre Buscar (con Reutilizar dentro) y
 * lleva al lado el código de barras, a un toque. Las pesadas llegan solas de Salud.
 */
function HojaMas({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
  // En Comida con un día pasado abierto, lo que se añade va a ese día.
  const { pathname, search } = useLocation();
  const dia = pathname === "/comida" ? new URLSearchParams(search).get("dia") : null;
  const conDia = dia ? `?dia=${encodeURIComponent(dia)}` : "";
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Añadir" conCerrar className="hoja-mas">
      <ul className="mas-lista">
        <li><Casilla to="/entrenar" icono="gym" texto="Entrenar" onCerrar={onCerrar} className="mas-entrenar" /></li>
        <li className="mas-comer">
          <Casilla to={`/comida/buscar${conDia}`} icono="comida" texto="Comer" onCerrar={onCerrar} />
          <Link to={`/comida/codigo${conDia}`} className="mas-codigo" onClick={onCerrar} aria-label="Código"><Icono n="codigo" /></Link>
        </li>
        <li><Casilla to="/cardio/deporte" icono="ruta" texto="Actividad" onCerrar={onCerrar} /></li>
      </ul>
    </Hoja>
  );
}

/** Primer acceso: se entra con el nombre. Si ya hay un perfil con ese nombre en el móvil, se usa. */
function Bienvenida({ onEntrar }: { onEntrar: (nombre: string) => Promise<void> }) {
  const [nombre, setNombre] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return (
    <div className="bienvenida-fondo"><main className="bienvenida">
      <Marca tam={32} />
      <form className="form" onSubmit={async (e) => {
        e.preventDefault();
        if (!nombre.trim() || ocupado) return;
        setOcupado(true);
        await onEntrar(nombre);
      }}>
        <h1><label htmlFor="nombre-entrar">¿Cómo te llamas?</label></h1>
        <input id="nombre-entrar" name="nombre" autoComplete="given-name" autoCapitalize="words" className="entrada" autoFocus
          value={nombre} onChange={(e) => setNombre(e.target.value)} enterKeyHint="go" />
        <button className="btn btn-primario btn-ancho" type="submit" disabled={!nombre.trim() || ocupado}>Entrar</button>
      </form>
    </main></div>
  );
}

/**
 * Sesión caducada: Gym sigue en el móvil, pero Comida, Movimiento y la copia en la cuenta no llegan al servidor.
 * Por eso se avisa en toda la app y no solo en Perfil.
 */
function AvisoSesion() {
  const { conexion } = useSync();
  return (
    <AnimatePresence>
      {conexion === "sesion" && (
        <motion.div key="sesion" className="banda-actualizar" role="status" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }} transition={transicion.barra}>
          <span>Tu sesión ha caducado.</span>
          <button className="btn btn-primario btn-peq" onClick={volverAEntrar}>Entrar</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AvisoActualizacion() {
  const { needRefresh: [hay], updateServiceWorker } = useRegisterSW({
    immediate: true,
    // El iPhone reanuda la app instalada sin recargarla, así que el navegador no vuelve a mirar si hay versión nueva:
    // se mira al volver a primer plano y cada hora.
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const mirar = () => { if (navigator.onLine) void registro.update().catch(() => {}); };
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") mirar(); });
      setInterval(mirar, 60 * 60 * 1000);
    },
  });
  return (
    <AnimatePresence>
      {hay && (
        <motion.div key="actualizar" className="banda-actualizar" role="status" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }} transition={transicion.barra}>
          <span>Hay una versión nueva de la app.</span>
          <button className="btn btn-primario btn-peq" onClick={() => updateServiceWorker(true)}>Actualizar</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
