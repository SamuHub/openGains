import { describe, expect, it } from "vitest";
import { codigoValido, limpiarCodigo } from "./codigo";

describe("códigos de barras", () => {
  it("acepta EAN-13, EAN-8 y UPC-A con su dígito de control", () => {
    expect(codigoValido("8480000205582")).toBe(true);
    expect(codigoValido("8412345678905")).toBe(true);
    expect(codigoValido("96385074")).toBe(true);
    expect(codigoValido("036000291452")).toBe(true);
  });

  it("acepta UPC-E comprobando el control sobre su forma expandida", () => {
    expect(codigoValido("04252614")).toBe(true);
  });

  it("rechaza lecturas con un dígito mal, longitudes raras y letras", () => {
    expect(codigoValido("8480000205583")).toBe(false);
    expect(codigoValido("848000020558")).toBe(false);
    expect(codigoValido("12345")).toBe(false);
    expect(codigoValido("84800002055a2")).toBe(false);
  });

  it("limpia lo escrito a mano", () => {
    expect(limpiarCodigo(" 848 0000-205582 ")).toBe("8480000205582");
  });
});
