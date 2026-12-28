// Leer un juego de planos: qué código y qué título lleva cada hoja, y dónde se
// nombran unas a otras. Solo texto y posiciones: aquí no hay nada de la pantalla.
//
// Una hoja leída es { t: [texto], q: Float32Array (8 por línea), pos } (ver motor.js),
// en puntos del PDF; `caja` es su recorte y su giro: [x0, y0, x1, y1, grados].

/** Mayúsculas y sin acentos, letra a letra (no cambia el largo: valen las posiciones). */
export const llano = (s) => (/^[\x20-\x7e]*$/.test(s) ? s.toUpperCase() : Array.from(s, (c) => {
  if (c < "\x7f") return c.toUpperCase();
  if (/[–—‐‑−]/.test(c)) return "-";
  const n = c.normalize("NFD")[0].toUpperCase();
  return n.length === 1 ? n : c;
}).join(""));
/** Un código sin separadores: «A-101», «a 101» y «A.101» son el mismo. */
export const clave = (s) => llano(s).replace(/[^A-Z0-9]/g, "");

const CODIGO = "[A-Z]{1,4}(?:[-_.][A-Z]{1,4}){0,2}[-_.]?\\d{1,4}(?:[-_.]\\d{1,3})?[A-Z]?";
const SOLO = new RegExp(`^${CODIGO}$`);
const HOJA = "(?:LAMINA|LAM|PLANO|HOJA|SHEET|DWG|DRAWING)";
const ROTULO = new RegExp(`^(?:(?:NUMERO|NUM|NRO|N)[°º.O]*\\s*(?:DE\\s*)?)?(?:${HOJA}|CODIGO|COD)\\b\\.?\\s*(?:(?:DE|DEL)\\s+(?:PLANO|LAMINA|HOJA)\\b)?\\s*(?:(?:NUMERO|NUMBER|NUM|NRO|NO|N)?[°º.]*)?\\s*[:.\\-#]*\\s*`);
const CON_ROTULO = new RegExp(ROTULO.source + `([A-Z]{1,4}(?:[-_. ][A-Z]{1,4}){0,2}[-_. ]?\\d{1,4}(?:[-_.]\\d{1,3})?[A-Z]?)$`);
const TITULO = /\b(PLANTAS?|PLAN|CORTES?|SECCION(ES)?|SECTIONS?|ELEVACION(ES)?|ELEVATIONS?|ALZADOS?|FACHADAS?|DETALLES?|DETAILS?|PLANO|CUADROS?|ESQUEMAS?|DIAGRAMAS?|ISOMETRICOS?|TECHOS?|CUBIERTAS?|CIMENTACION|CIMIENTOS|LOSAS?|ALIGERADOS?|INSTALACIONES|DISTRIBUCION|UBICACION|EMPLAZAMIENTO|TOPOGRAFICO|LISTADO|INDICE|LEYENDA|SCHEDULE|NOTES|ESPECIFICACIONES|DESAGUE|AGUA|ALUMBRADO|TOMACORRIENTES|ESTRUCTURAS?|ARQUITECTURA)\b/;

const lado = (q, i, a, b) => Math.hypot(q[i * 8 + b * 2] - q[i * 8 + a * 2], q[i * 8 + b * 2 + 1] - q[i * 8 + a * 2 + 1]);
export const alto = (q, i) => lado(q, i, 0, 3);
export const largo = (q, i) => lado(q, i, 0, 1);
export const centro = (q, i) => [(q[i * 8] + q[i * 8 + 4]) / 2, (q[i * 8 + 1] + q[i * 8 + 5]) / 2];
/** Un punto de la hoja como se ve, de 0 a 1 desde arriba a la izquierda. */
export function relativo([x0, y0, x1, y1, g], [x, y]) {
  const u = (x - x0) / (x1 - x0 || 1), v = (y - y0) / (y1 - y0 || 1);
  return g === 90 ? [v, u] : g === 180 ? [1 - u, v] : g === 270 ? [1 - v, 1 - u] : [u, 1 - v];
}

