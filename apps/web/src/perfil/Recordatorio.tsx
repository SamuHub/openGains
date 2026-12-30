import { AVISO_PESARSE, type Recordatorio } from "@opengains/core";
import { useEffect, useState } from "react";
import { guardarRecordatorio, puedeRecibirAvisos, suscribirEsteMovil, textoRecordatorio, useRecordatorio } from "../lib/avisos";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Segmentado } from "../ui/Segmentado";

/** Días en el orden de la semana española; el valor es el de `getDay` (0 = domingo). */
const DIAS = [["1", "L"], ["2", "M"], ["3", "X"], ["4", "J"], ["5", "V"], ["6", "S"], ["0", "D"]] as const;

/** Fila de Perfil › Avisos: recordatorio semanal para pesarse. */
export function FilaRecordatorio({ onAbrir }: { onAbrir: () => void }) {
  const { recordatorio } = useRecordatorio();
  return (
    <li><button onClick={onAbrir}><span>Recordatorio para pesarse</span>
      <span className="valor num">{recordatorio.activo ? textoRecordatorio(recordatorio) : "Apagado"}</span></button></li>
  );
}

/** Por qué este móvil no puede recibir el aviso, o null si puede. */
function bloqueo(clavePublica: string | null): string | null {
  if (!puedeRecibirAvisos()) return "Para recibir avisos, añade OpenGains a la pantalla de inicio y ábrela desde allí.";
  if (Notification.permission === "denied") return "Las notificaciones de OpenGains están desactivadas en los ajustes del móvil.";
  if (!clavePublica) return "El servidor todavía no manda avisos.";
  return null;
}

export function HojaRecordatorio({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
  const { recordatorio, clavePublica } = useRecordatorio();
  const avisar = useAvisos();
  const [r, setR] = useState<Recordatorio>(recordatorio);
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);
  useEffect(() => {
    if (!abierta) return;
    setR(recordatorio);
    setProblema(null);
  }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps
  const motivo = bloqueo(clavePublica);

  const guardar = async () => {
    setOcupado(true);
    try {
      let activo = r.activo;
      if (activo) {
        const resultado = clavePublica ? await suscribirEsteMovil(clavePublica) : "sin-soporte";
        if (resultado !== "ok") {
          activo = false;
          setProblema(resultado === "denegado" ? "Sin permiso para notificaciones no llega el aviso." : bloqueo(clavePublica));
        }
      }
      await guardarRecordatorio({ ...r, activo });
      if (activo === r.activo) onCerrar();
      else setR({ ...r, activo });
    } catch {
      avisar({ texto: "No se ha podido guardar. Inténtalo con conexión." });
    }
    setOcupado(false);
  };

  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Recordatorio para pesarse">
      <p className="sec hoja-ayuda">{AVISO_PESARSE.texto}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
        <ul className="ajustes">
          <li><label className="interruptor"><span>Avisarme</span>
            <input type="checkbox" role="switch" checked={r.activo} disabled={!!motivo && !r.activo}
              onChange={(e) => setR({ ...r, activo: e.target.checked })} /></label></li>
        </ul>
        {(problema ?? motivo) && <p className="sec" role="status">{problema ?? motivo}</p>}
        <div className="campo"><span id="recordatorio-dia">Día</span>
          <Segmentado etiquetadoPor="recordatorio-dia" valor={String(r.dia) as (typeof DIAS)[number][0]} opciones={DIAS}
            onElegir={(d) => setR({ ...r, dia: Number(d) })} /></div>
        <label className="campo"><span>Hora</span>
          <input className="entrada num" type="time" name="hora" required value={r.hora}
            onChange={(e) => setR({ ...r, hora: e.target.value })} /></label>
        <button className="btn btn-primario btn-ancho" type="submit" disabled={ocupado || !/^\d\d:\d\d$/.test(r.hora)}>Guardar</button>
      </form>
    </Hoja>
  );
}
