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

/** Los grupos de letras o de cifras de un texto en mayúsculas: [{ x, a, b, s }], donde `s`
 *  es lo que lo separa del anterior («A_101-R0» → A, 101 con «_», R con «-», 0 con «»). */
function grupos(T) {
  const r = [], re = /[A-Z]+|\d+/g;
  for (let m, b = 0; (m = re.exec(T)); b = re.lastIndex) r.push({ x: m[0], a: m.index, b: re.lastIndex, s: r.length ? T.slice(b, m.index) : "^" });
  return r;
}
const cifras = (x) => x >= "0" && x < ":";
const llave = (G) => G.map((g, i) => (cifras(g.x) ? (i && cifras(G[i - 1].x) ? "." : "") + g.x.replace(/^0+(?=\d)/, "") : (i && !cifras(G[i - 1].x) ? "." : "") + g.x)).join("");
/** Un código sin separadores ni ceros de relleno, pero sin juntar grupos: «A-01», «A_1» y «A01»
 *  son el mismo, y «1.01» no es «101». */
export const canon = (s) => llave(grupos(llano(s)));

const PALABRA_HOJA = /^(LAMINA|LAM|PLANO|HOJA|SHEET|DWG|DRAWING|CODIGO|COD|ARCHIVO|FILE|DETALLE|DET|CORTE|VER|PAG|PAGINA)$/;
/** Lo que tiene forma de código dentro de un texto en mayúsculas: [{ a, b }]. Grupos cortos unidos
 *  por «-», «_» o «.», con letras y cifras («2024_HRG_ARQ_A_101»); no entran las palabras de
 *  alrededor, la revisión ni la extensión del archivo. */
export function codigosEn(T) {
  const G = grupos(T), r = [];
  for (let i = 0; i < G.length;) {
    let j = i + 1;
    while (j < G.length && /^[-_.]?$/.test(G[j].s)) j++;
    let a = i, b = j;
    i = j;
    const suelto = (k) => /[-_.]/.test(G[k]?.s ?? "") || k >= j;
    // Por detrás: extensión, revisión y palabras («…_REV01.dwg», «…_PLANTA_BAJA»).
    let k = a;
    while (k < b && (cifras(G[k].x) || G[k].x.length <= 4) && !(k > a && PALABRA_HOJA.test(G[k].x))) k++;
    if (k === a) { // empieza por una palabra: «PLANTA_A_101», «LAMINA_ARQ_01»
      while (k < b && !cifras(G[k].x) && (G[k].x.length > 4 || PALABRA_HOJA.test(G[k].x))) k++;
      if (k === b || !suelto(k)) continue;
      a = k;
      while (k < b && (cifras(G[k].x) || G[k].x.length <= 4)) k++;
    } else if (PALABRA_HOJA.test(G[a].x) && a + 1 < b && suelto(a + 1)) a++;
    if (k < b && !suelto(k)) continue; // «12345METROS»
    b = k;
    if (b - a > 2 && /^(DWG|PDF|DGN|RVT|DXF)$/.test(G[b - 1].x)) b--;
    const revision = () => { if (b - a > 3 && cifras(G[b - 1].x) && /^(R|REV|V)$/.test(G[b - 2].x) && /[-_.]/.test(G[b - 2].s)) b -= 2; };
    revision();
    while (b > a && !cifras(G[b - 1].x) && /[-_.]/.test(G[b - 1].s) && b - a > 2) b--; // «A_101_PISO»
    revision(); // «ARQ-08_V01_XYZ-CORTES»
    const L = G.slice(a, b);
    if (L.length < 2 || L.length > 10 || !L.some((g) => cifras(g.x)) || L.every((g) => cifras(g.x))) continue;
    r.push({ a: L[0].a, b: L.at(-1).b });
  }
  return r;
}
/** ¿Es una medida, una fecha o algo así, y no un código? */
const RARO = /^(?:\d+(?:[.]\d+)?(?:M|MM|CM|KG|KN|M2|M3|PSI|KVA|KW|HP|V|W|A)|(?:R|REV|V|NO|NRO|ESC)\.?\d+|(?:N|H|HT|L|E|S|Z)\.?[1-9]\d?|\d+[-_.](?:ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|SET|OCT|NOV|DIC|JAN|APR|AUG|DEC)[-_.]\d+)$/;

