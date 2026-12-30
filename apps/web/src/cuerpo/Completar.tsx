import {
  CAMPOS_CUERPO, CLAVES_COMPLETAR, type ClaveCuerpo, fechaLocal, leerMedidaCuerpo, numero,
} from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { encolarPesadaCuenta, esperable } from "../comida/cola";
import { useYo } from "../comida/datos";
import { consultaNutricion, refrescarNutricion } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import type { components } from "../servicios/nutricion.gen";
import { AccionFlotante } from "../ui/AccionFlotante";
import { useAvisos } from "../ui/Avisos";
import { ConPunto } from "../ui/Cabecera";
import { Icono } from "../ui/Icono";
import { Teclado, type CampoTeclado } from "../ui/Teclado";
import { useVolver } from "../ui/volver";

type Medida = components["schemas"]["WeightResponse"];
type Textos = Partial<Record<ClaveCuerpo, string>>;

const TECLADO: Record<ClaveCuerpo, CampoTeclado> = {
  weight_kg: "pesada", body_fat_pct: "porcentaje", body_water_pct: "porcentaje", muscle_pct: "porcentaje",
  bone_kg: "pesada", bmr_kcal: "kcal", amr_kcal: "kcal",
};

const conComa = (n: number, decimales: number) => numero(n, decimales).replace(/\./g, "");
const valorDe = (m: Medida, clave: ClaveCuerpo) => {
  const v = m[clave];
  return v === null || v === undefined || v === "" ? null : Number(v);
};
/** Lo que se escribe: en una medida de Salud, lo que Salud no trae; en las demás, también el peso y la grasa. */
const camposDe = (m: Medida | undefined) =>
  m?.source === "health" ? CAMPOS_CUERPO.filter((c) => (CLAVES_COMPLETAR as readonly ClaveCuerpo[]).includes(c.clave)) : CAMPOS_CUERPO;
/** Lo guardado de un día, escrito como en los campos (con coma y sin ceros de más, como `numero`). */
function textosDe(m: Medida | undefined): Textos {
  const t: Textos = {};
  if (!m) return t;
  for (const c of camposDe(m)) {
    const v = valorDe(m, c.clave);
    if (v !== null) t[c.clave] = conComa(v, c.decimales);
  }
  return t;
}
const nombreDia = (dia: string) => {
  const t = new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toLocaleUpperCase("es-ES") + t.slice(1);
};

/**
 * La medida de un día, hoy si no se dice otro. Si la pesada ha llegado de Salud, su peso y su grasa salen
 * arriba sin poder tocarlos y se añade lo que Salud no puede traer de la báscula; si no, se escribe todo.
 */
export function Completar() {
  const yo = useYo();
  const uid = yo.data?.id;
  const medidas = useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: uid ?? "" } } }), enabled: !!uid });
  const [q, setQ] = useSearchParams();
  const todas = [...(medidas.data ?? [])].sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  const hoy = fechaLocal();
  const pedido = q.get("dia");
  const dia = todas.some((m) => m.measured_on === pedido) ? pedido! : hoy;
  const volver = useVolver("/progreso");
  if (medidas.data && uid) return <Formulario key={dia} uid={uid} dia={dia} hoy={hoy} todas={todas} volver={volver} onDia={(d) => setQ({ dia: d }, { replace: true })} />;
  return (
    <main className="pagina completar">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      {(yo.isError || medidas.isError) && <p className="vacio-texto">Hace falta conexión la primera vez.</p>}
    </main>
  );
}

