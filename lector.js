// Worker que lee el texto de una imagen (OCR con Tesseract). Recibe trozos de
// hoja ya pintados y devuelve los renglones, con la caja de cada palabra.
import { createOCREngine, layoutFlags } from "./ocr/tesseract-wasm-0.11.0.js";
import { limpiar, renglones } from "./limpiar.js?v=44";
import { filas, recorte } from "./girados.js?v=44";
import { esDiametro, diametros, juntar } from "./signos.js?v=44";

let motor = null, wasm = null;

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

/** Pone en blanco una caja. */
function blanco(px, w, h, { x0, x1, y0, y1 }) {
  for (let y = Math.max(0, y0 - 2); y < Math.min(h, y1 + 2); y++) px.fill(0xffffffff, y * w + Math.max(0, x0), y * w + Math.min(w, x1));
}
/** Las palabras `T`, con los signos Ø de `D` (cajas) puestos donde iban. */
function conSignos(T, D) {
  if (!D.length) return T;
  const W = T.filter((o) => o.vale || (letrasDe(o.text) && o.confidence > 0.25)).map((o) => ({ o, t: o.text.trim(), x0: o.rect.left, x1: o.rect.right, y0: o.rect.top, y1: o.rect.bottom })), Q = juntar(W, D);
  for (const p of W) {
    if (!Q.includes(p)) p.o.vale = false;
    else if (p.t !== p.o.text.trim()) Object.assign(p.o, { vale: true, text: p.t, rect: { left: p.x0, right: p.x1, top: p.y0, bottom: p.y1 } });
  }
  return T;
}

/** Lee un recorte con signos Ø (ya borrados de él). Si lo que queda es muy corto («12», «X2»), suelto no lo
 *  ve: se le da repetido, como un renglón, y vale lo que más veces diga. */
function conDiametro(R, D) {
  const alto = R.h - 2 * R.margen;
  if (D.some((d) => d.x1 > R.w - R.margen - 0.3 * alto)) return []; // nunca va al final: está cabeza abajo
  if (R.w - 2 * R.margen > 3.2 * alto) {
    const W = palabras(R.px, R.w, R.h, 0.5).filter((o) => o.vale);
    if (W.some((o) => letrasDe(o.text) > 1)) return conSignos(W, D).filter((o) => o.vale);
  }
  const paso = R.w - R.margen, w = R.w + 3 * paso, r = new Uint32Array(w * R.h).fill(0xffffffff), C = [[], [], [], []];
  for (let k = 0; k < 4; k++) for (let y = 0; y < R.h; y++) r.set(R.px.subarray(y * R.w + (R.margen >> 1), (y + 1) * R.w - (R.margen >> 1)), y * w + k * paso + (R.margen >> 1));
  for (const o of palabras(r, w, R.h, 0.3)) {
    if (!letrasDe(o.text)) continue;
    const k = Math.min(3, Math.floor(((o.rect.left + o.rect.right) / 2 - R.margen / 2) / paso)), q = o.rect;
    C[Math.max(0, k)].push({ ...o, vale: true, rect: { ...q, left: q.left - k * paso, right: q.right - k * paso } });
  }
  const t = C.map((W) => W.map((o) => o.text.trim().toUpperCase()).join(" ")), veces = t.map((a) => (a ? t.filter((b) => b === a).length : 0)), n = Math.max(...veces);
  if (n < 2) return [];
  const W = C[veces.indexOf(n)];
  for (const o of W) { o.text = o.text.toUpperCase(); o.confidence = Math.max(o.confidence, 0.2 + 0.2 * n); }
  return conSignos(W, D).filter((o) => o.vale);
}
/** Las palabras derechas que empiezan por uno de los signos `D` se leen aparte: [{ t, q }] por renglón. */
function trasDiametro(px, w, h, Z, D) {
  const L = [];
  for (const d of D) {
    const alto = d.y1 - d.y0;
    let x1 = d.x1, y0 = d.y0, y1 = d.y1;
    for (const c of Z.filter((c) => c.x0 >= d.x1 - 2 && c.x0 < d.x1 + 12 * alto && c.y0 > d.y0 - 0.3 * alto && c.y1 < d.y1 + 0.3 * alto && c.o < 150).sort((a, b) => a.x0 - b.x0)) {
      if (c.x0 - x1 > 0.4 * alto) break;
      x1 = Math.max(x1, c.x1); y0 = Math.min(y0, c.y0); y1 = Math.max(y1, c.y1 + 1);
    }
    if (x1 - d.x1 < 0.3 * alto) continue;
    const g = { a: 0, u0: d.x0, u1: x1, v0: y0, v1: y1, largo: x1 - d.x0, alto: y1 - y0 }, R = recorte(px, w, h, g, false), W = conDiametro(R, [{ x0: R.margen, x1: Math.round(R.margen + (d.x1 - d.x0) * R.k), y0: R.margen, y1: R.h - R.margen }]);
    if (!W.length || !/^Ø/.test(W[0].text)) continue;
    L.push(W.map((o) => ({ t: o.text, q: [[o.rect.left, o.rect.bottom], [o.rect.right, o.rect.bottom], [o.rect.right, o.rect.top], [o.rect.left, o.rect.top]].map(([x, y]) => R.punto(x, y)) })));
    d.leido = true;
    borrar(px, w, h, g);
  }
  return L;
}

