// Geometría y aspecto de las anotaciones.
//
// Cada anotación guarda sus puntos en coordenadas de la hoja del PDF. `trazos`
// la convierte en trazados y textos, y esa misma lista se pinta en pantalla y
// se escribe en el PDF: lo que se guarda es lo que se ve.

export const PT_M = 0.0254 / 72; // metros de papel por punto PDF
export const PAPEL = { porPt: 25.4 / 72, unidad: "mm", nombre: "papel", origen: "papel" };

export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const medio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const cota = (v, a, b) => Math.min(b, Math.max(a, v));
export const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(",");

export function numero(v, unidad) {
  const d = unidad === "°" ? 1 : unidad.startsWith("mm") ? (v < 100 ? 1 : 0) : v >= 1000 ? 0 : v >= 100 ? 1 : 2;
  return v.toFixed(d).replace(".", ",");
}
const largo = (pt, e) => `${numero(pt * e.porPt, e.unidad)} ${e.unidad}`;
const superficie = (pt2, e) => `${numero(pt2 * e.porPt ** 2, e.unidad)} ${e.unidad}²`;

export function centro(p) {
  let s = 0, x = 0, y = 0;
  const [ox, oy] = p[0];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const k = (p[j][0] - ox) * (p[i][1] - oy) - (p[i][0] - ox) * (p[j][1] - oy);
    s += k;
    x += (p[j][0] + p[i][0] - 2 * ox) * k;
    y += (p[j][1] + p[i][1] - 2 * oy) * k;
  }
  if (Math.abs(s) < 1e-9) return [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
  return [ox + x / (3 * s), oy + y / (3 * s)];
}

export function recorrido(p, cierra) {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]);
  return cierra && p.length > 2 ? s + dist(p[p.length - 1], p[0]) : s;
}

