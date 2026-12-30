import type { Ejercicio } from "@opengains/core";
import { lazy, type ReactNode, Suspense, useCallback, useState } from "react";
import { useMini, useTresd } from "./datos";

const Visor = lazy(() => import("./Visor"));

/** Lo que enseña cómo se hace el ejercicio en la ficha: su 3D o, si no lo tiene, `sin3d` (el GIF o lo propio). */
export function Demostracion({ e, sin3d }: { e: Ejercicio; sin3d: ReactNode }) {
  const tresd = useTresd(e.id);
  const mini = useMini(e.id);
  const [incompatible, setIncompatible] = useState(false);
  const noPuede = useCallback(() => setIncompatible(true), []);
  if (!tresd) return sin3d;
  const fija = <img className="tresd-fija" src={mini!} alt="" onError={(ev) => { ev.currentTarget.style.visibility = "hidden"; }} />;
  if (incompatible) return e.media ? sin3d : <div className="tresd-escena">{fija}</div>;
  return (
    <Suspense fallback={<><div className="tresd-escena" data-estado="cargando">{fija}</div><div className="tresd-mandos" /></>}>
      <Visor nombre={e.nombre} fija={fija} onIncompatible={noPuede} {...tresd} />
    </Suspense>
  );
}
