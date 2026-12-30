import { ErrorImportar, type ActividadImportada } from "./importar";
import { resumirActividad } from "./resumen";
import { codificarTrazado } from "./trazado";
import type { Actividad, Deporte, Trazado } from "./tipos";
import { actividadValida, trazadoValido } from "./validar";

export function prepararImportacion(datos: ActividadImportada, id: string, perfilId: string, deporte: Deporte, pesoKg: number | null, ahora: number) {
  const r = resumirActividad(datos.puntos, { pausas: datos.huecos, pesoKg });
  if (!r || r.distancia < 10) throw new ErrorImportar("El archivo no contiene un recorrido de al menos 10 m.");
  const actividad: Actividad = {
    id, perfilId, deporte, inicio: r.inicio, fin: r.fin, duracion: r.duracion,
    enMovimiento: r.enMovimiento, distancia: r.distancia, desnivel: r.desnivel.subida, kcal: r.kcal,
    fuente: "archivo", nota: (datos.nombre ?? "").slice(0, 2000), sensacion: null, parciales: r.parciales,
    mejoresMarcas: r.mejoresMarcas, actualizado: ahora,
  };
  const trazado: Trazado = { id, perfilId, puntos: codificarTrazado(datos.puntos, datos.huecos), actualizado: ahora };
  if (!actividadValida({ ...actividad }) || !trazadoValido({ ...trazado })) {
    throw new ErrorImportar("El recorrido es demasiado grande para guardarlo.");
  }
  return { actividad, trazado };
}
