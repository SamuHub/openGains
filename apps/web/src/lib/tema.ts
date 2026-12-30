/** Tema de la app: sigue al sistema salvo que se elija claro u oscuro en Perfil. El resuelto queda en data-theme. */
export type PreferenciaTema = "sistema" | "claro" | "oscuro";

const CLAVE = "opengains-tema";
const COLOR_BARRA = { claro: "#F7F6F2", oscuro: "#0A0A0A" } as const;
const consultaOscuro = () => window.matchMedia("(prefers-color-scheme: dark)");

export function preferenciaTema(): PreferenciaTema {
  try {
    const t = localStorage.getItem(CLAVE);
    return t === "claro" || t === "oscuro" ? t : "sistema";
  } catch { return "sistema"; }
}

export function aplicarTema(p: PreferenciaTema = preferenciaTema()) {
  const t = p === "sistema" ? (consultaOscuro().matches ? "oscuro" : "claro") : p;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLOR_BARRA[t]);
}

export function guardarTema(p: PreferenciaTema) {
  try { if (p === "sistema") localStorage.removeItem(CLAVE); else localStorage.setItem(CLAVE, p); } catch { /* sin almacenamiento */ }
  aplicarTema(p);
}

/** Con «sistema», cambia de tema a la vez que el móvil. */
export function seguirSistema() {
  consultaOscuro().addEventListener("change", () => { if (preferenciaTema() === "sistema") aplicarTema("sistema"); });
}
