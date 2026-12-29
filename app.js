// Visor: cámara, mosaicos y reparto de trabajo entre los workers.
import { crearHerramientas } from "./herramientas.js?v=43";
import { crearBuscador } from "./buscar.js?v=43";
import { crearExtras } from "./extras.js?v=43";
import { crearConjunto } from "./conjunto.js?v=43";
import { deCarpetas, deLista, esPdf, ordenar } from "./carpetas.js?v=43";
import { crearSeguido } from "./seguido.js?v=43";
import { crearOcr } from "./ocr.js?v=43";
import { empezar as empezarRapido } from "./rapido.js?v=43";

const $ = (id) => document.getElementById(id);
const lienzo = $("lienzo"), ctx = lienzo.getContext("2d", { alpha: false });

const LADO = 512;            // lado de un mosaico, en píxeles de pantalla
const PREVIA = 640;          // lado mayor de la vista previa de cada página
const HUECO = 12;            // separación entre páginas, en puntos
// En tabletas y móviles el navegador cierra la pestaña si se pasa de memoria.
// (Un iPad se presenta como un Mac: se distingue porque tiene pantalla táctil.)
const TABLETA = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
// Un teléfono tiene bastante menos memoria por página que una tableta.
const MOVIL = TABLETA && Math.min(screen.width, screen.height) < 600;
const MAX_MOSAICOS = MOVIL ? 64 : TABLETA ? 110 : 360; // 1 MB cada uno
const MAX_PREVIAS = MOVIL ? 16 : TABLETA ? 30 : 120;
const ZOOM_MIN = 0.02, ZOOM_MAX = 400; // hasta 30 000 %
const CIEN = 96 / 72;        // 100 % = tamaño real a 96 ppp

/** Compila el motor: con SIMD si el navegador lo admite y, si no, el básico. */
async function cargarMotor() {
  // Módulo mínimo con una instrucción SIMD: solo es válido donde existe.
  const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  const url = (simd ? "motor.wasm" : "motor-basico.wasm") + "?v=43";
  try {
    return await WebAssembly.compileStreaming(fetch(url));
  } catch {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return WebAssembly.compile(await r.arrayBuffer());
  }
}
const modulo = cargarMotor();
const sinMotor = (e) => avisar(window.problemaNavegador || `No se pudo cargar el motor. Recarga la página. (${e.message ?? e})`);
modulo.catch(sinMotor);

let doc = null;              // { n, tam, y, ancho, alto }
let equipo = [];             // workers del documento actual
let cam = { x: 0, y: 0, z: 1 };   // punto del documento en el centro; z = px CSS por punto
let dpr = 1, W = 0, H = 0;
let nitido = 0;              // zoom (px reales por punto) al que se piden mosaicos
let desdeZoom = null;        // cuándo se pidió la última vista nítida
let relojZoom = 0, pendiente = false, sesion = 0, modo = "ancho";
let siguienteId = 1;
let archivoActual = null, peticionAbrir = null, geometra = null; // worker de las herramientas
let disco = null; // { mango, tam, fecha } del archivo abierto, para poder guardar encima
// Giro de la vista, capas o comparación: al cambiar, todos los mosaicos sobran.
let vista = 0, comparando = false, tela = null;
let finas = false, hojaVista = -1;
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
  return Math.min(MOVIL ? 1 : TABLETA ? 2 : 8, nucleos, porMemoria);
}

function crearWorker() {
  const w = new Worker("worker.js?v=43", { type: "module" });
  const e = { w, listo: false, ocupado: false, paginas: [], espera: new Map() }, avisan = new WeakSet();
  w.onmessage = ({ data }) => {
    const f = e.espera.get(data.id);
    e.espera.delete(data.id);
    f?.(data);
  };
  // Si el worker ni siquiera arranca, nadie contestaría: se responde aquí.
  w.onerror = (ev) => {
    e.roto = `El motor se ha parado. ${ev.message ?? ""}`;
    for (const f of e.espera.values()) f({ fallo: true, error: e.roto });
    e.espera.clear();
  };
  e.pedir = (m) => new Promise((ok) => {
    if (e.roto) return ok({ fallo: true, error: e.roto });
    m.id = siguienteId++;
    e.espera.set(m.id, ok);
    if (m.avisa) avisan.add(ok);
    w.postMessage(m);
  });
  /** Lo cierra; a quien lo pidió con `avisa` se le contesta, para que no espere siempre. */
  e.cerrar = () => { w.terminate(); for (const f of e.espera.values()) if (avisan.has(f)) f({ fallo: true, soltado: true }); };
  return e;
}

/** Encargo para el worker de las herramientas, que se crea al estrenarlas:
 *  así ni el imán ni la lupa esperan a los que pintan la hoja. */
async function geo(m) {
  if (!peticionAbrir) return {};
  // En el teléfono no hay memoria para otra copia del motor con un plano denso:
  // las herramientas usan la misma que pinta (el imán espera algo más, nada más).
  if (MOVIL) {
    const e = equipo[0];
    if (!e?.listo) return {};
    const s = await e.pedir(m);
    if (s.mem) e.mem = s.mem;
    return s;
  }
  if (!geometra) {
    const e = crearWorker();
    geometra = { cerrar: e.cerrar, pedir: e.pedir, abierto: e.pedir({ ...peticionAbrir, avisa: true }) };
  }
  const g = geometra, r = await g.abierto;
  if (g !== geometra) return {};
  if (r.estado !== 0) return { error: r.error };
  const s = await g.pedir(m);
  if (s.mem) g.mem = s.mem;
  return s;
}

function cerrar() {
  conj.recordar();
  sesion++;
  if ($("dlgClave").open) $("dlgClave").close("no");
  const fuera = [...equipo, ...(geometra ? [geometra] : [])];
  geometra = peticionAbrir = archivoActual = disco = null;
  hojaVista = -1;
  equipo = [];
  olvidarMosaicos();
  fallidas.clear();
  comparando = false;
  doc = null;
  for (const e of fuera) e.cerrar();
}

function olvidarMosaicos() {
  for (const m of [...mosaicos.values(), ...previas.values()]) m.bmp.close();
  mosaicos.clear(); previas.clear(); enCurso.clear();
}

/** Lleva un ajuste (giro, capas, comparar) a todas las copias del motor, también
 *  a las que se abran después, y vuelve a pintar todo. */
async function ajustarMotores(m) {
  if (!doc) return [];
  const { tipo = "ajustes", ...resto } = m;
  if (tipo === "comparar") peticionAbrir.comparar = resto.archivo ? resto : null;
  else Object.assign(peticionAbrir, resto);
  const todos = [...equipo, ...(geometra ? [geometra] : [])];
  const s = sesion, r = await Promise.all(todos.map((e) => e.pedir({ tipo, ...resto })));
  if (s !== sesion) return [];
  vista++;
  olvidarMosaicos();
  fallidas.clear();
  pedirDibujo();
  return r;
}

/** Pinta la hoja `p` entera a `s` píxeles por punto en un lienzo nuevo, repartida
 *  entre las copias del motor. `paso(hechos, total)` informa del avance. */
async function pintarHojaEntera(p, s, paso) {
  const w = Math.max(1, Math.round(doc.tam[p * 2] * s)), h = Math.max(1, Math.round(doc.tam[p * 2 + 1] * s));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  const L = 2048, trozos = [];
  for (let y = 0; y < h; y += L) for (let x = 0; x < w; x += L) trozos.push({ x, y, w: Math.min(L, w - x), h: Math.min(L, h - y) });
  const libres = equipo.filter((e) => e.listo);
  let hechos = 0, fallo = null;
  await Promise.all(libres.map(async (e, i) => {
    for (let k = i; k < trozos.length; k += libres.length) {
      const t = trozos[k], r = await e.pedir({ tipo: "pintar", pagina: p, zoom: s, ...t, finas, comparar: comparando });
      if (r.bitmap) { g.drawImage(r.bitmap, t.x, t.y); r.bitmap.close(); } else fallo = r.error || "no se pudo pintar";
      paso?.(++hechos, trozos.length);
    }
  }));
  if (fallo) throw new Error(fallo);
  // Las anotaciones encima, como si la pantalla fuera este lienzo a `s` px por punto.
  const antes = { cam, dpr, tela };
  cam = { x: 0, y: doc.y[p] + doc.tam[p * 2 + 1] / 2, z: s };
  dpr = 1;
  tela = c;
  try { herr.pintarAnotaciones(g, p); } finally { ({ cam, dpr, tela } = antes); }
  return c;
}

// maxMpx: una foto aérea de 80 Mpx se queda en unos 20 (lo que da su reducción a la mitad).
const peticionDe = (mod, archivo, clave, { giro, capas, leido } = {}) => ({ tipo: "abrir", modulo: mod, archivo, clave, maxMB: MOVIL ? 64 : TABLETA ? 96 : 384, maxMpx: MOVIL ? 12 : TABLETA ? 24 : 40, textoJunto: MOVIL, ...(giro ? { giro } : null), ...(capas ? { capas } : null), ...(leido?.size ? { leido: [...leido] } : null) });

/** `mango`: el archivo en el disco (FileSystemFileHandle), si el navegador lo da: permite guardar encima.
 *  `desde`, al cambiar de plano dentro del conjunto: { p, bmp, modo, giro, capas }, la hoja, una imagen suya
 *  que enseñar mientras se pinta, cómo encajarla y cómo se dejó la vista. */
