// Visor: cámara, mosaicos y reparto de trabajo entre los workers.
const $ = (id) => document.getElementById(id);
const lienzo = $("lienzo"), ctx = lienzo.getContext("2d", { alpha: false });

const LADO = 512;            // lado de un mosaico, en píxeles de pantalla
const PREVIA = 640;          // lado mayor de la vista previa de cada página
const HUECO = 12;            // separación entre páginas, en puntos
const MAX_MOSAICOS = 360;    // 1 MB cada uno
const MAX_PREVIAS = 120;
const ZOOM_MIN = 0.02, ZOOM_MAX = 80;
const CIEN = 96 / 72;        // 100 % = tamaño real a 96 ppp

const modulo = WebAssembly.compileStreaming(fetch("motor.wasm"));
modulo.catch(() => avisar("No se pudo cargar el motor. Recarga la página."));

let doc = null;              // { n, tam, y, ancho, alto }
let equipo = [];             // workers del documento actual
let cam = { x: 0, y: 0, z: 1 };   // punto del documento en el centro; z = px CSS por punto
let dpr = 1, W = 0, H = 0;
let nitido = 0;              // zoom (px reales por punto) al que se piden mosaicos
let desdeZoom = null;        // cuándo se pidió la última vista nítida
let relojZoom = 0, pendiente = false, sesion = 0, modo = "ancho";
let siguienteId = 1;
const mosaicos = new Map();  // clave -> { bmp, pagina, z, x, y }
const previas = new Map();   // pagina -> { bmp }
const enCurso = new Set();
const fallidas = new Set();
const medidas = {};

const cota = (v, a, b) => Math.min(b, Math.max(a, v));
const ms = (v) => (v == null ? "–" : v < 10 ? v.toFixed(1) + " ms" : Math.round(v).toLocaleString("es") + " ms");

// ---------- Apertura ----------

function cuantosWorkers(bytes) {
  const nucleos = Math.max(1, (navigator.hardwareConcurrency || 4) - 1);
  // Cada worker guarda su copia del PDF: con ficheros enormes se usan menos.
  const porMemoria = Math.max(1, Math.floor((1.5 * 2 ** 30) / (bytes + 60e6)));
  return Math.min(8, nucleos, porMemoria);
}

function crearWorker() {
  const w = new Worker("worker.js", { type: "module" });
  const e = { w, listo: false, ocupado: false, paginas: [], espera: new Map() };
  w.onmessage = ({ data }) => {
    const f = e.espera.get(data.id);
    e.espera.delete(data.id);
    f?.(data);
  };
  e.pedir = (m) => new Promise((ok) => {
    m.id = siguienteId++;
    e.espera.set(m.id, ok);
    w.postMessage(m);
  });
  return e;
}

function cerrar() {
  sesion++;
  if ($("dlgClave").open) $("dlgClave").close("no");
  for (const e of equipo) e.w.terminate();
  equipo = [];
  for (const m of [...mosaicos.values(), ...previas.values()]) m.bmp.close();
  mosaicos.clear(); previas.clear(); enCurso.clear(); fallidas.clear();
  doc = null;
}

async function abrirArchivo(archivo, clave = "") {
  cerrar();
  const s = sesion;
  for (const k in medidas) delete medidas[k];
  medidas.inicio = performance.now();
  $("inicio").hidden = true;
  $("nombre").textContent = archivo.name;
  document.title = archivo.name;
  avisar("Abriendo…");
  let mod;
  try { mod = await modulo; } catch { return; }
  if (s !== sesion) return;
  const jefe = crearWorker();
  equipo = [jefe];
  const peticion = { tipo: "abrir", modulo: mod, archivo, clave };
  const r = await jefe.pedir({ ...peticion });
  if (s !== sesion) return;
  if (r.estado === 1) {
    avisar();
    const c = await pedirClave(clave !== "");
    if (s === sesion && c !== null) return abrirArchivo(archivo, c);
    if (s === sesion) volverAlInicio();
    return;
  }
  if (r.estado !== 0 || !r.paginas) {
    volverAlInicio();
    return avisar("No se pudo abrir este PDF. " + (r.error || ""), 8000);
  }
  avisar();
  medidas.abrir = performance.now() - medidas.inicio;
  jefe.listo = true;
  const n = r.paginas, tam = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) tam.set(r.primera ?? [612, 792], i * 2);
  doc = { n, tam };
  maquetar();
  $("controles").hidden = $("riel").hidden = false;
  $("total").textContent = "/ " + n.toLocaleString("es");
  modo = "ancho";
  ajustar(0);
  // El resto de copias se abre mientras la primera ya está pintando.
  const total = cuantosWorkers(archivo.size);
  for (let i = 1; i < total; i++) {
    const e = crearWorker();
    equipo.push(e);
    e.pedir({ ...peticion }).then((r) => {
      if (s !== sesion) return;
      e.listo = r.estado === 0;
      repartir();
    });
  }
  leerTamanos(s);
}

