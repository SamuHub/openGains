import {
  caminosLiga, type Ejercicio, escaleraLiga, type EstadoLiga, type FaltaLiga, ligaDe, LIGAS, type MedidaLiga, nombreRango, numero, type PersonaLiga,
} from "@opengains/core";
import { useEstado } from "../../estado";
import { Hoja } from "../../ui/Hoja";
import { textoSerie } from "../Entreno";
import { CascoVivo } from "./CascoVivo";
import { Casco, FuenteLigas } from "./datos";

/** De dónde salen los cortes. Solo se cuenta aquí, para quien quiera mirarlo. */
const NIVEL: Record<MedidaLiga["nivel"], string> = {
  medida: "Medida: hay marcas reales de este ejercicio.",
  estimada: "Estimada: sale de un ejercicio muy parecido que sí tiene marcas reales.",
  aproximada: "Aproximada: no hay marcas de este ejercicio y los cortes son orientativos.",
};
const meta = ({ valor, unidad }: { valor: number; unidad: FaltaLiga["unidad"] }, conAyuda: boolean) =>
  unidad === "kg" ? (valor ? `${numero(valor)} kg` : "Cualquier peso") : unidad === "s" ? `${numero(valor)} s`
    : unidad === "ayuda" ? `${numero(valor)} kg de ayuda` : `${numero(valor)} ${valor === 1 ? "rep" : "reps"}${conAyuda ? " sin ayuda" : ""}`;
const repeticiones = (n: number) => `${n} ${n === 1 ? "repetición" : "repeticiones"}`;

interface Datos { e: Ejercicio; medida: MedidaLiga; persona: PersonaLiga; estado: EstadoLiga }

/** La liga de un ejercicio, explicada: el casco, lo que falta, las series con las que se llega y lo que pide cada liga. */
export function HojaLiga({ abierta, onCerrar, ...datos }: Datos & { abierta: boolean; onCerrar: () => void }) {
  const { actual, maxima } = datos.estado;
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={nombreRango((actual ?? maxima).rango)} className="hoja-liga">
      <Contenido {...datos} />
    </Hoja>
  );
}

function Contenido({ e, medida: m, persona, estado: { actual, maxima, falta } }: Datos) {
  const { catalogo: { ligas } } = useEstado();
  if (!ligas) return null;
  const mejor = actual ?? maxima;
  const texto = (s: typeof mejor.serie) => (e.registro === "peso_reps" && !s.kg ? repeticiones(s.reps ?? 0) : textoSerie({ ...s, metros: null }, e.registro, " kg"));
  const caminos = actual && falta ? caminosLiga(m, ligas.anclas, persona, actual.serie, falta, e.material) : [];
  const directo = caminos.find((c) => c.directo);
  const peso = (kg: number) => (!kg ? "Sin lastre" : `${e.registro === "lastre" ? "+" : ""}${numero(kg)} kg${(m.mult ?? 1) < 0 ? " de ayuda" : ""}`);
  // Con kilos, la escalera se dice a las repeticiones de la mejor serie; por encima de 12 ya no suman.
  const reps = Math.max(1, m.fr ? mejor.serie.reps ?? 1 : Math.min(12, mejor.serie.reps ?? 1));
  const escalera = escaleraLiga(m, ligas.anclas, persona, reps);
  const conKilos = escalera?.some((x) => x.unidad === "kg" || x.unidad === "ayuda");
  return (
    <>
      <div className="liga-heroe">
        {actual ? <CascoVivo rango={mejor.rango} tam={220} /> : <Casco rango={mejor.rango} tam={220} apagado />}
      </div>
      <p className="liga-falta">
        {actual ? <>Tu mejor serie es <b>{texto(actual.serie)}</b>.</> : <>En pausa: 12 semanas sin hacerlo. La subiste con <b>{texto(maxima.serie)}</b>.</>}
        {falta && directo ? <span>Con <b>{texto(directo.serie)}</b> subes a {nombreRango(falta.rango)}.</span> : actual && <span>No hay liga más alta.</span>}
      </p>
      {caminos.length > 1 && (
        <section aria-labelledby="liga-caminos">
          <h3 id="liga-caminos">Cualquiera de estas vale</h3>
          <ul className="liga-caminos">
            {caminos.map(({ serie: s, directo: suya }) => (
              <li key={`${s.kg}-${s.reps}`} className={suya ? "tuya" : ""}>
                <b className="num">{peso(s.kg ?? 0)}</b>
                <span className="num">{repeticiones(s.reps ?? 0)}</span>
              </li>
            ))}
          </ul>
          {!m.fr && <p className="sec">A partir de 12 repeticiones, las de más no suman para la liga.</p>}
        </section>
      )}
      {escalera && (
        <section aria-labelledby="liga-escalera">
          <h3 id="liga-escalera">Todas las ligas</h3>
          {conKilos && <p className="sec">Lo que pide cada una a {repeticiones(reps)}.</p>}
          <ol className="escalera">
            {LIGAS.map((nombre, k) => {
              const tuya = actual && ligaDe(actual.rango) === k;
              return (
                <li key={nombre} className={tuya ? "tuya" : ""} aria-current={tuya || undefined}>
                  <Casco rango={tuya ? actual.rango : k * 3} tam={44} />
                  <b className="crece">{tuya ? nombreRango(actual.rango) : nombre}</b>
                  <span className="num">{k ? meta(escalera[k - 1]!, (m.mult ?? 1) < 0) : "Primera serie"}</span>
                </li>
              );
            })}
          </ol>
          <p className="sec">{NIVEL[m.nivel]} <FuenteLigas /></p>
        </section>
      )}
    </>
  );
}