/** Lo que podría ser el código de una hoja, con sus puntos. */
function candidatos(h, caja) {
  const r = [], rotulos = [], veces = new Map();
  h.t.forEach((t, i) => {
    if (t.length > 40) return;
    const T = llano(t).trim(), m = T.match(CON_ROTULO);
    if (m) return r.push({ i, codigo: t.trim().slice(-m[1].length), puntos: 5, h: alto(h.q, i) });
    if (T.length <= 26 && ROTULO.test(T) && !T.replace(ROTULO, "")) return rotulos.push(i);
    if (SOLO.test(T)) {
      const c = clave(T);
      veces.set(c, (veces.get(c) ?? 0) + 1);
      r.push({ i, codigo: t.trim(), puntos: 0, h: alto(h.q, i) });
    }
  });
  const hm = r.reduce((m, c) => Math.max(m, c.h), 0) || 1;
  for (const c of r) {
    const p = centro(h.q, c.i), [u, v] = relativo(caja, p);
    c.u = u; c.v = v;
    if (!c.puntos) for (const k of rotulos) {
      const z = centro(h.q, k);
      if (Math.hypot(z[0] - p[0], z[1] - p[1]) < 5 * Math.max(c.h, alto(h.q, k)) + largo(h.q, c.i) / 2) { c.puntos = 3; break; }
    }
    // Suele ser lo más grande de su clase y estar abajo a la derecha.
    c.puntos += (2 * c.h) / hm + 2 * (1 - Math.min(1, Math.hypot(1 - u, 1 - v))) + (u > 0.75 || v > 0.8 ? 1 : 0);
    c.puntos += /[-_.]/.test(c.codigo) || /\d\d/.test(c.codigo) ? 1 : -2;
    if (veces.get(clave(c.codigo)) > 2) c.puntos -= 1.5; // un eje o una marca repetida
  }
  return r;
}

/** Trabajo que se puede ir haciendo según se lee cada hoja. */
export const preparar = (h, caja) => (h.candidatos ??= candidatos(h, caja));

/** Título de la hoja: lo más grande que parezca un título, mejor si está junto al código. */
function titular(h, caja, cod) {
  const k = cod?.i ?? -1;
  h.titulos ??= new Map();
  if (!h.titulos.has(k)) h.titulos.set(k, buscarTitulo(h, caja, cod));
  return h.titulos.get(k);
}
function buscarTitulo(h, caja, cod) {
  let mejor = null, hm = 0;
  h.t.forEach((t, i) => { if (/\p{L}{3}/u.test(t)) hm = Math.max(hm, alto(h.q, i)); });
  h.t.forEach((t, i) => {
    const T = llano(t);
    if (i === cod?.i || T.length > 90 || !/[A-Z]{4}/.test(T) || /^(ESCALA|ESC|SCALE|FECHA|DATE)\b/.test(T) || !T.replace(ROTULO, "")) return;
    let n = (2 * alto(h.q, i)) / hm + (TITULO.test(T) ? 2 : 0);
    if (cod) { const [u, v] = relativo(caja, centro(h.q, i)); if (Math.abs(u - cod.u) < 0.22 && Math.abs(v - cod.v) < 0.25) n += 1.5; }
    if (!mejor || n > mejor.n) mejor = { n, t: t.trim() };
  });
  return mejor?.t ?? "";
}

/** El texto que cae en una zona de la hoja ([u0, v0, u1, v1], de 0 a 1). */
export function enZona(h, caja, [u0, v0, u1, v1]) {
  const r = [];
  h.t.forEach((t, i) => { const [u, v] = relativo(caja, centro(h.q, i)); if (u >= u0 && u <= u1 && v >= v0 && v <= v1) r.push({ i, t: t.trim(), u, v, h: alto(h.q, i) }); });
  return r;
}

/** Código y título de cada hoja de un PDF: [{ codigo, titulo }]. `hojas[p]` puede faltar.
 *  `zona`: dónde está el código en el cajetín, si se ha señalado. `indice`: marcadores del PDF. */