async function leerTamanos(s) {
  const PASO = 1000;
  for (let desde = 0; desde < doc.n; desde += PASO) {
    const r = await equipo[0].pedir({ tipo: "tamanos", desde, n: Math.min(PASO, doc.n - desde) });
    if (s !== sesion) return;
    if (!r.v) continue;
    let cambia = false;
    for (let i = 0; i < r.v.length; i++) cambia ||= Math.abs(r.v[i] - doc.tam[desde * 2 + i]) > 0.01;
    if (!cambia) continue;
    // Se conserva el punto de la página que se está mirando.
    const p = paginaEn(cam.y), dy = cam.y - doc.y[p];
    doc.tam.set(r.v, desde * 2);
    maquetar();
    cam.y = doc.y[p] + dy;
    if (desde === 0 && modo) ajustar(p); else pedirDibujo();
  }
}

function maquetar() {
  const { n, tam } = doc;
  const y = new Float64Array(n + 1);
  let ancho = 0;
  for (let i = 0; i < n; i++) {
    y[i + 1] = y[i] + tam[i * 2 + 1] + HUECO;
    ancho = Math.max(ancho, tam[i * 2]);
  }
  doc.y = y; doc.ancho = ancho; doc.alto = y[n] - HUECO;
}

function volverAlInicio() {
  cerrar();
  $("inicio").hidden = false;
  $("controles").hidden = $("riel").hidden = $("tiempos").hidden = true;
  $("nombre").textContent = "";
  document.title = "Visor de planos PDF";
  pedirDibujo();
}

function pedirClave(mal) {
  const d = $("dlgClave");
  $("textoClave").textContent = mal ? "Contraseña incorrecta. Prueba otra vez" : "Este PDF pide contraseña";
  $("clave").value = "";
  d.returnValue = "no";
  d.showModal();
  return new Promise((ok) => d.addEventListener("close", () => ok(d.returnValue === "si" ? $("clave").value : null), { once: true }));
}

let relojAviso = 0;
function avisar(t = "", dura = 0) {
  clearTimeout(relojAviso);
  $("aviso").textContent = t;
  $("aviso").hidden = !t;
  if (dura) relojAviso = setTimeout(avisar, dura);
}

// ---------- Cámara ----------

function paginaEn(y) {
  let a = 0, b = doc.n - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (doc.y[m] <= y) a = m; else b = m - 1;
  }
  return a;
}

function limitar() {
  const mw = W / cam.z / 2, mh = H / cam.z / 2, m = 24 / cam.z;
  const lx = Math.max(0, doc.ancho / 2 + m - mw);
  cam.x = cota(cam.x, -lx, lx);
  cam.y = doc.alto + 2 * m <= 2 * mh ? doc.alto / 2 : cota(cam.y, mh - m, doc.alto + m - mh);
}

/** Cambia el zoom dejando quieto el punto de pantalla (px, py). */
function zoomEn(z, px = W / 2, py = H / 2) {
  if (!doc) return;
  z = cota(z, ZOOM_MIN, ZOOM_MAX);
  const k = 1 / cam.z - 1 / z;
  cam.x += (px - W / 2) * k;
  cam.y += (py - H / 2) * k;
  cam.z = z;
  modo = "";
  limitar();
  // Mientras se mueve el zoom se estira lo que hay; al parar se pinta nítido.
  clearTimeout(relojZoom);
  relojZoom = setTimeout(() => { nitido = cam.z * dpr; desdeZoom = performance.now(); pedirDibujo(); }, 90);
  pedirDibujo();
}