async function abrirArchivo(enDisco, clave = "", mango = null, desde = null) {
  cerrar();
  const s = sesion;
  // Un PDF que se guardó encima se abre sin las anotaciones añadidas: se siguen editando.
  const archivo = await herr.original(enDisco);
  if (s !== sesion) return void desde?.bmp?.close();
  for (const k in medidas) delete medidas[k];
  medidas.inicio = performance.now();
  $("inicio").hidden = true;
  $("nombre").textContent = archivo.name;
  document.title = archivo.name;
  if (!desde?.bmp) avisar("Abriendo…");
  $("vista").classList.add("pintando");
  let mod;
  try { mod = await modulo; } catch (e) { volverAlInicio(); return sinMotor(e); }
  if (s !== sesion) return;
  const jefe = crearWorker();
  equipo = [jefe];
  const peticion = peticionDe(mod, archivo, clave, desde ?? {});
  const r = await jefe.pedir({ ...peticion });
  if (s !== sesion) return;
  if (r.estado === 1) {
    avisar();
    const c = await pedirClave(clave !== "");
    if (s === sesion && c !== null) return abrirArchivo(enDisco, c, mango);
    if (s === sesion) volverAlInicio();
    return;
  }
  if (r.estado !== 0 || !r.paginas) {
    volverAlInicio();
    return avisar("No se pudo abrir este PDF. " + (r.error || ""), 8000);
  }
  avisar();
  montar({ jefe, r, peticion, archivo, enDisco, clave, mango, desde });
  return leerTamanos(s);
}

/** Lo que ha abierto `jefe` pasa a la vista principal. Con `desde.sigue` se llega desplazándose
 *  desde el plano de al lado: { cam, tam, cajas, trozos }, y nada se mueve en la pantalla. */
function montar({ jefe, r, peticion, archivo, enDisco, clave, mango, desde }) {
  const s = sesion, sigue = desde?.sigue;
  equipo = [jefe];
  medidas.abrir = performance.now() - medidas.inicio;
  jefe.listo = true;
  const n = r.paginas, tam = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) tam.set(r.primera ?? [612, 792], i * 2);
  const cajas = new Float64Array(n * 5);
  for (let i = 0; i < n; i++) cajas.set(r.caja ?? [0, 0, 612, 792, 0], i * 5);
  if (sigue) { tam.set(sigue.tam); cajas.set(sigue.cajas); }
  doc = { n, tam, cajas, medido: !!sigue };
  archivoActual = archivo;
  disco = { mango: mango?.createWritable ? mango : null, tam: enDisco.size, fecha: enDisco.lastModified, reabrir: () => abrirArchivo(enDisco, clave, mango) };
  peticionAbrir = peticion;
  maquetar();
  for (const id of ["controles", "accesos", "riel", "opciones", "herramientas", "estado"]) $(id).hidden = false;
  document.body.classList.add("conDoc");
  herr.abrir(archivo, !!sigue);
  $("total").textContent = "/ " + n.toLocaleString("es");
  modo = sigue ? desde.modo : desde ? desde.modo || "entera" : "ancho";
  encajada = { p: 0, y: NaN };
  retenida = NaN;
  const p0 = desde && desde.p < n ? desde.p : 0;
  // (sin «finas», para que la vista previa de verdad se pida igual)
  if (desde?.bmp) previas.set(p0, { bmp: desde.bmp });
  if (sigue) {
    // Lo que ya estaba pintado sirve hasta que lleguen los mosaicos (con otro zoom, aunque sea por nada: así van debajo).
    sigue.trozos.forEach(([p, m], i) => { if (p < n) mosaicos.set(`sigue${i}`, { ...m, pagina: p, z: m.z * (1 + 1e-9) }); });
    cam = sigue.cam;
    if (sigue.fija) retenida = cam.y;
  }
  // El resto de copias se abre mientras la primera ya está pintando.
  // (con otro plano al lado, se le deja algo del procesador)
  const total = Math.max(1, cuantosWorkers(archivo.size) - (desde && conj.abierto ? 2 : 0));
  // (llegando de corrido, solo si uno se queda en él: pasando de largo no compensa, y daría tirones)
  const refuerzos = () => {
    if (s !== sesion) return;
    for (let i = 1; i < total; i++) {
      const e = crearWorker();
      equipo.push(e);
      e.pedir({ ...peticionAbrir }).then((r) => {
        if (s !== sesion) return;
        e.listo = r.estado === 0;
        repartir();
      });
    }
  };
  if (sigue) setTimeout(refuerzos, 600); else refuerzos();
  conj.principal(enDisco, clave, mango, archivo, n);
  if (!sigue) ajustar(p0); // (cuando ya se sabe qué planos tiene al lado)
  pedirDibujo();
}

// ---------- De corrido al plano de al lado ----------

let atado = 0; // cosas a medias que necesitan que siga abierto este plano: guardar, imprimir, el informe…
const atar = (f) => async (...a) => { atado++; try { return await f(...a); } finally { atado--; } };
let relevo = null, retenida = NaN; // el plano que se está abriendo así; y la altura de la cámara en la que no hay que cambiar
/** Abre `d`, que ya se ve al lado del plano abierto, sin que se note: solo cuando está listo ocupa su sitio.
 *  `fija`: aunque no sea el que está en el centro; `hoja`: además, va a esa hoja. */
async function relevar(d, { fija = false, hoja = null } = {}) {
  if (relevo?.d === d && !fija && hoja === null) return;
  const yo = relevo = { d }, s = sesion, sirve = () => relevo === yo && s === sesion && doc && !atado && !document.querySelector("dialog[open]") && !herr.ocupada && conHerr === null && conExtra === null && !(buscador.ocupado && !fija && hoja === null);
  if (!sirve()) { if (relevo === yo) relevo = null; return; }
  let jefe = null;
  try {
    const t0 = performance.now(), archivo = await herr.original(d.archivo), mod = await modulo;
    if (!sirve()) return;
    if (MOVIL) conj.soltarMotor(d); // no hay memoria para tres copias
    const peticion = peticionDe(mod, archivo, d.pase, d);
    const e = jefe = crearWorker(), r = await e.pedir({ ...peticion });
    if (r.estado !== 0 || !r.paginas) { d.sinRelevo = true; return; }
    const tam = new Float32Array(r.paginas * 2), cajas = new Float64Array(r.paginas * 5);
    for (let i = 0; i < r.paginas; i += 1000) {
      const m = await e.pedir({ tipo: "tamanos", desde: i, n: Math.min(1000, r.paginas - i) });
      if (!m.v) return;
      tam.set(m.v, i * 2); cajas.set(m.cajas, i * 5);
    }
    // Mientras se abría se puede haber seguido de largo.
    if (!sirve() || (!fija && hoja === null && leido()?.d !== d)) return;
    const nueva = { x: cam.x, y: cam.y - seguido.posicion(d), z: cam.z }, m = modo, [a, b] = visibles(), viejo = conj.base, L = new Map(), herramienta = herr.herramienta;
    for (let p = a; p <= b; p++) {
      const T = [], v = previas.get(p);
      if (v) { T.push({ bmp: v.bmp, z: v.bmp.width / doc.tam[p * 2], x: 0, y: 0, finas: v.finas }); previas.delete(p); }
      for (const [k, q] of [...mosaicos]) if (q.pagina === p && q.z === nitido && q.finas === finas) { T.push({ bmp: q.bmp, z: q.z, x: q.x, y: q.y, finas }); mosaicos.delete(k); }
      if (T.length) L.set(p, T);
    }
    const trozos = seguido.sacar(d);
    cerrar();
    seguido.guardar(viejo, L);
    for (const k in medidas) delete medidas[k];
    medidas.inicio = t0;
    $("nombre").textContent = archivo.name;
    document.title = archivo.name;
    jefe = null;
    montar({ jefe: e, r, peticion, archivo, enDisco: d.archivo, clave: d.pase, mango: d.mango, desde: { modo: m, sigue: { cam: nueva, tam, cajas, trozos, fija } } });
    if (hoja !== null) irA(hoja);
    if (fija && herramienta !== "mano") avisar(`Ahora trabajas en «${archivo.name}».`, 2500);
  } finally {
    jefe?.cerrar();
    if (relevo === yo) relevo = null;
    pedirDibujo();
  }
}
/** El plano (y la hoja) que está en el centro, si no es el abierto. */
function leido() {
  if (!doc || cam.y === encajada.y || cam.y === retenida) return null;
  const r = seguido.leyendo();
  return r && r.d !== conj.base ? r : null;
}
let completo = false; // ¿está nítido lo que se ve del plano abierto?
let candidato = null, relojRelevo = 0;
/** Al pararse un momento en otro plano, se abre ese. Pasando deprisa por encima, no. */
function vigilar(r) {
  const d = r && !r.d.sinRelevo ? r.d : null;
  if (d === candidato) return;
  candidato = d;
  clearTimeout(relojRelevo);
  if (d) relojRelevo = setTimeout(() => { candidato = null; relevar(d); }, 170);
}
/** Una hoja adelante o atrás; al acabar el plano, el siguiente. */
function pasarHoja(k) {
  if (!doc) return;
  const p = paginaActual() + k, d = p < 0 || p >= doc.n ? seguido.vecino(k) : null;
  if (d) relevar(d, { hoja: k > 0 ? 0 : d.n - 1 }); else irA(p);
}

