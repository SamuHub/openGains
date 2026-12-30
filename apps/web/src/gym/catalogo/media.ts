import { useEffect, useState } from "react";
import { db } from "../../db/db";
import { urlMedia } from "./catalogo";

/** URL utilizable de una media: ruta del catálogo o blob propio («usuario:<id>») guardado en IndexedDB. */
export function useUrlMedia(ruta: string | undefined | null): string | null {
  const propia = ruta?.startsWith("usuario:") ? ruta.slice(8) : null;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!propia) return;
    let u: string | null = null;
    let vivo = true;
    void db.medias.get(propia).then((m) => {
      if (!vivo || !m) return;
      u = URL.createObjectURL(m.blob);
      setUrl(u);
    });
    return () => { vivo = false; if (u) URL.revokeObjectURL(u); };
  }, [propia]);
  if (!ruta) return null;
  return propia ? url : urlMedia(ruta);
}
