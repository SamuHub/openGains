import { useState } from "react";
import { useEstado } from "../estado";
import { aceptarEntrega, rechazarEntrega, useSync } from "../sync/sync";
import { useAvisos } from "../ui/Avisos";

/** Modo Pareja: entrenos que otra persona apuntó para ti. Solo entran en tu historial si los aceptas. */
export function Entregas() {
  const { perfilId } = useEstado();
  const { entregas, perfilCuenta } = useSync();
  const avisar = useAvisos();
  const [ocupado, setOcupado] = useState<string | null>(null);
  if (perfilCuenta !== perfilId || !entregas.length) return null;
  const hacer = async (id: string, fn: (id: string) => Promise<void>, ok: string) => {
    setOcupado(id);
    try { await fn(id); avisar({ texto: ok }); } catch { avisar({ texto: "No se ha podido. Inténtalo con conexión." }); } finally { setOcupado(null); }
  };
  return (
    <section className="entregas" aria-label="Entrenos recibidos">
      {entregas.map((e) => {
        const sesion = e.registros.find((r) => r.tabla === "sesiones")?.datos as { nombre?: string; inicio?: number } | undefined;
        const series = e.registros.filter((r) => r.tabla === "series" && r.datos.hecha === 1).length;
        return (
          <article key={e.id} className="entrega">
            <p><b>{e.de.nombre}</b> apuntó un entreno contigo</p>
            <p className="sec">{sesion?.nombre ?? "Entreno"}{sesion?.inicio ? ` · ${new Date(sesion.inicio).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}` : ""} · {series === 1 ? "1 serie" : `${series} series`}</p>
            <div className="botones-fila">
              <button className="btn btn-primario btn-peq" disabled={ocupado === e.id} onClick={() => hacer(e.id, aceptarEntrega, "Añadido a tu historial.")}>Añadir a mi historial</button>
              <button className="btn btn-sec btn-peq" disabled={ocupado === e.id} onClick={() => hacer(e.id, rechazarEntrega, "Descartado.")}>Descartar</button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
