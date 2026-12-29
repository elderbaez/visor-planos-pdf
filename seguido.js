// Los planos del conjunto, de corrido: al acabar uno empieza el siguiente, con una divisoria entre los dos
// (y otra más marcada si cambia de carpeta). Solo el plano que se está viendo está abierto de verdad en la
// vista principal; de los vecinos se enseña una imagen, y al llegar a uno se abre él sin que nada se mueva.
import { icono } from "./herramientas.js?v=42";
import { relativo } from "./referencias.js?v=42";

const HUECO = 12;                       // entre las hojas de un PDF, en puntos (como en app.js)
const DOC = 60, CARPETA = 116;          // alto de las divisorias, en px
const cota = (v, a, b) => Math.min(b, Math.max(a, v));

/** `v`: la vista principal; `c`: el conjunto por dentro (ver conjunto.js). */
export function crearSeguido(v, c) {
  let si = (() => { try { return localStorage.getItem("visor-corrido") !== "false"; } catch { return true; } })();
  const MAX_HOJA = v.movil ? 3e6 : v.tableta ? 5e6 : 9e6, MAX_TOTAL = v.movil ? 9e6 : v.tableta ? 20e6 : 45e6;
  const trozos = new Map();             // `id|hoja` -> [{ bmp, z, x, y, finas }], lo último encima
  const malas = new Set();
  const activo = () => si && c.base() && v.doc && !v.comparando && c.orden().length > 1;

  // ---------- Dónde cae cada plano ----------
  // En el sistema de la cámara: el plano abierto empieza en y = 0, los de antes quedan por encima y los de después, debajo.

  /** Tamaño de las hojas de `d` y su sitio dentro de él, tal como se ven. */
  function hojas(d) {
    const giro = d.giro || 0, de = d.cajas ?? d.primera, l = d.disposicion;
    if (l && l.de === de && l.giro === giro && l.n === d.n) return l;
    const tam = new Float32Array(d.n * 2), y = new Float64Array(d.n + 1);
    let ancho = 0;
    for (let p = 0; p < d.n; p++) {
      const [w, h] = c.tam(d, p);
      tam[p * 2] = w; tam[p * 2 + 1] = h;
      y[p + 1] = y[p] + h + HUECO;
      ancho = Math.max(ancho, w);
    }
    return (d.disposicion = { de, giro, n: d.n, tam, y, ancho, alto: y[d.n] - HUECO });
  }
  const separa = (a, b) => (a.carpeta === b.carpeta ? DOC : CARPETA);
  /** [{ d, y, alto, sep }]: `sep`, los px de la divisoria que lleva encima. */
  function pila(z = v.cam.z) {
    const O = c.orden(), i = O.indexOf(c.base()), R = [];
    if (i < 0) return R;
    const alto = (d) => (d === c.base() ? v.doc.alto : hojas(d).alto);
    R[i] = { d: O[i], y: 0, alto: v.doc.alto, sep: i ? separa(O[i - 1], O[i]) : 0 };
    for (let k = i + 1; k < O.length; k++) { const sep = separa(O[k - 1], O[k]); R[k] = { d: O[k], y: R[k - 1].y + R[k - 1].alto + sep / z, alto: alto(O[k]), sep }; }
    for (let k = i - 1; k >= 0; k--) { const a = alto(O[k]); R[k] = { d: O[k], y: R[k + 1].y - R[k + 1].sep / z - a, alto: a, sep: k ? separa(O[k - 1], O[k]) : 0 }; }
    return R;
  }
  /** El plano que cae en la altura `y`; las divisorias se reparten a medias. */
  function enAltura(R, y) {
    let a = 0, b = R.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (R[m].y - R[m].sep / v.cam.z / 2 <= y) a = m; else b = m - 1; }
    return R[a];
  }
  /** Hasta dónde se puede ir: { a, b } los extremos, y { pa, pb } el alto de la primera y la última hoja. */
  function limites() {
    if (!activo()) return null;
    const R = pila(), x = R[0], y = R.at(-1);
    if (!x) return null;
    const alto = (r, p) => (r.d === c.base() ? v.tam(p)[1] : hojas(r.d).tam[p * 2 + 1]);
    return { a: x.y, b: y.y + y.alto, pa: alto(x, 0), pb: alto(y, y.d.n - 1), ancho: Math.max(...visibles(R).map((r) => (r.d === c.base() ? v.doc.ancho : hojas(r.d).ancho)), 1) };
  }
  function visibles(R, margen = 0) {
    const m = v.H / v.cam.z / 2 + margen / v.cam.z, a = v.cam.y - m, b = v.cam.y + m;
    return R.filter((r) => r.y - r.sep / v.cam.z < b && r.y + r.alto > a);
  }
  /** Al cambiar el zoom las divisorias siguen midiendo lo mismo: lo que hay en `y` tiene que quedarse donde estaba. */
  function corregir(z0, y) {
    if (!activo()) return 0;
    const r = enAltura(pila(z0), y);
    return r && r.d !== c.base() ? pila().find((x) => x.d === r.d).y - r.y : 0;
  }
  /** El plano que se está leyendo, y su hoja. */
  function leyendo() {
    if (!activo()) return null;
    const r = enAltura(pila(), v.centro());
    if (!r) return null;
    const l = r.d === c.base() ? null : hojas(r.d);
    let p = 0;
    if (l) while (p < r.d.n - 1 && l.y[p + 1] <= v.centro() - r.y) p++;
    return { ...r, p };
  }
  const posicion = (d) => pila().find((r) => r.d === d)?.y ?? 0;
  function vecino(k) { const O = c.orden(), i = O.indexOf(c.base()); return activo() ? O[i + k] ?? null : null; }

  /** La hoja de un vecino que hay en (x, y) de la pantalla: { d, p, pt }. */
  function enPunto(x, y) {
    if (!activo()) return null;
    const X = v.cam.x + (x - v.W / 2) / v.cam.z, Y = v.cam.y + (y - v.H / 2) / v.cam.z, r = pila().find((r) => r.d !== c.base() && Y >= r.y && Y <= r.y + r.alto);
    if (!r) return null;
    const l = hojas(r.d);
    let p = 0;
    while (p < r.d.n - 1 && l.y[p + 1] <= Y - r.y) p++;
    const w = l.tam[p * 2], h = l.tam[p * 2 + 1], u = X + w / 2, t = Y - r.y - l.y[p];
    if (u < 0 || u > w || t < 0 || t > h) return null;
    const q = { d: r.d, p, pt: null };
    if (r.d.cajas) { const [x0, y0, x1, y1, g] = c.caja(r.d, p); q.pt = g === 90 ? [x0 + t, y0 + u] : g === 180 ? [x1 - u, y0 + t] : g === 270 ? [x1 - t, y1 - u] : [x0 + u, y1 - t]; }
    return q;
  }

  // ---------- Imágenes de las hojas de los vecinos ----------

  const clave = (d, p) => `${d.id}|${p}`;
  const area = (L) => L.reduce((s, m) => s + m.bmp.width * m.bmp.height, 0);
  function tirar(k) { for (const m of trozos.get(k) ?? []) m.bmp.close(); trozos.delete(k); }
  function olvidar(d) { for (const k of [...trozos.keys()]) if (!d || k.startsWith(d.id + "|")) tirar(k); if (!d) malas.clear(); }
  function podar(quedan) {
    let t = 0;
    for (const L of trozos.values()) t += area(L);
    for (const [k, L] of trozos) { if (t <= MAX_TOTAL) break; if (quedan.has(k)) continue; t -= area(L); tirar(k); }
  }
  /** Las hojas de los vecinos en pantalla: [{ d, p, ox, oy, w, h (px reales), cerca }]. */
  function aLaVista(margen = 0) {
    const s = v.cam.z * v.dpr, W = v.lienzo.width, H = v.lienzo.height, m = margen * v.dpr, r = [];
    for (const x of visibles(pila(), margen)) {
      if (x.d === c.base()) continue;
      const l = hojas(x.d);
      for (let p = 0; p < x.d.n; p++) {
        const oy = Math.round((x.y + l.y[p] - v.cam.y) * s + H / 2), h = Math.ceil(l.tam[p * 2 + 1] * s);
        if (oy > H + m) break;
        if (oy + h < -m) continue;
        const w = Math.ceil(l.tam[p * 2] * s);
        r.push({ d: x.d, p, w, h, ox: Math.round((-l.tam[p * 2] / 2 - v.cam.x) * s + W / 2), oy, cerca: Math.abs(oy + h / 2 - H / 2), fuera: oy > H || oy + h < 0 });
      }
    }
    return r;
  }
  /** Lo que hay que tener pintado de una hoja, en px suyos a ese zoom. */
  function zona(o, margen) {
    const W = v.lienzo.width, H = v.lienzo.height, mx = W * margen, my = H * margen;
    return { x0: cota(Math.floor(-o.ox - mx), 0, o.w), y0: cota(Math.floor(-o.oy - my), 0, o.h), x1: cota(Math.ceil(W - o.ox + mx), 0, o.w), y1: cota(Math.ceil(H - o.oy + my), 0, o.h) };
  }
  function nitida(o) {
    const a = zona(o, 0), z = v.nitido;
    return a.x1 <= a.x0 || a.y1 <= a.y0 || (trozos.get(clave(o.d, o.p)) ?? []).some((m) => m.z === z && m.finas === v.finas && m.x <= a.x0 && m.y <= a.y0 && m.x + m.bmp.width >= a.x1 && m.y + m.bmp.height >= a.y1);
  }
  let pidiendo = false, reloj = 0;
  /** De una en una: primero lo que se ve y después lo que viene. */
  async function pedir() {
    if (pidiendo || !activo() || Math.abs(v.cam.z * v.dpr / v.nitido - 1) > 1e-9) return;
    const L = aLaVista(v.movil ? 0 : v.H * 1.5), q = L.filter((o) => !malas.has(clave(o.d, o.p)) && (o.fuera ? !trozos.has(clave(o.d, o.p)) && o.w * o.h <= MAX_HOJA && (v.completo || !v.tableta) : !nitida(o))).sort((a, b) => a.fuera - b.fuera || a.cerca - b.cerca)[0];
    if (!q) return;
    pidiendo = true;
    const { d, p } = q, z = v.nitido, finas = v.finas, k = clave(d, p), giro = d.giro || 0;
    let otraVez = 0;
    try {
      const con = await c.leerCajas(d);
      if (con === false) return void malas.add(k);
      if (con === null) { otraVez = 120; return; } // se ha cerrado su motor a medias
      const entera = q.w * q.h <= MAX_HOJA, a = entera ? { x0: 0, y0: 0, x1: Math.max(1, Math.ceil(hojas(d).tam[p * 2] * z)), y1: Math.max(1, Math.ceil(hojas(d).tam[p * 2 + 1] * z)) } : zona(q, 0.25);
      const m = await c.motorDe(d), r = m.estado ? {} : await m.pedir({ tipo: "pintar", pagina: p, zoom: z, x: a.x0, y: a.y0, w: a.x1 - a.x0, h: a.y1 - a.y0, finas });
      if (r.soltado) { otraVez = 120; return; }
      if (!r.bitmap) return void malas.add(k);
      if (d === c.base() || !c.orden().includes(d) || (d.giro || 0) !== giro) { r.bitmap.close(); return; }
      tirar(k);
      trozos.set(k, [{ bmp: r.bitmap, z, x: a.x0, y: a.y0, finas }]);
      podar(new Set((activo() ? aLaVista() : []).map((o) => clave(o.d, o.p))));
    } finally {
      pidiendo = false;
      clearTimeout(reloj);
      reloj = setTimeout(v.redibujar, otraVez);
    }
  }

  /** El plano abierto pasa a ser vecino: se queda con lo que ya estaba pintado de él. */
  function guardar(d, L) { for (const [p, M] of L) { tirar(clave(d, p)); trozos.set(clave(d, p), M); } }
  /** Un vecino pasa a ser el abierto: devuelve lo que había pintado de él, [[hoja, trozo], …]. */
  function sacar(d) {
    const R = [];
    for (const [k, M] of [...trozos]) if (k.startsWith(d.id + "|")) { trozos.delete(k); for (const m of M) R.push([+k.split("|")[1], m]); }
    return R;
  }

  // ---------- Dibujo ----------

  const oscuro = matchMedia("(prefers-color-scheme: dark)");
  let colores = null;
  oscuro.addEventListener("change", () => { colores = null; });
  function color(n) {
    if (!colores) { const e = getComputedStyle(document.documentElement); colores = Object.fromEntries(["acento", "sobre", "texto", "suave", "linea", "isla"].map((k) => [k, e.getPropertyValue("--" + k).trim()])); colores.franja = "#0b5f6e"; } // (igual en los dos temas: en el oscuro, el acento deslumbra)
    return colores[n];
  }
  const DIBUJO = (n) => new Path2D([...icono(n).matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(" "));
  const DIB_DOC = new Path2D("M7 3.5h7l4 4v13H7a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 7 3.5z M14 3.5v4h4"), DIB_CARPETA = DIBUJO("carpeta");
  function cortar(g, t, ancho) {
    if (g.measureText(t).width <= ancho) return t;
    let a = 0, b = t.length;
    while (a < b) { const m = (a + b + 1) >> 1; if (g.measureText(t.slice(0, m).trimEnd() + "…").width <= ancho) a = m; else b = m - 1; }
    return t.slice(0, a).trimEnd() + "…";
  }
  const LETRA = "system-ui, 'Segoe UI', sans-serif";
  /** Icono, texto principal y secundario, centrados en `cx`. Devuelve lo que ocupa. */
  function rotulo(g, dib, t, sub, cx, cy, ancho, tam, col, colSub, pinta = true) {
    g.font = `400 ${tam - 1}px ${LETRA}`;
    const ws = sub ? g.measureText(sub).width + 10 : 0;
    g.font = `600 ${tam}px ${LETRA}`;
    const T = cortar(g, t, Math.max(40, ancho - 26 - ws)), w = g.measureText(T).width, x = cx - (26 + w + ws) / 2;
    if (!pinta) return 26 + w + ws;
    g.save(); g.translate(x, cy - 9.5); g.scale(0.8, 0.8); g.strokeStyle = col; g.lineWidth = 1.7; g.lineJoin = g.lineCap = "round"; g.stroke(dib); g.restore();
    g.textBaseline = "middle"; g.textAlign = "left";
    g.fillStyle = col; g.fillText(T, x + 26, cy + 0.5);
    if (sub) { g.font = `400 ${tam - 1}px ${LETRA}`; g.fillStyle = colSub; g.fillText(sub, x + 26 + w + 10, cy + 0.5); }
    return 26 + w + ws;
  }
  /** La divisoria que lleva encima el plano `r`; `y`, donde acaba (px de pantalla). */
  function divisoria(g, r, y, i, total) {
    const { i: izq, d: der } = v.libre, a = izq + 16, b = v.W - der - 16, cx = (a + b) / 2, ancho = Math.min(b - a, 900), x0 = cx - ancho / 2;
    g.save();
    g.scale(v.dpr, v.dpr);
    if (r.sep === CARPETA) {
      // Otra carpeta: una banda llena, de lado a lado, con su nombre y lo que trae.
      const y0 = y - CARPETA + 14, n = c.orden().filter((d) => d.carpeta === r.d.carpeta).length;
      g.fillStyle = color("franja");
      g.fillRect(0, y0, v.W, 40);
      rotulo(g, DIB_CARPETA, c.etiqueta(r.d) || "Sueltos", `${n.toLocaleString("es")} ${n === 1 ? "documento" : "documentos"}`, cx, y0 + 20, ancho - 24, 15, "#ffffff", "#ffffff");
    }
    // Otro documento: una raya fina con su nombre en medio.
    const cy = y - DOC / 2, f = r.d.n === 1 ? r.d.fichas[0]?.codigo : "", sub = `${f ? f + " · " : ""}${(i + 1).toLocaleString("es")} de ${total.toLocaleString("es")}`, nombre = r.d.nombre.replace(/\.pdf$/i, "");
    const w = rotulo(g, DIB_DOC, nombre, sub, cx, cy, ancho - 80, 13, "", "", false) + 28;
    g.strokeStyle = color("suave"); g.globalAlpha = 0.55; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0, cy); g.lineTo(cx - w / 2 - 8, cy); g.moveTo(cx + w / 2 + 8, cy); g.lineTo(x0 + ancho, cy); g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = color("isla"); g.strokeStyle = color("linea");
    g.beginPath(); if (g.roundRect) g.roundRect(cx - w / 2, cy - 15, w, 30, 15); else g.rect(cx - w / 2, cy - 15, w, 30);
    g.fill(); g.stroke();
    rotulo(g, DIB_DOC, nombre, sub, cx, cy, ancho - 80, 13, color("texto"), color("suave"));
    g.restore();
  }
  function pintar(g) {
    if (!activo()) return;
    const s = v.cam.z * v.dpr, W = v.lienzo.width, H = v.lienzo.height, R = pila(), L = aLaVista();
    for (const o of L) {
      const { d, p, ox, oy, w, h } = o, k = clave(d, p), M = trozos.get(k), pon = (m) => v.estirar(m.bmp, ox + (m.x * s) / m.z, oy + (m.y * s) / m.z, s / m.z, s / m.z), buena = nitida(o);
      g.fillStyle = "#fff";
      g.fillRect(ox, oy, w, h);
      g.save();
      g.beginPath(); g.rect(ox, oy, w, h); g.clip();
      if (!buena) { const b = c.mini(d, p); if (b) v.estirar(b, ox, oy, w / b.width, h / b.height); }
      for (const m of M ?? []) if (m.z === s && Number.isInteger(m.x)) g.drawImage(m.bmp, ox + m.x, oy + m.y); else pon(m);
      g.restore();
      if (M) { trozos.delete(k); trozos.set(k, M); }
      if (!d.cajas) continue;
      const P = (pt) => { const [a, b] = relativo(c.caja(d, p), pt), l = hojas(d); return [ox + a * l.tam[p * 2] * s, oy + b * l.tam[p * 2 + 1] * s]; };
      if (M) c.marcar(g, d, p, P);
      v.anotacionesDe(g, d, p, hojas(d), R.find((r) => r.d === d).y);
    }
    R.forEach((r, i) => {
      if (!r.sep) return;
      const y = (r.y - v.cam.y) * v.cam.z + v.H / 2;
      if (y > 0 && y - r.sep < v.H) divisoria(g, r, y, i, R.length);
    });
    pedir();
  }

  return {
    pintar, limites, corregir, leyendo, posicion, vecino, enPunto, guardar, sacar, olvidar, hojas,
    get si() { return si; },
    poner(x) { si = x; try { localStorage.setItem("visor-corrido", String(x)); } catch { /* navegación privada */ } },
    estado: () => ({ pila: activo() ? pila().map((r) => ({ n: r.d.nombre, y: r.y, alto: r.alto, sep: r.sep })) : [], vista: activo() ? aLaVista().map((o) => ({ n: o.d.nombre, p: o.p, nitida: nitida(o) })) : [], trozos: trozos.size }),
  };
}
