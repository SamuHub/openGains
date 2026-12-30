// Dibuja un EAN-13 en PNG con ZXing (para la cámara falsa de codigo.py): node codigo_imagen.mjs <código> <salida.png>
import { readFileSync, writeFileSync } from "node:fs";
import { prepareZXingModule, writeBarcode } from "../../node_modules/zxing-wasm/dist/es/writer/index.js";
const wasm = new URL("../../node_modules/zxing-wasm/dist/writer/zxing_writer.wasm", import.meta.url);
await prepareZXingModule({ overrides: { wasmBinary: readFileSync(wasm) }, fireImmediately: true });
const r = await writeBarcode(process.argv[2], { format: "EAN13", scale: 6, addQuietZones: true, addHRT: true });
if (r.error) throw new Error(r.error);
writeFileSync(process.argv[3], Buffer.from(await r.image.arrayBuffer()));
console.log("ok", r.image.size);
