import { type ReactNode, useEffect, useRef, useState } from "react";
import { Icono } from "../../ui/Icono";
import { Segmentado } from "../../ui/Segmentado";
import { useCuerpo } from "./cuerpo";
import type { Tresd } from "./datos";
import { ExercisePlayer } from "./jugador";

const BIEN = "bien";
const token = (nombre: string) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

/**
 * Ejercicio en 3D: se gira de lado con el dedo y enseña los errores comunes al lado de la técnica
 * correcta. Mientras carga, o si falta la conexión, se ve la imagen `fija`.
 */
export default function Visor({ nombre, datos, base, fija, onIncompatible }: {
  nombre: string; datos: Tresd; base: string; fija: ReactNode; onIncompatible: () => void;
}) {
  const escena = useRef<HTMLDivElement>(null);
  const jugador = useRef<ExercisePlayer | null>(null);
  const cuerpo = useCuerpo();
  const [estado, setEstado] = useState<"cargando" | "listo" | "red">("cargando");
  const [intento, setIntento] = useState(0);
  const [parado, setParado] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [lento, setLento] = useState(false);
  const [aLaVista, setALaVista] = useState(true);
  // Lo elegido (bien hecho o un error) y la zona que se mira, que se conserva al pasar de un error a «bien hecho».
  const [forma, setForma] = useState(BIEN);
  const [zona, setZona] = useState<Tresd["errores"][number] | null>(null);
  const error = datos.errores.find((x) => x.id === forma);

  // El lienzo se crea aquí y no en el JSX: al cerrar se suelta su contexto WebGL (el iPhone admite pocos) y ya no sirve.
  useEffect(() => {
    const lienzo = document.createElement("canvas");
    escena.current!.prepend(lienzo);
    try {
      jugador.current = new ExercisePlayer(lienzo, { data: base, accent: token("--rojo") });
      // De lado gira el modelo; arriba y abajo se mueve la página, que si no se quedaría atascada en un cuadro tan alto.
      lienzo.style.touchAction = "pan-y";
    } catch {
      onIncompatible();
    }
    return () => {
      jugador.current?.dispose();
      jugador.current = null;
      lienzo.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
      lienzo.remove();
    };
  }, [base, onIncompatible]);

  // Al bajar a los pasos o al historial no se ve, y dibujar sin parar gasta batería.
  useEffect(() => {
    const o = new IntersectionObserver(([x]) => setALaVista(x!.isIntersecting));
    o.observe(escena.current!);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    const j = jugador.current;
    if (!j) return;
    let vivo = true;
    setEstado("cargando");
    setForma(BIEN);
    setZona(null);
    j.load(datos.clip, cuerpo, datos.musculos).then(
      () => { if (vivo) setEstado("listo"); },
      () => { if (vivo) setEstado("red"); },
    );
    return () => { vivo = false; };
  }, [base, datos, cuerpo, intento]);

  useEffect(() => { if (parado || !aLaVista) jugador.current?.pause(); else jugador.current?.play(); }, [parado, aLaVista, base]);
  useEffect(() => { if (jugador.current) jugador.current.speed = lento ? 0.5 : 1; }, [lento, base]);
  useEffect(() => {
    if (estado === "listo") jugador.current?.compare(zona && { id: zona.id, region: zona.zona }, forma !== BIEN);
  }, [zona, forma, estado]);

  const elegir = (id: string) => {
    // Desde un error, «bien hecho» enseña esa misma zona para comparar; tocándolo otra vez se vuelve al cuerpo entero.
    if (id !== BIEN) setZona(datos.errores.find((x) => x.id === id) ?? null);
    else if (forma === BIEN) setZona(null);
    setForma(id);
  };

  return (
    <>
      <div ref={escena} className="tresd-escena" role="img" aria-busy={estado === "cargando"} data-estado={estado}
        aria-label={`${nombre} en 3D${error ? `: ${error.texto}` : ""}`}>
        {estado !== "listo" && fija}
        {estado === "cargando" && <span className="tresd-carga" aria-hidden="true" />}
        {error && estado === "listo" && <span className="tresd-titulo" aria-hidden="true">{error.texto}</span>}
      </div>
      {estado === "red" && (
        <div className="tresd-aviso" role="alert">
          <p className="sec">No se ha podido cargar el ejercicio en 3D. La primera vez hace falta conexión.</p>
          <button className="btn-texto" onClick={() => setIntento((n) => n + 1)}>Reintentar</button>
        </div>
      )}
      {estado !== "red" && <div className="tresd-mandos">
        <button className="icono-btn" onClick={() => setParado((v) => !v)} aria-label={parado ? "Reproducir" : "Pausar"}><Icono n={parado ? "play" : "pausa"} relleno={parado} /></button>
        <button className="chip" aria-pressed={lento} onClick={() => setLento((v) => !v)}>Lento</button>
        {datos.errores.length > 0 && (
          <Segmentado etiqueta="Técnica" valor={forma} onElegir={elegir} opciones={[
            [BIEN, <Icono n="check" tam={20} />, "Bien hecho"],
            ...datos.errores.map((x, i) => [x.id, i + 1, `Error ${i + 1}: ${x.texto}`] as const),
          ]} />
        )}
      </div>}
    </>
  );
}