const HOJA = "(?:LAMINA|LAM|PLANO|HOJA|SHEET|DWG|DRAWING)";
const ROTULO = new RegExp(`^(?:(?:NUMERO|NUM|NRO|N)[°º.O]*\\s*(?:DE\\s*)?)?(?:${HOJA}|CODIGO|COD)\\b\\.?\\s*(?:(?:DE|DEL)\\s+(?:PLANO|LAMINA|HOJA)\\b)?\\s*(?:(?:NUMERO|NUMBER|NUM|NRO|NO|N)?[°º.]*)?\\s*[:.\\-#]*\\s*`);
const CON_ROTULO = new RegExp(ROTULO.source + `([A-Z]{1,4}(?:[-_. ][A-Z]{1,4}){0,2}[-_. ]?\\d{1,4}(?:[-_.]\\d{1,3})?[A-Z]?)$`);
const ROTULO_FIN = /(?:l[aá]mina|plano|hoja|sheet|c[oó]digo|archivo|file)\s*(?:n[°º.o]*)?\s*[:.\-#]*\s*$/i;
const TITULO = /\b(PLANTAS?|PLAN|CORTES?|SECCION(ES)?|SECTIONS?|ELEVACION(ES)?|ELEVATIONS?|ALZADOS?|FACHADAS?|DETALLES?|DETAILS?|PLANO|CUADROS?|VISTAS?|RENDERS?|PERSPECTIVAS?|ACABADOS|ESQUEMAS?|DIAGRAMAS?|ISOMETRICOS?|TECHOS?|CUBIERTAS?|CIMENTACION|CIMIENTOS|LOSAS?|ALIGERADOS?|INSTALACIONES|DISTRIBUCION|UBICACION|EMPLAZAMIENTO|TOPOGRAFICO|LISTADO|INDICE|LEYENDA|SCHEDULE|NOTES|ESPECIFICACIONES|DESAGUE|AGUA|ALUMBRADO|TOMACORRIENTES|ESTRUCTURAS?|ARQUITECTURA)\b/;

/** Solo el nombre de la especialidad: está en el cajetín, pero no es el título de la hoja. */
const ESPECIALIDAD = /^(?:ARQUITECTURA|ESTRUCTURAS?|TOPOGRAFIA|(?:INSTALACIONES\s+)?(?:ELECTRICAS?|SANITARIAS?|MECANICAS?|GAS|ELECTRICIDAD)|INSTALACIONES)$/;

const lado = (q, i, a, b) => Math.hypot(q[i * 8 + b * 2] - q[i * 8 + a * 2], q[i * 8 + b * 2 + 1] - q[i * 8 + a * 2 + 1]);
export const alto = (q, i) => lado(q, i, 0, 3);
export const largo = (q, i) => lado(q, i, 0, 1);
export const centro = (q, i) => [(q[i * 8] + q[i * 8 + 4]) / 2, (q[i * 8 + 1] + q[i * 8 + 5]) / 2];
/** Un punto de la hoja como se ve, de 0 a 1 desde arriba a la izquierda. */
export function relativo([x0, y0, x1, y1, g], [x, y]) {
  const u = (x - x0) / (x1 - x0 || 1), v = (y - y0) / (y1 - y0 || 1);
  return g === 90 ? [v, u] : g === 180 ? [1 - u, v] : g === 270 ? [1 - v, 1 - u] : [u, 1 - v];
}

/** Rótulos cuyo código no es el de la hoja. */
const DE_OTRO = /(?:PROYECTO|PROJECT|CONTRATO|EXPEDIENTE|CLIENTE|PROPIETARIO|LICITACION|REGISTRO|REVISION|FECHA|DATE|TELEFONO|TELF?|RUC|CUI|SNIP|CAP|CIP|NORMA|VER|VEASE|SEE|SEGUN|REF|REFERENCIA|VIENE DE|CONTINUA EN)[\s:.°º#-]*(?:N[°º.O]*\s*)?(?:EN\s+)?$/;
/** Lo que podría ser el código de una hoja, con sus puntos. */
function candidatos(h, caja) {
  const r = [], rotulos = [], veces = new Map();
  const con = (i, a, b, puntos, mas) => {
    const t = h.t[i], L = t.length || 1, k = i * 8, f = (a + b) / 2 / L;
    const c = { i, a, b, codigo: t.slice(a, b), puntos, h: alto(h.q, i), ...mas };
    c.p = [(h.q[k] + (h.q[k + 2] - h.q[k]) * f + h.q[k + 6] + (h.q[k + 4] - h.q[k + 6]) * f) / 2, (h.q[k + 1] + (h.q[k + 3] - h.q[k + 1]) * f + h.q[k + 7] + (h.q[k + 5] - h.q[k + 7]) * f) / 2];
    c.ancho = largo(h.q, i) * (b - a) / L;
    const x = clave(c.codigo);
    veces.set(x, (veces.get(x) ?? 0) + 1);
    r.push(c);
  };
  h.t.forEach((t, i) => {
    if (t.length > 140) return;
    const T = llano(t);
    if (T.length !== t.length) return;
    const x = T.trim(), a0 = T.indexOf(x);
    if (x.length <= 40) {
      const m = x.match(CON_ROTULO);
      if (m && !DE_OTRO.test(x.slice(0, x.length - m[1].length))) return con(i, a0 + x.length - m[1].length, a0 + x.length, 5);
      if (x.length <= 26 && ROTULO.test(x) && !x.replace(ROTULO, "")) return rotulos.push(i);
      if (/^REV[-_. ]?\d+$/.test(x)) return;
      if (SOLO.test(x)) return con(i, a0, a0 + x.length, 0);
      if (/^\d{1,3}$/.test(x)) return con(i, a0, a0 + x.length, -2, { numero: true });
    }
    // Dentro de otro texto: «A-101 PLANTA BAJA», «ARCHIVO: 2024_ARQ_A_101_R0.dwg».
    if (!/\d/.test(T)) return;
    const L = codigosEn(T), rot = ROTULO.test(x);
    L.forEach((c, k) => {
      const s = T.slice(c.a, c.b), solo = c.a === a0 && c.b === a0 + x.length;
      if (RARO.test(s) || (!solo && !/\d\d/.test(s)) || DE_OTRO.test(T.slice(0, c.a))) return;
      con(i, c.a, c.b, rot && !k ? 3.5 : solo ? 0 : c.a === a0 || !k && /[:]\s*$/.test(T.slice(0, c.a)) ? -0.5 : -1.5, { dentro: !solo });
    });
  });
  const hm = r.reduce((m, c) => Math.max(m, c.numero ? 0 : c.h), 0) || 1;
  for (const c of r) {
    const p = c.p, [u, v] = relativo(caja, p);
    c.u = u; c.v = v;
    if (c.puntos <= 0) for (const k of rotulos) {
      const z = centro(h.q, k);
      if (Math.hypot(z[0] - p[0], z[1] - p[1]) < 5 * Math.max(c.h, alto(h.q, k)) + c.ancho / 2) { c.puntos += 3; c.junto = true; break; }
    }
    // Suele ser lo más grande de su clase y estar abajo a la derecha.
    c.puntos += (2 * Math.min(c.h, hm)) / hm + 2 * (1 - Math.min(1, Math.hypot(1 - u, 1 - v))) + (u > 0.75 || v > 0.8 ? 1 : 0);
    if (!c.numero) c.puntos += /[-_.]/.test(c.codigo) || /\d\d/.test(c.codigo) ? 1 : -2;
    if (/^[A-Z]+[-_. ]?(?:19|20)\d\d$/.test(llano(c.codigo))) c.puntos -= 2; // «PRY-2024»
    if (veces.get(clave(c.codigo)) > 2) c.puntos -= 1.5; // un eje o una marca repetida
  }
  // Un número suelto solo puede ser el código si lo dice un rótulo («LÁMINA: 05»).
  const v = r.filter((c) => !c.numero || c.junto);
  return v.length > 400 ? v.sort((a, b) => b.puntos - a.puntos).slice(0, 400) : v;
}

/** Trabajo que se puede ir haciendo según se lee cada hoja. */
export const preparar = (h, caja) => (h.candidatos ??= candidatos(h, caja));

/** Título de la hoja: lo más grande que parezca un título, mejor si está junto al código. */
function titular(h, caja, cod) {
  if (cod?.dentro) {
    const t = h.t[cod.i], T = llano(t), d = t.slice(cod.b).replace(/^[\s:._–—-]+/, "").trim(), a = t.slice(0, cod.a).replace(ROTULO_FIN, "").replace(/[\s:._–—-]+$/, "").trim();
    for (const x of [d, a]) if (/[A-Z]{4}/.test(llano(x)) && !/\.(DWG|PDF|DGN|RVT|DXF)\b/.test(T) && !/[_]/.test(x)) return x;
  }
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
    if (i === cod?.i || /^(PROYECTO|PROJECT|CLIENTE|PROPIETARIO|OBRA|ARCHIVO|FILE)\b\s*:/.test(T) || T.length > 90 || !/[A-Z]{4}/.test(T) || /^(ESCALA|ESC|SCALE|FECHA|DATE)\b/.test(T) || !T.replace(ROTULO, "")) return;
    let n = (2 * alto(h.q, i)) / hm + (TITULO.test(T) && !ESPECIALIDAD.test(T.trim()) ? 2 : 0);
    if (cod) { const [u, v] = relativo(caja, centro(h.q, i)); if (Math.abs(u - cod.u) < 0.22 && Math.abs(v - cod.v) < 0.25) n += 1.5; }
    if (!mejor || n > mejor.n) mejor = { n, i };
  });
  return mejor ? tituloEntero(h, mejor.i, cod) : "";
}
/** El título con sus otros renglones («Detalle de aberturas de» / «madera»): la misma letra,
 *  justo encima o debajo. Si son más de tres es un párrafo, y se deja el que era. */