function mover(dx, dy) {
  if (!doc) return;
  cam.x += dx / cam.z;
  cam.y += dy / cam.z;
  limitar();
  pedirDibujo();
}

function ajustar(p = paginaEn(cam.y)) {
  if (!doc) return;
  const w = doc.tam[p * 2], h = doc.tam[p * 2 + 1];
  const za = (W - 48) / w, zh = (H - 48) / h;
  cam.z = cota(modo === "entera" ? Math.min(za, zh) : za, ZOOM_MIN, ZOOM_MAX);
  cam.x = 0;
  cam.y = modo === "entera" ? doc.y[p] + h / 2 : doc.y[p] + (H / 2 - 24) / cam.z;
  limitar();
  clearTimeout(relojZoom);
  nitido = cam.z * dpr;
  pedirDibujo();
}

function irA(p) {
  if (!doc) return;
  p = cota(p, 0, doc.n - 1);
  if (modo) return ajustar(p);
  cam.y = doc.y[p] + (H / 2 - 24) / cam.z;
  limitar();
  pedirDibujo();
}

const paginaActual = () => paginaEn(cam.y - H / cam.z / 2 + (H / cam.z) * 0.35);

// ---------- Dibujo ----------

function pedirDibujo() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => { pendiente = false; dibujar(); repartir(); });
}

function visibles() {
  const mh = H / cam.z / 2;
  const a = paginaEn(cam.y - mh), b = paginaEn(cam.y + mh);
  return [a, b];
}

/** Esquina de la página en píxeles reales de pantalla. */
function origen(p) {
  const s = cam.z * dpr;
  return [
    Math.round((-doc.tam[p * 2] / 2 - cam.x) * s + lienzo.width / 2),
    Math.round((doc.y[p] - cam.y) * s + lienzo.height / 2),
  ];
}

const colorFondo = matchMedia("(prefers-color-scheme: dark)");
colorFondo.addEventListener("change", pedirDibujo);

function dibujar() {
  ctx.fillStyle = colorFondo.matches ? "#1d2022" : "#d9dcdf";
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  if (!doc) return;
  const s = cam.z * dpr, [a, b] = visibles();
  const viejos = [];
  let completo = true;
  for (const m of mosaicos.values()) {
    // De otros zooms solo sirve lo parecido: lo demás ya lo cubre la vista previa.
    const k = s / m.z;
    if (m.pagina >= a && m.pagina <= b && m.z !== nitido && k > 0.3 && k < 12) viejos.push(m);
  }
  // Los de zoom más parecido se pintan los últimos (quedan encima).
  viejos.sort((m, n) => Math.abs(Math.log(n.z / s)) - Math.abs(Math.log(m.z / s)));
  for (let p = a; p <= b; p++) {
    const [ox, oy] = origen(p);
    const pw = Math.ceil(doc.tam[p * 2] * s), ph = Math.ceil(doc.tam[p * 2 + 1] * s);
    ctx.fillStyle = "#fff";
    ctx.fillRect(ox, oy, pw, ph);
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, pw, ph); ctx.clip();
    const hechos = [], faltan = mosaicosDe(p).some((t) => {
      const m = mosaicos.get(t.clave);
      if (m) { usar(mosaicos, t.clave, m); hechos.push(m); }
      return !m;
    });
    if (faltan) {
      const v = previas.get(p);
      if (v) { usar(previas, p, v); estirar(v.bmp, ox, oy, pw / v.bmp.width, ph / v.bmp.height); }
      for (const m of viejos) if (m.pagina === p) pintarMosaico(m, ox, oy, s);
    }
    // `some` corta en el primero que falta: aquí van todos los que ya están.
    for (const t of faltan ? mosaicosDe(p) : []) { const m = mosaicos.get(t.clave); if (m) pintarMosaico(m, ox, oy, s); }
    if (!faltan) for (const m of hechos) pintarMosaico(m, ox, oy, s);
    ctx.restore();
    completo &&= !faltan;
  }
  if (completo) {
    medidas.nitido ??= performance.now() - medidas.inicio;
    if (desdeZoom !== null) { medidas.zoom = performance.now() - desdeZoom; desdeZoom = null; }
  }
  barraDeEstado();
}

function pintarMosaico(m, ox, oy, s) {
  if (m.z === s) return ctx.drawImage(m.bmp, ox + m.x, oy + m.y);
  const k = s / m.z;
  estirar(m.bmp, ox + m.x * k, oy + m.y * k, k, k);
}

