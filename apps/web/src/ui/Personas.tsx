import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { normalizarNombre, perfilesLocales, perfilPorNombre } from "../db/acciones";
import { perfilDePersona, useSync } from "../sync/sync";
import { Hoja } from "./Hoja";
import { Icono } from "./Icono";

/**
 * Elegir a una persona de este móvil o escribir su nombre. Un nombre que ya existe (sin contar mayúsculas
 * ni acentos) selecciona ese perfil; uno nuevo lo crea.
 */
export function HojaPersonas({ abierta, onCerrar, titulo, excluir, onElegir, boton = "Continuar", conDirectorio = false }: {
  abierta: boolean; onCerrar: () => void; titulo: string; excluir: string[]; onElegir: (perfilId: string) => unknown; boton?: string;
  /** Incluir a las personas con cuenta (para elegir pareja). */
  conDirectorio?: boolean;
}) {
  const locales = useLiveQuery(perfilesLocales, []) ?? [];
  const { personas: directorio, perfilCuenta } = useSync();
  // Las personas con cuenta sustituyen a su copia local creada por nombre.
  const remotas = conDirectorio ? directorio.filter((p) => p.perfilId !== perfilCuenta) : [];
  const perfiles = [
    ...remotas.map((p) => ({ id: p.perfilId, nombre: p.nombre, remota: p })),
    ...locales.filter((l) => !remotas.some((r) => r.perfilId === l.id || normalizarNombre(r.nombre) === normalizarNombre(l.nombre)))
      .map((l) => ({ id: l.id, nombre: l.nombre, remota: null })),
  ].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const [nombre, setNombre] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { if (abierta) { setNombre(""); setOcupado(false); } }, [abierta]);
  const otros = perfiles.filter((p) => !excluir.includes(p.id));
  const elegir = async (id: string) => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const remota = perfiles.find((p) => p.id === id)?.remota;
      await onElegir(remota ? await perfilDePersona(remota, normalizarNombre) : id);
    } finally { setOcupado(false); }
  };
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={titulo}>
      {otros.length > 0 && (
        <ul className="menu">
          {otros.map((p) => (
            <li key={p.id}><button onClick={() => elegir(p.id)} disabled={ocupado}>
              <span className="inicial" aria-hidden="true">{p.nombre.slice(0, 1).toLocaleUpperCase("es")}</span>{p.nombre}
            </button></li>
          ))}
        </ul>
      )}
      <form className="form fila-nombre" onSubmit={async (e) => {
        e.preventDefault();
        if (!nombre.trim() || ocupado) return;
        // Un nombre que coincide con alguien con cuenta elige a esa persona.
        const remota = remotas.filter((p) => normalizarNombre(p.nombre) === normalizarNombre(nombre));
        const id = remota.length === 1 ? remota[0]!.perfilId : await perfilPorNombre(nombre);
        if (excluir.includes(id)) return;
        await elegir(id);
      }}>
        <label className="solo-lector" htmlFor="nombre-persona">Nombre</label>
        <input id="nombre-persona" name="nombre-persona" autoComplete="off" autoCapitalize="words" className="entrada crece"
          placeholder={otros.length ? "Otro nombre" : "Nombre"} value={nombre} onChange={(e) => setNombre(e.target.value)} enterKeyHint="go" />
        <button className="btn btn-primario" type="submit" disabled={!nombre.trim() || ocupado}><Icono n="mas" tam={18} />{boton}</button>
      </form>
    </Hoja>
  );
}