/** Permiso para guardar encima (el navegador lo pregunta la primera vez). Hay que
 *  pedirlo nada más pulsar: después el navegador ya no deja preguntar. */
async function permisoGuardar() {
  const m = disco?.mango;
  if (!m) return false;
  try {
    const q = { mode: "readwrite" };
    return (await m.queryPermission?.(q) ?? "granted") === "granted" || (await m.requestPermission(q)) === "granted";
  } catch { return false; }
}

/** Escribe el original más `cola` en el mismo archivo. Devuelve "" si ha ido bien;
 *  si no, por qué no ("cambiado": otro programa lo ha tocado desde que se abrió). */
async function guardarEncima(cola) {
  const { mango } = disco, s = sesion, base = archivoActual;
  let w = null;
  try {
    const f = await mango.getFile();
    if (f.size !== disco.tam || f.lastModified !== disco.fecha) return "cambiado";
    // Se escribe aparte y solo al cerrar sustituye al de antes: si algo falla, el PDF queda como estaba.
    w = await mango.createWritable();
    await w.write(new Blob(cola ? [base, cola] : [base]));
    await w.close();
    w = null;
    const n = await mango.getFile();
    if (n.size !== base.size + (cola?.length ?? 0)) return "El archivo no se ha escrito entero.";
    if (s !== sesion) return "";
    disco = { mango, tam: n.size, fecha: n.lastModified, reabrir: () => abrirArchivo(n, peticionAbrir?.clave ?? "", mango) };
    // El principio del archivo nuevo es el original, byte a byte.
    archivoActual = new File([n.slice(0, base.size)], base.name, { type: "application/pdf", lastModified: base.lastModified });
    peticionAbrir.archivo = archivoActual;
    for (const e of [...equipo, ...(geometra ? [geometra] : [])]) e.pedir({ tipo: "archivo", archivo: archivoActual });
    conj.guardado(n);
    return "";
  } catch (e) {
    try { await w?.abort(); } catch { /* ya estaba cerrado */ }
    return e?.message || String(e);
  }
}

/** Trozo de la hoja `p` ([u0, v0, u1, v1], en puntos y como se ve) con sus anotaciones, de `ancho` píxeles. */
async function recorte(p, [u0, v0, u1, v1], ancho) {
  const s = ancho / (u1 - u0), w = Math.round(ancho), h = Math.max(1, Math.round((v1 - v0) * s)), c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  const e = equipo.find((x) => x.listo), r = await e.pedir({ tipo: "pintar", pagina: p, zoom: s, x: Math.round(u0 * s), y: Math.round(v0 * s), w, h, finas });
  if (r.bitmap) { g.drawImage(r.bitmap, 0, 0); r.bitmap.close(); }
  const antes = { cam, dpr, tela };
  cam = { x: u0 - doc.tam[p * 2] / 2 + w / 2 / s, y: doc.y[p] + v0 + h / 2 / s, z: s };
  dpr = 1;
  tela = c;
  try { herr.pintarAnotaciones(g, p); } finally { ({ cam, dpr, tela } = antes); }
  return c;
}

async function leerTamanos(s, siempre = false) {
  const PASO = 1000;
  for (let desde = 0; desde < doc.n; desde += PASO) {
    const r = await equipo[0].pedir({ tipo: "tamanos", desde, n: Math.min(PASO, doc.n - desde) });
    if (s !== sesion) return;
    if (!r.v) continue;
    doc.cajas.set(r.cajas, desde * 5);
    let cambia = false;
    for (let i = 0; i < r.v.length; i++) cambia ||= Math.abs(r.v[i] - doc.tam[desde * 2 + i]) > 0.01;
    if (!cambia && !siempre) continue;
    // Se conserva el punto de la página que se está mirando.
    const p = paginaEn(cam.y), dy = cam.y - doc.y[p], puesta = paginaActual();
    doc.tam.set(r.v, desde * 2);
    maquetar();
    cam.y = doc.y[p] + dy;
    if (desde === 0 && modo) ajustar(puesta); else pedirDibujo();
  }
  doc.medido = true;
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
  for (const id of ["controles", "accesos", "riel", "tiempos", "opciones", "herramientas", "panel", "estado"]) $(id).hidden = true;
  document.body.classList.remove("conDoc");
  $("nombre").textContent = "";
  document.title = "Visor de planos PDF";
  conj.vaciar();
  pedirDibujo();
}

