import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const { PUERTO_API = "8787", PUERTO_NUTRICION = "8000", PUERTO_WEB = "4173" } = process.env;
const proxy = {
  "/api/nutricion": { target: `http://localhost:${PUERTO_NUTRICION}`, ws: true },
  "/api": `http://localhost:${PUERTO_API}`,
};

/**
 * El icono de la pantalla de inicio va dentro del HTML: el iPhone lo pide por su cuenta, a veces sin cookies, y detrás de
 * Cloudflare Access u otra puerta recibiría la página de esta en lugar del PNG.
 */
function iconoEnLinea(): Plugin {
  return {
    name: "opengains-icono-en-linea",
    apply: "build",
    transformIndexHtml(html) {
      const png = readFileSync(new URL("./public/icons/apple-touch-icon.png", import.meta.url)).toString("base64");
      return html.replace('href="/icons/apple-touch-icon.png"', `href="data:image/png;base64,${png}"`);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    iconoEnLinea(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      manifest: false, // el manifiesto vive en public/manifest.webmanifest
      injectManifest: {
        // App, fuentes, iconos y catálogo se precargan. La media (≈140 MB) se guarda bajo demanda.
        globPatterns: ["**/*.{js,css,html,woff2,png,svg,webmanifest}", "catalogo/*.json", "cascos/*.webp"],
        globIgnores: ["catalogo/media/**", "splash/**"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: Number(PUERTO_WEB), strictPort: true, proxy },
  build: { target: "es2022", sourcemap: true },
});