export function dentro(p, q) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if (p[i][1] > q[1] !== p[j][1] > q[1] && q[0] < ((p[j][0] - p[i][0]) * (q[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  }
  return r;
}

export function aSegmento(q, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? cota(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l, 0, 1) : 0;
  return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
}

/** Esquinas del rectángulo: abajo-izq., abajo-der., arriba-der., arriba-izq. */
export function esquinas([a, b]) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** Quita los puntos que no cambian el trazo en más de `t`. */
export function simplificar(p, t) {
  if (p.length < 3) return p;
  const q = new Uint8Array(p.length), pila = [[0, p.length - 1]];
  q[0] = q[p.length - 1] = 1;
  while (pila.length) {
    const [a, b] = pila.pop();
    let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) {
      const d = aSegmento(p[i], p[a], p[b]);
      if (d > m) { m = d; k = i; }
    }
    if (m > t) { q[k] = 1; pila.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => q[i]);
}

const camino = (p, cierra) => [...p.map((q, i) => [i ? "l" : "m", q[0], q[1]]), ...(cierra ? [["h"]] : [])];

function redondo([x, y], r) {
  const k = 0.55228475 * r;
  return [
    ["m", x + r, y],
    ["c", x + r, y + k, x + k, y + r, x, y + r], ["c", x - k, y + r, x - r, y + k, x - r, y],
    ["c", x - r, y - k, x - k, y - r, x, y - r], ["c", x + k, y - r, x + r, y - k, x + r, y],
    ["h"],
  ];
}

/** Arco por tres puntos (inicio, uno de la curva y final): centro, radio, ángulo inicial y
 *  barrido con signo. Nulo si están en línea recta. */
export function arcoDe([A, M, B]) {
  const bx = M[0] - A[0], by = M[1] - A[1], cx = B[0] - A[0], cy = B[1] - A[1], det = 2 * (bx * cy - by * cx);
  if (Math.abs(det) <= 1e-6 * (bx * bx + by * by + cx * cx + cy * cy)) return null;
  const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy, x = (cy * b2 - by * c2) / det, y = (bx * c2 - cx * b2) / det;
  const C = [A[0] + x, A[1] + y], f = (q) => Math.atan2(q[1] - C[1], q[0] - C[0]), giro = (g) => ((g % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const a0 = f(A), total = giro(f(B) - a0);
  return { C, R: Math.hypot(x, y), a0, barrido: giro(f(M) - a0) <= total ? total : total - 2 * Math.PI };
}
export const largoArco = (p) => { const k = p.length > 2 && arcoDe(p); return k ? k.R * Math.abs(k.barrido) : recorrido(p); };
/** El arco como línea quebrada de `n` tramos (para tocarlo y para sus vértices en el PDF). */
export function puntosArco(p, n = 48) {
  const k = p.length > 2 && arcoDe(p);
  if (!k) return p;
  return Array.from({ length: n + 1 }, (_, i) => { const f = k.a0 + (k.barrido * i) / n; return [k.C[0] + k.R * Math.cos(f), k.C[1] + k.R * Math.sin(f)]; });
}
/** Trazado de un arco de centro C, en curvas de 45° como mucho. */
function curva({ C, R, a0, barrido }, sigue) {
  const n = Math.max(1, Math.ceil(Math.abs(barrido) / (Math.PI / 4) - 1e-9)), g = barrido / n, k = (4 / 3) * Math.tan(g / 4) * R;
  const en = (f) => [C[0] + R * Math.cos(f), C[1] + R * Math.sin(f)], r = sigue ? [] : [["m", ...en(a0)]];
  for (let i = 0; i < n; i++) {
    const f0 = a0 + g * i, f1 = f0 + g, P = en(f0), Q = en(f1);
    r.push(["c", P[0] - k * Math.sin(f0), P[1] + k * Math.cos(f0), Q[0] + k * Math.sin(f1), Q[1] - k * Math.cos(f1), ...Q]);
  }
  return r;
}

// ---------- Figuras con lados curvos y huecos ----------
// `curvas[i]`: punto por el que pasa el lado que sale de pts[i] (un arco); sin él, recto.
// `huecos`: lo que se descuenta de un área, cada uno { pts, curvas }.

/** Los lados: [{ A, B, k }], con el arco `k` en los curvos. */
export function ladosDe({ pts: p, curvas }, cierra) {
  const r = [], n = p.length;
  for (let i = 0; i < (cierra && n > 1 ? n : n - 1); i++) {
    const A = p[i], B = p[(i + 1) % n], m = curvas?.[i];
    r.push({ A, B, k: m ? arcoDe([A, m, B]) : null });
  }
  return r;
}
export const largoDe = (a, cierra) => ladosDe(a, cierra).reduce((s, { A, B, k }) => s + (k ? k.R * Math.abs(k.barrido) : dist(A, B)), 0);
/** Área con signo (positiva en sentido contrario a las agujas del reloj), exacta también en los arcos. */
function areaConSigno(a) {
  const [ox, oy] = a.pts[0] ?? [0, 0];
  let s = 0;
  for (const { A, B, k } of ladosDe(a, true)) {
    if (k) s += k.R * k.R * k.barrido + (k.C[0] - ox) * (B[1] - A[1]) - (k.C[1] - oy) * (B[0] - A[0]);
    else s += (A[0] - ox) * (B[1] - oy) - (B[0] - ox) * (A[1] - oy);
  }
  return s / 2;
}
export const areaBruta = (a) => Math.abs(areaConSigno(a));
export const areaHuecos = (a) => (a.huecos ?? []).reduce((s, h) => s + areaBruta(h), 0);
/** El contorno como puntos, con las curvas en `n` trocitos (si cierra, sin repetir el primero). */
export function contorno(a, cierra, n = 32) {
  if (!a.curvas) return a.pts;
  const L = ladosDe(a, cierra), r = L.flatMap(({ A, k }) => (k ? Array.from({ length: n }, (_, i) => { const f = k.a0 + (k.barrido * i) / n; return [k.C[0] + k.R * Math.cos(f), k.C[1] + k.R * Math.sin(f)]; }) : [A]));
  return cierra ? r : [...r, a.pts[a.pts.length - 1]];
}
function trazoDe(a, cierra) {
  const r = a.pts.length ? [["m", ...a.pts[0]]] : [];
  for (const { B, k } of ladosDe(a, cierra)) if (k) r.push(...curva(k, true)); else r.push(["l", ...B]);
  return cierra ? [...r, ["h"]] : r;
}
/** La misma figura recorrida al revés. */
function alReves({ pts, curvas }) {
  const n = pts.length, r = { pts: [...pts].reverse() };
  if (curvas) { r.curvas = {}; for (const i in curvas) r.curvas[(2 * n - 2 - i) % n] = curvas[i]; }
  return r;
}
/** Pasa todos los puntos de una anotación (también curvas y huecos) por `m`. */
export const mapear = (a, m) => ({
  ...a, pts: a.pts.map(m),
  ...(a.curvas ? { curvas: Object.fromEntries(Object.entries(a.curvas).map(([i, q]) => [i, m(q)])) } : {}),
  ...(a.huecos ? { huecos: a.huecos.map((h) => mapear(h, m)) } : {}),
});
/** Mueve el vértice `i`: los lados curvos que llegan a él conservan su forma. */
export function moverVertice(a, i, q) {
  const n = a.pts.length, pts = a.pts.map((o, j) => (j === i ? q : o));
  if (!a.curvas) return { ...a, pts };
  const curvas = { ...a.curvas };
  for (const j of [i, (i - 1 + n) % n]) {
    if (!curvas[j]) continue;
    // Giro y escala que llevan la cuerda vieja a la nueva.
    const A = a.pts[j], B = a.pts[(j + 1) % n], C = pts[j], D = pts[(j + 1) % n], dx = B[0] - A[0], dy = B[1] - A[1], l = dx * dx + dy * dy;
    if (l < 1e-9) continue;
    const ex = D[0] - C[0], ey = D[1] - C[1], r = (ex * dx + ey * dy) / l, s = (ey * dx - ex * dy) / l, x = curvas[j][0] - A[0], y = curvas[j][1] - A[1];
    curvas[j] = [C[0] + r * x - s * y, C[1] + s * x + r * y];
  }
  return { ...a, pts, curvas };
}
/** Dónde va el rótulo de un área: su centro o, si ahí hay un hueco, el sitio más despejado. */
const sitios = new WeakMap();
export function sitioRotulo(a) {
  if (sitios.has(a)) return sitios.get(a);
  const q = contorno(a, true), c = centro(q);
  let r = c;
  if (a.huecos?.length) {
    const H = a.huecos.map((h) => contorno(h, true)), xs = q.map((o) => o[0]), ys = q.map((o) => o[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), an = Math.max(...xs) - x0, al = Math.max(...ys) - y0;
    const libre = (o) => {
      if (!dentro(q, o) || H.some((h) => dentro(h, o))) return -1;
      let d = Infinity;
      for (const k of [q, ...H]) for (let i = 0, j = k.length - 1; i < k.length; j = i++) d = Math.min(d, aSegmento(o, k[j], k[i]));
      return d;
    };
    let mejor = libre(c);
    if (mejor < a.tam * 2.5) for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) {
      const o = [x0 + (an * i) / 16, y0 + (al * j) / 16], d = libre(o);
      if (d > mejor * 1.05) { mejor = d; r = o; }
    }
  }
  sitios.set(a, r);
  return r;
}

/** Nubes de revisión: rectangular (dos esquinas) o por puntos. */
export const esNube = (a) => a.tipo === "nube" || a.tipo === "nubep";
export const contornoNube = (a) => (a.tipo === "nube" ? esquinas(a.pts) : a.pts);
/** Los arcos de una nube: cada uno por sus dos extremos y su punto más saliente. */
export function arcosNube(a) {
  const q = contornoNube(a), r = [];
  let s = 0;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) s += q[j][0] * q[i][1] - q[i][0] * q[j][1];
  const fuera = s < 0 ? -1 : 1, saca = 0.5 * Math.tan(Math.PI / 6); // arcos de 120°
  for (let i = 0; i < q.length; i++) {
    const A = q[i], B = q[(i + 1) % q.length], l = dist(A, B), n = Math.max(1, Math.round(l / a.arco));
    if (l < 1e-6) continue;
    const en = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], h = (saca / n) * fuera;
    for (let k = 0; k < n; k++) {
      const m = en((k + 0.5) / n);
      r.push([en(k / n), [m[0] + (B[1] - A[1]) * h, m[1] - (B[0] - A[0]) * h], en((k + 1) / n)]);
    }
  }
  return r;
}
/** Punto de la nube al que apunta la flecha de su nota: el saliente más cercano a `q`. */
export const bordeNube = (a, q) => arcosNube(a).reduce((m, [, x]) => (!m || dist(x, q) < dist(m, q) ? x : m), null) ?? a.pts[0];

/** Ángulo [lado, vértice, lado]: dirección del primer lado y giro (con signo) hasta el segundo. */
export function anguloDe([A, V, B]) {
  const a0 = Math.atan2(A[1] - V[1], A[0] - V[0]), d = Math.atan2(B[1] - V[1], B[0] - V[0]) - a0;
  return { a0, barrido: Math.atan2(Math.sin(d), Math.cos(d)) };
}
export const grados = (p) => (Math.abs(anguloDe(p).barrido) * 180) / Math.PI;

/** Cuadro de un sello centrado en `a.pts[0]`; `Q(x, y)` pasa del cuadro (x a la derecha, y hacia abajo) a la hoja. */
export function selloDe(a) {
  const t = a.tam, pad = t * 0.55, co = Math.cos(a.giro ?? 0), si = Math.sin(a.giro ?? 0), c = a.pts[0];
  const W = Math.max(ancho(a.texto, t), a.fecha ? ancho(a.fecha, t * 0.5) : 0) + pad * 2, H = t * (a.fecha ? 2.15 : 1.55);
  const Q = (x, y) => [c[0] + co * (x - W / 2) + si * (y - H / 2), c[1] + si * (x - W / 2) - co * (y - H / 2)];
  return { W, H, Q, esquinas: [Q(0, 0), Q(W, 0), Q(W, H), Q(0, H)] };
}

/** Foto: `a.pts` son sus esquinas de arriba a la izquierda y abajo a la derecha, tal como se ve la hoja. */
export function fotoDe(a) {
  const co = Math.cos(a.giro ?? 0), si = Math.sin(a.giro ?? 0), [p, q] = a.pts, dx = q[0] - p[0], dy = q[1] - p[1];
  const W = co * dx + si * dy, H = si * dx - co * dy, Q = (x, y) => [p[0] + co * x + si * y, p[1] + si * x - co * y];
  return { W, H, Q, esquinas: [Q(0, 0), Q(W, 0), Q(W, H), Q(0, H)] };
}

/** Texto del PDF subrayado o tachado: `a.pts`, cuatro esquinas por renglón (abajo-izq., abajo-der., arriba-der., arriba-izq.). */
export const esRaya = (a) => a.tipo === "subrayado" || a.tipo === "tachado";
export const renglones = (a) => Array.from({ length: a.pts.length >> 2 }, (_, i) => a.pts.slice(i * 4, i * 4 + 4));

/** Rectángulo de esquinas redondeadas (radio `k`). */
function redondeado([x0, y0, x1, y1], k) {
  k = Math.min(k, (x1 - x0) / 2, (y1 - y0) / 2);
  const c = k * 0.44772;
  return [["m", x0 + k, y0], ["l", x1 - k, y0], ["c", x1 - c, y0, x1, y0 + c, x1, y0 + k], ["l", x1, y1 - k],
    ["c", x1, y1 - c, x1 - c, y1, x1 - k, y1], ["l", x0 + k, y1], ["c", x0 + c, y1, x0, y1 - c, x0, y1 - k],
    ["l", x0, y0 + k], ["c", x0, y0 + c, x0 + c, y0, x0 + k, y0], ["h"]];
}

/** Zona y recuadro ampliado de una lupa de detalle: pts = [esquina, esquina, centro del recuadro]. */
export function lupaDe(a) {
  const [q0, , q2] = esquinas(a.pts), k = a.aumento ?? 3, circ = a.forma === "circulo";
  const an = q2[0] - q0[0], al = q2[1] - q0[1], Z = [q0[0] + an / 2, q0[1] + al / 2], C = a.pts[2] ?? Z;
  const R = Math.min(an, al) / 2, w = circ ? 2 * R * k : an * k, h = circ ? 2 * R * k : al * k;
  return { k, circ, Z, C, R, zona: [q0[0], q0[1], q2[0], q2[1]], caja: [C[0] - w / 2, C[1] - h / 2, C[0] + w / 2, C[1] + h / 2] };
}

/** Líneas guía entre la zona y el recuadro: tangentes exteriores en los
 *  círculos; en los rectángulos, las esquinas del lado que se enfrenta. */
function guias(g) {
  const dx = g.C[0] - g.Z[0], dy = g.C[1] - g.Z[1], d = Math.hypot(dx, dy);
  if (d < 1e-6) return [];
  if (g.circ) {
    const t0 = Math.atan2(dy, dx), q = (g.R - g.R * g.k) / d;
    if (Math.abs(q) > 1) return [];
    const t = Math.acos(q);
    return [t0 - t, t0 + t].map((f) => [[g.Z[0] + g.R * Math.cos(f), g.Z[1] + g.R * Math.sin(f)], [g.C[0] + g.R * g.k * Math.cos(f), g.C[1] + g.R * g.k * Math.sin(f)]]);
  }
  const [zx0, zy0, zx1, zy1] = g.zona, [cx0, cy0, cx1, cy1] = g.caja;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? [[[zx1, zy0], [cx0, cy0]], [[zx1, zy1], [cx0, cy1]]] : [[[zx0, zy0], [cx1, cy0]], [[zx0, zy1], [cx1, cy1]]];
  }
  return dy > 0 ? [[[zx0, zy1], [cx0, cy0]], [[zx1, zy1], [cx1, cy0]]] : [[[zx0, zy0], [cx0, cy1]], [[zx1, zy0], [cx1, cy1]]];
}

// Anchos de Helvetica en milésimas de cuerpo (los mismos con los que el motor escribe el PDF).
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, ...Array(10).fill(556), 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];