function tituloEntero(h, i, cod) {
  const { q, t } = h, a = alto(q, i) || 1, w = largo(q, i) || 1;
  const x = [(q[i * 8 + 2] - q[i * 8]) / w, (q[i * 8 + 3] - q[i * 8 + 1]) / w], y = [(q[i * 8] - q[i * 8 + 6]) / a, (q[i * 8 + 1] - q[i * 8 + 7]) / a];
  const en = (j, d) => { const c = centro(q, j); return c[0] * d[0] + c[1] * d[1]; }, L = [i];
  const vale = (j) => {
    const T = llano(t[j]).trim(), b = largo(q, j) || 1;
    return j !== cod?.i && !L.includes(j) && /[A-Z]{2}/.test(T) && Math.abs(alto(q, j) / a - 1) < 0.04 && ((q[j * 8 + 2] - q[j * 8]) * x[0] + (q[j * 8 + 3] - q[j * 8 + 1]) * x[1]) / b > 0.99
      && !ESPECIALIDAD.test(T) && !/^(ESCALA|ESC|SCALE|FECHA|DATE|PROYECTO|PROJECT|CLIENTE|PROPIETARIO|OBRA|ARCHIVO|FILE|LAMINA|PLANO|HOJA|REVISION)\b/.test(T);
  };
  for (const s of [1, -1]) for (let k = i; ;) {
    const j = t.findIndex((_, j) => {
      const d = s * (en(j, y) - en(k, y));
      return d > 0.7 * a && d < 1.45 * a && Math.abs(en(j, x) - en(k, x)) < (largo(q, j) + largo(q, k)) / 2 && vale(j);
    });
    if (j < 0) break;
    if (s > 0) L.push(j); else L.unshift(j);
    if (L.length > 3) return t[i].trim();
    k = j;
  }
  return L.map((j) => t[j].trim()).join(" ").replace(/\s+/g, " ");
}