export function identificar({ nombre, hojas, cajas, zona, indice = [] }) {
  const n = hojas.length, C = hojas.map((h, p) => (h ? preparar(h, cajas(p)) : []));
  // En un juego de planos el cajetín no se mueve: el código cae en el mismo sitio en
  // todas las hojas y en cada una es distinto (si es el mismo, será el del proyecto).
  const PASO = 40, sitios = new Map(), de = (c) => [Math.round(c.u * PASO), Math.round(c.v * PASO)];
  C.forEach((L, p) => L.forEach((c) => {
    const [a, b] = de(c), k = a * 1000 + b;
    if (!sitios.has(k)) sitios.set(k, []);
    sitios.get(k).push([p, clave(c.codigo)]);
  }));
  const leidas = hojas.filter(Boolean).length;
  const marcas = new Map(); // códigos que el índice del PDF da a cada hoja
  for (const m of indice) {
    const p = m.destino?.hoja, x = llano(m.titulo).trim().match(new RegExp(`^${CODIGO}(?=$|[\\s:_–-])`));
    if (p != null && x && !marcas.has(p)) marcas.set(p, { codigo: m.titulo.trim().slice(0, x[0].length), titulo: m.titulo.trim().slice(x[0].length).replace(/^[\s:._–-]+/, "") });
  }
  const delNombre = n === 1 ? llano(nombre.replace(/\.pdf$/i, "")).match(new RegExp(`(?:^|[^A-Z0-9])(${CODIGO})(?![A-Z0-9])`)) : null;
  return hojas.map((h, p) => {
    const marca = marcas.get(p);
    if (!h) return { codigo: marca?.codigo ?? "", titulo: marca?.titulo ?? "" };
    const caja = cajas(p);
    if (zona) {
      const z = enZona(h, caja, zona).sort((a, b) => b.h - a.h || a.u - b.u);
      const con = z.find((x) => SOLO.test(llano(x.t))) ?? z.find((x) => /\d/.test(x.t) && x.t.length <= 24);
      if (con) return { codigo: con.t.replace(/^.*[:]\s*/, ""), titulo: marca?.titulo || titular(h, caja, con) };
    }
    let mejor = null;
    for (const c of C[p]) {
      let x = c.puntos;
      if (leidas > 1) {
        const [a, b] = de(c), en = new Set(), cods = new Set();
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [q, k] of sitios.get((a + i) * 1000 + b + j) ?? []) { en.add(q); cods.add(k); }
        if (en.size > 1) x += cods.size >= en.size / 2 ? (5 * (en.size - 1)) / (leidas - 1) : -3;
      }
      if (marca && clave(marca.codigo) === clave(c.codigo)) x += 6;
      if (delNombre && clave(delNombre[1]) === clave(c.codigo)) x += 4;
      if (!mejor || x > mejor.x) mejor = { ...c, x };
    }
    if (mejor && mejor.x < 4.5) mejor = null;
    const codigo = mejor?.codigo ?? marca?.codigo ?? delNombre?.[1] ?? "";
    return { codigo, titulo: marca?.titulo || titular(h, caja, mejor) };
  });
}

/** ¿Demasiado corto para fiarse de él suelto? («P1» también puede ser una puerta.) */
const corto = (c) => !/[-_.]/.test(c) && c.replace(/\D/g, "").length < 2;
const MANDA = /(?:^|[^A-Z])(?:VER|VEASE|SEE|REF|SEGUN|EN|LAMINA|LAM|PLANO|HOJA|SHEET|DWG|DRAWING)\b[\s.:]*(?:(?:EN|EL|LA|PLANO|LAMINA|LAM|HOJA|SHEET|DWG|DETALLE|DET)\b[\s.:]*)*(?:N[°º.O]*\s*)?$/;
const NUMERO = /(?:^|[^A-Z0-9])(\d{1,3}[A-Z]?|[A-Z]\d?)\s*[/\\]\s*$/, GUION = /(?:^|[^A-Z0-9.])(\d{1,2})\s*-\s*$/;

/** Prepara la búsqueda de los códigos de `codigos` ([{ codigo, … }]) en un texto. */
export function buscadorDeCodigos(codigos) {
  const por = new Map();
  for (const c of codigos) {
    const k = clave(c.codigo);
    if (k.length < 2) continue;
    if (!por.has(k)) por.set(k, []);
    por.get(k).push(c);
  }
  // Cada código, con sus separadores opcionales; los largos primero («A-101.1» antes que «A-101»).
  const patron = [...por.keys()].sort((a, b) => b.length - a.length).map((k) => (k.match(/[A-Z]+|\d+/g) ?? []).join("[-_. ]?"));
  const deCodigo = [...por].map(([k, l]) => [k, l[0].codigo]);
  // Entre dos grupos de cifras el separador no es opcional: «1.01» no es «101».
  for (const [k, c] of deCodigo) {
    const p = llano(c).match(/[A-Z]+|\d+/g) ?? [], viejo = (k.match(/[A-Z]+|\d+/g) ?? []).join("[-_. ]?"), i = patron.indexOf(viejo);
    if (i >= 0) patron[i] = p.map((x, j) => (j ? (/\d$/.test(p[j - 1]) && /^\d/.test(x) ? "[-_. ]" : "[-_. ]?") : "") + x).join("");
  }
  return { por, re: patron.length ? new RegExp(patron.join("|"), "g") : null };
}