/** Ancho de un texto en Helvetica de cuerpo `tam`. */
export function ancho(s, tam) {
  let w = 0;
  for (const ch of String(s).normalize("NFD")) {
    const c = ch.charCodeAt(0);
    if (c >= 0x300 && c < 0x370) continue; // tildes: no ocupan
    w += c >= 32 && c < 127 ? HELV[c - 32] : c === 0xb2 || c === 0xb3 ? 333 : c === 0xba || c === 0xaa ? 365 : c === 0xb0 ? 400 : 556;
  }
  return (w * tam) / 1000;
}

/** Medidas de la tabla de totales. `a.pts[0]` es su esquina de arriba a la
 *  izquierda tal como se ve la hoja; `Q(x, y)` pasa de la tabla (x a la
 *  derecha, y hacia abajo, en puntos) a la hoja. */
export function tablaDe(a, { filas = [], sub = "" } = {}, giro = 0) {
  const t = a.tam, h = t * 1.75, pad = t * 0.7, mu = t * 1.7, h1 = h * 1.45;
  const titulo = a.titulo || "Resumen de mediciones";
  const c1 = Math.max(ancho("Concepto", t), ...filas.map((f) => ancho(f.nombre, t)), filas.length ? 0 : ancho("Todavía no hay mediciones", t));
  const c2 = Math.max(ancho("Nº", t), ...filas.map((f) => ancho(String(f.n), t)));
  const c3 = Math.max(ancho("Cantidad", t), ...filas.map((f) => ancho(f.x, t)));
  let x2 = pad + mu + c1 + pad * 2 + c2, x3 = x2 + pad * 2 + c3;
  const W = Math.max(x3 + pad, ancho(titulo, t * 1.2) + ancho(sub, t * 0.85) + pad * 3);
  x2 += W - x3 - pad; // si el título es más ancho, las cifras siguen pegadas a la derecha
  x3 = W - pad;
  const H = h1 + h + Math.max(1, filas.length) * h + pad * 0.5;
  const o = a.pts[0], co = Math.cos(giro), si = Math.sin(giro);
  const Q = (x, y) => [o[0] + co * x + si * y, o[1] + si * x - co * y];
  return { t, h, h1, pad, mu, x2, x3, W, H, titulo, Q, esquinas: [Q(0, 0), Q(W, 0), Q(W, H), Q(0, H)] };
}

