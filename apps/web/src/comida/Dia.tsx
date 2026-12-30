import { aplicarPendientes, type ComidaDia, fechaLocal, numero, semanaDe } from "@opengains/core";
import { Link } from "react-router";
import { ErrorNutricion } from "../servicios/nutricion";
import { ConPunto } from "../ui/Cabecera";
import { Escalonado, Paso } from "../ui/Entrada";
import { Icono, type NombreIcono } from "../ui/Icono";
import { TiraSemana } from "../ui/TiraSemana";
import { BarrasMacros, Quedan } from "./Resumen";
import { descartarOperacion, useCola } from "./cola";
import { useComidasDia, useDiasProgreso, useObjetivosDia, usePrecargarComidas, useRacha } from "./datos";

const TIPO: Record<ComidaDia["meal_type"], string> = { breakfast: "Desayuno", lunch: "Comida", snack: "Merienda", dinner: "Cena" };
export const ICONO_COMIDA: Record<ComidaDia["meal_type"], NombreIcono> = { breakfast: "taza", lunch: "sol", snack: "manzana", dinner: "luna" };
const lista = new Intl.ListFormat("es", { type: "conjunction" });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fecha = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", o);
const n = (v: string | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));

/** «Viernes, 11 de diciembre» (con el año si no es el actual). */
export const fechaLarga = (iso: string) =>
  capital(fecha(iso, { weekday: "long", day: "numeric", month: "long", year: iso.slice(0, 4) === fechaLocal().slice(0, 4) ? undefined : "numeric" }));

/** Día elegido de la URL: una fecha válida que no sea futura; si no, hoy. */
export function diaValido(texto: string | null): string {
  const hoy = fechaLocal();
  if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto) || Number.isNaN(Date.parse(texto)) || texto > hoy) return hoy;
  return texto;
}

/** El día de comida: semana, lo que queda frente al objetivo con los macros, comidas y racha. */
export function Dia({ uid, dia, elegir, reintentar }: { uid: string; dia: string; elegir: (d: string) => void; reintentar: () => void }) {
  const comidas = useComidasDia(uid, dia);
  const objetivos = useObjetivosDia(uid, dia);
  const racha = useRacha(uid);
  const cola = useCola(uid);
  const hoy = fechaLocal();
  const semana = semanaDe(dia);
  const registro = useDiasProgreso(uid, semana.length, semana[6]!);
  usePrecargarComidas(uid, comidas.isPlaceholderData ? [] : (comidas.data?.meals ?? []).map((m) => m.id));

  const error = comidas.error ?? objetivos.error;
  if (error && !comidas.data) {
    return (
      <div className="vacio-linea vacio-error" role="alert">
        <Icono n="aviso" />
        <span>{error instanceof ErrorNutricion ? error.message : "No se ha podido cargar la comida."}</span>
        <button className="btn-texto" onClick={() => { reintentar(); void comidas.refetch(); void objetivos.refetch(); }}>Reintentar</button>
      </div>
    );
  }

  const o = objetivos.data;
  // Lo que espera en la cola (sin conexión) se ve ya en el día, marcado, y cuenta en los totales.
  const { comidas: ms, totales: t } = aplicarPendientes(dia, comidas.data?.meals ?? [], cola);
  const dias = racha.data?.days ?? 0;
  const registrados = new Set(registro.data?.map((d) => d.day));
  if (!comidas.isPlaceholderData) {
    if (ms.length > 0) registrados.add(dia);
    else if (comidas.data) registrados.delete(dia);
  }

  return (
    <div className="dia-comida" aria-busy={comidas.isPending || comidas.isPlaceholderData}>
      <TiraSemana fecha={dia} etiqueta={`Semana del ${fecha(semana[0]!, { day: "numeric", month: "long" })}`}
        elegido={dia} elegir={elegir} marca={(d) => d <= hoy && registrados.has(d)
          ? { descripcion: "con comidas registradas", contenido: <span className="tira-semana-comida" /> }
          : undefined} />

      <Escalonado>
        <Paso as="section" className="tarjeta dia-resumen" aria-label={dia === hoy ? "Consumo de hoy" : `Consumo del ${fecha(dia, { day: "numeric", month: "long" })}`}>
          <Quedan totales={t} objetivo={o ? n(o.calories) : null} />
          {o && <p className="sec num dia-total">{numero(t.calories, 0)} / {numero(n(o.calories), 0)} kcal</p>}
          <BarrasMacros totales={t} objetivos={o ? { calorias: n(o.calories), proteina: n(o.protein), carbos: n(o.carbohydrates), grasa: n(o.fat) } : null} clave="dia" />
        </Paso>

        <Paso as="section" className="dia-comidas" aria-labelledby="comidas-dia">
          <h2 id="comidas-dia" className="h2"><ConPunto texto="Comidas del día" /></h2>
          {comidas.isPending && ms.length === 0 ? null : ms.length === 0 ? (
            <p className="vacio-linea"><Icono n="comida" />Aún no hay comidas registradas.</p>
          ) : (
            <ul className="lista-comidas">
              {ms.map((m) => {
                const contenido = (
                  <>
                    <span className="cuadro-icono"><Icono n={ICONO_COMIDA[m.meal_type]} /></span>
                    <div className="comida-texto">
                      <h3>{TIPO[m.meal_type]}</h3>
                      {m.food_names && m.food_names.length > 0 && <span className="comida-alimentos">{lista.format(m.food_names)}</span>}
                    </div>
                    <strong className="comida-kcal num">{numero(n(m.calories), 0)} <small>kcal</small></strong>
                  </>
                );
                const op = m.pendiente ? cola.find((x) => x.comida === m.id) : undefined;
                return (
                  <li key={m.id} className={`tarjeta comida-fila${m.pendiente ? ` pendiente ${m.pendiente}` : ""}`}>
                    {m.pendiente ? (
                      <>
                        <div className="comida-enlace">{contenido}</div>
                        {m.pendiente === "guardar" ? (
                          <p className="comida-estado"><Icono n="reloj" />Pendiente de guardar</p>
                        ) : (
                          <p className="comida-estado" role="alert">
                            <Icono n="aviso" /><span>No se ha guardado: {op?.error}</span>
                            <button className="btn-texto" onClick={() => descartarOperacion(uid, m.id)}>Descartar</button>
                          </p>
                        )}
                      </>
                    ) : (
                      <Link to={`/comida/ajustar/${m.id}`} className="comida-enlace">{contenido}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Paso>

        {dias > 0 && <Paso><p className="racha"><Icono n="llama" />Racha de {dias} {dias === 1 ? "día" : "días"}</p></Paso>}
      </Escalonado>
    </div>
  );
}