const ROTAS = /(?:(\d{1,3}[A-Z]?|[A-Z])\s*\/\s*|(?:VER|VEASE|SEE|REF|SEGUN)\b[\s.:]*(?:(?:EN|EL|LA|PLANO|LAMINA|LAM|HOJA|SHEET|DWG|DETALLE|DET|CORTE|SECCION)\b[\s.:]*)*(?:N[°º.O]*\s*)?)([A-Z]{1,3}[-.]\d{1,4}(?:[.-]\d{1,2})?[A-Z]?|[A-Z]{1,3}\d{2,4}[A-Z]?)(?![A-Z0-9])/g;
const PAGINAS = /(?:(?:VER|VEASE|SEE)\s+(?:EN\s+)?(?:LA\s+|EL\s+)?(?:PAGINA|PAG|PAGE|PG|HOJA|LAMINA|LAM|PLANO|SHEET)|(?:^|[^A-Z])(?:PAGINA|PAG|PAGE|PG))\b\.?\s*(?:N[°º.O]*\s*)?(\d{1,4})(?![\dA-Z.,/-])(?!\s*(?:DE|OF|\/)\s*\d)/g;

/** Referencias a otras hojas en la hoja `h` (leída con `pos`). `esta`: su código; `p`, su número; `n`, cuántas tiene su PDF.
 *  Cada una: { i, q (4 puntos), codigo, detalle, destinos: [los de `codigos`] | null, pagina }. */
export function referencias(h, { por, re }, esta, p, n) {
  const r = [], propia = clave(esta ?? "");
  h.t.forEach((t, i) => {
    const T = llano(t), pos = h.pos[i], hasta = [];
    if (T.length !== t.length || !/\d/.test(T)) return;
    const poner = (a, b, x) => {
      if (hasta.some(([c, d]) => a < d && b > c)) return;
      hasta.push([a, b]);
      r.push({ i, a, b, q: tramo(h.q, i, pos[a] / 1000, (pos[b] ?? 1000) / 1000), h: alto(h.q, i), ...x });
    };
    if (re) {
      re.lastIndex = 0;
      for (let m; (m = re.exec(T));) {
        const a = m.index, b = a + m[0].length, antes = T.slice(0, a), k = clave(m[0]);
        if (/[A-Z0-9]$/.test(antes) || /[A-Z][-.]$/.test(antes) || /^[A-Z0-9]/.test(T.slice(b)) || /^[-.]\d/.test(T.slice(b))) { re.lastIndex = a + 1; continue; }
        const d = antes.match(NUMERO) ?? antes.match(GUION), todos = por.get(k) ?? [];
        if (k === propia || !todos.length) continue;
        if (corto(todos[0].codigo) && !d && !MANDA.test(antes)) continue;
        poner(d ? a - d[0].length + d[0].indexOf(d[1]) : a, b, { codigo: t.slice(a, b), detalle: d?.[1] ?? null, destinos: todos });
      }
    }
    ROTAS.lastIndex = 0;
    for (let m; (m = ROTAS.exec(T));) {
      const k = clave(m[2]), b = m.index + m[0].length, a = b - m[2].length;
      if (k === propia || por.has(k) || /[A-Z0-9]$/.test(T.slice(0, m.index))) continue;
      poner(m[1] ? m.index : a, b, { codigo: t.slice(a, b), detalle: m[1] ?? null, destinos: null });
    }
    PAGINAS.lastIndex = 0;
    for (let m; (m = PAGINAS.exec(T));) {
      const k = +m[1] - 1;
      if (k >= 0 && k < n && k !== p) poner(m.index + (/^[^A-Z]/.test(m[0]) ? 1 : 0), m.index + m[0].length, { codigo: "", detalle: null, destinos: null, pagina: k });
    }
  });
  // La burbuja de un detalle: el número arriba y el código de la hoja debajo.
  for (const x of r) {
    if (x.detalle || !x.destinos || x.a > 0 || x.b < h.t[x.i].length) continue;
    const [c, d] = [centro(h.q, x.i), [h.q[x.i * 8 + 6] - h.q[x.i * 8], h.q[x.i * 8 + 7] - h.q[x.i * 8 + 1]]], H = x.h || 1, up = [d[0] / H, d[1] / H];
    const j = h.t.findIndex((t, j) => {
      if (j === x.i || !/^(\d{1,3}[A-Z]?|[A-Z]\d?)$/.test(llano(t).trim())) return false;
      const e = centro(h.q, j), dx = e[0] - c[0], dy = e[1] - c[1], s = dx * up[0] + dy * up[1], l = Math.abs(dx * up[1] - dy * up[0]);
      return s > 0.4 * H && s < 3 * Math.max(H, alto(h.q, j)) && l < Math.max(H, largo(h.q, x.i) / 2);
    });
    if (j >= 0) { x.detalle = h.t[j].trim(); x.con = j; }
  }
  return r;
}