/** Los textos que tocan una zona de la hoja ([u0, v0, u1, v1], de 0 a 1), con la parte que cae dentro. */
export function enZona(h, caja, [u0, v0, u1, v1]) {
  const r = [];
  h.t.forEach((t, i) => {
    const [a, b, c, d] = esquinas(h.q, i).map((p) => relativo(caja, p)), P = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], Q = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], n = t.length;
    let x = n, y = -1;
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, u = P[0] + (Q[0] - P[0]) * f, v = P[1] + (Q[1] - P[1]) * f;
      if (u >= u0 && u <= u1 && v >= v0 && v <= v1) { x = Math.min(x, k); y = k; }
    }
    if (y < 0) return;
    const f = (x + y + 1) / 2 / n, s = t.slice(x, y + 1);
    r.push({ i, a: x + (s.length - s.trimStart().length), t: s.trim(), u: P[0] + (Q[0] - P[0]) * f, v: P[1] + (Q[1] - P[1]) * f, h: alto(h.q, i) });
  });
  return r.filter((x) => x.t);
}
/** El código que hay en la zona señalada: suelto, dentro de otro texto o repartido en casillas. */
function codigoEnZona(h, caja, zona) {
  const Z = enZona(h, caja, zona).sort((a, b) => b.h - a.h || a.u - b.u);
  for (const z of Z) if (SOLO.test(llano(z.t))) return { ...z, codigo: z.t };
  for (const z of Z) {
    // La palabra entera, aunque el recuadro la corte por un lado.
    const T = llano(h.t[z.i]), c = codigosEn(T).filter((c) => c.a < z.a + z.t.length && c.b > z.a && !RARO.test(T.slice(c.a, c.b)))[0];
    if (c) return { ...z, codigo: h.t[z.i].slice(c.a, c.b), a: c.a, b: c.b, dentro: true };
  }
  const L = [...Z].sort((a, b) => (Math.abs(a.v - b.v) > 0.01 ? a.v - b.v : a.u - b.u)).filter((z) => /^[A-Z0-9][-A-Z0-9_.]{0,7}$|^[-_.]$/.test(llano(z.t)));
  if (L.length > 1 && L.length < 8) {
    const x = L.map((z) => z.t).join("-").replace(/-*([-_.])-*/g, "$1");
    if (/\d/.test(x)) return { ...L[0], codigo: x };
  }
  const z = Z.find((z) => /\d/.test(z.t) && z.t.length <= 24);
  return z ? { ...z, codigo: z.t.replace(/^.*[:]\s*/, "") } : null;
}

/** ¿Es `b` el código `a`, o su parte final o principal? («2024_ARQ_A_101» contiene «A-101».) */
const contiene = (a, b) => { const A = "." + canon(a) + ".", B = canon(b); return B.length > 1 && (A === `.${B}.` || (/\d/.test(B) && /[A-Z]/.test(B) && partes(a).has(B))); };
/** Todos los trozos seguidos de un código que podrían nombrarlo: letras primero y cifras al final. */
function partes(codigo) {
  const G = grupos(llano(codigo)), r = new Set();
  for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) if (!cifras(G[i].x) && (!i || G[i].s) && (cifras(G[j].x) || cifras(G[j - 1].x)) && (j + 1 === G.length || G[j + 1].s)) r.add(llave(G.slice(i, j + 1)));
  return r;
}

