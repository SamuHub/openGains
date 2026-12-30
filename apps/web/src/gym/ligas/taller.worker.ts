/// <reference lib="webworker" />
import { hornearCasco } from "./cascos";

/** Hornea cascos fuera de la pantalla: son unas décimas de segundo que, si no, cortarían el entreno. */
declare const self: DedicatedWorkerGlobalScope;

self.addEventListener("message", (e: MessageEvent<number>) => {
  const rango = e.data;
  try {
    const h = hornearCasco(rango);
    self.postMessage({ rango, h }, [h.nor.buffer, h.sup.buffer, h.mat.buffer]);
  } catch {
    self.postMessage({ rango, h: null });
  }
});
