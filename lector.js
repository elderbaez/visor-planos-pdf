// Worker que lee el texto de una imagen (OCR con Tesseract). Recibe trozos de
// hoja ya pintados y devuelve los renglones, con la caja de cada palabra.
import { createOCREngine, layoutFlags } from "./ocr/tesseract-wasm-0.11.0.js";
import { limpiar, renglones } from "./limpiar.js?v=41";

let motor = null;

/** La imagen girada `k` cuartos de vuelta a la derecha. */
function girar(px, w, h, k) {
  if (!k) return [px, w, h];
  const a = k === 2 ? w : h, b = k === 2 ? h : w, r = new Uint32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) r[k === 1 ? x * a + h - 1 - y : k === 2 ? (h - 1 - y) * a + w - 1 - x : (w - 1 - x) * a + y] = px[i];
  return [r, a, b];
}
/** De un punto de la imagen girada, al de la imagen como vino. */
const deVuelta = (x, y, w, h, k) => (k === 1 ? [y, h - x] : k === 2 ? [w - x, h - y] : k === 3 ? [w - y, x] : [x, y]);

const letrasDe = (t) => t.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
/** Las palabras de una imagen que parecen de verdad. Las rayas del dibujo dan palabras sin
 *  sentido: se piden más seguras cuanto más cortas. */
function palabras(px, w, h, minimo) {
  motor.loadImage({ data: new Uint8ClampedArray(px.buffer), width: w, height: h });
  const T = motor.getTextBoxes("word");
  motor.clearImage();
  return T.map((o) => { const n = letrasDe(o.text); return { ...o, vale: n > 0 && o.confidence > Math.max(minimo, n === 1 ? 0.65 : n === 2 ? 0.45 : 0.3) }; });
}

function leer({ px, w, h, giro, ppp }) {
  const u = new Uint32Array(px);
  limpiar(u, w, h, 0.6 * ppp);
  const [datos, a, b] = girar(u, w, h, giro), T = palabras(datos, a, b, 0), L = [];
  // Segunda pasada, con lo que no se ha leído puesto en limpio.
  for (const { rect: q } of T.filter((o) => o.vale)) for (let y = Math.max(0, q.top - 2); y < Math.min(b, q.bottom + 2); y++) datos.fill(0xffffffff, y * a + Math.max(0, q.left - 2), y * a + Math.min(a, q.right + 2));
  const R = renglones(datos, a, b, ppp);
  if (R) for (const o of palabras(R.px, R.w, R.h, 0.6)) {
    const y = (o.rect.top + o.rect.bottom) / 2, f = R.F.find((f) => y <= f.y1 + 6) ?? R.F.at(-1);
    T.push({ ...o, rect: { left: o.rect.left + f.dx, right: o.rect.right + f.dx, top: o.rect.top + f.dy, bottom: o.rect.bottom + f.dy } });
  }
  let r = [], buenas = 0;
  const cierra = () => {
    // Las palabras de un renglón, todas con la misma altura (si no está torcido).
    const y0 = Math.min(...r.map((o) => o.rect.top)), y1 = Math.max(...r.map((o) => o.rect.bottom)), alta = Math.max(...r.map((o) => o.rect.bottom - o.rect.top)), recto = y1 - y0 <= 1.5 * alta;
    if (r.length) L.push(r.map((o) => {
      const { left: i, right: d } = o.rect, s = recto ? y0 : o.rect.top, f = recto ? y1 : o.rect.bottom;
      return { t: o.text.trim(), q: [[i, f], [d, f], [d, s], [i, s]].map(([x, y]) => deVuelta(x, y, w, h, giro)) };
    }));
    r = [];
  };
  for (const o of T) {
    if (o.flags & layoutFlags.StartOfLine) cierra();
    if (o.vale) {
      r.push(o);
      if (o.confidence > 0.75 && letrasDe(o.text) > 2) buenas++;
    }
    if (o.flags & layoutFlags.EndOfLine) cierra();
  }
  cierra();
  return { L, buenas };
}

self.onmessage = async ({ data }) => {
  try {
    if (data.wasm) {
      motor = await createOCREngine({ wasmBinary: data.wasm });
      motor.loadModel(new Uint8Array(data.modelo));
      return self.postMessage({ listo: true });
    }
    self.postMessage(leer(data));
  } catch (e) { self.postMessage({ error: String(e?.message ?? e) }); }
};