async function pedirClave(mal, nombre = "") {
  const d = $("dlgClave");
  // De una en una: la pueden pedir el plano que se abre y los que se están añadiendo.
  while (d.open) await new Promise((ok) => d.addEventListener("close", ok, { once: true }));
  $("textoClave").textContent = mal ? "Contraseña incorrecta. Prueba otra vez" : nombre ? `«${nombre}» pide contraseña` : "Este PDF pide contraseña";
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

// Lo que tapan los paneles que flotan sobre la hoja (cabecera, herramientas y barra de
// abajo): la hoja se encaja y se centra en lo que queda libre.
let libre = { a: 0, b: 0, i: 0, d: 0 };
function huecos() {
  const v = $("vista").getBoundingClientRect(), tapa = (id) => { const e = $(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width && r.height && r.right > v.left && r.left < v.right && r.bottom > v.top && r.top < v.bottom ? r : null; };
  const c = tapa("barra"), e = tapa("estado"), h = tapa("herramientas");
  libre = { a: c ? Math.max(0, c.bottom - v.top) : 0, b: e ? Math.max(0, v.bottom - e.top) : 0, i: h ? Math.max(0, h.right - v.left) : 0, d: 0 };
}
function limitar() {
  const { a, b, i, d } = libre, ox = (i - d) / 2 / cam.z, oy = (a - b) / 2 / cam.z;
  const mw = (W - i - d) / cam.z / 2, mh = (H - a - b) / cam.z / 2, m = 24 / cam.z;
  const l = seguido.limites(), lx = Math.max(0, (l?.ancho ?? doc.ancho) / 2 + m - mw), y = cam.y + oy;
  cam.x = cota(cam.x + ox, -lx, lx) - ox;
  // De corrido se llega hasta el primer y el último plano del conjunto, que se pueden dejar centrados.
  if (l) cam.y = cota(y, Math.min(l.a + mh - m, l.a + l.pa / 2), Math.max(l.b + m - mh, l.b - l.pb / 2)) - oy;
  else cam.y = (doc.alto + 2 * m <= 2 * mh ? doc.alto / 2 : cota(y, mh - m, doc.alto + m - mh)) - oy;
}

/** Cambia el zoom dejando quieto el punto de pantalla (px, py). */
function zoomEn(z, px = W / 2, py = H / 2) {
  if (!doc) return;
  z = cota(z, ZOOM_MIN, ZOOM_MAX);
  const k = 1 / cam.z - 1 / z, z0 = cam.z, donde = cam.y + (py - H / 2) / z0;
  cam.x += (px - W / 2) * k;
  cam.y += (py - H / 2) * k;
  cam.z = z;
  cam.y += seguido.corregir(z0, donde);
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

let encajada = { p: 0, y: NaN }; // la última hoja que se encajó, y dónde quedó la cámara
function ajustar(p = paginaActual()) {
  if (!doc) return;
  const w = doc.tam[p * 2], h = doc.tam[p * 2 + 1];
  huecos();
  const { a, b, i, d } = libre, za = (W - i - d - 48) / w, zh = (H - a - b - 48) / h;
  cam.z = cota(modo === "entera" ? Math.min(za, zh) : za, ZOOM_MIN, ZOOM_MAX);
  cam.x = -(i - d) / 2 / cam.z;
  cam.y = modo === "entera" ? doc.y[p] + h / 2 - (a - b) / 2 / cam.z : doc.y[p] + (H / 2 - a - 24) / cam.z;
  limitar();
  encajada = { p, y: cam.y };
  clearTimeout(relojZoom);
  nitido = cam.z * dpr;
  pedirDibujo();
}

function irA(p) {
  if (!doc) return;
  p = cota(p, 0, doc.n - 1);
  if (modo) return ajustar(p);
  cam.y = doc.y[p] + (H / 2 - libre.a - 24) / cam.z;
  limitar();
  retenida = cam.y;
  pedirDibujo();
}

/** Hoja que se está leyendo: la encajada, si no se ha movido desde entonces (en un teléfono
 *  caben dos o tres planos apaisados), o la que pasa por el tercio de arriba. */
const paginaActual = () => (cam.y === encajada.y && encajada.p < doc.n ? encajada.p : paginaEn(cam.y - H / cam.z / 2 + (H / cam.z) * 0.35));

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
  // Una raya fina arriba mientras falte algo por dibujar.
  const falta = !!doc && !pintarHojas();
  completo = !falta;
  $("vista").classList.toggle("pintando", falta && !fallidas.size);
  if (!doc) return;
  if (!falta) {
    medidas.nitido ??= performance.now() - medidas.inicio;
    if (desdeZoom !== null) { medidas.zoom = performance.now() - desdeZoom; desdeZoom = null; }
  }
  seguido.pintar(ctx);
  conj.pintar(ctx);
  buscador.pintar(ctx);
  extras.pintar(ctx);
  herr.pintar(ctx);
  barraDeEstado();
}

/** Pinta las hojas visibles. Devuelve true si no falta ningún mosaico. */
function pintarHojas() {
  const s = cam.z * dpr, [a, b] = visibles();
  const viejos = [];
  let completo = true;
  for (const m of mosaicos.values()) {
    // De otros zooms solo sirve lo parecido: lo demás ya lo cubre la vista previa.
    const k = s / m.z;
    if (m.pagina >= a && m.pagina <= b && (m.z !== nitido || m.finas !== finas) && k > 0.3 && k < 12) viejos.push(m);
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
  return completo;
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
    r.push({ clave: `${p}|${z}|${tx}|${ty}|${finas}`, finas, pagina: p, zoom: z, x, y, w, h, d: cx * cx + cy * cy });
  }
  return r;
}

// ---------- Reparto de trabajo ----------

function trabajoPrevia(p) {
  const w = doc.tam[p * 2], h = doc.tam[p * 2 + 1], zoom = PREVIA / Math.max(w, h);
  return { clave: `v${p}|${finas}`, finas, previa: true, pagina: p, zoom, x: 0, y: 0, w: Math.max(1, Math.ceil(w * zoom)), h: Math.max(1, Math.ceil(h * zoom)) };
}

/** Lo que hace falta ahora mismo, de más a menos urgente. */
function cola() {
  const [a, b] = visibles(), r = [];
  const previa = (p) => { if (p >= 0 && p < doc.n && previas.get(p)?.finas !== finas) r.push(trabajoPrevia(p)); };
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
  const s = sesion, vv = vista;
  e.ocupado = true;
  enCurso.add(t.clave);
  const { pagina, zoom, x, y, w, h, finas } = t;
  const r = await e.pedir({ tipo: "pintar", pagina, zoom, x, y, w, h, finas, comparar: comparando });
  if (s !== sesion) { r.bitmap?.close(); return; }
  e.ocupado = false;
  if (vv !== vista) { r.bitmap?.close(); repartir(); return; } // pintado con el giro o las capas de antes
  enCurso.delete(t.clave);
  if (r.bitmap) {
    if (!e.paginas.includes(pagina)) e.paginas = [pagina, ...e.paginas].slice(0, 12);
    if (r.msLeer > 0.5) medidas.leer = r.msLeer;
    if (r.mem) e.mem = r.mem;
    medidas.primera ??= performance.now() - medidas.inicio;
    if (t.previa) { previas.get(pagina)?.bmp.close(); previas.set(pagina, { bmp: r.bitmap, finas }); podar(previas, MAX_PREVIAS); }
    else { mosaicos.set(t.clave, { bmp: r.bitmap, pagina, z: zoom, x, y, finas }); podar(mosaicos, MAX_MOSAICOS); }
  } else {
    fallidas.add(pagina);
    avisar(`La página ${pagina + 1} no se puede mostrar. ${r.error ?? ""}`, 6000);
  }
  repartir(); // sin esperar al siguiente fotograma: el worker no se queda parado
  pedirDibujo();
}

// ---------- Barra ----------

/** De dónde a dónde se puede ir: el plano o, de corrido, todo el conjunto. */
const tramo = () => { const l = seguido.limites(); return l ? [l.a, l.b] : [0, doc.alto]; };
function barraDeEstado() {
  // Pasando por otro plano, su nombre y su hoja, aunque todavía no se haya abierto.
  const otro = leido(), pon = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  vigilar(otro);
  ocr.mirar();
  if (document.activeElement !== $("pagina")) $("pagina").value = (otro ? otro.p : paginaActual()) + 1;
  pon("total", "/ " + (otro?.d.n ?? doc.n).toLocaleString("es"));
  pon("nombre", otro?.d.nombre ?? archivoActual.name);
  if (paginaActual() !== hojaVista) { hojaVista = paginaActual(); herr.cambioDeHoja(); }
  // (Solo si cambia: si se reescribe con el botón apretado, Safari no da el clic.)
  const cuanto = Math.round((cam.z / CIEN) * 100).toLocaleString("es") + " %";
  if ($("zoom").textContent !== cuanto) $("zoom").textContent = cuanto;
  const ve = H / cam.z, riel = $("riel"), [a, b] = tramo(), cabe = b - a + 48 / cam.z <= ve;
  riel.hidden = cabe;
  if (!cabe) {
    const alto = Math.max(32, (ve / (b - a)) * H);
    const f = (cam.y - a - ve / 2 + 24 / cam.z) / (b - a + 48 / cam.z - ve);
    $("pulgar").style.height = alto + "px";
    $("pulgar").style.top = cota(f, 0, 1) * (H - alto) + "px";
  }
  if (!$("tiempos").hidden) {
    const filas = [
      ["Abrir", ms(medidas.abrir)], ["Primera imagen", ms(medidas.primera)], ["Pantalla nítida", ms(medidas.nitido)],
      ["Leer la página", ms(medidas.leer)], ["Último zoom", ms(medidas.zoom)], ["Workers", equipo.filter((e) => e.listo).length],
      ["Memoria del motor", equipo.some((e) => e.mem) ? Math.round((equipo.reduce((a, e) => a + (e.mem ?? 0), 0) + (geometra?.mem ?? 0)) / 2 ** 20).toLocaleString("es") + " MB" : "–"],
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
  const r = $("vista").getBoundingClientRect(), p = doc ? paginaActual() : 0; // antes de cambiar de tamaño
  W = r.width; H = r.height;
  huecos();
  lienzo.width = Math.max(1, Math.round(W * dpr));
  lienzo.height = Math.max(1, Math.round(H * dpr));
  if (!doc) return dibujar();
  if (modo) return ajustar(p);
  limitar();
  nitido = cam.z * dpr;
  dibujar();
  repartir();
}

// ---------- Herramientas ----------

// Pasos entre la hoja del PDF (y hacia arriba, sin girar) y la hoja como se ve,
// en puntos desde su esquina superior izquierda.
function enVista(p, [x, y]) {
  const [x0, y0, x1, y1, g] = doc.cajas.subarray(p * 5, p * 5 + 5);
  return g === 90 ? [y - y0, x - x0] : g === 180 ? [x1 - x, y - y0] : g === 270 ? [y1 - y, x1 - x] : [x - x0, y1 - y];
}
function deVista(p, u, v) {
  const [x0, y0, x1, y1, g] = doc.cajas.subarray(p * 5, p * 5 + 5);
  return g === 90 ? [x0 + v, y0 + u] : g === 180 ? [x1 - u, y0 + v] : g === 270 ? [x1 - v, y1 - u] : [x0 + u, y1 - v];
}

// (en los iPhone y iPad de antes de iOS 18.4 no se pueden elegir carpetas)
const CON_CARPETAS = !!window.showDirectoryPicker || "webkitdirectory" in HTMLInputElement.prototype;
const api = {
  instalable: () => !!instalacion,
  instalar: () => instalar(),
  verAtajos: () => verAtajos(),
  zoomEn: (z, x, y) => zoomEn(z, x, y),
  mover: (dx, dy) => mover(dx, dy),
  lienzo, avisar, geo, enVista, deVista, origen, visibles, pintarHojas,
  redibujar: pedirDibujo,
  pagina: paginaActual,
  get doc() { return doc; },
  get archivo() { return archivoActual; },
  get cam() { return cam; },
  get dpr() { return dpr; },
  get W() { return W; },
  get modo() { return modo; },
  get nitido() { return nitido; },
  get completo() { return completo; },
  get libre() { return libre; },
  /** La altura que cae en el centro de lo que no tapan las barras. */
  centro: () => cam.y + (libre.a - libre.b) / 2 / cam.z,
  estirar, relevar, atar,
  vecinoEn: (x, y) => seguido.enPunto(x, y),
  olvidarTrozos: (d) => seguido.olvidar(d),
  /** Las anotaciones de la hoja `p` de otro plano del conjunto, que empieza en la altura `y`. */
  anotacionesDe(g, d, p, { n, tam, y }, y0) {
    const lista = herr.listaDe(d.guardado?.slice(4));
    if (!lista?.some((a) => a.pag === p) || !d.cajas) return;
    const antes = { cam, doc }, cajas = new Float64Array(n * 5);
    cajas.set(conj.cajaVista(d, p), p * 5);
    cam = { ...cam, y: cam.y - y0 };
    doc = { n, tam, y, cajas };
    try { herr.pintarAnotaciones(g, p, lista); } finally { ({ cam, doc } = antes); }
  },
  /** ¿Está ya pintado lo que se ve? */
  get quieto() { return !!doc && !enCurso.size; },
  get finas() { return finas; },
  giro: (p) => (doc.cajas[p * 5 + 4] * Math.PI) / 180,
  tam: (p) => [doc.tam[p * 2], doc.tam[p * 2 + 1]],
  /** Hoja y punto bajo (x, y) de pantalla. Con `p`, siempre en esa hoja; sin él, null si cae fuera. */
  aHoja(x, y, p) {
    const dx = cam.x + (x - W / 2) / cam.z, dy = cam.y + (y - H / 2) / cam.z;
    const q = p ?? paginaEn(dy), u = dx + doc.tam[q * 2] / 2, v = dy - doc.y[q];
    if (p == null && (u < 0 || v < 0 || u > doc.tam[q * 2] || v > doc.tam[q * 2 + 1])) return null;
    return { pag: q, pt: deVista(q, u, v) };
  },
  aPantalla(p, pt) {
    const [u, v] = enVista(p, pt), s = cam.z * dpr, L = tela ?? lienzo;
    return [(u - doc.tam[p * 2] / 2 - cam.x) * s + L.width / 2, (doc.y[p] + v - cam.y) * s + L.height / 2];
  },
  /** Ejecuta `f` con el zoom ×k y lo que hay en (x, y) llevado a (cx, cy). */
  conCamara(k, x, y, cx, cy, f) {
    const antes = cam, z = cam.z * k;
    cam = { x: cam.x + (x - W / 2) / cam.z - (cx - W / 2) / z, y: cam.y + (y - H / 2) / cam.z - (cy - H / 2) / z, z };
    try { f(); } finally { cam = antes; }
  },
  get H() { return H; },
  get vista() { return vista; },
  get comparando() { return comparando; },
  set comparando(x) { comparando = x; },
  get nombre() { return archivoActual?.name ?? ""; },
  get peticion() { return peticionAbrir; },
  get herramienta() { return herr.herramienta; },
  irA, mover, ajustarMotores, pintarHojaEntera, recorte, permisoGuardar, guardarEncima,
  /** ¿Se puede guardar en el mismo archivo? ¿Lleva ya anotaciones nuestras? */
  get encima() { return !!disco?.mango; },
  get conMarcas() { return !!disco && disco.tam !== archivoActual.size; },
  guardarCopia: () => herr.guardar(true),
  exportarTrabajo: () => herr.exportarTrabajo(), importarTrabajo: () => herr.importarTrabajo(),
  reabrir: () => disco?.reabrir(),
  menu: (...a) => herr.menu(...a),
  elegirCarpeta: (sumar) => elegirCarpeta(sumar), conCarpetas: CON_CARPETAS,
  /** Un encargo para todas las copias del motor que tienen este plano abierto. */
  aTodos(m) { for (const e of [...equipo, ...(geometra ? [geometra] : [])]) e.pedir({ ...m }); },
  /** Se ha reconocido el texto de esas hojas: lo que dependía de él se vuelve a mirar. */
  hayTexto(hojas) { herr.releer(hojas); buscador.repetir(hojas); pedirDibujo(); },
  get ocr() { return ocr; },
  crearWorker, modulo, pedirClave, abrirArchivo, tableta: TABLETA, movil: MOVIL,
  original: (f) => herr.original(f),
  get marcas() { return herr.marcas; },
  get ruedaAmplia() { return ruedaAmplia; },
  get conjunto() { return conj; },
  verPestana: (p) => extras.verPestana(p),
  encajar(p, m) { modo = m; ajustar(p); },
  /** Los paneles han cambiado de sitio: la hoja ajustada a la ventana se acomoda a lo que queda libre. */
  recolocar() { if (!doc) return; if (modo) return ajustar(); huecos(); limitar(); pedirDibujo(); },
  /** Las anotaciones de la hoja `p` en otro lienzo, con su propia cámara (el centro, en puntos de la hoja). */
  anotacionesEn(g, donde, p, c, escala) {
    if (!doc || p >= doc.n) return;
    const antes = { cam, dpr, tela };
    cam = { x: c.x - doc.tam[p * 2] / 2, y: doc.y[p] + c.y, z: c.z };
    dpr = escala;
    tela = donde;
    try { herr.pintarAnotaciones(g, p); } finally { ({ cam, dpr, tela } = antes); }
  },
  marcarTexto: (t) => herr.marcarTexto(t),
  caja: (p) => Array.from(doc.cajas.subarray(p * 5, p * 5 + 4)),
  /** Después de girar: lee los tamaños nuevos y encaja la hoja que se veía. */
  async rehacerHojas() {
    const p = paginaActual(), s = sesion;
    await leerTamanos(s, true);
    if (s !== sesion) return;
    if (!modo) modo = "entera";
    ajustar(p);
  },
  /** Lleva el punto `pt` de la hoja `p` al centro (y, con `z`, a ese zoom). */
  mirar(p, pt, z) {
    if (z) { cam.z = cota(z, ZOOM_MIN, ZOOM_MAX); nitido = cam.z * dpr; desdeZoom = performance.now(); }
    const [u, v] = enVista(p, pt);
    cam.x = u - doc.tam[p * 2] / 2;
    cam.y = doc.y[p] + v;
    modo = "";
    limitar();
    retenida = cam.y;
    pedirDibujo();
  },
};
const herr = crearHerramientas(api);
const buscador = crearBuscador(api);
const extras = crearExtras(api);
const conj = crearConjunto(api);
const seguido = crearSeguido(api, conj.dentro);
const ocr = crearOcr(api, conj.dentro);
function ponerCorrido(si) {
  seguido.poner(si);
  if (doc) { limitar(); pedirDibujo(); }
  avisar(si ? "Al acabar un documento sigue el siguiente." : "Cada documento, por separado.", 2500);
}

// Botón "Mostrar grosor de línea", como en CAD: apagado, todo se pinta con el trazo mínimo.
function verFinas(si) {
  finas = si;
  try { localStorage.setItem("visor-finas", String(si)); } catch { /* navegación privada */ }
  $("grosores").setAttribute("aria-pressed", String(!si));
  pedirDibujo();
}
$("grosores").onclick = () => { verFinas(!finas); avisar(`Grosor de línea: ${finas ? "desactivado" : "activado"}`, 1500); };
try { if (localStorage.getItem("visor-finas") === "true") verFinas(true); } catch { /* navegación privada */ }
new ResizeObserver(medir).observe($("vista"));

// ---------- Entrada ----------

// En Edge y Chrome, con su propio selector: así se puede guardar en el mismo archivo.
async function elegir() {
  if (!window.showOpenFilePicker) return $("archivo").click();
  let M;
  try {
    M = await showOpenFilePicker({ id: "planos", multiple: true, types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }] });
  } catch (e) {
    if (e.name !== "AbortError") $("archivo").click(); // no lo permite la empresa: como siempre
    return;
  }
  abrirVarios(await Promise.all(M.map((m) => m.getFile())), M);
}
let apertura = 0;
/** El primero (por carpeta y nombre) se abre; los demás quedan en el mismo conjunto de planos.
 *  Si no se puede abrir, se prueba con el siguiente. `faltan`: carpetas que no se han podido leer.
 *  `nuevo`: aunque alguno ya estuviera en el conjunto abierto, se empieza otro. */
async function abrirVarios(archivos, mangos = [], faltan = [], nuevo = archivos.length > 1) {
  const L = ordenar(archivos.map((f, i) => [f, mangos[i] ?? null]));
  if (!L.length) return;
  dejarDeBuscar();
  if (nuevo) conj.vaciar();
  const esta = ++apertura, fallidos = [];
  while (L.length) {
    const [f, m] = L.shift();
    await abrirArchivo(f, "", m);
    if (esta !== apertura) return; // se ha abierto otra cosa
    if (doc) break;
    fallidos.push(f.name);
  }
  if (doc && (L.length || fallidos.length || faltan.length)) conj.anadir(L.map((x) => x[0]), L.map((x) => x[1]), fallidos, faltan);
}

// ---------- Carpetas, y lo que se suelta con planos abiertos ----------

const MUCHOS = 200; // a partir de aquí se pregunta: puede que la carpeta no fuera esa
/** Elegir una carpeta: se abren todos sus planos, también los de las subcarpetas; con `sumar`, se añaden a los que hay. */
async function elegirCarpeta(sumar = false) {
  const aMano = () => { $("archivoCarpeta").dataset.sumar = sumar ? "si" : ""; $("archivoCarpeta").click(); };
  if (!CON_CARPETAS) return;
  if (!window.showDirectoryPicker) return aMano();
  let d;
  try { d = await showDirectoryPicker({ id: "planos", mode: "read" }); } catch (e) {
    if (e.name !== "AbortError") aMano(); // no lo permite la empresa: como siempre
    return;
  }
  const r = await reunir([{ nombre: d.name, mango: d }]);
  if (r) llegan(r, d.name, sumar ? "sumar" : "abrir");
}
let busqueda = 0;
function dejarDeBuscar() { busqueda++; conj.buscando(null); }
/** Busca los PDF de las carpetas `D`, diciendo cuántos van. Devuelve null si se deja con Esc o se abre otra cosa. */
async function reunir(D) {
  const esta = ++busqueda, sigue = () => esta === busqueda;
  let n = 0;
  const tecla = (e) => { if (e.key !== "Escape" || !sigue()) return; e.preventDefault(); e.stopPropagation(); dejarDeBuscar(); avisar("Búsqueda cancelada.", 2500); };
  addEventListener("keydown", tecla, true);
  avisar();
  conj.buscando(0);
  try {
    const r = await deCarpetas(D, (k) => { n += k; if (sigue()) conj.buscando(n); }, sigue);
    return sigue() ? r : null;
  } finally {
    removeEventListener("keydown", tecla, true);
    if (sigue()) conj.buscando(null);
  }
}
/** Planos que llegan de una carpeta o de lo que se suelta. `que`: "abrir", "sumar" o "preguntar" (si ya hay alguno abierto). */
async function llegan({ L, faltan }, carpeta, que) {
  const n = L.length, F = L.map((x) => x[0]), M = L.map((x) => x[1]), num = (k) => k.toLocaleString("es"), hay = conj.tamano;
  if (!n) return avisar(carpeta ? `En «${carpeta}» no hay ningún PDF${faltan.length ? " que se pueda leer" : ", tampoco en sus subcarpetas"}.` : "Ahí no hay ningún PDF.", 5000);
  if (!hay) que = "abrir";
  if (que === "preguntar") {
    const ya = conj.repetidos(F), uno = n === 1, abierto = hay === 1 ? `Ahora tienes abierto «${conj.principalEs}».` : `Ahora tienes abierto un conjunto de ${num(hay)} planos.`;
    que = await preguntar(carpeta ? `«${carpeta}» tiene ${uno ? "un plano" : `${num(n)} planos`}` : uno ? `«${F[0].name}»` : `Has soltado ${num(n)} planos`,
      `${abierto} ¿${uno ? "Lo añado" : "Los añado"} o ${hay === 1 ? "lo" : "los"} reemplazo?${!ya ? "" : ya === n ? ` ${uno ? "Este plano ya está" : "Todos están ya"} entre los abiertos.` : ` ${ya === 1 ? "Uno ya está y no se repetirá" : `${num(ya)} ya están y no se repetirán`}.`}`,
      [["Cancelar", ""], ["Reemplazar", "abrir"], ["Añadir al conjunto", "sumar"]]);
  } else if (n > MUCHOS) {
    que = await preguntar(`«${carpeta}» tiene ${num(n)} planos`, "Son muchos y tardarán en cargarse. ¿Los abro todos?", [["Cancelar", ""], [que === "sumar" ? "Añadir todos" : "Abrir todos", que]]);
  }
  if (!que) return;
  if (que === "sumar" && conj.tamano) return conj.anadir(F, M, null, faltan);
  abrirVarios(F, M, faltan, true);
}
let responder = null;
/** Pregunta con un botón por respuesta: [[texto, valor], …]; el último es el que se espera. Esc: "". */
function preguntar(titulo, texto, botones) {
  const d = $("dlgPlanos");
  responder?.(""); // si se suelta otra cosa con la pregunta a la vista, vale lo último
  $("tituloPlanos").textContent = titulo;
  $("textoPlanos").textContent = texto;
  const B = botones.map(([t, valor], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = () => responder?.(valor); if (i === botones.length - 1) b.className = "principal"; return b; });
  $("botonesPlanos").replaceChildren(...B);
  return new Promise((ok) => {
    responder = (r) => { responder = null; if (d.open) d.close(); ok(r); };
    d.showModal();
    B.at(-1).focus();
  });
}
$("dlgPlanos").addEventListener("close", () => { if (!$("dlgPlanos").open) responder?.(""); });

// ---------- Aplicación instalada ----------
// Funciona sin conexión y, instalada desde Edge o Chrome, Windows la ofrece en
// «Abrir con» para los PDF (y se puede poner como visor predeterminado).
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Sin copia para trabajar sin conexión:", e));
if ("launchQueue" in window) {
  launchQueue.setConsumer(async ({ files }) => {
    if (!files?.length) return;
    abrirVarios(await Promise.all(files.map((f) => f.getFile())), files);
  });
}
let instalacion = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); instalacion = e; $("instalar").hidden = false; });
addEventListener("appinstalled", () => { instalacion = null; $("instalar").hidden = true; });
async function instalar() {
  if (!instalacion) return;
  const e = instalacion;
  instalacion = null;
  $("instalar").hidden = true;
  await e.prompt();
}
$("instalar").onclick = instalar;
$("abrir").onclick = elegir;
for (const id of ["abrirCarpeta", "inicioCarpeta"]) { $(id).hidden = !CON_CARPETAS; $(id).onclick = () => elegirCarpeta(); }
$("archivoCarpeta").onchange = (e) => {
  const F = [...e.target.files], sumar = e.target.dataset.sumar === "si";
  e.target.value = "";
  if (F.length) llegan(deLista(F), F[0].webkitRelativePath.split("/")[0], sumar ? "sumar" : "abrir");
};
$("archivo").onchange = (e) => { const F = [...e.target.files]; e.target.value = ""; abrirVarios(F); };
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("soltar"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("soltar"); });
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("soltar");
  // (hay que pedirlo dentro del suceso: después, lo soltado ya no está)
  const I = [...e.dataTransfer.items].filter((x) => x.kind === "file"), E = I.map((x) => x.webkitGetAsEntry?.() ?? null), mangos = I.map((x) => Promise.race([Promise.resolve(x.getAsFileSystemHandle?.()).catch(() => null), new Promise((ok) => setTimeout(ok, 1500, null))])); // (si el navegador no contesta, sin él)
  const sumar = !!e.target.closest?.("#lateral"); // en la lista de planos no hay duda
  if (E.some((x) => x?.isDirectory)) return soltarCarpetas(E, I.map((x) => x.getAsFile()), mangos, sumar);
  const F = [...e.dataTransfer.files], deTrabajo = (x) => /\.json$/i.test(x.name), f = F.filter((x) => !deTrabajo(x)), t = F.find(deTrabajo);
  // El trabajo de otro equipo; si viene junto con su plano, se pone al abrirlo.
  if (t && !f.length) return herr.leerTrabajo(t);
  if (t) { cerrar(); volverAlInicio(); herr.leerTrabajo(t).then(() => abrirArchivo(f[0])); return; }
  // Con un plano abierto, las imágenes que se sueltan se ponen encima.
  if (doc && f.length && f.every((x) => /^image\//.test(x.type))) herr.ponerFotos(f);
  else if (f[0]) Promise.all(mangos).then((M) => {
    const L = f.map((x, i) => [x, M.length === f.length && M[i]?.kind === "file" ? M[i] : null]);
    if (!conj.tamano) return abrirVarios(L.map((x) => x[0]), L.map((x) => x[1]));
    llegan({ L: ordenar(L.filter(([x]) => esPdf(x))), faltan: [] }, "", sumar ? "sumar" : "preguntar");
  });
});
/** Se han soltado carpetas (y quizá también archivos sueltos). */
async function soltarCarpetas(E, F, mangos, sumar) {
  const M = await Promise.all(mangos), D = [], sueltos = [];
  E.forEach((x, i) => {
    if (x?.isDirectory) D.push({ nombre: x.name, entrada: x, mango: M[i]?.kind === "directory" ? M[i] : null });
    else if (F[i] && esPdf(F[i])) sueltos.push([F[i], M[i]?.kind === "file" ? M[i] : null]);
  });
  const r = await reunir(D);
  if (r) llegan({ L: ordenar([...sueltos, ...r.L]), faltan: r.faltan }, D.length === 1 && !sueltos.length ? D[0].nombre : "", sumar ? "sumar" : "preguntar");
}