/** Trozo de una línea entre dos fracciones de su largo: sus 4 esquinas. */
function tramo(q, i, a, b) {
  const k = i * 8, P = (m, n, f) => [q[k + m * 2] + (q[k + n * 2] - q[k + m * 2]) * f, q[k + m * 2 + 1] + (q[k + n * 2 + 1] - q[k + m * 2 + 1]) * f];
  return [P(0, 1, a), P(0, 1, b), P(3, 2, b), P(3, 2, a)];
}
export const esquinas = (q, i) => tramo(q, i, 0, 1);

/** Dónde está el detalle `num` en la hoja `h`: la línea que lo titula, o -1. */
export function sitioDelDetalle(h, num) {
  const N = llano(num).replace(/^0+(?=\d)/, ""), con = new RegExp(`(?:^|\\s)(?:DETALLES?|DETAIL|DET|CORTES?|SECCION|SECTION|SEC|ELEVACION|ELEVATION|ALZADO|ESQUEMA)\\b\\.?\\s*(?:N[°º.O]*\\s*)?0*${N}(?![A-Z0-9])(?!\\s*/)`), solo = new RegExp(`^0*${N}$`);
  let mejor = -1, puntos = 0;
  h.t.forEach((t, i) => {
    const T = llano(t).trim(), H = alto(h.q, i);
    let x = con.test(T) ? 3 * H : 0;
    if (!x && solo.test(T)) {
      // Si debajo lleva un código de hoja, es otra llamada y no el título.
      const c = centro(h.q, i);
      const llama = h.t.some((s, j) => { if (!SOLO.test(llano(s).trim()) || !/\d\d/.test(s)) return false; const e = centro(h.q, j); return Math.hypot(e[0] - c[0], e[1] - c[1]) < 3 * H; });
      if (!llama) x = H;
    }
    if (x > puntos) { puntos = x; mejor = i; }
  });
  return mejor;
}

/** Líneas que contienen `texto` (o que son justo eso, con `exacto`). */
export function lineasCon(h, texto, exacto) {
  const T = llano(texto).replace(/\s+/g, " ").trim(), r = [];
  if (!T) return r;
  h.llanas ??= h.t.map((t) => llano(t).replace(/\s+/g, " ").trim());
  h.llanas.forEach((L, i) => {
    const k = L.indexOf(T);
    if (k < 0) return;
    if (!exacto || L === T || (!/[A-Z0-9]/.test(L[k - 1] ?? " ") && !/[A-Z0-9]/.test(L[k + T.length] ?? " "))) r.push(i);
  });
  return r;
}

/** Línea de texto bajo un punto de la hoja (con holgura `k`, en puntos), o -1. */
export function lineaEn(h, [x, y], k = 0) {
  const { q } = h;
  let mejor = -1, d = Infinity;
  for (let i = 0; i < h.t.length; i++) {
    const j = i * 8, ax = q[j + 2] - q[j], ay = q[j + 3] - q[j + 1], bx = q[j + 6] - q[j], by = q[j + 7] - q[j + 1], dx = x - q[j], dy = y - q[j + 1];
    const A = Math.hypot(ax, ay) || 1, B = Math.hypot(bx, by) || 1, s = (dx * ax + dy * ay) / A, t = (dx * bx + dy * by) / B;
    if (s < -k || s > A + k || t < -k || t > B + k) continue;
    const f = Math.max(0, -s, s - A) + Math.max(0, -t, t - B) + B * 1e-3; // la más pequeña, si hay dos
    if (f < d) { d = f; mejor = i; }
  }
  return mejor;
}
export const dentro = (q, [x, y], k = 0) => lineaEn({ t: [""], q: q.flat() }, [x, y], k) === 0;