function Formulario({ uid, dia, hoy, todas, volver, onDia }: {
  uid: string; dia: string; hoy: string; todas: Medida[]; volver: () => void; onDia: (dia: string) => void;
}) {
  const medida = todas.find((m) => m.measured_on === dia);
  const deSalud = medida?.source === "health";
  const dias = [...new Set([hoy, ...todas.map((m) => m.measured_on).reverse()])];
  const avisar = useAvisos();
  const campos = camposDe(medida);
  const [textos, setTextos] = useState<Textos>(() => textosDe(medida));
  // Con algo más que el peso ya guardado se abre para mirar; si no, el teclado sale en el primer campo vacío.
  const [foco, setFoco] = useState<ClaveCuerpo | null>(() => (campos.some((c) => c.clave !== "weight_kg" && textos[c.clave]) ? null
    : campos.find((c) => !textos[c.clave])?.clave ?? null));
  const [errores, setErrores] = useState<Partial<Record<ClaveCuerpo, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Si mientras tanto llega la pesada de Salud, los campos del peso y la grasa desaparecen.
  const conFoco = campos.some((c) => c.clave === foco);
  useEffect(() => { if (foco && !conFoco) setFoco(null); }, [foco, conFoco]);

  // La anterior con cada cifra, para el «Anterior» del teclado y como punto de partida de los botones de sumar y restar.
  const anteriorDe = (clave: ClaveCuerpo) => {
    const m = todas.filter((x) => x.measured_on < dia && valorDe(x, clave) !== null).at(-1);
    return m ? valorDe(m, clave) : null;
  };
  const campo = campos.find((c) => c.clave === foco);
  const texto = foco ? textos[foco] ?? "" : "";
  const poner = (clave: ClaveCuerpo, t: string) => {
    setTextos((x) => ({ ...x, [clave]: t }));
    setErrores((x) => ({ ...x, [clave]: undefined }));
    setError(null);
  };
  const tecla = (t: string) => {
    if (!foco) return;
    const nuevo = t === "borrar" ? texto.slice(0, -1) : t === "," ? (texto.includes(",") ? texto : `${texto || "0"},`) : texto === "0" ? t : texto + t;
    const [entera = "", decimales = ""] = nuevo.split(",");
    if (entera.length > 5 || decimales.length > (campo?.decimales ?? 0)) return;
    poner(foco, nuevo);
  };
  const ajuste = (d: number) => {
    if (!foco || !campo) return;
    const base = Number((texto || "").replace(",", ".")) || anteriorDe(foco) || 0;
    poner(foco, conComa(Math.max(0, base + d), campo.decimales));
  };
  const indice = campos.findIndex((c) => c.clave === foco);
  const grasa = medida ? valorDe(medida, "body_fat_pct") : null;
  const anterior = campo ? anteriorDe(campo.clave) : null;

  const guardar = async () => {
    if (ocupado) return;
    const escritos = Object.fromEntries(campos.map((c) => [c.clave, textos[c.clave] ?? ""]));
    const leida = leerMedidaCuerpo(deSalud ? { ...escritos, weight_kg: String(medida.weight_kg) } : escritos);
    if (leida.errores) { setErrores(leida.errores); setFoco(null); return; }
    const cuerpo = {
      user_id: uid, measured_on: dia, weight_kg: leida.medida.weight_kg, ...Object.fromEntries(campos.map((c) => [c.clave, leida.medida[c.clave]])),
    };
    setOcupado(true);
    setError(null);
    try {
      await pedir(nutricion.PUT("/weight", { body: cuerpo }));
      await refrescarNutricion({ clave: ["nutricion", "weight"] });
      avisar({ texto: "Medida guardada." });
      volver();
    } catch (x) {
      if (esperable(x)) {
        encolarPesadaCuenta(uid, cuerpo);
        avisar({ texto: "Sin conexión: se guardará al volver." });
        volver();
      } else {
        setError(x instanceof ErrorNutricion ? x.message : "No se ha podido guardar la medida.");
        setOcupado(false);
      }
    }
  };

  return (
    <main className={`pagina completar${foco ? " con-teclado" : ""}`}>
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle"><ConPunto texto={medida ? "Completar medida" : "Añadir medida"} /></h1>

      <section className="tarjeta completar-medida" aria-label="Medida">
        <label className="campo"><span className="solo-lector">Día</span>
          <select className="entrada" name="dia" value={dia} onChange={(e) => onDia(e.target.value)}>
            {dias.map((d) => <option key={d} value={d}>{nombreDia(d)}</option>)}
          </select></label>
        {deSalud && (
          <dl className="cuerpo-cifras">
            <div className="cuerpo-cifra"><dt className="sec">Peso</dt><dd><b className="num">{numero(Number(medida.weight_kg), 1)}<small> kg</small></b></dd></div>
            {grasa !== null && <div className="cuerpo-cifra"><dt className="sec">Grasa</dt><dd><b className="num">{numero(grasa, 1)}<small> %</small></b></dd></div>}
          </dl>
        )}
      </section>

      <div className="completar-campos">
        {campos.map((c) => {
          const valor = textos[c.clave];
          const fallo = errores[c.clave];
          return (
            <div key={c.clave} className="completar-campo">
              <button type="button" className={foco === c.clave ? "activo" : undefined} onClick={() => setFoco(c.clave)}
                aria-label={`${c.nombre}: ${valor ? `${valor} ${c.unidad}` : "vacío"}`} aria-invalid={!!fallo || undefined}>
                <span className="completar-nombre">{c.nombre}</span>
                <span className={`completar-valor num${valor ? "" : " completar-vacio"}`}>{valor || "–"}<small>{c.unidad}</small></span>
              </button>
              {fallo && <p className="completar-error" role="alert">{fallo}</p>}
            </div>
          );
        })}
      </div>
      {error && <p className="plan-error" role="alert">{error}</p>}

      <AccionFlotante visible={!foco} onClick={() => void guardar()} disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</AccionFlotante>

      <AnimatePresence>
        {campo && (
          <Teclado key="teclado" titulo={`${campo.nombre}: ${texto || "–"} ${campo.unidad}`} campo={TECLADO[campo.clave]}
            anterior={anterior !== null ? `${conComa(anterior, campo.decimales)} ${campo.unidad}` : null}
            siguiente={indice < campos.length - 1 ? `Siguiente: ${campos[indice + 1]!.nombre.toLowerCase()}` : "Listo"}
            onTecla={tecla} onAjuste={ajuste} onSiguiente={() => setFoco(campos[indice + 1]?.clave ?? null)} onCerrar={() => setFoco(null)} />
        )}
      </AnimatePresence>
    </main>
  );
}
