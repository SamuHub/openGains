import { type AlimentoBuscado, type Borrador, fechaLocal, type ItemBorrador, itemDeAlimento } from "@opengains/core";
import { useNavigate } from "react-router";
import { borradorDeComida, borradorNuevo } from "./Ajustar";
import { anadirAlBorrador, nuevaClave } from "./borrador";
import { useComida } from "./datos";
import { diaValido } from "./Dia";

/**
 * Lleva alimentos elegidos (Buscar, Código, Reutilizar) al borrador `para` («nueva» o el id de una comida guardada)
 * y vuelve a Ajustar comida. Para una comida guardada sin borrador, el borrador parte de lo guardado.
 */
export function useAnadir(uid: string | undefined, para: string, dia: string | null) {
  const ir = useNavigate();
  const guardada = useComida(uid, para === "nueva" ? undefined : para);
  const listo = !!uid && (para === "nueva" || !!guardada.data);
  /** `nueva` completa el borrador si se crea ahora (el momento de una comida reutilizada). */
  const anadirItems = (items: ItemBorrador[], nueva?: Partial<Borrador>) => {
    if (!uid || !listo || items.length === 0) return;
    const d = diaValido(dia);
    const base = () => (guardada.data ? borradorDeComida(guardada.data) : { ...borradorNuevo(d), ...nueva });
    anadirAlBorrador(uid, para, items, base);
    ir(para === "nueva" ? `/comida/ajustar${d === fechaLocal() ? "" : `?dia=${d}`}` : `/comida/ajustar/${para}`, { replace: true });
  };
  const anadir = (alimentos: AlimentoBuscado[]) => anadirItems(alimentos.map((a) => itemDeAlimento(a, nuevaClave())));
  return { anadir, anadirItems, listo };
}
