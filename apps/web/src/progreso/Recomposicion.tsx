import { type Composicion, fechaLocal, numero, recomposicion, textoMarca, type Variacion } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEstado } from "../estado";
import { ConPunto } from "../ui/Cabecera";
import { principales } from "../gym/principales";

const kg = (v: Variacion) => (v.sentido === "estable" ? "Estable"
  : <>{v.diferencia > 0 ? "+" : "−"}{numero(Math.abs(v.diferencia), 1)}<small> kg</small></>);

/**
 * Recomposición visible: en las últimas 12 semanas, lo que han cambiado la masa magra y la grasa según la
 * báscula, junto a lo que ha subido el ejercicio principal en el gym. Así se ve el progreso aunque el peso no se mueva.
 */
export function Recomposicion({ medidas }: { medidas: Composicion[] }) {
  const { perfilId, catalogo } = useEstado();
  const r = recomposicion(medidas, fechaLocal());
  const desde = r ? new Date(`${r.desde}T00:00:00`).getTime() : null;
  const fuerza = useLiveQuery(async () => (desde == null ? null : (await principales(perfilId, catalogo, 1, desde))[0] ?? null),
    [perfilId, catalogo, desde]);
  if (!r) return null;
  const sube = fuerza && fuerza.evolucion.ahora > fuerza.evolucion.antes ? fuerza : null;
  const dif = sube && textoMarca(Math.round((sube.evolucion.ahora - sube.evolucion.antes) * 100) / 100, sube.unidad);
  return (
    <section className="tarjeta recomposicion" aria-labelledby="recomposicion">
      <h2 id="recomposicion" className="recomposicion-titulo"><ConPunto texto={`En ${r.semanas} semanas`} /></h2>
      <dl className="recomposicion-cifras">
        <div><dt className="sec">Masa magra</dt><dd className="num">{kg(r.magraKg)}</dd></div>
        <div><dt className="sec">Grasa</dt><dd className="num">{kg(r.grasaKg)}</dd></div>
        {sube && dif && <div><dt className="sec">{sube.ejercicio.nombre}</dt><dd className="num">+{dif.cifra}<small> {dif.unidad}</small></dd></div>}
      </dl>
    </section>
  );
}