// La rueda desplaza (Ctrl+rueda amplía), o amplía como en CAD si se elige así
// en el menú del zoom (entonces se desplaza arrastrando con el botón central).
// En el iPad la barra de la rueda solo tiene sentido si hay trackpad o ratón.
let hayRaton = false;
addEventListener("pointermove", (e) => {
  if (hayRaton || e.pointerType !== "mouse" || !TABLETA) return;
  hayRaton = true;
  $("rueda").hidden = false;
}, { passive: true });
let ruedaAmplia = (() => { try { return localStorage.getItem("visor-rueda") === "ampliar"; } catch { return false; } })();
function ponerRueda(si, callado = false) {
  ruedaAmplia = si;
  try { localStorage.setItem("visor-rueda", si ? "ampliar" : "desplazar"); } catch { /* navegación privada */ }
  // Botón de la barra de abajo (no tiene sentido sin ratón: se oculta en tabletas).
  const b = $("rueda");
  b.hidden = TABLETA && !hayRaton;
  b.setAttribute("aria-pressed", String(si));
  b.title = si ? "La rueda del ratón amplía, como en CAD (pulsa para que desplace). Arrastra con el botón central para moverte." : "La rueda del ratón desplaza; Ctrl+rueda amplía (pulsa para que amplíe, como en CAD)";
  b.title += " (Mayús+R)";
  if (!callado) avisar(si ? "La rueda amplía; arrastra con el botón central para desplazarte." : "La rueda desplaza; Ctrl+rueda amplía.", 3000);
}
ponerRueda(ruedaAmplia, true);
$("rueda").onclick = () => ponerRueda(!ruedaAmplia);
lienzo.addEventListener("wheel", (e) => {
  e.preventDefault();
  const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1;
  const amplia = e.ctrlKey || e.metaKey || (ruedaAmplia && !e.shiftKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX));
  if (amplia) zoomEn(cam.z * Math.exp(-cota(e.deltaY * u, -120, 120) * 0.0025), e.offsetX, e.offsetY);
  else if (e.shiftKey && !e.deltaX) mover(e.deltaY * u, 0);
  else mover(e.deltaX * u, e.deltaY * u);
}, { passive: false });
// Ctrl+rueda fuera del lienzo ampliaría toda la página.
addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