/** Código y título de cada hoja de un PDF: [{ codigo, titulo }]. `hojas[p]` puede faltar.
 *  `zona`: dónde está el código en el cajetín, si se ha señalado. `indice`: marcadores del PDF.
 *  `nombres`: el del archivo de cada hoja, si es un juego de PDF de una sola hoja. */
export function identificar({ nombre, hojas, cajas, zona, indice = [], nombres }) {
  const n = hojas.length, C = hojas.map((h, p) => (h ? preparar(h, cajas(p)) : []));
  // En un juego de planos el cajetín no se mueve: el código cae en el mismo sitio en
  // todas las hojas y en cada una es distinto (si es el mismo, será el del proyecto).
  const PASO = 40, sitios = new Map(), de = (c) => [Math.round(c.u * PASO), Math.round(c.v * PASO)];
  C.forEach((L, p) => L.forEach((c) => {
    const [a, b] = de(c), k = a * 1000 + b;
    if (!sitios.has(k)) sitios.set(k, []);
    sitios.get(k).push([p, clave(c.codigo)]);
  }));
  const leidas = hojas.filter(Boolean).length, vistos = new Map();
  /** Puntos por estar en un sitio (y sus vecinos) con un código distinto en cada hoja. */
  function delSitio(a, b) {
    const s = a * 1000 + b;
    if (!vistos.has(s)) {
      const en = new Set(), cods = new Set();
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [q, k] of sitios.get((a + i) * 1000 + b + j) ?? []) { en.add(q); cods.add(k); }
      vistos.set(s, en.size < 2 ? 0 : cods.size >= en.size / 2 ? (5 * (en.size - 1)) / (leidas - 1) : -3);
    }
    return vistos.get(s);
  }
  const marcas = new Map(); // códigos que el índice del PDF da a cada hoja
  for (const m of indice) {
    const p = m.destino?.hoja, t = m.titulo.trim(), T = llano(t), x = T.length === t.length ? codigosEn(T).find((c) => !RARO.test(T.slice(c.a, c.b)) && (!c.a || /\d\d/.test(T.slice(c.a, c.b)))) : null;
    if (p != null && x && !marcas.has(p)) marcas.set(p, { codigo: t.slice(x.a, x.b), titulo: (t.slice(x.b).replace(/^[\s:._–-]+/, "") || t.slice(0, x.a).replace(ROTULO_FIN, "").replace(/[\s:._–-]+$/, "")) });
  }
  const delNombre = (x) => { const N = llano(x.replace(/\.pdf$/i, "")); return codigosEn(N).map((c) => N.slice(c.a, c.b)).find((c) => !RARO.test(c)); };
  const F = hojas.map((h, p) => {
    const marca = marcas.get(p);
    const enNombre = nombres ? delNombre(nombres[p]) : n === 1 ? delNombre(nombre) : null;
    if (!h) return { codigo: marca?.codigo ?? "", titulo: marca?.titulo ?? "" };
    const caja = cajas(p);
    if (zona) {
      const con = codigoEnZona(h, caja, zona);
      if (con) return { codigo: con.codigo, titulo: marca?.titulo || titular(h, caja, con), en: { u: con.u, v: con.v, h: con.h } };
    }
    let mejor = null;
    for (const c of C[p]) {
      let x = c.puntos;
      if (leidas > 1) {
        x += delSitio(...de(c));
      }
      if (marca && contiene(marca.codigo, c.codigo)) x += 6;
      if (enNombre && contiene(enNombre, c.codigo)) x += 4;
      if (!mejor || x > mejor.x) mejor = { ...c, x };
    }
    if (mejor && mejor.x < (mejor.dentro ? 5.5 : 4.5)) mejor = null;
    const codigo = mejor?.codigo ?? marca?.codigo ?? enNombre ?? "";
    return { codigo, titulo: marca?.titulo || titular(h, caja, mejor), ...(mejor && { en: { u: mejor.u, v: mejor.v, h: mejor.h } }) };
  });
  return zona || nombres ? F : sinComun(F);
}

/** «2024_HRG_ARQ_A_101» → «ARQ_A_101»: fuera lo de delante que es igual en todas las hojas,
 *  mientras lleve cifras o quede un código con sus letras. */
