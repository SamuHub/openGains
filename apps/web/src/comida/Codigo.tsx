import { type AlimentoBuscado, codigoValido, detalleAlimento, limpiarCodigo, numero } from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { consultaNutricion } from "../servicios/consultas";
import { ErrorNutricion } from "../servicios/nutricion";
import type { components } from "../servicios/nutricion.gen";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { useAnadir } from "./anadir";
import { fichaDe } from "./Buscar";
import { useYo } from "./datos";
import { DetalleAlimento, Miniatura } from "./DetalleAlimento";
import { crearLector, type Lector } from "./lector";

type Candidato = components["schemas"]["FoodCandidate"];
type Camara = "pidiendo" | "activa" | "sin-camara";

/**
 * Código de barras (PRODUCT_SPEC §8): `/comida/codigo?para=<borrador>&dia=…`. La cámara busca un código válido;
 * también se puede escribir. Un producto encontrado se añade al borrador sin cantidad; si hay varios distintos con el
 * mismo código se elige uno a la vista; si no existe, se busca a mano.
 */
export function Codigo() {
  const [q] = useSearchParams();
  const volver = useVolver("/comida");
  const yo = useYo();
  const uid = yo.data?.id;
  const para = q.get("para") ?? "nueva";
  const { anadir, listo } = useAnadir(uid, para, q.get("dia"));
  const [codigo, setCodigo] = useState<string | null>(null);
  const [escrito, setEscrito] = useState("");
  const [ficha, setFicha] = useState<Candidato | null>(null);
  const resultado = useQuery({
    ...consultaNutricion("/foods/barcodes/{barcode}", { params: { path: { barcode: codigo ?? "" }, query: { user_id: uid } } }),
    enabled: !!uid && !!codigo,
  });

  const buscarEscrito = (e: React.FormEvent) => {
    e.preventDefault();
    const c = limpiarCodigo(escrito);
    if (codigoValido(c)) setCodigo(c);
  };
  const otro = () => { setCodigo(null); setEscrito(""); };
  const llevar = (c: Candidato) => anadir([c as AlimentoBuscado]);
  const buscarAMano = `/comida/buscar?para=${encodeURIComponent(para)}${q.get("dia") ? `&dia=${q.get("dia")}` : ""}`;
  const escritoValido = codigoValido(limpiarCodigo(escrito));

  return (
    <main className="pagina codigo">
      <header className="cab-barra">
        <button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
      </header>
      <h1 className="titulo-detalle">Código de barras</h1>

      {!codigo && <Visor onCodigo={setCodigo} />}

      {!codigo && (
        <form className="codigo-escrito" onSubmit={buscarEscrito}>
          <label className="buscar-campo">
            <Icono n="codigo" />
            <span className="solo-lector">Código escrito</span>
            <input inputMode="numeric" autoComplete="off" enterKeyHint="search" placeholder="Escribe el código" className="num"
              value={escrito} onChange={(e) => setEscrito(limpiarCodigo(e.target.value))} />
          </label>
          <button className="btn btn-sec" type="submit" disabled={!escritoValido}>Buscar</button>
        </form>
      )}

      {codigo && (
        <section className="codigo-resultado" aria-live="polite" aria-labelledby="codigo-leido">
          <p id="codigo-leido" className="sec num">{codigo}</p>
          {resultado.isPending ? <div aria-busy="true"><span className="solo-lector">Buscando…</span></div>
            : resultado.error ? (
              <p className="vacio-linea vacio-error" role="alert">
                <Icono n="aviso" />
                <span>{resultado.error instanceof ErrorNutricion ? resultado.error.message : "No se ha podido buscar el código."}</span>
                <button className="btn-texto" onClick={() => void resultado.refetch()}>Reintentar</button>
              </p>
            ) : resultado.data.status === "resolved" && resultado.data.food ? (
              <>
                <Producto c={resultado.data.food} onFicha={setFicha} />
                <div className="hoja-acciones">
                  <button className="btn btn-primario btn-ancho" onClick={() => llevar(resultado.data.food!)} disabled={!listo}>Añadir a la comida</button>
                  <button className="btn btn-sec btn-ancho" onClick={otro}>Escanear otro</button>
                </div>
              </>
            ) : resultado.data.status === "ambiguous" ? (
              <>
                <h2 className="h2">Varios productos con este código</h2>
                <ul className="resultados lista-tarjeta">
                  {(resultado.data.candidates ?? []).map((c) => (
                    <li key={c.id}>
                      <Producto c={c} onFicha={setFicha} />
                      <button type="button" className="elegir" aria-label={`Elegir ${c.display_name}`} onClick={() => llevar(c)} disabled={!listo}>
                        <Icono n="mas" />
                      </button>
                    </li>
                  ))}
                </ul>
                <button className="btn btn-sec btn-ancho codigo-otro" onClick={otro}>Escanear otro</button>
              </>
            ) : (
              <>
                <p className="vacio-linea"><Icono n="codigo" />Este código no está en el catálogo.</p>
                <div className="hoja-acciones">
                  <Link className="btn btn-primario btn-ancho" to={buscarAMano} replace>Buscar a mano</Link>
                  <Link className="btn btn-sec btn-ancho" to={buscarAMano.replace("/comida/buscar?", `/comida/propios/nuevo?codigo=${codigo}&`)} replace>Crear alimento propio</Link>
                  <button className="btn btn-sec btn-ancho" onClick={otro}>Escanear otro</button>
                </div>
              </>
            )}
        </section>
      )}

      <DetalleAlimento ficha={ficha ? fichaDe(ficha) : null} onCerrar={() => setFicha(null)} />
    </main>
  );
}