// Un dedo, lápiz o ratón: lo que diga la herramienta. Dos dedos, botón central
// o la barra espaciadora: siempre mover y ampliar.
const dedos = new Map();
let conHerr = null, espacio = false; // puntero que está usando la herramienta
let conExtra = null, enlace = null, desde = null, toque = null, ajeno = null, relojAjeno = 0; // seleccionando texto / tocando un enlace
const soltarHerr = () => { if (conHerr !== null) { conHerr = null; herr.cancelarGesto(); } };
lienzo.addEventListener("pointerdown", (e) => {
  if (!doc || (e.pointerType === "mouse" && e.button > 1)) return;
  if (e.button === 1) e.preventDefault();
  lienzo.focus({ preventScroll: true });
  try { lienzo.setPointerCapture(e.pointerId); } catch { /* ya se ha soltado */ }
  dedos.set(e.pointerId, [e.offsetX, e.offsetY]);
  desde = [e.offsetX, e.offsetY];
  enlace = dedos.size === 1 && e.button === 0 && !herr.activa ? extras.enlaceEn(e.offsetX, e.offsetY) : null;
  toque = dedos.size === 1 && e.button === 0 && !espacio && !e.shiftKey && !herr.activa ? conj.en(e.offsetX, e.offsetY) : null;
  ajeno = dedos.size === 1 && e.button === 0 && !espacio && !toque ? seguido.enPunto(e.offsetX, e.offsetY) : null;
  // Con una herramienta puesta, el primer toque en otro plano lo deja listo para trabajar en él.
  if (ajeno && herr.activa && !herr.ocupada) { relevar(ajeno.d, { fija: true }); ajeno = null; lienzo.classList.add("arrastrando"); return; }
  if (dedos.size > 1) { soltarHerr(); conExtra = null; }
  else if (e.button === 0 && !espacio && extras.abajo(e)) { conExtra = e.pointerId; return; }
  else if (e.button === 0 && !espacio && herr.abajo(e)) { conHerr = e.pointerId; return; }
  lienzo.classList.add("arrastrando");
});
lienzo.addEventListener("pointermove", (e) => {
  const antes = dedos.get(e.pointerId);
  if (conExtra === e.pointerId) return extras.mover(e);
  if (!antes && doc) lienzo.classList.toggle("enlace", !herr.activa && !extras.textoActivo && (!!extras.enlaceEn(e.offsetX, e.offsetY) || !!conj.en(e.offsetX, e.offsetY)));
  if (doc && (conHerr === e.pointerId || !antes)) herr.mover(e);
  // Al llevar una herramienta a otro plano que se ve, se abre: así está listo al pulsar.
  if (!antes && doc) {
    clearTimeout(relojAjeno);
    const o = herr.activa && !herr.ocupada && e.pointerType === "mouse" ? seguido.enPunto(e.offsetX, e.offsetY) : null;
    if (o) relojAjeno = setTimeout(() => relevar(o.d, { fija: true }), 120);
  }
  if (!antes) return;
  const ahora = [e.offsetX, e.offsetY];
  dedos.set(e.pointerId, ahora);
  if (conHerr !== null) return;
  if (dedos.size === 2) {
    const otro = [...dedos].find(([id]) => id !== e.pointerId)[1];
    const d = (p) => Math.hypot(p[0] - otro[0], p[1] - otro[1]);
    zoomEn(cam.z * (d(ahora) / Math.max(1, d(antes))), (ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2);
    mover((antes[0] - ahora[0]) / 2, (antes[1] - ahora[1]) / 2);
  } else if (dedos.size === 1) mover(antes[0] - ahora[0], antes[1] - ahora[1]);
});
lienzo.addEventListener("pointerup", (e) => {
  dedos.delete(e.pointerId);
  if (conExtra === e.pointerId) { conExtra = null; extras.arriba(e); }
  if (desde && Math.hypot(e.offsetX - desde[0], e.offsetY - desde[1]) < 6) {
    // Con las referencias encendidas, los enlaces a otra hoja también se ven al lado.
    if (enlace) { if (conj.activo && enlace.hoja != null) conj.alLado(enlace.hoja, e.pointerType !== "mouse"); else extras.seguir(enlace); }
    else if (toque && conHerr !== e.pointerId) conj.tocar(toque, e.clientX, e.clientY, e.pointerType !== "mouse");
    else if (ajeno && !dedos.size) relevar(ajeno.d, { fija: true });
    else if (e.button === 1 && e.pointerType === "mouse") empezarRapido(lienzo, mover, e.clientX, e.clientY);
  }
  enlace = toque = ajeno = null;
  if (conHerr === e.pointerId) { conHerr = null; herr.arriba(e); }
  if (!dedos.size) lienzo.classList.remove("arrastrando");
});
lienzo.addEventListener("pointercancel", (e) => {
  dedos.delete(e.pointerId);
  if (conExtra === e.pointerId) conExtra = null;
  enlace = toque = null;
  if (conHerr === e.pointerId) soltarHerr();
  if (!dedos.size) lienzo.classList.remove("arrastrando");
});
lienzo.addEventListener("pointerleave", () => herr.salir());
lienzo.addEventListener("dblclick", (e) => { if (doc && !herr.dobleClic(e.offsetX, e.offsetY) && !conj.en(e.offsetX, e.offsetY)) zoomEn(cam.z * 2, e.offsetX, e.offsetY); });
lienzo.addEventListener("contextmenu", (e) => { e.preventDefault(); if (doc && e.pointerType !== "touch") herr.terminar(); });
// Safari ampliaría la página entera al pellizcar. Con los dedos en la pantalla el
// zoom lo llevan los punteros (arriba); el pellizco del trackpad (Magic Keyboard en
// el iPad o iPhone, o el Mac) solo llega como gesto de Safari: con él se amplía el plano.
const tocando = new Set();
addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") tocando.add(e.pointerId); }, true);
for (const t of ["pointerup", "pointercancel"]) addEventListener(t, (e) => tocando.delete(e.pointerId), true);
let gesto = null;
// Nota: en el iPad, el pellizco del trackpad no avisa a la página (ni gestos ni rueda)
// y Safari no deja devolver la escala (probado con la escala inicial y el ancho del
// viewport, dic. 2026): ahí se amplía con el botón de la rueda y dos dedos en el trackpad.
for (const t of ["gesturestart", "gesturechange", "gestureend"]) {
  document.addEventListener(t, (e) => {
    e.preventDefault();
    if (t === "gestureend") { gesto = null; return; }
    if (t === "gesturestart") {
      const r = lienzo.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const dentro = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      gesto = doc && !tocando.size && (dentro || !e.clientX) ? { z: cam.z, x: dentro ? x : W / 2, y: dentro ? y : H / 2 } : null;
      return;
    }
    if (gesto && !tocando.size && e.scale > 0) zoomEn(gesto.z * e.scale, gesto.x, gesto.y);
  }, { passive: false });
}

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
  const [a, b] = tramo();
  cam.y = a + f * (b - a + 48 / cam.z - ve) + ve / 2 - 24 / cam.z;
  limitar();
  pedirDibujo();
}

