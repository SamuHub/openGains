import "@fontsource/league-spartan/600.css";
import "@fontsource/league-spartan/700.css";
import "@fontsource/league-spartan/800.css";
import "@fontsource/hanken-grotesk/400.css";
import "@fontsource/hanken-grotesk/500.css";
import "@fontsource/hanken-grotesk/600.css";
import "@fontsource/hanken-grotesk/700.css";
import "./estilos/tokens.css";
import "./estilos/app.css";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Entrar } from "./cuenta/Entrar";
import { desbloquearAudio } from "./lib/dispositivo";
import { aplicarTema, seguirSistema } from "./lib/tema";

// iOS solo permite sonido después de un gesto del usuario.
window.addEventListener("pointerdown", desbloquearAudio, { once: true, passive: true });

// Safari en iOS puede ignorar los límites de escala del visor.
window.addEventListener("gesturestart", (evento) => evento.preventDefault(), { passive: false });

aplicarTema();
seguirSistema();

createRoot(document.getElementById("root")!).render(location.pathname === "/entrar" ? <Entrar /> : <App />);
