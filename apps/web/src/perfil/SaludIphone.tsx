import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { consultaConexionSalud, crearTokenSalud, desconectarSalud } from "../servicios/iphone";
import { useAvisos } from "../ui/Avisos";
import { ConPunto } from "../ui/Cabecera";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";

const APP = "https://apps.apple.com/app/healthysync/id6776575569";

const cuando = (ms: number) => {
  const d = new Date(ms), hoy = new Date();
  const hora = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === hoy.toDateString() ? `hoy a las ${hora}` : `el ${d.toLocaleDateString("es-ES", { day: "numeric", month: "long" })} a las ${hora}`;
};

/** Fila de Perfil: estado de la conexión con HealthySync. */
export function FilaSaludIphone({ onAbrir }: { onAbrir: () => void }) {
  const conexion = useQuery(consultaConexionSalud);
  if (!conexion.data) return null;
  return (
    <section className="grupo">
      <h2 className="h2"><ConPunto texto="Conexiones" /></h2>
      <ul className="ajustes">
        <li><button onClick={onAbrir}><span className="fila-icono"><Icono n="pasos" />Salud del iPhone</span>
          <span className="valor">{conexion.data.conectado ? "Conectado" : "Sin conectar"}</span></button></li>
      </ul>
    </section>
  );
}

function Copiable({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const avisar = useAvisos();
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <span className="copiable">
        <input id={id} className="entrada num" readOnly value={valor} onFocus={(e) => e.target.select()} />
        <button type="button" className="icono-btn" aria-label={`Copiar ${etiqueta.toLowerCase()}`} onClick={async () => {
          await navigator.clipboard.writeText(valor).then(() => avisar({ texto: `${etiqueta} copiado.` }), () => avisar({ texto: "No se ha podido copiar." }));
        }}><Icono n="copiar" /></button>
      </span>
    </div>
  );
}

/** Conectar HealthySync: token propio para pegar en la app, con la dirección de OpenGains. */
export function HojaSaludIphone({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
  const conexion = useQuery(consultaConexionSalud);
  const avisar = useAvisos();
  const [token, setToken] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const c = conexion.data;
  // Al abrir, el último envío al día (HealthySync envía con la app cerrada).
  const { refetch } = conexion;
  useEffect(() => { if (abierta) void refetch(); }, [abierta, refetch]);
  const cerrar = () => { setToken(null); onCerrar(); };
  const accion = (f: () => Promise<void>) => async () => {
    setOcupado(true);
    try { await f(); } catch { avisar({ texto: "No se ha podido. Inténtalo con conexión." }); }
    setOcupado(false);
  };
  const crear = accion(async () => setToken(await crearTokenSalud()));

  return (
    <Hoja abierta={abierta} onCerrar={cerrar} titulo="Salud del iPhone">
      <p className="sec hoja-ayuda">Tus pasos, la distancia andada y las medidas de tu báscula llegan desde Salud con la app HealthySync, y se guardan solo en OpenGains.</p>
      {token ? (
        <div className="form">
          <ol className="pasos">
            <li>En HealthySync, elige «My own backend».</li>
            <li>Pega la dirección y el token, y toca «Save and Test».</li>
            <li>Comparte «Steps», «Walking + Running Distance», «Weight/body mass» y «Body fat percentage».</li>
          </ol>
          <Copiable etiqueta="Dirección" valor={location.origin} />
          <Copiable etiqueta="Token" valor={token} />
          <p className="sec">El token solo se ve ahora. Si lo pierdes, crea otro.</p>
          <button className="btn btn-primario btn-ancho" onClick={cerrar}>Hecho</button>
        </div>
      ) : c?.conectado ? (
        <div className="botones-col">
          <p className="estado-salud"><Icono n="check" className="ok" />{c.ultimoEnvio ? `Último envío ${cuando(c.ultimoEnvio)}.` : "Aún no ha llegado nada."}</p>
          <button className="btn btn-sec btn-ancho" disabled={ocupado} onClick={crear}>Crear otro token</button>
          <button className="btn btn-sec btn-ancho" disabled={ocupado} onClick={accion(async () => { await desconectarSalud(); avisar({ texto: "Desconectado. Lo recibido se conserva." }); })}>Desconectar</button>
        </div>
      ) : (
        <div className="botones-col">
          <a className="btn btn-sec btn-ancho" href={APP} target="_blank" rel="noopener"><Icono n="descargar" />Instalar HealthySync</a>
          <button className="btn btn-primario btn-ancho" disabled={ocupado} onClick={crear}>Conectar</button>
        </div>
      )}
    </Hoja>
  );
}
