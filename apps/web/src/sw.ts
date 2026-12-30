/// <reference lib="webworker" />
import { AVISO_PESARSE, TAM_MAX_ARCHIVO_CARDIO, uuidv7 } from "@opengains/core";
import { db } from "./db/db";
import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

// App shell, fuentes, iconos y catálogo: precargados en cada versión.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Cualquier navegación sirve index.html, también sin conexión. Salvo la API y las rutas de Cloudflare
// Access (/cdn-cgi/access/…), que deben llegar a la red para poder iniciar sesión.
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: [/^\/catalogo\//, /^\/mapas\//, /^\/api\//, /^\/cdn-cgi\//] }));

// Media de ejercicios: caché primero y para siempre. Los nombres de fichero no cambian.
// Límite generoso: cabe el catálogo entero (≈1.500 miniaturas + 1.300 GIF).
export const CACHE_MEDIA = "opengains-media-v1";
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/catalogo/media/"),
  new CacheFirst({ cacheName: CACHE_MEDIA, plugins: [new ExpirationPlugin({ maxEntries: 4000, purgeOnQuotaError: false })] }),
);

// Ejercicios en 3D: lo que se abre una vez queda guardado. La ruta lleva la versión, así que los archivos no
// cambian; al superar el límite se van los que hace más que no se usan, y con ellos los de versiones anteriores.
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/catalogo/3d/"),
  new CacheFirst({ cacheName: "opengains-3d-v1", plugins: [new ExpirationPlugin({ maxEntries: 400, purgeOnQuotaError: true })] }),
);

// La ficha del mapa va en una caché aparte para encontrar las teselas al reabrir sin conexión.
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname === "/mapas/mapa.json",
  new NetworkFirst({ cacheName: "opengains-mapa-info-v1", networkTimeoutSeconds: 2 }),
);
// Teselas del mapa: MapLibre pide trozos de mapa.pmtiles con cabeceras Range. La Cache API no guarda
// respuestas 206, así que cada trozo se guarda como 200 bajo su propia clave (URL + rango) y se devuelve como 206.
// La URL lleva la fecha del mapa (?v=): otra versión no mezcla trozos. disponible.ts borra la caché al cambiar.
const CACHE_MAPA = "opengains-mapa-v1";
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  const rango = e.request.headers.get("range");
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/mapas/") || !url.pathname.endsWith(".pmtiles") || !rango) return;
  e.respondWith((async () => {
    const clave = `${url.href}${url.search ? "&" : "?"}rango=${encodeURIComponent(rango)}`;
    const cache = await caches.open(CACHE_MAPA);
    const guardada = await cache.match(clave);
    if (guardada) return new Response(guardada.body, { status: 206, statusText: "Partial Content", headers: guardada.headers });
    const r = await fetch(e.request);
    if (r.status === 206) {
      const cuerpo = await r.arrayBuffer();
      await cache.put(clave, new Response(cuerpo, { status: 200, headers: r.headers })).catch(() => { /* sin espacio: se sirve igual */ });
      return new Response(cuerpo, { status: 206, statusText: "Partial Content", headers: r.headers });
    }
    return r;
  })());
});

self.addEventListener("message", (e) => {
  if (e.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

// Recordatorio para pesarse: la API manda el aviso por Web Push y tocarlo abre «Cuerpo y progreso».
self.addEventListener("push", (e) => {
  let aviso: { titulo: string; texto: string; url: string } = AVISO_PESARSE;
  try { aviso = { ...AVISO_PESARSE, ...(e.data?.json() as Partial<typeof aviso>) }; } catch { /* aviso por defecto */ }
  e.waitUntil(self.registration.showNotification(aviso.titulo, { body: aviso.texto, icon: "/icons/icon-192.png", tag: "pesarse", data: { url: aviso.url } }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(String(e.notification.data?.url ?? AVISO_PESARSE.url), self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const abierta = ventanas[0];
    if (abierta) {
      abierta.postMessage({ type: "IR", url: url.pathname + url.search });
      await abierta.focus();
    } else {
      await self.clients.openWindow(url.href);
    }
  })());
});

// Destino de la hoja de compartir. Redirige a la misma pantalla de confirmación que el selector de archivos.
registerRoute(({ url }) => url.origin === self.location.origin && url.pathname === "/cardio/compartir", async ({ request }) => {
  const destino = (query: string) => Response.redirect(new URL(`/cardio/importar?${query}`, request.url), 303);
  try {
    const longitud = Number(request.headers.get("content-length"));
    if (longitud > TAM_MAX_ARCHIVO_CARDIO + 64 * 1024) return destino("error=tamano");
    const archivo = (await request.formData()).get("actividad");
    if (!(archivo instanceof File)) return destino("error=archivo");
    if (archivo.size > TAM_MAX_ARCHIVO_CARDIO) return destino("error=tamano");
    const id = uuidv7();
    await db.transaction("rw", db.archivosCardio, async () => {
      const ahora = Date.now();
      await db.archivosCardio.where("recibido").below(ahora - 86_400_000).delete();
      await db.archivosCardio.add({ id, fichero: archivo, recibido: ahora });
    });
    return destino(`archivo=${id}`);
  } catch {
    return destino("error=archivo");
  }
}, "POST");