const ponerModo = (m) => { modo = m; ajustar(paginaActual()); };
const alternarTiempos = () => {
  const o = $("tiempos").hidden = !$("tiempos").hidden;
  $("verTiempos").setAttribute("aria-pressed", String(!o));
  pedirDibujo();
};
$("anterior").onclick = () => pasarHoja(-1);
$("siguiente").onclick = () => pasarHoja(1);
$("menos").onclick = () => zoomEn(cam.z / 1.25);
$("mas").onclick = () => zoomEn(cam.z * 1.25);
$("ancho").onclick = () => ponerModo("ancho");
$("entera").onclick = () => ponerModo("entera");
// El porcentaje abre el menú de zoom (en el móvil es lo único que se ve del zoom).
$("zoom").onclick = () => herr.menu($("zoom"), "Zoom", () => [
  ["Acercar", false, () => zoomEn(cam.z * 1.25), true],
  ["Alejar", false, () => zoomEn(cam.z / 1.25), true],
  ["Tamaño real (100 %)", false, () => zoomEn(CIEN), true],
  ["Ajustar al ancho", false, () => ponerModo("ancho"), true],
  ["Página entera", false, () => ponerModo("entera"), true],
  ...(TABLETA && !hayRaton ? [] : [
    ["Rueda del ratón: desplazar", !ruedaAmplia, () => ponerRueda(false)],
    ["Rueda del ratón: ampliar (como en CAD)", ruedaAmplia, () => ponerRueda(true)],
  ]),
  ...(conj.tamano > 1 ? [["Documentos de corrido", seguido.si, () => ponerCorrido(!seguido.si)]] : []),
]);
$("verTiempos").onclick = alternarTiempos;
$("pagina").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const n = parseInt(e.target.value, 10);
  lienzo.focus();
  if (n) irA(n - 1);
});

