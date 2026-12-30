import { type Ejercicio, puedePasar } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import { pasarSeries, rutinasCon } from "../db/traspaso";
import { useEstado } from "../estado";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { ElegirEntrenos, entrenos, type HistEjercicio, idsDeEntrenos } from "./ElegirEntrenos";
import { textoSerie } from "./Entreno";
import { ListaEjercicios } from "./ListaEjercicios";

const COMO: Record<Ejercicio["registro"], string> = {
  peso_reps: "con peso y repeticiones", reps: "por repeticiones, con o sin lastre", lastre: "con lastre", asistencia: "con asistencia",
  tiempo: "por tiempo", distancia_tiempo: "por distancia y tiempo",
};

/**
 * Pasar a otro ejercicio lo apuntado en este: se elige el ejercicio y después los entrenos (todos, de entrada).
 * `hist` viene de antiguo a reciente. Para cambiar un solo entreno en marcha está «Sustituir».
 */
export function PasarSeries({ e, hist }: { e: Ejercicio; hist: HistEjercicio }) {
  const { catalogo, perfilId } = useEstado();
  const nav = useNavigate();
  const avisar = useAvisos();
  const [paso, setPaso] = useState<"ejercicio" | "entrenos" | null>(null);
  const [destino, setDestino] = useState<Ejercicio | null>(null);
  const [fuera, setFuera] = useState<string[]>([]); // entrenos desmarcados
  const [enRutinas, setEnRutinas] = useState(true);
  const rutinas = useLiveQuery(() => rutinasCon(perfilId, e.id), [perfilId, e.id]) ?? [];
  const vale = useCallback((x: Ejercicio) => x.id !== e.id && puedePasar(e.registro, x.registro), [e]);
  const cerrar = useCallback(() => setPaso(null), []);

  const elegidos = idsDeEntrenos(hist).filter((id) => !fuera.includes(id));

  const pasar = async () => {
    if (!destino) return;
    const deshacer = await pasarSeries(perfilId, e.id, destino.id, elegidos, enRutinas);
    setPaso(null);
    avisar({ texto: `${entrenos(elegidos.length)} en ${destino.nombre}.`, accion: { etiqueta: "Deshacer", fn: () => void deshacer() }, ms: 8000 });
    nav(`/ejercicios/${destino.id}?ver=historial`, { replace: true });
  };

  return (
    <>
      <button className="btn-texto" onClick={() => { setFuera([]); setEnRutinas(true); setPaso("ejercicio"); }}>
        <Icono n="cambiar" tam={18} />Pasar a otro ejercicio
      </button>
      <Hoja abierta={paso === "ejercicio"} onCerrar={cerrar} titulo="Pasar a otro ejercicio" alta className="hoja-lista">
        <p className="sec hoja-ayuda">Salen los que se registran igual: {COMO[e.registro]}.</p>
        <ListaEjercicios multi={false} soloSi={vale} sugeridos={catalogo.variantes(e).map((v) => v.id)}
          onElegir={([id]) => { setDestino(catalogo.porId.get(id!) ?? null); setPaso("entrenos"); }} />
      </Hoja>
      <Hoja abierta={paso === "entrenos"} onCerrar={cerrar} titulo={`Pasar a ${destino?.nombre ?? ""}`} alta className="hoja-lista">
        <div className="lista-ej eligiendo">
          <div className="lista-ej-contenido">
            {rutinas.length > 0 && (
              <label className="interruptor pasar-rutinas"><span>Cambiarlo también en {rutinas.length === 1 ? `«${rutinas[0]!.nombre}»` : `${rutinas.length} rutinas`}</span>
                <input type="checkbox" role="switch" checked={enRutinas} onChange={(ev) => setEnRutinas(ev.target.checked)} /></label>
            )}
            <ElegirEntrenos hist={hist} fuera={fuera} setFuera={setFuera}
              detalle={(series) => <span className="sec num">{series.map((s) => textoSerie(s, e.registro)).join(", ")}</span>} />
          </div>
          <div className="barra-fija">
            <button className="btn btn-primario btn-ancho" disabled={!elegidos.length} onClick={() => void pasar()}>Pasar {entrenos(elegidos.length)}</button>
          </div>
        </div>
      </Hoja>
    </>
  );
}