/** Línea de una cota desplazada `h` puntos (a la izquierda de A→B si es positivo). */
export function lineaDeCota(a, h = a.desfase ?? 0) {
  const [A, B] = a.pts, l = dist(A, B) || 1, n = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l];
  return [A, B].map((q) => [q[0] + n[0] * h, q[1] + n[1] * h]);
}
/** Desfase que lleva la línea de cota de A→B hasta pasar por `q`. */
export function desfaseHasta([A, B], q) {
  const l = dist(A, B) || 1;
  return ((q[0] - A[0]) * -(B[1] - A[1]) + (q[1] - A[1]) * (B[0] - A[0])) / l;
}

/** Directriz de un texto con flecha: del centro del lado del cuadro más cercano
 *  a la punta, hasta la punta. Nulo si no tiene o la punta cae dentro. */
export function directriz(a, k) {
  if (!a.punta || dentro(k, a.punta)) return null;
  const lados = k.map((q, i) => [(q[0] + k[(i + 1) % 4][0]) / 2, (q[1] + k[(i + 1) % 4][1]) / 2]);
  return [lados.reduce((m, q) => (dist(q, a.punta) < dist(m, a.punta) ? q : m)), a.punta];
}

/** Nota de texto con cuadro (borde, fondo, ancho y alineación). Las de antes
 *  (sin `alin`) eran renglones sueltos con fondo blanco. */
export const esCaja = (a) => a.tipo === "texto" && a.alin != null;
/** Con ancho fijo: el texto se corta en renglones a ese ancho. */
export const cajaFija = (a) => esCaja(a) && !a.auto && a.pts.length > 1;

/** Corta un párrafo en renglones que quepan en `w` (por palabras; una palabra
 *  más larga que el renglón, por letras). */
function cortar(s, w, tam) {
  const r = [];
  let l = "";
  for (const p of s.split(/(\s+)/)) {
    if (/^\s*$/.test(p) || ancho(l + p, tam) <= w) { l += p; continue; }
    if (l.trim()) { r.push(l.trimEnd()); l = ""; }
    for (const ch of p) {
      if (l && ancho(l + ch, tam) > w) { r.push(l); l = ""; }
      l += ch;
    }
  }
  r.push(l.trimEnd());
  return r;
}

/** Medidas del cuadro de una nota. `a.pts[0]` es una esquina y `a.pts[1]`, si
 *  tiene ancho fijo, la opuesta; `a.giro`, cómo se veía la hoja al ponerla (el
 *  cuadro gira con la hoja, como una anotación de verdad). `Q(x, y)` pasa del
 *  cuadro (x a la derecha, y hacia abajo, en puntos) a la hoja. */
