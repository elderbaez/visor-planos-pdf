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
  const d = unidad.startsWith("mm") ? (v < 100 ? 1 : 0) : v >= 1000 ? 0 : v >= 100 ? 1 : 2;
  return v.toFixed(d).replace(".", ",");
}
const largo = (pt, e) => `${numero(pt * e.porPt, e.unidad)} ${e.unidad}`;
const superficie = (pt2, e) => `${numero(pt2 * e.porPt ** 2, e.unidad)} ${e.unidad}²`;

export function areaDe(p) {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return Math.abs(s) / 2;
}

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

/** Trazados y textos de una anotación. `giro` = giro de la hoja en radianes;
 *  `w`, `tam` = grosor y letra efectivos; `min` = tramo más corto con rótulo;
 *  `num` = número de orden de un conteo. */
export function trazos(a, { giro = 0, w = a.grosor, tam = a.tam, min = 0, num = 1 }) {
  const r = [], p = a.pts, c = a.color, e = a.escala ?? PAPEL;
  const P = (d, o = {}) => r.push({ t: "P", trazo: c, w, dash: null, relleno: null, alfa: 1, mult: false, d, ...o });
  const texto = (x, y, ang, s, o = {}) => r.push({ t: "T", x, y, ang, tam, color: c, al: 1, fondo: true, texto: s, ...o });
  const arriba = (ang) => [-Math.sin(ang), Math.cos(ang)];

  // Rótulo pegado al tramo, siempre legible con la hoja tal como se ve.
  const rotulo = (A, B, s) => {
    if (dist(A, B) < min) return;
    let f = Math.atan2(B[1] - A[1], B[0] - A[0]) - giro;
    f = Math.atan2(Math.sin(f), Math.cos(f));
    if (f > Math.PI / 2 + 0.01) f -= Math.PI;
    else if (f <= -Math.PI / 2 + 0.01) f += Math.PI;
    const ang = f + giro, u = arriba(ang), m = medio(A, B), k = tam * 0.4 + w;
    texto(m[0] + u[0] * k, m[1] + u[1] * k, ang, s);
  };
  const centrado = ([x, y], lineas) => {
    const u = arriba(giro);
    lineas.forEach((s, i) => {
      const k = ((lineas.length - 1) / 2 - i) * tam * 1.2 - tam * 0.3;
      texto(x + u[0] * k, y + u[1] * k, giro, s);
    });
  };
  const lados = (q, cierra) => {
    for (let i = 1; i < q.length + (cierra ? 1 : 0); i++) {
      const B = q[i % q.length];
      rotulo(q[i - 1], B, largo(dist(q[i - 1], B), e));
    }
  };
  const punto = [p[0], [p[0][0] + 0.01, p[0][1]]]; // un toque suelto también deja marca

  switch (a.tipo) {
    case "distancia":
    case "calibrar": {
      P(camino(p));
      const [A, B] = p, l = dist(A, B) || 1, k = tam * 0.4, dx = (B[0] - A[0]) / l, dy = (B[1] - A[1]) / l;
      // Topes oblicuos, como en una cota de arquitectura.
      for (const q of p) P([["m", q[0] - (dx - dy) * k, q[1] - (dy + dx) * k], ["l", q[0] + (dx - dy) * k, q[1] + (dy + dx) * k]], { w: w * 1.6 });
      if (a.tipo === "distancia") rotulo(A, B, largo(l, e));
      break;
    }
    case "cadena": {
      P(camino(p));
      for (const q of p) P(redondo(q, w * 1.6), { trazo: null, relleno: c });
      if (p.length === 2) { lados(p); break; }
      if (a.cotas) lados(p);
      const f = p[p.length - 1], u = arriba(giro);
      texto(f[0] + u[0] * tam, f[1] + u[1] * tam, giro, `Total ${largo(recorrido(p), e)}`);
      break;
    }
    case "area":
      P(camino(p, true), { relleno: c, trazo: null, alfa: 0.15 });
      P(camino(p, true));
      if (p.length < 3) { lados(p); break; }
      if (a.cotas) lados(p, true);
      centrado(centro(p), [superficie(areaDe(p), e), `P ${largo(recorrido(p, true), e)}`]);
      break;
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
      P(camino(p));
      if (a.cotas) lados(p);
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
      rotulo(q[3], q[2], largo(an, e));
      rotulo(q[0], q[3], largo(al, e));
      if (Math.min(an, al) > Math.max(min, tam * 4)) centrado(centro(q), [superficie(an * al, e)]);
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
    case "texto": {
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
  if (a.tipo === "distancia" || a.tipo === "cadena") return { v: recorrido(a.pts) * e.porPt, u: e.unidad };
  if (a.tipo === "area") return { v: areaDe(a.pts) * e.porPt ** 2, u: e.unidad + "²", per: recorrido(a.pts, true) * e.porPt };
  return { v: 1, u: "ud" };
}
