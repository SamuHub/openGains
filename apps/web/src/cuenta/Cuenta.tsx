import { useState } from "react";
import { hayComidaPendiente } from "../comida/cola";
import { api, estaConectado, sincronizar, useSync } from "../sync/sync";
import { useAvisos } from "../ui/Avisos";
import { ConPunto } from "../ui/Cabecera";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { borrarDelMovil } from "./borrar";

/** Perfil › Cuenta: invitar a otra persona y cerrar la sesión. Solo con cuentas propias y con el servidor delante. */
export function Cuenta() {
  const { conexion, propia, email } = useSync();
  const avisar = useAvisos();
  const [enlace, setEnlace] = useState<string | null>(null);
  const [saliendo, setSaliendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  if (!propia || conexion !== "conectado") return null;

  const invitar = async () => {
    try { setEnlace((await api<{ enlace: string }>("/invitaciones", {})).enlace); }
    catch { avisar({ texto: "No se ha podido crear el enlace. Inténtalo en un rato." }); }
  };
  const mandar = async () => {
    // Al cancelar el menú de compartir también se rechaza: entonces no hay nada que decir.
    if (navigator.share) { await navigator.share({ url: enlace! }).catch(() => {}); return; }
    await navigator.clipboard.writeText(enlace!).then(() => avisar({ texto: "Enlace copiado." }), () => avisar({ texto: "No se ha podido copiar. Mantén pulsado el enlace." }));
  };
  const salir = async () => {
    setOcupado(true);
    try {
      await sincronizar();
      if (!estaConectado() || hayComidaPendiente()) throw new Error("sin subir");
      await api("/acceso/salir", {});
      await borrarDelMovil();
      location.replace("/entrar");
    } catch {
      setOcupado(false);
      avisar({ texto: "Hay cambios sin subir, y al salir se perderían. Vuelve a probar con conexión." });
    }
  };

  return (
    <section className="grupo">
      <h2 className="h2"><ConPunto texto="Cuenta" /></h2>
      <ul className="ajustes">
        <li><button onClick={() => void invitar()}><span>Invitar a alguien</span><Icono n="der" className="tenue" /></button></li>
        <li><button onClick={() => setSaliendo(true)}><span>Cerrar sesión</span><span className="valor">{email}</span></button></li>
      </ul>
      <Hoja abierta={enlace !== null} onCerrar={() => setEnlace(null)} titulo="Invitar">
        <p className="sec hoja-ayuda">Con este enlace se crea una cuenta. Vale una vez y dos días.</p>
        <p className="enlace-invitacion">{enlace}</p>
        <button className="btn btn-primario btn-ancho" onClick={() => void mandar()}>{"share" in navigator ? "Compartir" : "Copiar"}</button>
      </Hoja>
      <Hoja abierta={saliendo} onCerrar={() => setSaliendo(false)} titulo="Cerrar sesión">
        <p className="sec hoja-ayuda">Tus datos siguen en tu cuenta y se borran de este móvil. Las fotos y los vídeos de tus ejercicios propios solo están aquí: se pierden.</p>
        <button className="btn btn-primario btn-ancho" disabled={ocupado} onClick={() => void salir()}>Cerrar sesión</button>
      </Hoja>
    </section>
  );
}