function sinComun(F) {
  const L = F.filter((f) => f.codigo).map((f) => grupos(llano(f.codigo)));
  if (L.length < 2 || L.some((G) => G.length < 4)) return F;
  let n = 0;
  while (L.every((G) => G.length - n > 2 && G[n].x === L[0][n].x && /[-_.]/.test(G[n + 1].s))) n++;
  // Hasta el último grupo de cifras (el año, el nº de proyecto) y las siglas que lo siguen si quedan otras.
  let c = 0;
  for (let k = 0; k < n; k++) if (cifras(L[0][k].x)) c = k + 1;
  if (c && c < n && L.every((G) => !cifras(G[c].x) && !cifras(G[c + 1].x) && !cifras(G[c + 2]?.x ?? "0"))) c++;
  if (!c || L.some((G) => cifras(G[c].x) && !G.slice(c).some((g) => !cifras(g.x)))) return F;
  return F.map((f) => (f.codigo ? { ...f, codigo: f.codigo.slice(grupos(llano(f.codigo))[c].a) } : f));
}

/** Los otros códigos de cada hoja: en muchos cajetines, además del código oficial
 *  («7001-DC-K0447»), va el del dibujo («ARQ-28_V01»), y las notas citan ese. Se conocen
 *  porque en todas las hojas están a la misma distancia del código, con la misma letra, y en
 *  cada una son distintos. Una marca de puerta puede coincidir en unas pocas, pero no en tantas.
 *  `H`: [{ h, caja, codigo, en }] de todo el conjunto; devuelve una lista de códigos por hoja. */
export function otrosCodigos(H) {
  const DX = 4, DY = 1.5, NO = /^(?:(?:R|REV|V)[-_. ]?\d+[A-Z]?|A[0-5]|[\d.,]+\s?X\s?[\d.,]+.*)$/, sitios = new Map(), suyos = new Set(H.map((x) => canon(x.codigo ?? "")));
  // Con pocas hojas es fácil coincidir: solo se mira cerca del código.
  const n = H.filter((x) => x.h && x.en && x.codigo).length, pocas = Math.max(2, Math.min(3, n), 0.12 * n), [MX, MY] = n < 6 ? [40, 12] : [120, 60];
  const C = H.map(({ h, caja, codigo, en }, p) => {
    if (!h || !en || !codigo) return [];
    const g = caja[4] % 180 !== 0, W = Math.abs(caja[g ? 3 : 2] - caja[g ? 1 : 0]) / (en.h || 1), A = Math.abs(caja[g ? 2 : 3] - caja[g ? 0 : 1]) / (en.h || 1), r = [];
    for (const c of preparar(h, caja)) {
      const x = (c.u - en.u) * W, y = (c.v - en.v) * A;
      if (c.numero || Math.abs(x) > MX || Math.abs(y) > MY || NO.test(llano(c.codigo)) || !/\d\d|[-_.]/.test(c.codigo) || contiene(c.codigo, codigo) || contiene(codigo, c.codigo)) continue;
      const k = canon(c.codigo), a = Math.round(x / DX), b = Math.round(y / DY), s = `${a} ${b}`, l = c.h / en.h;
      if (suyos.has(k)) continue; // el de otra hoja («continúa en A-102»)
      if (!sitios.has(s)) sitios.set(s, []);
      sitios.get(s).push([p, k, l]);
      r.push({ codigo: c.codigo, k, a, b, l, d: Math.hypot(x, y) });
    }
    return r;
  });
  const vistos = new Map();
  /** En cuántas hojas hay un código en ese sitio y con esa letra, si casi todos son distintos. */
  const hojas = (a, b, l) => {
    const s = `${a} ${b} ${l.toFixed(2)}`;
    if (!vistos.has(s)) {
      const en = new Set(), cods = new Map();
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [p, k, m] of sitios.get(`${a + i} ${b + j}`) ?? []) if (Math.abs(m / l - 1) < 0.05) { en.add(p); cods.set(k, (cods.get(k) ?? new Set()).add(p)); }
      const repes = [...cods.values()].filter((x) => x.size > 1).length;
      vistos.set(s, en.size >= pocas && cods.size >= 0.8 * en.size && repes <= 0.2 * cods.size ? en.size : 0);
    }
    return vistos.get(s);
  };
  return C.map((L) => {
    const r = new Map();
    for (const c of L.map((c) => ({ ...c, n: hojas(c.a, c.b, c.l) })).filter((c) => c.n).sort((a, b) => b.n - a.n || a.d - b.d)) if (!r.size || (r.size < 2 && n > 5 && c.n > 0.8 * n && !r.has(c.k))) r.set(c.k, c.codigo);
    return [...r.values()];
  });
}