/** El lector se come el punto de las cotas («0.45» sale «045»): se pone donde está su mancha.
 *  `R`: el recorte de la fila `g` en que está esa palabra. */
function conPuntos({ text, rect: q }, g, R, vuelta) {
  let t = text.trim();
  const n = t.length;
  if (g.puntos.some((p) => p.abajo !== vuelta) && !g.puntos.some((p) => p.abajo === vuelta)) t = t.replace(/^(\d+):(\d+)$/, "$1.$2"); // (y no es una escala)
  if (n < 2 || !/^\d[\dxX]*$/.test(t)) return t;
  const x0 = (R.w - g.largo * R.k) / 2, P = g.puntos.filter((p) => p.abajo !== vuelta).map((p) => ({ ...p, x: x0 + (vuelta ? g.u1 - p.u : p.u - g.u0) * R.k })).filter((p) => p.x > q.left && p.x < q.right).sort((a, b) => b.t - a.t), S = [];
  for (const p of P) {
    // Cuántas letras lleva delante: se cuentan, si van sueltas; si no, a ojo por el sitio.
    const i = p.de === n ? (vuelta ? n - p.n : p.n) : Math.round((p.x - q.left) / (q.right - q.left) * (n + 0.5) - 0.25);
    // (uno por número: la mancha más grande)
    if (i > 0 && i < n && /\d/.test(t[i - 1]) && /\d/.test(t[i]) && !S.some((s) => !/x/i.test(t.slice(Math.min(s.i, i), Math.max(s.i, i))))) S.push({ i, c: p.coma ? "," : "." });
  }
  return [...t].map((l, i) => (S.find((s) => s.i === i)?.c ?? "") + l).join("");
}

/** Lo escrito de lado o inclinado: [{ t, q, c }] por renglón. Lo que se lee bien se borra de la imagen
 *  (y de `tambien`). */