/** Dibuja `bmp` escalado, pero solo el trozo que cae en pantalla: estirar una
 *  imagen entera a decenas de miles de píxeles congela el navegador. */
function estirar(bmp, x, y, kx, ky) {
  const x0 = cota(Math.floor(-x / kx) - 1, 0, bmp.width), x1 = cota(Math.ceil((lienzo.width - x) / kx) + 1, 0, bmp.width);
  const y0 = cota(Math.floor(-y / ky) - 1, 0, bmp.height), y1 = cota(Math.ceil((lienzo.height - y) / ky) + 1, 0, bmp.height);
  if (x1 <= x0 || y1 <= y0) return;
  ctx.drawImage(bmp, x0, y0, x1 - x0, y1 - y0, x + x0 * kx, y + y0 * ky, (x1 - x0) * kx, (y1 - y0) * ky);
}

function usar(mapa, k, v) { mapa.delete(k); mapa.set(k, v); }

function podar(mapa, max) {
  for (const [k, m] of mapa) {
    if (mapa.size <= max) break;
    m.bmp.close();
    mapa.delete(k);
  }
}

/** Mosaicos de la página que caen en pantalla (con `margen` px alrededor). */
function mosaicosDe(p, margen = 0) {
  const z = nitido, k = z / (cam.z * dpr), [ox, oy] = origen(p);
  const pw = Math.max(1, Math.ceil(doc.tam[p * 2] * z)), ph = Math.max(1, Math.ceil(doc.tam[p * 2 + 1] * z));
  const x0 = Math.max(0, Math.floor(((-margen - ox) * k) / LADO)), y0 = Math.max(0, Math.floor(((-margen - oy) * k) / LADO));
  const x1 = Math.min(pw, (lienzo.width + margen - ox) * k), y1 = Math.min(ph, (lienzo.height + margen - oy) * k);
  const r = [];
  for (let ty = y0; ty * LADO < y1; ty++) for (let tx = x0; tx * LADO < x1; tx++) {
    const x = tx * LADO, y = ty * LADO, w = Math.min(LADO, pw - x), h = Math.min(LADO, ph - y);
    const cx = ox + (x + w / 2) / k - lienzo.width / 2, cy = oy + (y + h / 2) / k - lienzo.height / 2;
    r.push({ clave: `${p}|${z}|${tx}|${ty}`, pagina: p, zoom: z, x, y, w, h, d: cx * cx + cy * cy });
  }
  return r;
}

// ---------- Reparto de trabajo ----------

function trabajoPrevia(p) {
  const w = doc.tam[p * 2], h = doc.tam[p * 2 + 1], zoom = PREVIA / Math.max(w, h);
  return { clave: `v${p}`, previa: true, pagina: p, zoom, x: 0, y: 0, w: Math.max(1, Math.ceil(w * zoom)), h: Math.max(1, Math.ceil(h * zoom)) };
}

/** Lo que hace falta ahora mismo, de más a menos urgente. */
function cola() {
  const [a, b] = visibles(), r = [];
  const previa = (p) => { if (p >= 0 && p < doc.n && !previas.has(p)) r.push(trabajoPrevia(p)); };
  for (let p = a; p <= b; p++) previa(p);
  const cerca = [];
  for (let p = a; p <= b; p++) cerca.push(...mosaicosDe(p));
  r.push(...cerca.sort((m, n) => m.d - n.d));
  previa(b + 1); previa(a - 1); previa(b + 2);
  const borde = [];
  for (let p = Math.max(0, a - 1); p <= Math.min(doc.n - 1, b + 1); p++) borde.push(...mosaicosDe(p, LADO));
  r.push(...borde.sort((m, n) => m.d - n.d));
  return r.filter((t) => !mosaicos.has(t.clave) && !enCurso.has(t.clave) && !fallidas.has(t.pagina));
}

function repartir() {
  if (!doc) return;
  const libres = equipo.filter((e) => e.listo && !e.ocupado);
  if (!libres.length) return;
  let q = cola();
  for (const e of libres) {
    if (!q.length) return;
    // Mejor un trabajo urgente de una página que este worker ya ha leído.
    const urgentes = q.slice(0, libres.length * 2);
    const t = urgentes.find((t) => e.paginas.includes(t.pagina)) ?? q[0];
    lanzar(e, t);
    q = q.filter((o) => o.clave !== t.clave);
  }
}