function Producto({ c, onFicha }: { c: Candidato; onFicha: (c: Candidato) => void }) {
  const det = detalleAlimento(c);
  return (
    <button type="button" className="resultado" onClick={() => onFicha(c)}>
      <Miniatura imagen={c.image_url} nombre={c.display_name} />
      <span className="resultado-texto">
        <b>{c.display_name}</b>
        <span className="sec">{[det, `${numero(Number(c.calories_per_100g), 0)} kcal/100 g`].filter(Boolean).join(" · ")}</span>
      </span>
    </button>
  );
}

/** Vídeo de la cámara trasera que busca un código cada 300 ms. Se apaga al encontrarlo o al salir. */
function Visor({ onCodigo }: { onCodigo: (c: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [camara, setCamara] = useState<Camara>("pidiendo");

  useEffect(() => {
    let vivo = true, flujo: MediaStream | null = null, temporizador = 0, leyendo = false;
    let lector: Lector | null = null;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin cámara");
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
        if (!vivo) return;
        const v = video.current!;
        v.srcObject = flujo;
        await v.play();
        setCamara("activa");
        lector = await crearLector();
        temporizador = window.setInterval(async () => {
          if (!vivo || leyendo || !lector || document.hidden) return;
          leyendo = true;
          try {
            const c = await lector(v);
            if (c && vivo) { vivo = false; navigator.vibrate?.(40); onCodigo(c); }
          } catch {
            // Un fotograma que no se puede leer no detiene el escáner.
          } finally {
            leyendo = false;
          }
        }, 300);
      } catch {
        if (vivo) setCamara("sin-camara");
      }
    })();
    return () => {
      vivo = false;
      clearInterval(temporizador);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [onCodigo]);

  return (
    <div className={`visor ${camara}`}>
      <video ref={video} muted playsInline aria-label="Cámara" />
      {camara === "activa" && <span className="visor-marco" aria-hidden="true" />}
      {camara === "sin-camara" && <p className="visor-aviso"><Icono n="camara" />Sin acceso a la cámara. Escribe el código.</p>}
    </div>
  );
}