addEventListener("keydown", (e) => {
  const c = e.ctrlKey || e.metaKey;
  if (c && e.key.toLowerCase() === "o") { e.preventDefault(); return e.shiftKey ? elegirCarpeta() : elegir(); }
  if (e.altKey && !c && doc && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !document.querySelector("dialog[open]")) { e.preventDefault(); return e.key === "ArrowLeft" ? conj.atras() : conj.adelante(); }
  if (c && e.shiftKey && e.key.toLowerCase() === "f" && doc) { e.preventDefault(); return conj.buscarEnTodos(); }
  if (c && e.key.toLowerCase() === "f" && doc) { e.preventDefault(); return buscador.abrir(); }
  if (c && e.key.toLowerCase() === "c" && doc && extras.copiar()) { e.preventDefault(); return; }
  if (c && e.key.toLowerCase() === "p" && doc) { e.preventDefault(); return extras.imprimir(); }
  if (!doc || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector("dialog[open]")) return;
  if (e.key === " " && herr.activa && e.target === lienzo) { e.preventDefault(); espacio = true; return; }
  if (herr.tecla(e)) return e.preventDefault();
  if (atajo(e)) return e.preventDefault();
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
    i: alternarTiempos,
  }[e.key];
  if (f) { e.preventDefault(); f(); }
});
addEventListener("keyup", (e) => { if (e.key === " ") espacio = false; });
// Los botones de atrás y adelante del ratón.
addEventListener("mouseup", (e) => { if (doc && (e.button === 3 || e.button === 4)) { e.preventDefault(); if (e.button === 3) conj.atras(); else conj.adelante(); } });

// ---------- Atajos de teclado ----------

// Tecla (con «⇧» si va con Mayús) → botón que pulsa. Las letras sueltas que no están
// aquí eligen herramienta (herramientas.js).
const ATAJOS = {
  g: "girar", w: "grosores", m: "verPanel",
  "⇧h": "verLateral", "⇧i": "guardarImagen", "⇧v": "comparar", "⇧e": "escala", "⇧w": "anotFinas",
  "⇧r": "rueda", "⇧l": "verRefs", "⇧b": "dividir", "⇧z": "lupa", "⇧c": "cotas", "⇧d": "desfase",
};
function atajo(e) {
  const c = e.ctrlKey || e.metaKey;
  if (e.key === "?" || e.key === "F1") { verAtajos(); return true; }
  if (c && !e.shiftKey && e.key === "ArrowUp") { pasarHoja(-1); return true; }
  if (c && !e.shiftKey && e.key === "ArrowDown") { pasarHoja(1); return true; }
  if (c || e.altKey || e.key.length !== 1) return false;
  const k = (e.shiftKey ? "⇧" : "") + e.key.toLowerCase();
  if (k === "⇧t") { ocr.estaHoja(); return true; }
  if (k === "⇧g") { extras.girar(-90); return true; }
  const b = $(ATAJOS[k] ?? "");
  // Solo si el botón está a mano: no en un panel o una barra de opciones escondidos.
  if (!b || b.disabled || b.closest("[hidden]")) return false;
  b.click();
  return true;
}
/** Lista de atajos, en un diálogo (tecla ? o F1, o el menú «⋯»). */
function verAtajos() {
  const grupos = [
    ["Archivo", [["Abrir un PDF, o varios", "Ctrl+O"], ...(CON_CARPETAS ? [["Abrir una carpeta de planos", "Ctrl+Mayús+O"]] : []), ["Guardar el PDF con las anotaciones", "Ctrl+S"], ["Guardar una copia", "Ctrl+Mayús+S"], ["Imprimir la hoja", "Ctrl+P"], ["Guardar la hoja como imagen", "Mayús+I"], ["Comparar con otra revisión", "Mayús+V"], ["Buscar texto", "Ctrl+F"], ["Copiar el texto seleccionado", "Ctrl+C"], ["Reconocer el texto de la hoja (escaneada)", "Mayús+T"]]],
    ["Vista", [["Acercar / alejar", "+ / −"], ["Tamaño real", "1"], ["Ajustar al ancho", "2"], ["Página entera", "0"], ["Moverse", "Flechas"], ["Mover arrastrando (mantener)", "Espacio"], ["Desplazamiento rápido", "Clic del botón central"], ["Página anterior / siguiente", "Ctrl+↑ / Ctrl+↓"], ["Primera / última página", "Inicio / Fin"], ["Girar la vista", "G / Mayús+G"], ["Hojas, índice y capas", "Mayús+H"], ["Mediciones y totales", "M"]]],
    ["Conjunto de planos", [["Referencias entre planos", "Mayús+L"], ["Pantalla dividida", "Mayús+B"], ["Buscar en todos los planos", "Ctrl+Mayús+F"], ["Volver / avanzar", "Alt+← / Alt+→"], ["Hoja anterior / siguiente", "Re Pág / Av Pág"], ["Cerrarla", "Esc"]]],
    ["Herramientas", herr.atajos()],
    ["Al dibujar", [["Terminar", "Intro"], ["Cancelar o soltar", "Esc"], ["Quitar el último punto", "Retroceso / U"], ["Cerrar la figura", "C"], ["Lado curvo (áreas, recorridos y polilíneas)", "Q"], ["Medida escrita", "3,5 · 3,5<45 · 4x3"], ["Solo horizontal o vertical (mantener)", "Mayús"], ["Sin imán (mantener)", "Alt"], ["Medidas de cada tramo", "Mayús+C"], ["Cota desplazada", "Mayús+D"], ["Deshacer / rehacer", "Ctrl+Z / Ctrl+Y"], ["Borrar lo seleccionado", "Supr"], ["Editar el texto seleccionado", "Intro"]]],
    ["Seleccionar y copiar", [["Añadir o quitar de la selección", "Mayús+Clic"], ["Seleccionar con un recuadro", "Mayús+Arrastrar"], ["Seleccionar toda la hoja", "Ctrl+A"], ["Copiar / cortar / pegar", "Ctrl+C / Ctrl+X / Ctrl+V"], ["Duplicar", "Ctrl+D"], ["Pegar una foto copiada", "Ctrl+V"], ["Observaciones, o comentar lo elegido", "Mayús+O"]]],
    ["Ayudas al dibujo", [["Referencia a objetos", "F3"], ["Orto", "F8"], ["Rastreo polar", "F10"], ["Rastreo de referencias", "F11"], ["Escala de la hoja", "Mayús+E"], ["Mostrar grosor de línea", "W"], ["Anotaciones finas", "Mayús+W"], ["Ampliador del cursor", "Mayús+Z"], ["La rueda amplía", "Mayús+R"], ["Esta lista", "?"]]],
  ];
  const kbd = (t) => t.split(/( \/ | · )/).flatMap((p) => (/^( \/ | · )$/.test(p) ? [document.createTextNode(p)] : p.split(/(?<=\S)\+(?=\S)/).flatMap((q, i) => [...(i ? [document.createTextNode("+")] : []), Object.assign(document.createElement("kbd"), { textContent: q })])));
  $("listaAtajos").replaceChildren(...grupos.map(([t, filas]) => {
    const s = document.createElement("section"), h = document.createElement("h3"), dl = document.createElement("dl");
    h.textContent = t;
    for (const [n, k] of filas) {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = n;
      dd.append(...kbd(k));
      dl.append(dt, dd);
    }
    s.append(h, dl);
    return s;
  }));
  if (!$("dlgAtajos").open) $("dlgAtajos").showModal();
}

// ---------- Rótulos emergentes ----------

// En lugar del rótulo del navegador (tardío y sin formato): el nombre y, aparte, su atajo.
const tip = Object.assign(document.createElement("div"), { id: "tip", hidden: true });
tip.setAttribute("role", "tooltip");
document.body.append(tip);
let tipDe = null, tipReloj = 0;
function quitarTip() {
  clearTimeout(tipReloj);
  tip.hidden = true;
  if (tipDe && !tipDe.title) tipDe.title = tipDe.dataset.tip;
  tipDe = null;
}
addEventListener("pointerover", (e) => {
  const b = e.pointerType === "mouse" ? e.target.closest?.("button[title], label[title], button[data-tip]") : null;
  if (b === tipDe) return;
  quitarTip();
  if (!b?.title) return;
  tipDe = b;
  b.dataset.tip = b.title;
  b.removeAttribute("title");
  tipReloj = setTimeout(() => {
    const m = b.dataset.tip.match(/^(.*?)\s*\(([^()]*)\)$/s), atajoDe = m && /^(Ctrl|Mayús|F\d|Supr|Esc|Intro|[A-Z0-9?+−-]\b)/.test(m[2]);
    const t = document.createElement("span");
    t.textContent = atajoDe ? m[1] : b.dataset.tip;
    tip.replaceChildren(t);
    if (atajoDe) {
      const k = document.createElement("span");
      k.className = "teclas";
      k.textContent = m[2];
      tip.append(k);
    }
    tip.hidden = false;
    const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    // Junto al botón, hacia dentro de la pantalla: a la derecha de la barra de herramientas,
    // encima de la barra de abajo y debajo de las de arriba.
    const lateral = b.closest("#herramientas") && !matchMedia("(max-width: 760px)").matches;
    let x = lateral ? r.right + 8 : r.left + r.width / 2 - w / 2, y = lateral ? r.top + r.height / 2 - h / 2 : r.top > innerHeight / 2 ? r.top - h - 8 : r.bottom + 8;
    tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + "px";
    tip.style.top = Math.max(6, Math.min(innerHeight - h - 6, y)) + "px";
  }, 450);
});
addEventListener("pointerdown", quitarTip, true);
addEventListener("keydown", quitarTip, true);
addEventListener("blur", quitarTip);
addEventListener("blur", () => { espacio = false; });