async function lanzar(e, t) {
  const s = sesion;
  e.ocupado = true;
  enCurso.add(t.clave);
  const { pagina, zoom, x, y, w, h } = t;
  const r = await e.pedir({ tipo: "pintar", pagina, zoom, x, y, w, h });
  if (s !== sesion) { r.bitmap?.close(); return; }
  e.ocupado = false;
  enCurso.delete(t.clave);
  if (r.bitmap) {
    if (!e.paginas.includes(pagina)) e.paginas = [pagina, ...e.paginas].slice(0, 12);
    if (r.msLeer > 0.5) medidas.leer = r.msLeer;
    medidas.primera ??= performance.now() - medidas.inicio;
    if (t.previa) { previas.set(pagina, { bmp: r.bitmap }); podar(previas, MAX_PREVIAS); }
    else { mosaicos.set(t.clave, { bmp: r.bitmap, pagina, z: zoom, x, y }); podar(mosaicos, MAX_MOSAICOS); }
  } else {
    fallidas.add(pagina);
    avisar(`La página ${pagina + 1} no se puede mostrar.`, 5000);
  }
  repartir(); // sin esperar al siguiente fotograma: el worker no se queda parado
  pedirDibujo();
}

// ---------- Barra ----------

function barraDeEstado() {
  if (document.activeElement !== $("pagina")) $("pagina").value = paginaActual() + 1;
  $("zoom").textContent = Math.round((cam.z / CIEN) * 100).toLocaleString("es") + " %";
  const ve = H / cam.z, riel = $("riel"), cabe = doc.alto + 48 / cam.z <= ve;
  riel.hidden = cabe;
  if (!cabe) {
    const alto = Math.max(32, (ve / doc.alto) * H);
    const f = (cam.y - ve / 2 + 24 / cam.z) / (doc.alto + 48 / cam.z - ve);
    $("pulgar").style.height = alto + "px";
    $("pulgar").style.top = cota(f, 0, 1) * (H - alto) + "px";
  }
  if (!$("tiempos").hidden) {
    const filas = [
      ["Abrir", ms(medidas.abrir)], ["Primera imagen", ms(medidas.primera)], ["Pantalla nítida", ms(medidas.nitido)],
      ["Leer la página", ms(medidas.leer)], ["Último zoom", ms(medidas.zoom)], ["Workers", equipo.filter((e) => e.listo).length],
    ];
    $("tiempos").replaceChildren(...filas.flatMap(([k, v]) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v;
      return [dt, dd];
    }));
  }
}

function medir() {
  dpr = window.devicePixelRatio || 1;
  const r = $("vista").getBoundingClientRect();
  W = r.width; H = r.height;
  lienzo.width = Math.max(1, Math.round(W * dpr));
  lienzo.height = Math.max(1, Math.round(H * dpr));
  if (!doc) return dibujar();
  if (modo) return ajustar();
  limitar();
  nitido = cam.z * dpr;
  dibujar();
  repartir();
}
new ResizeObserver(medir).observe($("vista"));

// ---------- Entrada ----------

const elegir = () => $("archivo").click();
$("abrir").onclick = elegir;
$("archivo").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) abrirArchivo(f); };
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("soltar"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("soltar"); });
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("soltar");
  const f = e.dataTransfer.files[0];
  if (f) abrirArchivo(f);
});

lienzo.addEventListener("wheel", (e) => {
  e.preventDefault();
  const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1;
  if (e.ctrlKey || e.metaKey) zoomEn(cam.z * Math.exp(-cota(e.deltaY * u, -120, 120) * 0.0025), e.offsetX, e.offsetY);
  else if (e.shiftKey && !e.deltaX) mover(e.deltaY * u, 0);
  else mover(e.deltaX * u, e.deltaY * u);
}, { passive: false });
// Ctrl+rueda fuera del lienzo ampliaría toda la página.
addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