export function cajaTexto(a, tam = a.tam, giro = a.giro ?? 0) {
  const co = Math.cos(giro), si = Math.sin(giro), p0 = a.pts[0];
  const pad = tam * 0.4 + (a.borde ? a.grosor / 2 : 0), alto = tam * 1.25;
  let ox = 0, oy = 0, W, Hmin = 0, lineas;
  const parrafos = String(a.texto ?? "").split("\n");
  if (cajaFija(a)) {
    const dx = a.pts[1][0] - p0[0], dy = a.pts[1][1] - p0[1], x = co * dx + si * dy, y = si * dx - co * dy;
    ox = Math.min(0, x); oy = Math.min(0, y);
    W = Math.max(Math.abs(x), tam * 2 + pad * 2);
    Hmin = Math.abs(y);
    lineas = parrafos.flatMap((s) => cortar(s, W - pad * 2, tam));
  } else {
    lineas = parrafos;
    W = Math.max(tam, ...lineas.map((s) => ancho(s, tam))) + pad * 2;
  }
  const H = Math.max(Hmin, (lineas.length - 1) * alto + tam * 1.15 + pad * 2);
  const Q = (x, y) => [p0[0] + co * (x + ox) + si * (y + oy), p0[1] + si * (x + ox) - co * (y + oy)];
  const al = a.alin ?? 0, xt = al === 1 ? W / 2 : al === 2 ? W - pad : pad;
  return { W, H, pad, Q, lineas: lineas.map((s, i) => ({ s, x: xt, y: pad + tam * 0.9 + i * alto })), esquinas: [Q(0, 0), Q(W, 0), Q(W, H), Q(0, H)] };
}

/** Trazados y textos de una anotación. `giro` = giro de la hoja en radianes;
 *  `w`, `tam` = grosor y letra efectivos; `min` = tramo más corto con rótulo;
 *  `num` = número de orden de un conteo. */
/** Esquinas del fondo de un rótulo (las mismas medidas con las que se pinta). */
export function fondoDe(x, y, ang, s, tam, al = 1) {
  const d = [Math.cos(ang), Math.sin(ang)], u = [-d[1], d[0]], w = ancho(s, tam);
  const x0 = (-w * al) / 2 - tam * 0.18, x1 = x0 + w + tam * 0.36, y0 = -tam * 0.25, y1 = tam * 0.85;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => [x + d[0] * a + u[0] * b, y + d[1] * a + u[1] * b]);
}
/** ¿Se solapan dos polígonos convexos (o un tramo y un polígono)? */
export function chocan(P, Q) {
  for (const R of [P, Q]) for (let i = 0; i < R.length; i++) {
    const A = R[i], B = R[(i + 1) % R.length], n = [A[1] - B[1], B[0] - A[0]];
    if (Math.abs(n[0]) + Math.abs(n[1]) < 1e-9) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const q of P) { const k = q[0] * n[0] + q[1] * n[1]; a0 = Math.min(a0, k); a1 = Math.max(a1, k); }
    for (const q of Q) { const k = q[0] * n[0] + q[1] * n[1]; b0 = Math.min(b0, k); b1 = Math.max(b1, k); }
    if (a1 <= b0 + 1e-9 || b1 <= a0 + 1e-9) return false;
  }
  return true;
}
// Sitios que se prueban para el rótulo de un tramo: [lado, posición a lo largo, filas de más].
const SITIOS = [[1, 0.5, 0], [-1, 0.5, 0], [1, 0.3, 0], [1, 0.7, 0], [-1, 0.3, 0], [-1, 0.7, 0], [1, 0.5, 1], [-1, 0.5, 1], [1, 0.15, 0], [1, 0.85, 0], [-1, 0.15, 0], [-1, 0.85, 0], [1, 0.5, 2], [-1, 0.5, 2]];

