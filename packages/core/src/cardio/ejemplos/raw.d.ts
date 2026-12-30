// Los ejemplos se importan como texto en los tests (Vite y Vitest entienden ?raw).
declare module "*?raw" {
  const texto: string;
  export default texto;
}
