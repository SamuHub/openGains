import { codigoValido } from "@opengains/core";

/** Lee un código de barras de un fotograma de vídeo; null si no hay ninguno válido. */
export type Lector = (video: HTMLVideoElement) => Promise<string | null>;

interface DetectorNativo { detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]> }
interface ClaseDetector {
  new (o: { formats: string[] }): DetectorNativo;
  getSupportedFormats(): Promise<string[]>;
}

const NATIVOS = ["ean_13", "ean_8", "upc_a", "upc_e"];

/**
 * Lector de códigos: `BarcodeDetector` del navegador si entiende los formatos de alimentos y, si no (iPhone),
 * ZXing en WebAssembly, que se descarga solo al abrir el escáner y se sirve desde la propia app.
 */
export async function crearLector(): Promise<Lector> {
  const Clase = (globalThis as { BarcodeDetector?: ClaseDetector }).BarcodeDetector;
  if (Clase) {
    try {
      const soportados = await Clase.getSupportedFormats();
      const formatos = NATIVOS.filter((f) => soportados.includes(f));
      if (formatos.length) {
        const d = new Clase({ formats: formatos });
        return async (video) => primeroValido((await d.detect(video)).map((r) => r.rawValue));
      }
    } catch {
      // Sin soporte real: se usa ZXing.
    }
  }
  return lectorZxing();
}

async function lectorZxing(): Promise<Lector> {
  const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([
    import("zxing-wasm/reader"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  await prepareZXingModule({ overrides: { locateFile: (ruta: string, prefijo: string) => (ruta.endsWith(".wasm") ? wasm : prefijo + ruta) }, fireImmediately: true });
  const lienzo = document.createElement("canvas");
  const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
  return async (video) => {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || !h) return null;
    // Una franja central basta para un código lineal y pesa la mitad.
    const escala = Math.min(1, 1280 / w);
    lienzo.width = Math.round(w * escala);
    lienzo.height = Math.round(h * 0.6 * escala);
    ctx.drawImage(video, 0, h * 0.2, w, h * 0.6, 0, 0, lienzo.width, lienzo.height);
    const r = await readBarcodes(ctx.getImageData(0, 0, lienzo.width, lienzo.height), {
      formats: ["EAN13", "EAN8", "UPCA", "UPCE"], tryHarder: true, maxNumberOfSymbols: 1,
    });
    return primeroValido(r.filter((x) => x.isValid).map((x) => x.text));
  };
}

const primeroValido = (textos: string[]) => textos.find(codigoValido) ?? null;
