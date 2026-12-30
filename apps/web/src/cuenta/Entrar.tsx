import { type FormEvent, useEffect, useState } from "react";
import { db } from "../db/db";
import { olvidarConsultas } from "../servicios/persistencia";
import { Marca } from "../ui/Logo";
import { borrarDelMovil } from "./borrar";

const TEXTOS: Record<string, string> = {
  credenciales: "El email o la contraseña no coinciden.",
  intentos: "Demasiados intentos. Prueba dentro de un cuarto de hora.",
  invitacion: "Este enlace ya se ha usado o ha caducado. Pide otro.",
  email: "Ese email no parece válido.",
  clave: "La contraseña necesita al menos 8 caracteres.",
  repetido: "Ya hay una cuenta con ese email.",
};

async function pedir<T>(ruta: string, cuerpo: unknown): Promise<T> {
  const r = await fetch(`/api/acceso/${ruta}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) })
    .catch(() => { throw new Error("No hay conexión con el servidor."); });
  const d = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) throw new Error(TEXTOS[d.error ?? ""] ?? "No se ha podido. Inténtalo en un rato.");
  return d as T;
}

/** Solo a una pantalla de la app: nada de otras webs. */
export const destinoSeguro = (volver: string | null) => (volver && /^\/(?![/\\])/.test(volver) && !/^\/(api|entrar)\b/.test(volver) ? volver : "/");

/** Entrar, crear la cuenta de una invitación (#token) o poner contraseña nueva. Va fuera de <App>, que ya necesita una cuenta. */
export function Entrar() {
  const [token] = useState(() => location.hash.slice(1));
  // undefined: aún no se sabe; null: cuenta nueva; texto: contraseña nueva para ese email.
  const [invitado, setInvitado] = useState<string | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** De quién son los datos que hay en este móvil. */
  const [anterior, setAnterior] = useState<string | null>(null);
  const [avisado, setAvisado] = useState(false);

  useEffect(() => {
    void db.meta.get("cuenta").then((m) => {
      if (typeof m?.valor !== "string") return;
      setAnterior(m.valor);
      if (!token) setEmail(m.valor);
    });
    if (token) pedir<{ email: string | null }>("invitacion", { token }).then((i) => { setInvitado(i.email); if (i.email) setEmail(i.email); }, (e: Error) => setError(e.message));
  }, [token]);

  const conInvitacion = !!token && invitado !== undefined;
  const otra = anterior !== null && email.trim().toLowerCase() !== anterior;
  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    // Los datos de una cuenta no se mezclan nunca con los de otra: antes de cambiar, se avisa y se borran de aquí.
    if (otra && !avisado) { setAvisado(true); return; }
    setOcupado(true); setError(null);
    try {
      await pedir(conInvitacion ? "cuenta" : "entrar", { token, email, clave });
      if (otra) await borrarDelMovil();
      olvidarConsultas(); // por si quedó algo de una sesión anterior
      location.replace(destinoSeguro(new URLSearchParams(location.search).get("volver")));
    } catch (x) {
      setError((x as Error).message); setOcupado(false);
    }
  };

  const enlaceMalo = !!token && invitado === undefined && !!error;
  return (
    <div className="bienvenida-fondo"><main className="bienvenida">
      <Marca tam={32} />
      <form className="form" onSubmit={(e) => void entrar(e)}>
        <h1>{enlaceMalo ? "Enlace no válido" : !token ? "Entrar" : invitado ? "Contraseña nueva" : "Crea tu cuenta"}</h1>
        {!enlaceMalo && (
          <>
            <label className="campo"><span>Email</span>
              <input className="entrada" type="email" name="email" autoComplete="username" autoCapitalize="none" required readOnly={!!invitado}
                value={email} onChange={(e) => { setEmail(e.target.value); setAvisado(false); }} /></label>
            <label className="campo"><span>Contraseña</span>
              <input className="entrada" type="password" name="password" autoComplete={token ? "new-password" : "current-password"} required
                minLength={token ? 8 : undefined} maxLength={200} value={clave} onChange={(e) => setClave(e.target.value)} enterKeyHint="go" /></label>
          </>
        )}
        {avisado && otra && <p role="alert">Este móvil tiene los datos de {anterior}. Al entrar con otra cuenta se borran de aquí, también lo que no se haya subido.</p>}
        {error && <p role="alert">{error}</p>}
        {enlaceMalo
          ? <a className="btn btn-primario btn-ancho" href="/entrar">Entrar con mi cuenta</a>
          : <button className="btn btn-primario btn-ancho" type="submit" disabled={ocupado || (!!token && !conInvitacion)}>
              {avisado && otra ? "Borrarlos y entrar" : !token ? "Entrar" : invitado ? "Guardar y entrar" : "Crear cuenta"}</button>}
      </form>
    </main></div>
  );
}