export function trazos(a, { giro = 0, w = a.grosor, tam = a.tam, min = 0, num = 1, tabla }) {
  const r = [], p = a.pts, c = a.color, e = a.escala ?? PAPEL;
  const P = (d, o = {}) => r.push({ t: "P", trazo: c, w, dash: null, relleno: null, alfa: 1, mult: false, d, ...o });
  const texto = (x, y, ang, s, o = {}) => r.push({ t: "T", x, y, ang, tam, color: c, al: 1, fondo: true, texto: s, ...o });
  const arriba = (ang) => [-Math.sin(ang), Math.cos(ang)];
  // Para que los rótulos no se monten: lo que ya ocupa sitio (los propios tramos y
  // los rótulos puestos) y el centro de la figura (los rótulos van hacia fuera).
  const ocupado = [];
  let centroFig = null;
  const figura = (q, cierra) => {
    for (let i = 1; i < q.length + (cierra ? 1 : 0); i++) ocupado.push([q[i - 1], q[i % q.length]]);
    centroFig = q.length > 2 ? [q.reduce((s, v) => s + v[0], 0) / q.length, q.reduce((s, v) => s + v[1], 0) / q.length] : null;
  };
  const choques = (Q) => { let n = 0; for (const o of ocupado) if (chocan(o, Q)) n++; return n; };
  /** Escribe en el primer sitio libre de `sitios` ([x, y, al]); si ninguno lo está, en el menos tapado. */
  const enSitioLibre = (sitios, ang, s, o = {}) => {
    let mejor = null;
    for (const [x, y, al = 1] of sitios) {
      const Q = fondoDe(x, y, ang, s, o.tam ?? tam, al), n = choques(Q);
      if (!mejor || n < mejor.n) mejor = { x, y, al, Q, n };
      if (!n) break;
    }
    texto(mejor.x, mejor.y, ang, s, { ...o, al: mejor.al });
    ocupado.push(mejor.Q);
  };

  // Rótulo pegado al tramo, siempre legible con la hoja tal como se ve; por fuera de
  // la figura y, si ahí choca con otro rótulo o con un tramo, en el primer hueco libre.
  const rotulo = (A, B, s) => {
    if (dist(A, B) < min) return;
    let f = Math.atan2(B[1] - A[1], B[0] - A[0]) - giro;
    f = Math.atan2(Math.sin(f), Math.cos(f));
    if (f > Math.PI / 2 + 0.01) f -= Math.PI;
    else if (f <= -Math.PI / 2 + 0.01) f += Math.PI;
    const ang = f + giro, u = arriba(ang), m = medio(A, B);
    const lado = centroFig && (centroFig[0] - m[0]) * u[0] + (centroFig[1] - m[1]) * u[1] > tam * 0.05 ? -1 : 1;
    const sube = tam * 0.4 + w, baja = tam + w, fila = tam * 1.15;
    enSitioLibre(SITIOS.map(([l, t, n]) => {
      const k = l * lado > 0 ? sube + n * fila : -(baja + n * fila), q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
      return [q[0] + u[0] * k, q[1] + u[1] * k];
    }), ang, s);
  };
  const centrado = ([x, y], lineas) => {
    const u = arriba(giro);
    lineas.forEach((s, i) => {
      const k = ((lineas.length - 1) / 2 - i) * tam * 1.2 - tam * 0.3;
      texto(x + u[0] * k, y + u[1] * k, giro, s);
      ocupado.push(fondoDe(x + u[0] * k, y + u[1] * k, giro, s, tam));
    });
  };
  /** Rótulo de un arco, en la tangente de su punto medio. */
  const rotuloArco = (k) => {
    const f = k.a0 + k.barrido / 2, m = [k.C[0] + k.R * Math.cos(f), k.C[1] + k.R * Math.sin(f)], t = [-Math.sin(f) * k.R * 0.5, Math.cos(f) * k.R * 0.5];
    rotulo([m[0] - t[0], m[1] - t[1]], [m[0] + t[0], m[1] + t[1]], `${largo(k.R * Math.abs(k.barrido), e)} (R ${largo(k.R, e)})`);
  };
  const lados = (cierra) => { for (const { A, B, k } of ladosDe(a, cierra)) if (k) rotuloArco(k); else rotulo(A, B, largo(dist(A, B), e)); };
  const punto = [p[0], [p[0][0] + 0.01, p[0][1]]]; // un toque suelto también deja marca

  switch (a.tipo) {
    case "distancia":
    case "calibrar": {
      const [A, B] = p, l = dist(A, B) || 1, k = tam * 0.4, dx = (B[0] - A[0]) / l, dy = (B[1] - A[1]) / l;
      const h = a.tipo === "distancia" && p.length > 1 ? a.desfase ?? 0 : 0, [C, D] = h ? lineaDeCota(a, h) : p;
      if (h) {
        // Cota desplazada: líneas de referencia desde cerca de lo medido hasta
        // un poco más allá de la línea de cota.
        const n = [-dy, dx], sg = Math.sign(h), hueco = Math.min(Math.abs(h), tam * 0.3), mas = h + sg * tam * 0.4;
        for (const q of p) P(camino([[q[0] + n[0] * sg * hueco, q[1] + n[1] * sg * hueco], [q[0] + n[0] * mas, q[1] + n[1] * mas]]), { w: w * 0.6 });
      }
      P(camino([C, D]));
      // Topes oblicuos, como en una cota de arquitectura.
      for (const q of [C, D]) P([["m", q[0] - (dx - dy) * k, q[1] - (dy + dx) * k], ["l", q[0] + (dx - dy) * k, q[1] + (dy + dx) * k]], { w: w * 1.6 });
      if (a.tipo === "distancia") rotulo(C, D, largo(l, e));
      break;
    }
    case "cadena": {
      P(trazoDe(a));
      for (const q of p) P(redondo(q, w * 1.6), { trazo: null, relleno: c });
      figura(contorno(a));
      if (p.length === 2) { lados(); break; }
      // Primero el total, junto al último punto, donde no tape ningún tramo.
      const f = p[p.length - 1], u = arriba(giro), d = [u[1], -u[0]], s = `Total ${largo(largoDe(a), e)}`, h = tam * 0.6 + w;
      enSitioLibre([
        [f[0] + u[0] * tam, f[1] + u[1] * tam], [f[0] - u[0] * (tam * 1.4 + w), f[1] - u[1] * (tam * 1.4 + w)],
        [f[0] + d[0] * h - u[0] * tam * 0.3, f[1] + d[1] * h - u[1] * tam * 0.3, 0], [f[0] - d[0] * h - u[0] * tam * 0.3, f[1] - d[1] * h - u[1] * tam * 0.3, 2],
        [f[0] + u[0] * tam * 2.2, f[1] + u[1] * tam * 2.2], [f[0] - u[0] * tam * 2.6, f[1] - u[1] * tam * 2.6],
      ], giro, s);
      if (a.cotas) lados();
      break;
    }
    case "arco": {
      const k = p.length > 2 ? arcoDe(p) : null, q = puntosArco(p);
      P(k ? curva(k) : camino(p));
      for (const x of [p[0], p[p.length - 1]]) P(redondo(x, w * 1.6), { trazo: null, relleno: c });
      if (p.length < 3 || !a.cotas) break;
      if (!k) { rotulo(p[0], p[2], largo(largoArco(p), e)); break; }
      // Rótulo por fuera, en la tangente del punto medio de la curva.
      figura(q);
      centroFig = k.C;
      rotuloArco(k);
      break;
    }
    case "angulo": {
      P(camino(p));
      if (p.length < 3) break;
      const V = p[1], { a0, barrido } = anguloDe(p), R = Math.min(dist(V, p[0]) * 0.6, dist(V, p[2]) * 0.6, tam * 3.2);
      figura(p);
      if (R > 0) {
        P(curva({ C: V, R, a0, barrido }));
        const en = (k) => [V[0] + R * Math.cos(a0 + barrido * k), V[1] + R * Math.sin(a0 + barrido * k)];
        for (let i = 0; i < 6; i++) ocupado.push([en(i / 6), en((i + 1) / 6)]);
      }
      // La cifra, en la bisectriz, lo bastante lejos para no tapar los lados.
      const f = a0 + barrido / 2, b = [Math.cos(f), Math.sin(f)], u = arriba(giro);
      enSitioLibre([1, 1.4, 1.8, 2.8, 4, 5.5, 7.5].map((k) => R + tam * k).concat(-tam * 1.6).map((k) => [V[0] + b[0] * k - u[0] * tam * 0.3, V[1] + b[1] * k - u[1] * tam * 0.3]), giro, `${numero(grados(p), "°")}°`);
      break;
    }
    case "sello": {
      const g = selloDe(a), d = redondeado([0, 0, g.W, g.H], tam * 0.3).map(([o, ...n]) => { const q = [o]; for (let i = 0; i < n.length; i += 2) q.push(...g.Q(n[i], n[i + 1])); return q; });
      P(d, { trazo: null, relleno: "#ffffff", alfa: 0.85 });
      P(d, { w: tam * 0.1 });
      texto(...g.Q(g.W / 2, tam * 1.13), a.giro ?? giro, a.texto, { fondo: false });
      if (a.fecha) texto(...g.Q(g.W / 2, tam * 1.8), a.giro ?? giro, a.fecha, { fondo: false, tam: tam * 0.5 });
      break;
    }
    case "foto":
      r.push({ t: "I", foto: a.foto, q: fotoDe(a).esquinas });
      break;
    case "subrayado":
    case "tachado": {
      const k = a.tipo === "subrayado" ? 0.09 : 0.42, en = (A, B) => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k];
      for (const [a0, b0, b1, a1] of renglones(a)) P(camino([en(a0, a1), en(b0, b1)]));
      break;
    }
    case "nube":
    case "nubep": {
      const d = [];
      for (const x of arcosNube(a)) { const k = arcoDe(x); if (k) d.push(...curva(k, d.length > 0)); }
      if (d.length) P([...d, ["h"]]);
      break;
    }
    case "area": {
      const H = a.huecos ?? [], sentido = Math.sign(areaConSigno(a));
      // Los huecos, recorridos al revés que el contorno: así el relleno los deja vacíos.
      P([...trazoDe(a, true), ...H.flatMap((h) => trazoDe(Math.sign(areaConSigno(h)) === sentido ? alReves(h) : h, true))], { relleno: c, trazo: null, alfa: 0.15 });
      P(trazoDe(a, true));
      for (const h of H) P(trazoDe(h, true), { w: w * 0.8, dash: [w * 4, w * 3] });
      if (p.length < 3 && !a.curvas) { figura(p); lados(); break; }
      figura(contorno(a, true), true);
      for (const h of H) { const q = contorno(h, true); for (let i = 0, j = q.length - 1; i < q.length; j = i++) ocupado.push([q[j], q[i]]); }
      const bruta = areaBruta(a), resta = areaHuecos(a);
      centrado(sitioRotulo(a), [
        superficie(Math.max(0, bruta - resta), e),
        ...(H.length ? [`${superficie(bruta, e)} - ${superficie(resta, e)} (${H.length} ${H.length === 1 ? "hueco" : "huecos"})`] : []),
        `P ${largo(largoDe(a, true), e)}`,
      ]);
      if (a.cotas) {
        for (const h of H) { const t = `-${superficie(areaBruta(h), e)}`; if (Math.sqrt(areaBruta(h)) > ancho(t, tam) * 0.9) centrado(centro(contorno(h, true)), [t]); }
        lados(true);
      }
      break;
    }
    case "hueco": {
      // Mientras se dibuja; al terminar pasa a ser parte de su área.
      const cierra = p.length > 2 || !!a.curvas;
      P(trazoDe(a, cierra), { relleno: cierra ? "#ffffff" : null, w: w * 1.2, dash: [w * 4, w * 3] });
      if (cierra) centrado(centro(contorno(a, true)), [`-${superficie(areaBruta(a), e)}`]);
      break;
    }
    case "conteo": {
      P(redondo(p[0], tam * 0.75), { trazo: "#ffffff", w: w * 0.8, relleno: c });
      centrado(p[0], [String(num)]);
      const claro = ["#f4c84a", "#ffe600", "#7dea8b"].includes(c);
      Object.assign(r[r.length - 1], { color: claro ? "#111111" : "#ffffff", fondo: false, tam: tam * (num > 99 ? 0.6 : 0.85) });
      break;
    }
    case "linea":
      P(camino(p));
      if (a.cotas) rotulo(p[0], p[1], largo(dist(p[0], p[1]), e));
      break;
    case "polilinea":
      P(trazoDe(a));
      figura(contorno(a));
      if (a.cotas) lados();
      break;
    case "flecha": {
      const [A, B] = p, l = dist(A, B) || 1, k = Math.min(Math.max(w * 5, tam * 0.8), l * 0.6), f = Math.atan2(B[1] - A[1], B[0] - A[0]);
      const ala = (g) => [B[0] - k * Math.cos(f + g), B[1] - k * Math.sin(f + g)];
      P(camino([A, [B[0] - ((B[0] - A[0]) / l) * k * 0.7, B[1] - ((B[1] - A[1]) / l) * k * 0.7]]));
      P(camino([B, ala(0.4), ala(-0.4)], true), { relleno: c, trazo: null });
      break;
    }
    case "rect": {
      const q = esquinas(p), an = dist(q[0], q[1]), al = dist(q[1], q[2]);
      P(camino(q, true));
      if (!a.cotas) break;
      figura(q, true);
      if (Math.min(an, al) > Math.max(min, tam * 4)) centrado(centro(q), [superficie(an * al, e)]);
      rotulo(q[3], q[2], largo(an, e));
      rotulo(q[0], q[3], largo(al, e));
      break;
    }
    case "circulo": {
      const R = dist(p[0], p[1]);
      P(redondo(p[0], R));
      if (!a.cotas) break;
      P(camino(p), { dash: [w * 4, w * 3], w: w * 0.7 });
      rotulo(p[0], p[1], `R ${largo(R, e)}`);
      break;
    }
    case "lapiz":
      P(camino(p.length > 1 ? p : punto));
      break;
    case "marcador":
      P(camino(p.length > 1 ? p : punto), { mult: true });
      break;
    case "resalte":
      P(camino(esquinas(p), true), { trazo: null, relleno: c, mult: true });
      break;
    case "detalle": {
      // Como la lupa del generador de reportes: zona punteada, guías y recuadro ampliado.
      const g = lupaDe(a), borde = g.circ ? redondo(g.C, g.R * g.k) : redondeado(g.caja, w * 1.5);
      if (a.guias !== false) for (const [A, B] of guias(g)) P(camino([A, B]), { w: w * 0.7, dash: [w * 2, w * 2], alfa: 0.75 });
      P(g.circ ? redondo(g.Z, g.R) : camino(esquinas(p), true), { dash: [w * 3, w * 2] });
      P(borde, { trazo: null, relleno: "#ffffff" });
      // La propia hoja, ampliada ×k alrededor de la zona y llevada al recuadro.
      r.push({ t: "Z", d: borde, k: g.k, de: g.Z, a: g.C });
      P(borde);
      break;
    }
    case "tabla": {
      // Como la leyenda de Bluebeam: una fila por medida tipo, con su muestra.
      const g = tablaDe(a, tabla, giro), { Q, pad, h, h1, W, H } = g, fino = Math.max(0.3, tam * 0.06);
      const caja = (x0, y0, x1, y1) => camino([Q(x0, y0), Q(x1, y0), Q(x1, y1), Q(x0, y1)], true);
      const raya = (x0, y0, x1, y1, o) => P(camino([Q(x0, y0), Q(x1, y1)]), { w: fino, ...o });
      const escribe = (x, y, s, o) => texto(...Q(x, y), giro, s, { al: 0, fondo: false, color: "#111111", ...o });
      P(caja(0, 0, W, H), { trazo: null, relleno: "#ffffff" });
      P(caja(0, 0, W, h1), { trazo: null, relleno: c, alfa: 0.14 });
      P(caja(0, 0, W, H), { w: fino * 2 });
      escribe(pad, h1 * 0.66, g.titulo, { tam: tam * 1.2 });
      if (tabla?.sub) escribe(W - pad, h1 * 0.66, tabla.sub, { al: 2, tam: tam * 0.85, color: "#555555" });
      raya(0, h1, W, h1, { w: fino * 2 });
      const y0 = h1 + h, gris = { color: "#555555" };
      escribe(pad, h1 + h * 0.66, "Concepto", gris);
      escribe(g.x2, h1 + h * 0.66, "Nº", { ...gris, al: 2 });
      escribe(g.x3, h1 + h * 0.66, "Cantidad", { ...gris, al: 2 });
      raya(0, y0, W, y0);
      const filas = tabla?.filas ?? [];
      if (!filas.length) escribe(pad, y0 + h * 0.66, "Todavía no hay mediciones", gris);
      filas.forEach((f, i) => {
        const y = y0 + i * h, m = [pad + g.mu * 0.4, y + h / 2], k = tam * 0.42;
        if (i) raya(pad, y, W - pad, y, { trazo: "#dddddd" });
        // Muestra: punto si se cuenta, mancha si es área, trazo si es longitud.
        if (f.clase === "cont") P(redondo(Q(...m), k), { trazo: "#ffffff", relleno: f.color, w: fino });
        else if (f.clase === "area") P(caja(m[0] - k * 1.3, y + h / 2 - k, m[0] + k * 1.3, y + h / 2 + k), { trazo: f.color, relleno: f.color, alfa: 0.35, w: fino * 2 });
        else P(camino([Q(m[0] - k * 1.4, y + h / 2), Q(m[0] + k * 1.4, y + h / 2)]), { trazo: f.color, w: tam * 0.28 });
        escribe(pad + g.mu, y + h * 0.66, f.nombre);
        escribe(g.x2, y + h * 0.66, String(f.n), { al: 2 });
        escribe(g.x3, y + h * 0.66, f.x, { al: 2 });
      });
      break;
    }
    case "texto": {
      if (esCaja(a)) {
        const ang = a.giro ?? giro, g = cajaTexto(a, tam, ang), d = camino(g.esquinas, true), l = directriz(a, g.esquinas);
        if (l) {
          // Directriz con su flecha, del color del borde.
          const [A, B] = l, lc = a.borde ?? c, n = dist(A, B) || 1, k = Math.min(Math.max(w * 5, tam * 0.8), n * 0.6), f = Math.atan2(B[1] - A[1], B[0] - A[0]);
          const ala = (s) => [B[0] - k * Math.cos(f + s), B[1] - k * Math.sin(f + s)];
          P(camino([A, [B[0] - ((B[0] - A[0]) / n) * k * 0.7, B[1] - ((B[1] - A[1]) / n) * k * 0.7]]), { trazo: lc });
          P(camino([B, ala(0.4), ala(-0.4)], true), { relleno: lc, trazo: null });
        }
        if (a.fondo) P(d, { trazo: null, relleno: a.fondo, alfa: a.opac ?? 1 });
        if (a.borde) P(d, { trazo: a.borde });
        for (const l of g.lineas) texto(...g.Q(l.x, l.y), ang, l.s, { al: a.alin, fondo: false });
        break;
      }
      const u = arriba(giro);
      a.texto.split("\n").forEach((s, i) => {
        const k = tam * (0.9 + i * 1.25);
        texto(p[0][0] - u[0] * k, p[0][1] - u[1] * k, giro, s, { al: 0 });
      });
      break;
    }
  }
  return r;
}

/** Valor medido, con su unidad (y el perímetro en las áreas). */
export function valor(a) {
  const e = a.escala ?? PAPEL;
  if (a.tipo === "distancia" || a.tipo === "cadena") return { v: largoDe(a) * e.porPt, u: e.unidad };
  if (a.tipo === "angulo") return { v: grados(a.pts), u: "°" };
  if (a.tipo === "arco") return { v: largoArco(a.pts) * e.porPt, u: e.unidad };
  if (a.tipo === "area") {
    const bruta = areaBruta(a) * e.porPt ** 2, resta = areaHuecos(a) * e.porPt ** 2;
    return { v: Math.max(0, bruta - resta), u: e.unidad + "²", per: largoDe(a, true) * e.porPt, bruta, resta };
  }
  return { v: 1, u: "ud" };
}
