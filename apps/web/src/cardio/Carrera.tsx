import { duracion, enVivo, numero } from "@opengains/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useEstado } from "../estado";
import { hablar } from "../lib/voz";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { cambiarPausa, cerrarGrabacion, iniciarGrabacion, useGrabacion } from "./Grabacion";

function Desbloquear({ alSoltar }: { alSoltar: () => void }) {
  const animacion = useRef(0);
  const anillo = useRef<SVGCircleElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const cancelar = useCallback(() => {
    cancelAnimationFrame(animacion.current);
    anillo.current?.setAttribute("stroke-dashoffset", "100");
  }, []);
  useEffect(() => { boton.current?.focus(); return cancelar; }, [cancelar]);

  function mantener() {
    cancelar();
    const inicio = performance.now();
    const avanzar = (ahora: number) => {
      const parte = Math.min(1, (ahora - inicio) / 1200);
      anillo.current?.setAttribute("stroke-dashoffset", String(100 * (1 - parte)));
      if (parte < 1) animacion.current = requestAnimationFrame(avanzar);
      else alSoltar();
    };
    animacion.current = requestAnimationFrame(avanzar);
  }

  return (
    <button ref={boton} className="btn btn-sec carrera-desbloquear" onPointerDown={(e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      mantener();
    }} onPointerUp={cancelar} onPointerCancel={cancelar} onLostPointerCapture={cancelar} onBlur={cancelar}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== " " && e.key !== "Enter") return;
        e.preventDefault();
        if (!e.repeat) mantener();
      }} onKeyUp={cancelar}>
      <span className="carrera-candado">
        <Icono n="candado" />
        <svg viewBox="0 0 56 56" aria-hidden="true"><circle ref={anillo} cx="28" cy="28" r="25" pathLength="100" strokeDasharray="100" strokeDashoffset="100" /></svg>
      </span>
      Mantén pulsado para desbloquear
    </button>
  );
}

export function Carrera() {
  const { perfilId, ajustes } = useEstado();
  const nav = useNavigate();
  const volver = useVolver("/cardio");
  const { grabacion, puntos, errorGps, reintentar } = useGrabacion();
  const [bloqueada, setBloqueada] = useState(false);
  const [corta, setCorta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [ahora, setAhora] = useState(Date.now);
  const bloquear = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);
  useEffect(() => {
    if (!grabacion) return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [grabacion?.id]);
  useEffect(() => {
    if (!bloqueada && devolverFoco.current) bloquear.current?.focus();
  }, [bloqueada]);

  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError("");
    try { await accion(); }
    catch { setError("No se pudo guardar el cambio. Inténtalo de nuevo."); }
    finally { setOcupado(false); }
  }

  async function terminar(descartar = false) {
    if (!grabacion) return;
    await hacer(async () => {
      const actividad = await cerrarGrabacion(grabacion.id, ajustes.pesoCorporal, descartar);
      if (!actividad && !descartar) { setCorta(true); return; }
      nav(actividad ? `/cardio/${actividad.id}` : "/cardio", { replace: true });
    });
  }

  const viva = grabacion ? enVivo(puntos, grabacion, ahora) : null;
  const pausada = grabacion?.pausadaDesde != null;
  const ultimo = puntos.at(-1);
  const senal = errorGps || (!ultimo || ahora - ultimo.t > 10_000 ? "Buscando señal" : (ultimo.precision ?? 0) > 35 ? "Señal imprecisa" : "GPS activo");
  const cerrarHoja = useCallback(() => setCorta(false), []);

  return (
    <main className="carrera-vivo">
      <div className="carrera-contenido">
        <header className="carrera-cab">
          {!bloqueada && <button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>}
          <h1>Carrera en vivo</h1>
          {grabacion && !pausada && <span className="carrera-senal"><Icono n="gps" tam={16} />{senal}</span>}
        </header>
        <dl className="carrera-lecturas">
          <div className="carrera-reloj">
            <dt>Tiempo en movimiento</dt>
            <dd className="num">{duracion(viva?.enMovimiento ?? 0)}</dd>
          </div>
          <div className="carrera-distancia">
            <dt>Distancia</dt>
            <dd className="num">{numero((viva?.distancia ?? 0) / 1000, 2)} <small>km</small></dd>
          </div>
          <div><dt>Ritmo actual</dt><dd className="num">{viva?.ritmoActual == null ? "—" : duracion(viva.ritmoActual)} <small>/km</small></dd></div>
          <div><dt>Ritmo medio</dt><dd className="num">{viva?.ritmoMedio == null ? "—" : duracion(viva.ritmoMedio)} <small>/km</small></dd></div>
        </dl>
        <footer className="carrera-mandos">
          {error && <p role="alert">{error}</p>}
          {grabacion === null && <button className="btn btn-primario" disabled={ocupado} onClick={() => {
            if (ajustes.voz) hablar("Comienza la grabación");
            void hacer(async () => { await iniciarGrabacion(perfilId); });
          }}><Icono n="play" />Empezar</button>}
          {grabacion && (
            <>
              <div className="carrera-estado" role="status">
                {bloqueada ? "Pantalla bloqueada" : pausada ? <><Icono n="pausa" />Pausa manual</> : viva?.pausaAutomatica ? <><Icono n="pausa" />Pausa automática</> : null}
              </div>
              {bloqueada ? <Desbloquear alSoltar={() => { devolverFoco.current = true; setBloqueada(false); }} /> : (
                <>
                  {errorGps && !pausada && <button className="btn btn-sec" onClick={reintentar}>Reintentar ubicación</button>}
                  <div className="carrera-mandos-fila">
                    <button className="btn btn-primario" disabled={ocupado} onClick={() => hacer(() => cambiarPausa(grabacion.id, !pausada))}>
                      <Icono n={pausada ? "play" : "pausa"} />{pausada ? "Reanudar" : "Pausar"}
                    </button>
                    <button className="btn btn-sec" disabled={ocupado} onClick={() => terminar()}><Icono n="parar" />Terminar</button>
                  </div>
                  <button ref={bloquear} className="btn btn-sec" disabled={ocupado} onClick={() => setBloqueada(true)}><Icono n="candado" />Bloquear pantalla</button>
                </>
              )}
            </>
          )}
        </footer>
        <Hoja abierta={corta} onCerrar={cerrarHoja} titulo="Recorrido demasiado corto">
          <div className="carrera-mandos-fila">
            <button className="btn btn-sec" onClick={cerrarHoja}>Seguir grabando</button>
            <button className="btn btn-primario" disabled={ocupado} onClick={() => terminar(true)}>Descartar</button>
          </div>
        </Hoja>
      </div>
    </main>
  );
}
