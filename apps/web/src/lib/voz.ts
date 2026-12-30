// Avisos por voz con la síntesis del navegador (funciona sin conexión con las voces del sistema).
let voz: SpeechSynthesisVoice | null = null;

function elegirVoz() {
  const voces = window.speechSynthesis?.getVoices() ?? [];
  voz = voces.find((v) => v.lang === "es-ES") ?? voces.find((v) => v.lang.startsWith("es")) ?? null;
}
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  elegirVoz();
  window.speechSynthesis.addEventListener?.("voiceschanged", elegirVoz);
}

export const puedeHablar = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function hablar(texto: string) {
  if (!puedeHablar()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "es-ES";
    if (voz) u.voice = voz;
    u.rate = 1.02;
    window.speechSynthesis.speak(u);
  } catch { /* sin voz */ }
}