const MANDA = /(?:^|[^A-Z])(?:VER|VEASE|SEE|REF|SEGUN|EN|LAMINA|LAM|PLANO|HOJA|SHEET|DWG|DRAWING)(?![A-Z])[\s.:_]*(?:(?:EN|EL|LA|PLANO|LAMINA|LAM|HOJA|SHEET|DWG|DETALLE|DET)(?![A-Z])[\s.:_]*)*(?:N[°º.O]*\s*)?$/;
/** Que manda a una hoja sin ninguna duda (para los códigos que son solo un número). */
const MANDA_HOJA = /(?:^|[^A-Z])(?:LAMINA|LAM|PLANO|HOJA|SHEET|DWG|DRAWING)(?![A-Z])[\s.:_]*(?:N[°º.O]*\s*)?$/;
const NUMERO = /(?:^|[^A-Z0-9])(\d{1,3}[A-Z]?|[A-Z]\d?)\s*[/\\|]\s*$/, GUION = /(?:^|[^A-Z0-9._-])(\d{1,2})\s*[-_]\s*$/, DETALLE = /(?:DETALLE|DET|CORTE|SECCION|DETAIL|SECTION)[\s._-]*(?:N[°º.O]*\s*)?(\d{1,3}[A-Z]?|[A-Z]\d?)[\s_-]+(?:(?:EN|DE|VER|PLANO|LAMINA|LAM|HOJA)[\s_.-]+)*$/;

/** Prepara la búsqueda de los códigos de `codigos` ([{ codigo, … }]) en un texto. Cada hoja responde
 *  a su código entero y también a sus partes («PRY-ARQ-A-101» a «A-101») si no son de otra hoja. */
export function buscadorDeCodigos(codigos) {
  const por = new Map(), otros = new Map(), claves = new Set();
  for (const c of codigos) {
    const k = canon(c.codigo);
    if (!k || (k.length < 2 && !/^\d$/.test(k))) continue;
    if (!por.has(k)) por.set(k, []);
    por.get(k).push(c);
    claves.add(clave(c.codigo));
    for (const x of partes(c.codigo)) if (x !== k && !/^(R|REV|V)\d+$/.test(x)) {
      if (!otros.has(x)) otros.set(x, new Map());
      otros.get(x).set(k, c);
    }
  }
  for (const [x, m] of otros) if (m.size === 1 && !por.has(x) && /\d\d|\D\D/.test(x)) por.set(x, por.get([...m.keys()][0]));
  return { por, claves, max: Math.max(0, ...codigos.map((c) => grupos(llano(c.codigo)).length)) };
}

/** Los códigos conocidos que hay en `T`: [{ a, b, k, d, da }] (`d`: el detalle que se nombra delante). */
function codigosConocidos(T, { por, max }) {
  const G = grupos(T), r = [];
  for (let i = 0; i < G.length; i++) {
    let hay = null;
    for (let j = i, n = 1; n <= max && j < G.length; j++, n++) {
      if (n > 1 && !/^(?:\s?[-_.]\s?|\s)?$/.test(G[j].s)) break;
      const L = G.slice(i, j + 1), k = llave(L);
      if (por.has(k)) hay = { i, j, L, k };
    }
    if (!hay) continue;
    const { j, L, k } = hay, a = G[i].a, b = G[j].b, antes = T.slice(0, a), tras = T.slice(b), p = G[i - 1], q = G[j + 1];
    // No vale dentro de otra palabra («XA-101», «A-1012») ni si es la cola de otro código («CA-A-101», «A-101.3»).
    if (/[A-Z0-9]$/.test(antes) || (/^[A-Z0-9]/.test(tras) && !/^(?:REV|R|V)\.?\s?\d{1,2}(?!\d)/.test(tras))) continue;
    if (i && /^[-.]$/.test(G[i].s) && /^[A-Z]{1,2}$/.test(p.x) && !(i > 1 && /[-_.]/.test(p.s))) continue;
    if (q && /^[-.]$/.test(q.s) && /^\d{1,3}$/.test(q.x)) continue;
    let d = antes.match(NUMERO) ?? antes.match(DETALLE) ?? antes.match(GUION), manda = MANDA.test(antes);
    if (d && r.length && a - d[0].length + d[0].lastIndexOf(d[1]) < r.at(-1).b) d = null; // «E-01/E-02»: no es el detalle 01
    const todos = por.get(k), escrito = T.slice(a, b), num = (escrito.match(/\d+/g) ?? []).at(-1) ?? "";
    if (/^\d+$/.test(k)) { if (!MANDA_HOJA.test(antes) || /^\s*(?:DE|OF|\/)\s*\d/.test(tras)) continue; } // «LÁMINA 05»
    // Corto o escrito de otra manera, no hay que fiarse de él suelto («P1», «P 1» o «P-1» también pueden ser una puerta).
    else if (!d && !manda) {
      const corto = num.length < 2, ceros = !todos.some((c) => (llano(c.codigo).match(/\d+/g) ?? []).includes(num));
      if (corto && (ceros || !/[-_.]/.test(escrito) || /\s/.test(escrito))) continue;
      if (ceros && !/[-_.]/.test(escrito)) continue;
    }
    r.push({ a, b, k, d: d?.[1] ?? null, da: d ? a - d[0].length + d[0].lastIndexOf(d[1]) : a });
    i = j;
  }
  return r;
}

