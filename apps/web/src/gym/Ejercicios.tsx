import { useNavigate } from "react-router";
import { ListaEjercicios } from "./ListaEjercicios";

/** Gym › Ejercicios: la biblioteca, con sus filtros en la URL. */
export function Ejercicios() {
  const nav = useNavigate();
  return (
    <section className="gym-ejercicios" aria-label="Ejercicios">
      <ListaEjercicios enUrl onAbrir={(e) => nav(`/ejercicios/${e.id}`)} />
    </section>
  );
}
