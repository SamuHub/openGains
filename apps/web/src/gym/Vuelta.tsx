import { ConPunto } from "../ui/Cabecera";

/** «Has vuelto»: el resumen celebra el entreno que llega tras una semana o más sin entrenar. */
export function TarjetaVuelta({ dias }: { dias: number }) {
  return (
    <section className="tarjeta vuelta" aria-labelledby="titulo-vuelta">
      <h2 id="titulo-vuelta" className="vuelta-titulo"><ConPunto texto="Has vuelto" /></h2>
      <p>Tu último entreno fue hace {dias} días.</p>
    </section>
  );
}
