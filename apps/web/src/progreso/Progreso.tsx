import { Navigate, useSearchParams } from "react-router";
import { useYo } from "../comida/datos";
import { ConPunto } from "../ui/Cabecera";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { Cuerpo } from "./Cuerpo";
import { TarjetaVeredicto } from "./Veredicto";

/** Las pestañas que tuvo Progreso en la v2.5 llevan de vuelta al progreso de su sección. */
const SECCION: Record<string, string> = { gym: "/gym", comida: "/comida", actividad: "/cardio" };

/**
 * Cuerpo y progreso, desde el icono de báscula de las cabeceras: el cuerpo (última medida, evolución y
 * detalle) y, debajo, el objetivo y si se va bien. El progreso de cada área vive en su sección.
 */
export function Progreso() {
  const volver = useVolver("/");
  const yo = useYo();
  const [q] = useSearchParams();
  const seccion = SECCION[q.get("ver") ?? ""];
  if (seccion) {
    const resto = new URLSearchParams(q);
    resto.set("ver", "progreso");
    return <Navigate to={`${seccion}?${resto}`} replace />;
  }
  return (
    <main className="pagina progreso-general">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle"><ConPunto texto="Cuerpo y progreso" /></h1>
      {yo.data && <Cuerpo uid={yo.data.id} />}
      <TarjetaVeredicto />
    </main>
  );
}