const dedos = new Map();
lienzo.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button > 1) return;
  if (e.button === 1) e.preventDefault();
  lienzo.focus({ preventScroll: true });
  lienzo.setPointerCapture(e.pointerId);
  dedos.set(e.pointerId, [e.offsetX, e.offsetY]);
  lienzo.classList.add("arrastrando");
});
lienzo.addEventListener("pointermove", (e) => {
  const antes = dedos.get(e.pointerId);
  if (!antes) return;
  const ahora = [e.offsetX, e.offsetY];
  if (dedos.size === 2) {
    const otro = [...dedos].find(([id]) => id !== e.pointerId)[1];
    const d = (p) => Math.hypot(p[0] - otro[0], p[1] - otro[1]);
    zoomEn(cam.z * (d(ahora) / Math.max(1, d(antes))), (ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2);
    mover((antes[0] - ahora[0]) / 2, (antes[1] - ahora[1]) / 2);
  } else mover(antes[0] - ahora[0], antes[1] - ahora[1]);
  dedos.set(e.pointerId, ahora);
});
for (const t of ["pointerup", "pointercancel"]) lienzo.addEventListener(t, (e) => {
  dedos.delete(e.pointerId);
  if (!dedos.size) lienzo.classList.remove("arrastrando");
});
lienzo.addEventListener("dblclick", (e) => zoomEn(cam.z * 2, e.offsetX, e.offsetY));

let agarre = null;
$("riel").addEventListener("pointerdown", (e) => {
  const p = $("pulgar").getBoundingClientRect();
  agarre = e.clientY >= p.top && e.clientY <= p.bottom ? e.clientY - p.top : p.height / 2;
  $("riel").setPointerCapture(e.pointerId);
  arrastrarPulgar(e);
});
$("riel").addEventListener("pointermove", (e) => { if (agarre !== null) arrastrarPulgar(e); });
for (const t of ["pointerup", "pointercancel"]) $("riel").addEventListener(t, () => { agarre = null; });
function arrastrarPulgar(e) {
  const r = $("riel").getBoundingClientRect(), alto = $("pulgar").offsetHeight, ve = H / cam.z;
  const f = cota((e.clientY - r.top - agarre) / (r.height - alto), 0, 1);
  cam.y = f * (doc.alto + 48 / cam.z - ve) + ve / 2 - 24 / cam.z;
  limitar();
  pedirDibujo();
}

const ponerModo = (m) => { modo = m; ajustar(paginaActual()); };
const alternarTiempos = () => {
  const o = $("tiempos").hidden = !$("tiempos").hidden;
  $("verTiempos").setAttribute("aria-pressed", String(!o));
  pedirDibujo();
};
$("anterior").onclick = () => irA(paginaActual() - 1);
$("siguiente").onclick = () => irA(paginaActual() + 1);
$("menos").onclick = () => zoomEn(cam.z / 1.25);
$("mas").onclick = () => zoomEn(cam.z * 1.25);
$("ancho").onclick = () => ponerModo("ancho");
$("entera").onclick = () => ponerModo("entera");
$("verTiempos").onclick = alternarTiempos;
$("pagina").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const n = parseInt(e.target.value, 10);
  lienzo.focus();
  if (n) irA(n - 1);
});

addEventListener("keydown", (e) => {
  const c = e.ctrlKey || e.metaKey;
  if (c && e.key.toLowerCase() === "o") { e.preventDefault(); return elegir(); }
  if (!doc || e.target.tagName === "INPUT" || $("dlgClave").open) return;
  if (c && !["+", "-", "=", "0"].includes(e.key)) return;
  const enBoton = e.target.tagName === "BUTTON";
  const f = {
    ArrowDown: () => mover(0, 60), ArrowUp: () => mover(0, -60),
    ArrowRight: () => mover(60, 0), ArrowLeft: () => mover(-60, 0),
    PageDown: () => mover(0, H * 0.9), PageUp: () => mover(0, -H * 0.9),
    " ": enBoton ? null : () => mover(0, H * (e.shiftKey ? -0.9 : 0.9)),
    Home: () => irA(0), End: () => irA(doc.n - 1),
    "+": () => zoomEn(cam.z * 1.25), "=": () => zoomEn(cam.z * 1.25), "-": () => zoomEn(cam.z / 1.25),
    0: () => ponerModo("entera"), 1: () => zoomEn(CIEN), 2: () => ponerModo("ancho"),
    t: alternarTiempos,
  }[e.key];
  if (f) { e.preventDefault(); f(); }
});
