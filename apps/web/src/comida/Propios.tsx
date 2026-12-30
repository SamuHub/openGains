import { type AlimentoBuscado, detalleAlimento, type FormularioPropio, limpiarCodigo, numero, valoresPropio } from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { consultaNutricion, refrescarNutricion } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import type { components } from "../servicios/nutricion.gen";
import { useAvisos } from "../ui/Avisos";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { useVolver } from "../ui/volver";
import { useAnadir } from "./anadir";
import { useYo } from "./datos";
import { Miniatura } from "./DetalleAlimento";

type Candidato = components["schemas"]["FoodCandidate"];
const usePropios = (uid: string | undefined) =>
  useQuery({ ...consultaNutricion("/foods/custom", { params: { query: { user_id: uid ?? "" } } }), enabled: !!uid });

/** Alimentos propios (PRODUCT_SPEC §20): los que se crean a mano, con sus valores por 100 g. */
export function Propios() {
  const volver = useVolver("/comida?ver=plan");
  const yo = useYo();
  const lista = usePropios(yo.data?.id);
  const fallo = yo.error ?? lista.error;
  return (
    <main className="pagina propios con-barra">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle">Alimentos propios</h1>
      {yo.isPending || lista.isPending ? <div aria-busy="true"><span className="solo-lector">Cargando…</span></div>
        : fallo ? <p className="vacio-linea" role="alert"><Icono n="aviso" />{fallo instanceof ErrorNutricion ? fallo.message : "No se han podido cargar."}</p>
        : !lista.data?.length ? <p className="vacio-linea"><Icono n="comida" />Aún no has creado ningún alimento.</p>
        : (
          <ul className="resultados lista-tarjeta" aria-label="Alimentos propios">
            {lista.data.map((c) => (
              <li key={c.id}>
                <Link to={`/comida/propios/${c.id}`} className="resultado">
                  <Miniatura imagen={c.image_url} nombre={c.display_name} />
                  <span className="resultado-texto">
                    <b>{c.display_name}</b>
                    <span className="sec">{[detalleAlimento(c), `${numero(Number(c.calories_per_100g), 0)} kcal/100 g`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <Icono n="der" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      <div className="barra-fija">
        <Link to="/comida/propios/nuevo" className="btn btn-primario btn-ancho">Nuevo alimento</Link>
      </div>
    </main>
  );
}

const vacio = (codigo = ""): FormularioPropio => ({
  nombre: "", marca: "", codigo, base: "100", racion: "", kcal: "", proteina: "", hidratos: "", grasa: "", fibra: "", azucares: "",
});
const texto = (v: string | null | undefined) => (v == null ? "" : numero(Number(v), 2).replace(/,?0+$/, "").replace(/,$/, ""));
const formularioDe = (c: Candidato): FormularioPropio => ({
  nombre: c.display_name, marca: c.brand ?? "", codigo: c.barcode ?? "", base: "100", racion: "",
  kcal: texto(c.calories_per_100g), proteina: texto(c.protein_per_100g), hidratos: texto(c.carbohydrates_per_100g), grasa: texto(c.fat_per_100g),
  fibra: texto(c.fiber_per_100g), azucares: texto(c.sugars_per_100g),
});

/**
 * Nuevo alimento propio (`/comida/propios/nuevo?codigo=…&para=…&dia=…`) o edición (`/comida/propios/:id`). Si llega
 * con `para` (desde un código que no está en el catálogo), el alimento creado se añade a ese borrador.
 */
export function EditarPropio() {
  const { id } = useParams();
  const yo = useYo();
  const lista = usePropios(id ? yo.data?.id : undefined);
  const volver = useVolver("/comida/propios");
  if (yo.isPending || (id && lista.isPending)) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  const actual = id ? lista.data?.find((c) => c.id === id) : undefined;
  const fallo = yo.error ?? lista.error;
  if (!yo.data || fallo || (id && !actual)) {
    return (
      <main className="pagina propio">
        <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
        <p className="vacio-linea" role="alert"><Icono n="aviso" />{fallo instanceof ErrorNutricion ? fallo.message : "Este alimento ya no existe."}</p>
      </main>
    );
  }
  return <Formulario key={id ?? "nuevo"} uid={yo.data.id} actual={actual ?? null} />;
}

function Formulario({ uid, actual }: { uid: string; actual: Candidato | null }) {
  const [q] = useSearchParams();
  const avisar = useAvisos();
  const volver = useVolver("/comida/propios");
  const para = q.get("para");
  const { anadir, listo } = useAnadir(uid, para ?? "nueva", q.get("dia"));
  const [f, setF] = useState<FormularioPropio>(() => (actual ? formularioDe(actual) : vacio(limpiarCodigo(q.get("codigo") ?? ""))));
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cambiar = (k: keyof FormularioPropio) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setError(null); };

  const guardar = async () => {
    const v = valoresPropio(f);
    if (!v.ok) { setError(v.error); return; }
    setOcupado(true);
    setError(null);
    try {
      const cuerpo = { user_id: uid, ...v.valores };
      const creado = actual
        ? await pedir(nutricion.PUT("/foods/custom/{food_id}", { params: { path: { food_id: actual.id } }, body: cuerpo }))
        : await pedir(nutricion.POST("/foods/custom", { body: cuerpo }));
      await refrescarNutricion();
      if (para && !actual) { anadir([creado as AlimentoBuscado]); return; }
      avisar({ texto: actual ? "Alimento guardado." : "Alimento creado." });
      volver();
    } catch (x) {
      setError(x instanceof ErrorNutricion ? x.message : "No se ha podido guardar el alimento.");
      setOcupado(false);
    }
  };

  const racion = f.base === "racion";
  const num = (k: keyof FormularioPropio, etiqueta: string, unidad: string, opcional = false) => (
    <label className="campo">
      <span>{etiqueta}{opcional && <small className="sec"> (opcional)</small>}</span>
      <span className="entrada-unidad">
        <input className="entrada num" inputMode="decimal" autoComplete="off" value={f[k]} onChange={cambiar(k)} />
        <span className="sec" aria-hidden="true">{unidad}</span>
      </span>
    </label>
  );

  return (
    <main className="pagina propio con-barra">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} disabled={ocupado} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle">{actual ? "Editar alimento" : "Nuevo alimento"}</h1>
      <form id="form-propio" className="form-propio" noValidate onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
        <label className="campo"><span>Nombre</span><input className="entrada" value={f.nombre} onChange={cambiar("nombre")} maxLength={256} autoComplete="off" /></label>
        <label className="campo"><span>Marca<small className="sec"> (opcional)</small></span><input className="entrada" value={f.marca} onChange={cambiar("marca")} maxLength={256} autoComplete="off" /></label>
        <label className="campo">
          <span>Código de barras<small className="sec"> (opcional)</small></span>
          <input className="entrada num" inputMode="numeric" value={f.codigo} autoComplete="off" onChange={(e) => { setF({ ...f, codigo: limpiarCodigo(e.target.value) }); setError(null); }} />
        </label>

        <h2 id="valores" className="h2">Valores</h2>
        <Segmentado opciones={[["100", "Por 100 g"], ["racion", "Por ración"]] as const} valor={f.base} onElegir={(base) => setF({ ...f, base })} etiquetadoPor="valores" />
        {racion && num("racion", "Peso de la ración", "g")}
        <div className="propio-valores">
          {num("kcal", "Calorías", "kcal")}
          {num("proteina", "Proteína", "g")}
          {num("hidratos", "Carbohidratos", "g")}
          {num("grasa", "Grasa", "g")}
          {num("fibra", "Fibra", "g", true)}
          {num("azucares", "Azúcares", "g", true)}
        </div>
      </form>
      <div className="barra-fija">
        {error && <p className="plan-error" role="alert">{error}</p>}
        <button className="btn btn-primario btn-ancho" type="submit" form="form-propio" disabled={ocupado || (!!para && !listo)}>
          {ocupado ? "Guardando…" : para && !actual ? "Crear y añadir" : "Guardar alimento"}
        </button>
      </div>
    </main>
  );
}