export function inclinados(px, w, h, Z, ppp, tambien) {
  const L = [];
  let nada = 0;
  for (const g of filas(Z, ppp)) {
    // Primero como se suele escribir (de abajo arriba); si no se entiende, al revés.
    let mejor = null;
    for (const vuelta of [false, true]) {
      const R = recorte(px, w, h, g, vuelta), a0 = R.margen, a1 = R.h - R.margen, D = diametros(R.px, R.w, R.h, a0, a1).map((d) => ({ ...d, y0: a0, y1: a1 }));
      for (const d of D) blanco(R.px, R.w, R.h, d);
      const W = D.length ? conDiametro(R, D) : palabras(R.px, R.w, R.h, 0.5).filter((o) => o.vale), n = W.reduce((s, o) => s + letrasDe(o.text), 0), c = W.reduce((s, o) => s + letrasDe(o.text) * o.confidence, 0) / n;
      // Cuantas menos letras y más tenues, más seguro hay que estar: lo del dibujo también se parece a letras.
      const pide = (n < 3 ? 0.85 : n < 4 ? 0.7 : 0.6) + (g.o < 90 ? 0 : 0.12) + (vuelta ? 0.1 : 0) - (W.some((o) => /Ø/.test(o.text)) ? 0.3 : 0);
      if (n < Math.max(2, g.n / 2)) continue; // (dos letras de una fila de trece: no es eso)
      if (c > Math.min(0.94, pide) && (!mejor || c > mejor.c + 0.1)) mejor = { R, W, c, vuelta };
      if (c > 0.85) break;
    }
    // (Van primero las que más parecen texto: si casi ninguna lo es, esto es una trama.)
    if (!mejor) { if (++nada > 60 && L.length < nada / 20) break; continue; }
    const { R, W, vuelta } = mejor, y0 = Math.min(...W.map((o) => o.rect.top)), y1 = Math.max(...W.map((o) => o.rect.bottom));
    L.push(W.map((o) => ({ t: conPuntos(o, g, R, vuelta), c: o.confidence, q: [[o.rect.left, y1], [o.rect.right, y1], [o.rect.right, y0], [o.rect.left, y0]].map(([x, y]) => R.punto(x, y)) })));
    borrar(px, w, h, g);
    if (tambien) borrar(tambien, w, h, g);
  }
  return L;
}
/** Pone en blanco la caja de una fila. */
function borrar(px, w, h, { a, u0, u1, v0, v1 }) {
  const c = Math.cos(a), s = Math.sin(a), E = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [u * c - v * s, u * s + v * c]), X = E.map((p) => p[0]), Y = E.map((p) => p[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...Y)) - 2); y < Math.min(h, Math.max(...Y) + 2); y++) for (let x = Math.max(0, Math.floor(Math.min(...X)) - 2); x < Math.min(w, Math.max(...X) + 2); x++) {
    const u = x * c + y * s, v = y * c - x * s;
    if (u > u0 - 2 && u < u1 + 2 && v > v0 - 2 && v < v1 + 2) px[y * w + x] = 0xffffffff;
  }
}

function leer({ px, w, h, giro, ppp }) {
  const [datos, a, b] = girar(new Uint32Array(px), w, h, giro), { Z, con } = limpiar(datos, a, b, 0.6 * ppp), D = [];
  // Primero lo que va de lado o inclinado, y los signos de diámetro: fuera antes de leer lo demás.
  const L = inclinados(con, a, b, Z, ppp, datos);
  for (const c of Z) {
    const d = { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 + 1 }, p = d.x1 - d.x0, q = d.y1 - d.y0;
    if (q < Math.max(14, 0.045 * ppp) || q > 0.4 * ppp || p < 0.72 * q || p > 1.25 * q || !esDiametro(datos, a, b, d.x0, d.y0, d.x1, d.y1)) continue;
    D.push(d);
    blanco(datos, a, b, d);
  }
  L.push(...trasDiametro(datos, a, b, Z, D));
  for (const l of L) for (const o of l) o.q = o.q.map(([x, y]) => deVuelta(x, y, w, h, giro));
  const T = palabras(datos, a, b, 0);
  // Segunda pasada, con lo que no se ha leído puesto en limpio.
  for (const { rect: q } of T.filter((o) => o.vale)) for (let y = Math.max(0, q.top - 2); y < Math.min(b, q.bottom + 2); y++) datos.fill(0xffffffff, y * a + Math.max(0, q.left - 2), y * a + Math.min(a, q.right + 2));
  const R = renglones(datos, a, b, ppp);
  if (R) for (const o of palabras(R.px, R.w, R.h, 0.6)) {
    const y = (o.rect.top + o.rect.bottom) / 2, f = R.F.find((f) => y <= f.y1 + 6) ?? R.F.at(-1);
    T.push({ ...o, rect: { left: o.rect.left + f.dx, right: o.rect.right + f.dx, top: o.rect.top + f.dy, bottom: o.rect.bottom + f.dy } });
  }
  conSignos(T, D.filter((d) => !d.leido));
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
    if (data.modelo) {
      // Uno por idioma: el que ya sabe uno no aprende otro. (Y solo uno a la vez, que ocupan.)
      motor?.destroy();
      motor = null;
      motor = await createOCREngine({ wasmBinary: (wasm = data.wasm ?? wasm) });
      motor.loadModel(new Uint8Array(data.modelo));
      return self.postMessage({ listo: true });
    }
    self.postMessage(leer(data));
  } catch (e) { self.postMessage({ error: String(e?.message ?? e) }); }
};