const ROTAS = /(?:(?<![A-Z0-9])(\d{1,3}[A-Z]?|[A-Z])\s*\/\s*|(?<![A-Z])(?:VER|VEASE|SEE|REF|SEGUN)(?![A-Z])[\s.:]*(?:(?:EN|EL|LA|PLANO|LAMINA|LAM|HOJA|SHEET|DWG|DETALLE|DET|CORTE|SECCION)(?![A-Z])[\s.:]*)*(?:N[°º.O]*\s*)?)((?:[A-Z]{2,4}[-_.]){0,2}[A-Z]{1,3}[-_.]\d{1,4}(?:[-_.]\d{1,2})?[A-Z]?|[A-Z]{1,3}\d{2,4}[A-Z]?)(?![A-Z0-9])/g;
const PAGINAS = /(?:(?:VER|VEASE|SEE)\s+(?:EN\s+)?(?:LA\s+|EL\s+)?(?:PAGINA|PAG|PAGE|PG|HOJA|LAMINA|LAM|PLANO|SHEET)|(?:^|[^A-Z])(?:PAGINA|PAG|PAGE|PG))\b\.?\s*(?:N[°º.O]*\s*)?(\d{1,4})(?![\dA-Z.,/-])(?!\s*(?:DE|OF|\/)\s*\d)/g;

/** Referencias a otras hojas en la hoja `h` (leída con `pos`). `esta`: su código (o la lista, si tiene varios); `p`, su número; `n`, cuántas tiene su PDF.
 *  Cada una: { i, q (4 puntos), codigo, detalle, destinos: [los de `codigos`] | null, pagina }. */
export function referencias(h, B, esta, p, n) {
  const { por } = B, r = [], propias = new Set([esta ?? ""].flat().map(canon));
  h.t.forEach((t, i) => {
    const T = llano(t), pos = h.pos[i], hasta = [];
    if (T.length !== t.length || !/\d/.test(T)) return;
    const poner = (a, b, x) => {
      if (hasta.some(([c, d]) => a < d && b > c)) return;
      hasta.push([a, b]);
      r.push({ i, a, b, q: tramo(h.q, i, pos[a] / 1000, (pos[b] ?? 1000) / 1000), h: alto(h.q, i), ...x });
    };
    for (const { a, b, k, d, da } of codigosConocidos(T, B)) {
      const todos = por.get(k);
      if (propias.has(k) || todos.some((c) => propias.has(canon(c.codigo)))) continue;
      poner(da, b, { codigo: t.slice(a, b), detalle: d, destinos: todos });
    }
    ROTAS.lastIndex = 0;
    for (let m; (m = ROTAS.exec(T));) {
      const k = canon(m[2]), b = m.index + m[0].length, a = b - m[2].length;
      if (propias.has(k) || por.has(k)) continue;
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
  // Un código se encuentra lo escriban como lo escriban: «A101», «A-101» o «A_101».
  const C = T.length <= 30 && /[A-Z]/.test(T) && /\d/.test(T) && !/\s\S+\s/.test(T) ? canon(T) : "";
  if (C) h.canones ??= h.llanas.map((L) => (/\d/.test(L) ? grupos(L) : null));
  h.llanas.forEach((L, i) => {
    const k = L.indexOf(T);
    if (k < 0) {
      const G = C ? h.canones[i] : null;
      if (G) for (let a = 0; a < G.length; a++) for (let b = a; b < G.length && b < a + 10 && (b === a || /^(?:\s?[-_.]\s?|\s)?$/.test(G[b].s)); b++) if ((a === 0 || G[a].s) && (b + 1 === G.length || G[b + 1].s) && llave(G.slice(a, b + 1)) === C) return void r.push(i);
      return;
    }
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
/** El código que hay justo bajo el punto en la línea `i`, si la línea dice más cosas: { t, q } o null. */
export function codigoBajo(h, i, [x, y]) {
  const t = h.t[i], T = llano(t), k = i * 8, dx = h.q[k + 2] - h.q[k], dy = h.q[k + 3] - h.q[k + 1], n = t.length;
  if (T.length !== n) return null;
  const f = (((x - h.q[k]) * dx + (y - h.q[k + 1]) * dy) / (dx * dx + dy * dy || 1)) * n;
  const c = codigosEn(T).find((c) => f >= c.a - 0.7 && f <= c.b + 0.7 && !RARO.test(T.slice(c.a, c.b)));
  return c && c.b - c.a < T.trim().length ? { t: t.slice(c.a, c.b), q: tramo(h.q, i, c.a / n, c.b / n) } : null;
}
export const dentro = (q, [x, y], k = 0) => lineaEn({ t: [""], q: q.flat() }, [x, y], k) === 0;
