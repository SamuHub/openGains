import { type EstadoLiga, GRUPOS_RADAR, ligasPorGrupo, nombreRango } from "@opengains/core";
import { Link } from "react-router";
import { useEstado } from "../../estado";
import { ConPunto } from "../../ui/Cabecera";
import { Icono } from "../../ui/Icono";
import { useVolver } from "../../ui/volver";
import { Casco, faltaLarga, type LigaDeEjercicio, useLigas, usePersonaLiga, FuenteLigas } from "./datos";

const resumir = (lista: LigaDeEjercicio[]) => ligasPorGrupo(lista.flatMap(({ ejercicio, medida, estado }) =>
  (estado.actual ? [{ rango: estado.actual.rango, nivel: medida.nivel, principal: ejercicio.principal }] : [])));

/** Sin el peso corporal no hay con quién comparar. */
const FaltaPeso = () => (
  <Link to="/perfil" className="tarjeta liga-tarjeta">
    <Casco rango={9} tam={72} apagado />
    <span className="crece"><b className="liga-nombre">Ligas</b><span className="sec">Indica tu peso corporal para tenerlas</span></span>
    <Icono n="der" className="tenue" />
  </Link>
);

/** La liga general en Gym › Progreso, que abre la vitrina. */
export function TarjetaLigas() {
  const { catalogo } = useEstado();
  const persona = usePersonaLiga();
  const lista = useLigas();
  if (!catalogo.ligas) return null;
  if (!persona) return <FaltaPeso />;
  if (!lista?.length) return null;
  const { general } = resumir(lista);
  return (
    <Link to="/ligas" className="tarjeta liga-tarjeta">
      <Casco rango={general ?? lista[0]!.estado.maxima.rango} tam={84} apagado={general === null} />
      <span className="crece">
        <b className="liga-nombre">{general === null ? "En pausa" : nombreRango(general)}</b>
        <span className="sec">Tu liga general</span>
      </span>
      <Icono n="der" className="tenue" />
    </Link>
  );
}

const detalle = ({ actual, maxima, falta }: EstadoLiga) => (!actual ? `En pausa. Llegaste a ${nombreRango(maxima.rango)}` : falta ? faltaLarga(falta) : "No hay liga más alta");

/** Vitrina de las ligas: la general, la de cada grupo muscular y la de cada ejercicio. */
export function Vitrina() {
  const volver = useVolver("/gym?ver=progreso");
  const persona = usePersonaLiga();
  const lista = useLigas();
  if (!lista) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  const { general, grupos } = resumir(lista);
  return (
    <main className="pagina">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle"><ConPunto texto="Ligas" /></h1>
      {!persona ? <FaltaPeso /> : !lista.length ? <p className="vacio-linea"><Icono n="medalla" />Aún no tienes ligas: salen al hacer ejercicios de fuerza.</p> : (
        <>
          {general !== null && (
            <section className="liga-general" aria-label="Liga general">
              <Casco rango={general} tam={208} />
              <p className="liga-nombre">{nombreRango(general)}</p>
            </section>
          )}
          {general !== null && (
            <ul className="liga-grupos" aria-label="Ligas por grupo muscular">
              {GRUPOS_RADAR.map(({ id, nombre }) => {
                const rango = grupos[id];
                return (
                  <li key={id}>
                    <Casco rango={rango ?? 0} tam={72} apagado={rango === undefined} />
                    <b>{nombre}</b>
                    <span className="sec">{rango === undefined ? "Sin liga" : nombreRango(rango)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <section aria-labelledby="ligas-ejercicios">
            <h2 className="h2" id="ligas-ejercicios">Ejercicios</h2>
            <ul className="liga-lista">
              {lista.map(({ ejercicio: e, estado }) => (
                <li key={e.id}>
                  <Link to={`/ejercicios/${e.id}`}>
                    <Casco rango={(estado.actual ?? estado.maxima).rango} tam={56} apagado={!estado.actual} />
                    <span className="crece"><b>{e.nombre}</b><span className="sec">{detalle(estado)}</span></span>
                    {estado.actual && <span className="liga-rango">{nombreRango(estado.actual.rango)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <p className="sec fuente-ligas"><FuenteLigas /></p>
        </>
      )}
    </main>
  );
}
