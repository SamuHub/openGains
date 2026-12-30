import { Link } from "react-router";
import { Icono } from "./Icono";

/** Icono de báscula de las cabeceras de Inicio, Gym, Comida y Actividad, a la izquierda del calendario. */
export function AccesoCuerpo() {
  return (
    <Link to="/progreso" className="icono-btn" aria-label="Cuerpo y progreso">
      <Icono n="bascula" />
    </Link>
  );
}
