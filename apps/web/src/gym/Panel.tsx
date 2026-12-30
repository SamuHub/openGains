import { agregar, claveDia, diasConEntreno, finMes, finSemana, inicioMes, inicioSemana, numero, rachaSemanas, vueltaReciente } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router";
import { cargarSesion } from "../db/acciones";
import { recordsDeSesion } from "../db/consultas";
import { entradasEntre, resumenMuscularSemana, resumenSesiones } from "../db/estadisticas";
import { useEstado } from "../estado";
import { Icono } from "../ui/Icono";
import { motion, type Variants } from "motion/react";
import { TiraSemana } from "../ui/TiraSemana";
import { curva, usePrimeraVez } from "../ui/movimiento";
import { MapaMuscularSemana } from "./MapaMuscularSemana";

/** Panel de inicio: semana en curso, racha, kilos del mes, último récord y mapa semanal. */
const MLink = motion.create(Link);
const BLOQUES: Variants = { oculto: {}, visible: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } } };
const BLOQUE: Variants = { oculto: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0, transition: { duration: 0.28, ease: curva.salida } } };

export function Panel() {
  const { perfilId, catalogo, ajustes } = useEstado();
  // La entrada escalonada, solo la primera vez que se ve el panel en la sesión.
  const primera = usePrimeraVez("panel");
  const tax = catalogo.taxonomia;
  const datos = useLiveQuery(async () => {
    const ahora = Date.now();
    const sem0 = inicioSemana(ahora), sem1 = finSemana(ahora);
    const op = { pesoCorporal: ajustes.pesoCorporal, pctPesoCorporal: ajustes.pctPesoCorporal };
    const [ses, semana, mes] = await Promise.all([
      resumenSesiones(perfilId, catalogo, ahora - 400 * 864e5, sem1),
      resumenMuscularSemana(perfilId, catalogo, ahora, op),
      entradasEntre(perfilId, inicioMes(ahora), finMes(ahora), catalogo),
    ]);
    const fechas = ses.map((s) => s.fecha);
    // Último récord: se busca en las sesiones más recientes.
    let record: { ejercicio: string; kg: number; reps: number; fecha: number } | null = null;
    for (const s of [...ses].sort((a, b) => b.fecha - a.fecha).slice(0, 12)) {
      const d = await cargarSesion(s.id);
      const r = d ? (await recordsDeSesion(d, catalogo))[0] : undefined;
      if (r) { record = { ...r, fecha: s.fecha }; break; }
    }
    return {
      dias: new Set(fechas.filter((f) => f >= sem0).map(claveDia)),
      semanaDias: diasConEntreno(fechas, sem0, sem1),
      racha: rachaSemanas(fechas, ajustes.objetivoDias, ahora),
      vuelta: vueltaReciente(fechas, ahora),
      semana,
      kilosMes: agregar(mes, tax, op).volumen,
      record, sem0,
    };
  }, [perfilId, catalogo, ajustes]);
  if (!datos) return null;
  const objetivo = ajustes.objetivoDias;

  return (
    <motion.section className="panel" aria-label="Resumen" variants={BLOQUES} initial={primera ? "oculto" : false} animate="visible">
      <motion.div className="panel-semana" variants={BLOQUE}>
        <div className="panel-semana-cab">
          <h2 className="h2">Esta semana</h2>
          <span className="sec">{datos.semanaDias} de {objetivo} días{datos.semanaDias >= objetivo ? ". Objetivo cumplido" : ""}</span>
        </div>
        <TiraSemana fecha={claveDia(datos.sem0)} etiqueta="Días con entreno esta semana"
          marca={(dia) => datos.dias.has(dia)
            ? { descripcion: "entrenado", clase: "tira-semana-entreno", contenido: <Icono n="check" tam={12} /> }
            : { descripcion: "sin entreno" }} />
      </motion.div>

      <motion.div className="cifras" variants={BLOQUE}>
        {/* Sin racha pero recién vuelto: se celebra la vuelta en lugar de enseñar «0 semanas». */}
        {datos.racha === 0 && datos.vuelta != null ? (
          <div className="cifra cifra-vuelta"><span className="cifra-titulo">Racha</span>
            <b className="cifra-valor">Has vuelto<span className="punto-final" aria-hidden="true">.</span></b>
            <span className="sec cifra-nota">tras {datos.vuelta} días</span></div>
        ) : (
          <div className="cifra"><span className="cifra-titulo">Racha</span>
            <b className="cifra-valor">{datos.racha === 1 ? "1 semana" : `${datos.racha} semanas`}</b>
            <span className="sec cifra-nota">con {objetivo} días o más</span></div>
        )}
        <div className="cifra"><span className="cifra-titulo">Kilos en {new Date().toLocaleDateString("es-ES", { month: "long" })}</span>
          <b className="cifra-valor cifra-kilos">{numero(datos.kilosMes, 0)} kg</b></div>
        {datos.record && (
          <div className="cifra cifra-ancha cifra-record">
            <span className="cifra-titulo"><span className="punto-rojo" aria-hidden="true" />Último récord</span>
            <b className="cifra-valor">{numero(datos.record.kg)} kg × {datos.record.reps}</b>
            <span className="sec cifra-nota">{datos.record.ejercicio}, {new Date(datos.record.fecha).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}</span>
          </div>
        )}
      </motion.div>

      <MLink to="/gym?ver=progreso" className="panel-mapa" variants={BLOQUE}>
        <MapaMuscularSemana semana={datos.semana}>
          <span className="btn-texto">Ver progreso<Icono n="der" tam={18} /></span>
        </MapaMuscularSemana>
      </MLink>
    </motion.section>
  );
}
