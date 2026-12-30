// Capacidades del dispositivo con degradación silenciosa: si algo no existe, no rompe nada.

export const esIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const esInstalada = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// ------------------------------------------------------------------ vibración (Android; Safari en iPhone no la implementa)
export const puedeVibrar = () => typeof navigator.vibrate === "function";
export function vibrar(patron: number | number[]) {
  try { if (puedeVibrar()) navigator.vibrate(patron); } catch { /* sin vibración */ }
}

// ------------------------------------------------------------------ sonido (Web Audio, se desbloquea con el primer toque)
let ctx: AudioContext | null = null;
export function desbloquearAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch { /* sin audio */ }
}
function tono(frecuencia: number, inicio: number, dur: number, vol = 0.25) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine";
  o.frequency.value = frecuencia;
  g.gain.setValueAtTime(0, ctx.currentTime + inicio);
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + inicio + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + inicio + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + inicio);
  o.stop(ctx.currentTime + inicio + dur + 0.02);
}
/** Tres pitidos ascendentes: fin del descanso. */
export function sonarFinDescanso() {
  desbloquearAudio();
  tono(660, 0, 0.18); tono(660, 0.25, 0.18); tono(990, 0.5, 0.35);
}
export function sonarAviso() {
  desbloquearAudio();
  tono(880, 0, 0.08, 0.12);
}

// ------------------------------------------------------------------ pantalla siempre encendida
let candado: WakeLockSentinel | null = null;
let quiereCandado = false;
async function pedirCandado() {
  try {
    if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    candado = await navigator.wakeLock.request("screen");
    candado.addEventListener("release", () => { candado = null; });
  } catch { /* denegado o no soportado */ }
}
document.addEventListener("visibilitychange", () => { if (quiereCandado && !candado) void pedirCandado(); });
export function mantenerPantalla(activo: boolean) {
  quiereCandado = activo;
  if (activo) void pedirCandado();
  else { void candado?.release(); candado = null; }
}
export const soportaWakeLock = () => "wakeLock" in navigator;

// ------------------------------------------------------------------ almacenamiento persistente
export async function estadoAlmacenamiento() {
  const s = navigator.storage;
  const persistente = s?.persisted ? await s.persisted() : false;
  const est = s?.estimate ? await s.estimate() : {};
  return { persistente, usado: est.usage ?? null, cuota: est.quota ?? null };
}
export async function pedirPersistencia(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
