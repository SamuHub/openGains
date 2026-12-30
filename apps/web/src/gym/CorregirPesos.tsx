import { type CorreccionPeso, corregirKg, type Ejercicio, llevaKilos, type ModoCorreccion, parsear, type Serie } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useState } from "react";
import { corregirPesos, rutinasConPeso } from "../db/correccion";
import { useEstado } from "../estado";
import { sincronizar } from "../sync/sync";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { ElegirEntrenos, entrenos, type HistEjercicio, idsDeEntrenos } from "./ElegirEntrenos";
import { textoSerie } from "./Entreno";

const MODOS: [ModoCorreccion, string][] = [["sumar", "Sumar"], ["restar", "Restar"], ["doble", "Doble"], ["mitad", "Mitad"]];

/** Corregir a la vez los kilos mal apuntados en varios entrenos: faltaba la barra, se contó una mancuerna por dos… */
export function CorregirPesos({ e, hist }: { e: Ejercicio; hist: HistEjercicio }) {
  const { catalogo, perfilId } = useEstado();
  const avisar = useAvisos();
  const [abierta, setAbierta] = useState(false);
  const [modo, setModo] = useState<ModoCorreccion>("sumar");
  const [texto, setTexto] = useState("20");
  const [fuera, setFuera] = useState<string[]>([]);
  const [enRutinas, setEnRutinas] = useState(true);
  const rutinas = useLiveQuery(() => rutinasConPeso(perfilId, e.id), [perfilId, e.id]) ?? [];
  const cerrar = useCallback(() => setAbierta(false), []);
  if (!llevaKilos(e.registro)) return null;

  const conKilos = modo === "sumar" || modo === "restar";
  const kg = parsear(texto);
  const c: CorreccionPeso | null = !conKilos ? { modo, kg: 0 } : kg && kg > 0 ? { modo, kg } : null;
  const elegidos = idsDeEntrenos(hist).filter((id) => !fuera.includes(id));
  const norma = catalogo.ligas?.pesos[catalogo.ligas.ejercicios[e.id]?.peso ?? ""];
  const lista = (series: Serie[]) => series.map((s) => textoSerie(s, e.registro)).join(", ");

  const corregir = async () => {
    if (!c) return;
    const deshacer = await corregirPesos(perfilId, e, elegidos, c, enRutinas);
    setAbierta(false);
    void sincronizar();
    avisar({ texto: `Pesos corregidos en ${entrenos(elegidos.length)}.`, accion: { etiqueta: "Deshacer", fn: () => void deshacer().then(() => sincronizar()) }, ms: 8000 });
  };

  return (
    <>
      <button className="btn-texto" onClick={() => { setModo("sumar"); setTexto("20"); setFuera([]); setEnRutinas(true); setAbierta(true); }}>
        <Icono n="editar" tam={18} />Corregir pesos
      </button>
      <Hoja abierta={abierta} onCerrar={cerrar} titulo="Corregir pesos" alta className="hoja-lista">
        <div className="lista-ej eligiendo">
          <div className="lista-ej-contenido">
            {norma && <p className="sec">Cómo se apunta: {norma[0]!.toLowerCase() + norma.slice(1)}.</p>}
            <Segmentado etiqueta="Corrección" opciones={MODOS} valor={modo} onElegir={setModo} />
            {conKilos && (
              <label className="corregir-kg"><span>Kilos por serie</span>
                <span className="entrada-unidad"><input className="entrada num" inputMode="decimal" name="kg-correccion" autoComplete="off" value={texto} onChange={(ev) => setTexto(ev.target.value)} /><span className="sec">kg</span></span>
              </label>
            )}
            {rutinas.length > 0 && (
              <label className="interruptor pasar-rutinas"><span>Corregirlo también en {rutinas.length === 1 ? `«${rutinas[0]!.nombre}»` : `${rutinas.length} rutinas`}</span>
                <input type="checkbox" role="switch" checked={enRutinas} onChange={(ev) => setEnRutinas(ev.target.checked)} /></label>
            )}
            <ElegirEntrenos hist={hist} fuera={fuera} setFuera={setFuera} detalle={(series, marcado) => (
              <>
                <span className="sec num">{lista(series)}</span>
                {marcado && c && <span className="num corregido"><span className="solo-lector">Quedará en </span>{lista(series.map((s) => ({ ...s, kg: corregirKg(s.kg, c, e.registro) })))}</span>}
              </>
            )} />
          </div>
          <div className="barra-fija">
            <button className="btn btn-primario btn-ancho" disabled={!c || !elegidos.length} onClick={() => void corregir()}>Corregir {entrenos(elegidos.length)}</button>
          </div>
        </div>
      </Hoja>
    </>
  );
}
