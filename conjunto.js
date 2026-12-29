// Conjunto de planos: varios PDF que se leen juntos. Reconoce el código de cada hoja
// y las referencias entre ellas, y las enseña en una segunda vista, al lado del plano.
import { icono } from "./herramientas.js?v=42";
import * as R from "./referencias.js?v=42";
import { carpetaDe } from "./carpetas.js?v=42";
import { empezar as empezarRapido } from "./rapido.js?v=42";

const $ = (id) => document.getElementById(id);
const cota = (v, a, b) => Math.min(b, Math.max(a, v));
const crear = (t, clase, texto) => { const e = document.createElement(t); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
const boton = (ic, titulo, f) => { const b = crear("button", "ico"); b.type = "button"; b.innerHTML = icono(ic); b.title = titulo; b.setAttribute("aria-label", titulo.replace(/\s*\([^()]*\)$/, "")); b.onclick = f; return b; };
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem("visor-" + k)) ?? d; } catch { return d; } };
const anotar = (k, x) => { try { localStorage.setItem("visor-" + k, JSON.stringify(x)); } catch { /* navegación privada */ } };
const nombrar = (L) => L.slice(0, 3).join(", ") + (L.length > 3 ? ` y ${L.length - 3} más` : "");
const varios = (n, uno, mas) => `${n.toLocaleString("es")} ${n === 1 ? uno : mas}`;
const ZOOM_MIN = 0.02, ZOOM_MAX = 400, FOCO_MS = 3500, MAX_FILAS = 500;

export function crearConjunto(v) {
  // Un plano del conjunto: { id, nombre, carpeta, archivo, pase, mango, n, cajas (con su giro propio),
  // hojas: [texto de cada una], fichas: [{ codigo, titulo }], indice, motor }.
  let docs = [], base = null; // `base`: el que está abierto en la vista principal
  let siguiente = 1, reloj = 0, activo = false, leyendo = false, avisado = true, vistaDe = 0, codigos = null, sinLeer = [];
  // `cual` cambia al empezar otro conjunto; lo que se está añadiendo: tandas en marcha, PDF abiertos y PDF en total.
  let cual = 0, tandaDe = 0, tandas = 0, abiertos = 0, porAbrir = 0;
  let pasos = [], luego = [], turno = 0, foco1 = null; // lo que se ha ido viendo (para volver), y lo que se resalta en la principal
  const lienzo = $("lienzoLado"), ctx = lienzo.getContext("2d", { alpha: false });

  // ---------- Documentos y sus motores ----------

  const nuevo = (archivo, pase, mango) => ({ id: siguiente++, nombre: archivo.name, carpeta: carpetaDe(archivo), archivo, pase, mango, n: 0, cajas: null, hojas: [], fichas: [], indice: [], motor: null, uso: 0 });
  const mismo = (d, f) => d.archivo === f || (d.nombre === f.name && d.archivo.size === f.size && d.archivo.lastModified === f.lastModified);
  const propias = (d) => leer(d.guardado, null) ?? {};
  // Los planos en el orden de la lista: por carpetas, y en cada una según han llegado.
  let enOrden = null, ordenDe = null;
  function porCarpeta() {
    const C = new Map();
    for (const d of docs) if (C.has(d.carpeta)) C.get(d.carpeta).push(d); else C.set(d.carpeta, [d]);
    return C;
  }
  function orden() {
    if (ordenDe !== docs || enOrden.length !== docs.length) { enOrden = [...porCarpeta().values()].flat(); ordenDe = docs; }
    return enOrden;
  }
  const apuntar = (d, x) => { const q = { ...propias(d), ...x }; anotar(d.guardado, q); };

  function soltar(d) { d.motor?.cerrar(); d.motor = null; }

  /** Copia del motor con el plano `d` abierto. La hoja que se ve al lado se pinta aquí,
   *  sin estorbar a la vista principal; en el teléfono no hay memoria para tantas. */
  async function motorDe(d) {
    if (d === base && v.movil) return { pedir: deGeo, estado: 0 };
    d.uso = ++reloj;
    if (!d.motor) {
      const p = v.peticion, e = v.crearWorker(), pide = { tipo: "abrir", modulo: await v.modulo, archivo: d.archivo, clave: d.pase, maxMB: Math.min(p?.maxMB ?? (v.movil ? 64 : 192), 192), maxMpx: p?.maxMpx ?? (v.movil ? 12 : 24), textoJunto: false, giro: d.giro, capas: d.capas, leido: d.leido?.size ? [...d.leido] : null };
      // El mismo PDF se ve igual que en la vista principal: con su giro y sus capas.
      if (d === base && p) Object.assign(pide, { archivo: p.archivo, clave: p.clave, giro: p.giro, capas: p.capas });
      if (d.motor) e.cerrar(); // otro se adelantó mientras se esperaba al motor
      else {
        const pedir = (m) => e.pedir({ ...m, avisa: true });
        d.motor = { cerrar: e.cerrar, pedir, abierto: pedir(pide) };
        const max = v.movil ? 1 : v.tableta ? 2 : 4, usados = docs.filter((o) => o.motor && o !== d && o !== L.d).sort((a, b) => a.uso - b.uso);
        while (usados.length > max - 1) soltar(usados.shift());
      }
    }
    const m = d.motor, r = await m.abierto;
    return { pedir: m.pedir, estado: r.estado ?? 9, r };
  }
  // Con `avisa`, si el plano se cierra a medias la respuesta llega igual ({ soltado: true }).
  async function deGeo(m) {
    const d = v.doc, r = d ? await v.geo({ ...m, avisa: true }) : {};
    return d && d === v.doc ? r : { ...r, soltado: true };
  }
  /** Para leer textos: en el plano abierto ya hay un motor que no pinta. */
  const lector = (d) => (d === base ? Promise.resolve({ pedir: deGeo, estado: 0 }) : motorDe(d));

  /** Recorte y giro de la hoja, sin el giro de la vista. */
  const cajaDe = (d, p) => Array.from(d.cajas.subarray(p * 5, p * 5 + 5));
  /** Lo mismo, tal como se está viendo. */
  const giroDe = (d) => (d === base && v.peticion ? v.peticion.giro : d.giro) || 0;
  function cajaVista(d, p) { const c = cajaDe(d, p); c[4] = (c[4] + giroDe(d)) % 360; return c; }
  /** (Antes de leer los tamaños de todas, el de la primera.) */
  function tamDe(d, p) { if (!d.cajas) { const [w, h] = d.primera ?? [612, 792]; return giroDe(d) % 180 ? [h, w] : [w, h]; } const [x0, y0, x1, y1, g] = cajaVista(d, p); return g % 180 ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0]; }

  async function leerCajas(d) {
    if (d.cajas) return true;
    const m = await lector(d), cajas = new Float64Array(d.n * 5), g = giroDe(d);
    if (m.estado) return false;
    for (let i = 0; i < d.n; i += 1000) {
      const r = await m.pedir({ tipo: "tamanos", desde: i, n: Math.min(1000, d.n - i) });
      if (!r.cajas || r.soltado) return r.soltado ? null : false;
      cajas.set(r.cajas, i * 5);
    }
    for (let i = 0; i < d.n; i++) cajas[i * 5 + 4] = (cajas[i * 5 + 4] - g + 360) % 360;
    d.cajas ??= cajas;
    return true;
  }

  /** El plano que se acaba de abrir en la vista principal. Si ya era del conjunto, lo demás se queda. */
  function principal(archivo, pase, mango, original, n) {
    let d = docs.find((x) => mismo(x, archivo));
    if (!d) {
      for (const x of docs) soltar(x);
      cerrarLado();
      pasos = []; luego = [];
      olvidarMinis();
      d = nuevo(archivo, pase, mango);
      docs = [d];
      cual++;
      tandas = 0;
      codigos = null;
    } else { soltar(d); if (base && base !== d) soltar(base); d.pase = pase; d.mango = mango ?? d.mango; }
    base = d;
    foco1 = null;
    d.archivo = archivo;
    d.n = n;
    d.giro = v.peticion?.giro ?? 0;
    d.capas = v.peticion?.capas ?? null;
    d.guardado = "ref:" + (original.claveDoc ?? `doc:${original.name}:${original.size}`);
    vistaDe = v.vista;
    enPagina.clear();
    lista();
    flechas();
    v.ocr.alAbrir(d);
    if (hacenFalta()) leerTodo();
  }
  /** Se ha reconocido el texto de unas hojas (OCR): se vuelven a leer. */
  function releer(d, P) {
    for (const p of P) { if (d.hojas[p]) { d.hojas[p] = null; d.hechas--; } conLetras.delete(`${d.id}|${p}`); enPagina.delete(`${d.id}|${p}`); }
    if (hacenFalta()) leerTodo();
  }
  /** Antes de cerrar el plano principal: cómo se ha dejado, por si se vuelve a él. */
  function recordar() {
    if (!base || !v.doc || !v.peticion) return;
    base.giro = v.peticion.giro || 0;
    base.capas = v.peticion.capas ?? null;
    if (base.cajas || !v.doc.medido) return void (base.primera ??= base.giro % 180 ? v.tam(0).reverse() : v.tam(0));
    base.cajas = Float64Array.from(v.doc.cajas, (x, i) => (i % 5 === 4 ? (x - base.giro + 360) % 360 : x));
  }
  function vaciar() { for (const d of docs) soltar(d); docs = []; base = null; cual++; tandas = 0; $("carga").hidden = true; codigos = null; pasos = []; luego = []; flechas(); olvidarMinis(); cerrarLado(); cerrarHallazgos(); }

  /** Añade PDF al conjunto, sin quitar el que se está viendo. */
  async function anadir(archivos, mangos = [], fallidos = null, faltan = []) {
    // `fallidos`: los que no se han podido abrir antes que el principal, si se abren todos a la vez.
    // `faltan`: carpetas de las que no se ha podido leer lo que hay.
    let hechos = 0;
    // Mientras se añaden se puede cambiar de plano, dibujar o lo que sea: solo se deja si se abre otro conjunto.
    const este = cual, F = archivos.map((f, i) => [f, mangos[i] ?? null]).filter(([f]) => (/\.pdf$/i.test(f.name) || f.type === "application/pdf") && !docs.some((x) => mismo(x, f)));
    if (!F.length) {
      const no = [...fallidos ?? [], ...faltan];
      if (no.length) v.avisar(`No se pudo leer ${nombrar(no)}.`, 6000);
      else if (!fallidos && archivos.length) v.avisar(archivos.length > 1 ? "Esos planos ya están en el conjunto." : "Ese plano ya está en el conjunto.", 4000);
      return;
    }
    if (!tandas || tandaDe !== cual) { sinLeer = []; tandas = abiertos = porAbrir = 0; tandaDe = cual; }
    tandas++;
    if (fallidos) { sinLeer.push(...fallidos); abiertos += 1 + fallidos.length; porAbrir += 1 + fallidos.length; }
    sinLeer.push(...faltan);
    porAbrir += F.length;
    progreso();
    try {
      for (const [f, mango] of F) {
        if (docs.some((x) => mismo(x, f))) { abiertos++; continue; }
        const d = nuevo(f, "", mango);
        let m = await motorDe(d);
        while (m.estado === 1) {
          soltar(d);
          v.avisar();
          const c = await v.pedirClave(d.pase !== "", f.name);
          if (c === null) break;
          d.pase = c;
          m = await motorDe(d);
        }
        if (este !== cual) return soltar(d);
        abiertos++;
        if (m.estado || !m.r.paginas) { soltar(d); if (m.estado !== 1) sinLeer.push(f.name), v.avisar(`No se pudo abrir ${f.name}. ${m.r?.error ?? ""}`, 6000); progreso(); continue; }
        d.n = m.r.paginas;
        d.primera = m.r.primera;
        const o = await v.original(f);
        if (este !== cual) return soltar(d);
        if (docs.some((x) => mismo(x, f))) { soltar(d); continue; } // lo ha puesto otra tanda
        d.guardado = "ref:" + (o.claveDoc ?? `doc:${o.name}:${o.size}`);
        docs.push(d);
        v.ocr.alAbrir(d);
        hechos++;
        lista();
      }
    } finally { if (este === cual) { tandas--; progreso(); } }
    if (hechos) { avisado = false; poner(true); leerTodo(); }
  }
  function quitar(d) {
    if (L.d === d) cerrarLado();
    const sin = (F) => F.filter((x) => x.uno.d !== d).map((x) => (x.dos?.d === d ? { ...x, dos: null } : x));
    pasos = sin(pasos); luego = sin(luego);
    flechas();
    soltar(d);
    docs = docs.filter((x) => x !== d);
    olvidarMinis(d);
    codigos = null;
    enPagina.clear();
    lista();
    v.redibujar();
  }

  // ---------- Leer las hojas ----------

  const hacenFalta = () => activo || !$("lado").hidden || (!$("lateral").hidden && $("lateral").contains(raiz));
  const leidas = () => docs.reduce((s, d) => s + d.hojas.filter(Boolean).length, 0), total = () => docs.reduce((s, d) => s + d.n, 0);

  async function leerTodo() {
    if (leyendo || !base) return;
    leyendo = true;
    try {
      for (;;) {
        // Primero, el plano abierto; y dentro de él, la hoja que se ve.
        // Mientras se mide o se dibuja, su motor es para el imán: se leen antes los demás, y él con otro.
        const quedan = [base, ...docs.filter((x) => x !== base)].filter((x) => x && !x.fallo && (!x.cajas || x.hechas !== x.n));
        if (!quedan.length) { identificarSueltas(); break; }
        // En el teléfono no hay otro motor, y entonces sí se espera.
        const usado = !["mano", "recuadro", "seltexto"].includes(v.herramienta), d = (usado || !v.doc ? quedan.find((x) => x !== base) : null) ?? quedan[0];
        if (d === base && !v.doc) break; // se está abriendo: al acabar se vuelve a llamar
        if (d === base && usado && v.movil) { await new Promise((ok) => setTimeout(ok, 500)); continue; }
        const m = await (usado ? motorDe(d) : lector(d)), cajas = m.estado ? !!m.r?.soltado && null : await leerCajas(d);
        if (cajas === null) continue;
        if (!cajas) { d.fallo = true; sinLeer.push(d.nombre); continue; }
        if (!d.pedido) {
          const r = await m.pedir({ tipo: "indice" });
          if (r.soltado) continue;
          d.pedido = true;
          d.indice = r.indice ?? [];
        }
        const p0 = d === base ? v.pagina() : 0;
        let p = -1;
        for (let i = 0; i < d.n; i++) { const q = (p0 + i) % d.n; if (!d.hojas[q]) { p = q; break; } }
        if (p >= 0) {
          const r = await m.pedir({ tipo: "lineas", pagina: p });
          if (r.soltado) continue;
          d.hojas[p] = r.t ? { t: r.t, q: r.q } : { t: [], q: new Float32Array(0) };
          R.preparar(d.hojas[p], cajaDe(d, p));
        }
        d.hechas = 0;
        for (let i = 0; i < d.n; i++) if (d.hojas[i]) d.hechas++;
        if (d.hechas === d.n || d.hechas === (d.proxima ??= 8)) { d.proxima = d.hechas * 4; identificar(d); }
        progreso();
      }
    } finally { leyendo = false; }
    lista();
    adelantar();
    if (!avisado && activo && !tandas && v.doc) { // (si se está abriendo otro plano, después)
      avisado = true;
      const c = docs.reduce((s, d) => s + d.fichas.filter((f) => f?.codigo).length, 0), t = docs.some((d) => d.hojas.some((h) => h?.t.length));
      const faltan = sinLeer.length ? ` No se ${sinLeer.length > 1 ? "pudieron" : "pudo"} leer ${nombrar(sinLeer)}.` : "";
      if (!t) v.avisar("Estos planos no llevan texto (son imágenes o letras dibujadas). Con «Reconocer texto», en el menú ⋯, se leen sus códigos y referencias.", 9000);
      else if (!c) v.avisar("No se ha reconocido el código de las hojas. En «Planos» puedes señalar dónde está.", 7000);
      else v.avisar(`${varios(c, "hoja reconocida", "hojas reconocidas")}. Toca una referencia, o cualquier texto, para verlo al lado.${faltan}`, faltan ? 12000 : 5000);
    }
  }

  const conLoSuyo = (d, F) => { const x = propias(d); d.fichas = F.map((f, p) => ({ ...f, ...(x.codigos?.[p] != null ? { codigo: x.codigos[p] } : null) })); };
  function identificar(d) {
    conLoSuyo(d, R.identificar({ nombre: d.nombre, hojas: Array.from({ length: d.n }, (_, p) => d.hojas[p]), cajas: (p) => cajaDe(d, p), zona: propias(d).zona, indice: d.indice }));
    alDia();
  }
  /** Un PDF por hoja: el cajetín es el mismo en todos, así que se reconocen juntos. */
  function identificarSueltas() {
    const S = docs.filter((d) => d.n === 1 && d.hojas[0] && !propias(d).zona && !d.indice.length);
    if (S.length < 2) return;
    const F = R.identificar({ hojas: S.map((d) => d.hojas[0]), cajas: (i) => cajaDe(S[i], 0), nombres: S.map((d) => d.nombre) });
    S.forEach((d, i) => conLoSuyo(d, [F[i]]));
    alDia();
  }
  function alDia() {
    codigos = null;
    enPagina.clear();
    lista();
    v.redibujar();
    verLado();
  }
  function losCodigos() {
    if (codigos) return codigos;
    // Cada hoja responde a su código y a los otros que lleve en el cajetín.
    const F = docs.flatMap((d) => d.fichas.map((f, p) => ({ f, d, p })));
    R.otrosCodigos(F.map(({ f, d, p }) => ({ h: d.hojas[p], caja: cajaDe(d, p), codigo: f.codigo, en: f.en }))).forEach((L, i) => { F[i].f.otros = L; });
    return codigos = R.buscadorDeCodigos(F.flatMap(({ f, d, p }) => [f.codigo, ...f.otros].filter(Boolean).map((codigo) => ({ codigo, d, p }))));
  }
  /** «ARQ-28 · Detalle de baranda»: los otros códigos de la hoja y su título. */
  const senas = (f) => (losCodigos(), [...(f?.otros ?? []), f?.titulo].filter(Boolean).join(" · "));
  const nombreDe = (d, p) => d.fichas[p]?.codigo || `Hoja ${p + 1}`;

  // Las hojas que se ven, leídas otra vez con la posición de cada letra: ahí se marcan las referencias.
  const enPagina = new Map(), conLetras = new Map();
  function referenciasDe(d, p) {
    const k = `${d.id}|${p}`;
    if (enPagina.has(k)) return enPagina.get(k);
    if (!d.fichas[p]) return null;
    const l = conLetras.get(k);
    if (!l) {
      conLetras.set(k, "pidiendo");
      lector(d).then((m) => m.pedir({ tipo: "lineas", pagina: p, letras: true })).then((r) => {
        if (r.soltado) return void conLetras.delete(k);
        conLetras.set(k, r.t ? r : { t: [], q: new Float32Array(0), pos: [] });
        while (conLetras.size > 8) conLetras.delete(conLetras.keys().next().value);
        v.redibujar();
        verLado();
      });
      return null;
    }
    if (l === "pidiendo") return null;
    const L = R.referencias(l, losCodigos(), [d.fichas[p].codigo, ...(d.fichas[p].otros ?? [])], p, d.n);
    // Los enlaces hechos a mano mandan sobre lo que se haya leído ahí.
    const E = (propias(d).enlaces ?? []).filter((e) => e.p === p), junto = (a, b) => R.dentro(a, medio(b)) || R.dentro(b, medio(a));
    const r = [...E.map((e) => ({ q: e.q, h: Math.hypot(e.q[3][0] - e.q[0][0], e.q[3][1] - e.q[0][1]), codigo: e.t, enlace: e })), ...L.filter((x) => !E.some((e) => junto(e.q, x.q)))];
    enPagina.set(k, r);
    return r;
  }
  const medio = (q) => [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];

  // ---------- Seguir una referencia ----------

  /** Lo que hay bajo el punto `pt` de la hoja: una referencia o una línea de texto. */
  function bajo(d, p, pt, z) {
    const k = 3 / z, r = (referenciasDe(d, p) ?? []).filter((x) => R.dentro(x.q, pt, k)).sort((a, b) => a.h - b.h)[0];
    if (r) return { d, p, ref: r, q: r.q, t: r.codigo, rotulo: r.detalle ? `${r.detalle}/${r.codigo}` : r.codigo };
    const h = d.hojas[p];
    if (!h) return null;
    const i = R.lineaEn(h, pt, 1 / z);
    // Un código dentro de una frase («TABLERO TD-01 EN SALA») se busca él, no la frase.
    const c = i < 0 ? null : R.codigoBajo(h, i, pt);
    if (c) return { d, p, ...c };
    return i < 0 || h.t[i].length > 120 ? null : { d, p, q: R.esquinas(h.q, i), t: h.t[i].trim() };
  }

  /** Al abrir la vista de al lado los botones cambian de sitio: el clic que el navegador
   *  manda después de un toque caería en el que haya quedado debajo del dedo. */
  function sinClic() {
    const f = (e) => { e.preventDefault(); e.stopPropagation(); };
    addEventListener("click", f, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", f, true), 350);
  }
  /** `x`, de `bajo`; (cx, cy), dónde se ha tocado; `ventana`, en cuál de las dos. */
  function seguir(x, cx, cy, tactil, ventana = 1) {
    if (tactil) sinClic();
    v.avisar(); // lo de antes ya no hace falta, y tapa
    const r = x.ref, de = { d: x.d, p: x.p, q: x.q, t: x.t, rotulo: x.rotulo ?? x.t, ventana };
    if (!r) return hallazgos(x.t, cx, cy, de);
    if (r.enlace) {
      const a = r.enlace.a, d = docs.find((o) => o.nombre === a.n && o.carpeta === a.c) ?? docs.find((o) => o.nombre === a.n);
      if (!d) return v.avisar(`Ese enlace lleva a «${a.n}», que no está en el conjunto. Añádelo en «Planos».`, 6000);
      return llevar(d, Math.min(a.p, d.n - 1), { foco: a.q, de });
    }
    if (r.pagina != null) return llevar(x.d, r.pagina, { de });
    if (!r.destinos) return v.avisar(leyendo ? "Todavía se están leyendo las hojas…" : `${r.codigo} no está en el conjunto. Añade su PDF en «Planos».`, 5000);
    // Si hay dos hojas con ese código, la del mismo PDF; si no, que elija.
    const suyas = r.destinos.filter((o) => o.d === x.d), va = suyas.length ? suyas : r.destinos;
    if (va.length > 1) return elegir(r.codigo, va, cx, cy, de);
    ir(va[0], r.detalle, de);
  }
  function ir({ d, p }, detalle, de) {
    const h = d.hojas[p], i = detalle && h ? R.sitioDelDetalle(h, detalle) : -1;
    llevar(d, p, { foco: i >= 0 ? R.esquinas(h.q, i) : null, amplio: true, de });
  }

  // ---------- Ventana 1 (la principal), ventana 2 (la de al lado) y el camino de vuelta ----------

  /** Lo que se ve ahora en las dos ventanas. */
  function foto() {
    if (!base || !v.doc) return null;
    const p = v.pagina(), c = v.aHoja(v.W / 2, v.H / 2, p);
    return { uno: { d: base, p, pt: c.pt, z: v.cam.z, modo: v.modo }, dos: abierto() && L.d ? { d: L.d, p: L.p, cam: { ...L.cam }, modo: L.modo, de: L.de } : null };
  }
  const iguales = (a, b) => {
    const k = ({ uno: u, dos: o }) => JSON.stringify([u.d.id, u.p, u.modo || [u.pt.map(Math.round), u.z.toFixed(3)], o && [o.d.id, o.p, o.modo || [Math.round(o.cam.x), Math.round(o.cam.y), o.cam.z.toFixed(3)]]]);
    return k(a) === k(b);
  };
  /** Antes de ir a otro sitio: a lo que se está viendo se podrá volver. */
  function paso() {
    const f = foto();
    if (!f) return;
    if (!pasos.length || !iguales(pasos.at(-1), f)) pasos = [...pasos, f].slice(-60);
    luego = [];
    flechas();
  }
  function flechas() {
    $("pasos").hidden = !pasos.length && !luego.length;
    $("atras").disabled = $("atrasLado").disabled = !pasos.length;
    $("adelante").disabled = !luego.length;
  }
  let espera = 0;
  async function deshacerPaso(atras) {
    const ahora = foto();
    let va;
    // Aún no se había salido de aquí: basta con no ir.
    if (atras && espera === turno && ahora && pasos.length && iguales(pasos.at(-1), ahora)) { turno++; pasos.pop(); flechas(); return; }
    // Los pasos que dejan todo como está no cuentan.
    do va = (atras ? pasos : luego).pop(); while (va && ahora && iguales(va, ahora));
    if (va && ahora) (atras ? luego : pasos).push(ahora);
    flechas();
    if (!va) return;
    const { uno, dos } = va;
    if (!await enUno(uno.d, uno.p, uno)) return;
    if (dos) mostrar(dos.d, dos.p, { cam: dos, de: dos.de });
    else cerrarLado();
  }
  const atras = () => deshacerPaso(true), adelante = () => deshacerPaso(false);

  /** Pone la hoja `p` de `d` en la ventana principal: en `pt` y a ese zoom, o encajada con `modo`.
   *  `bmp`: algo que enseñar mientras se pinta. Devuelve false si no se ha podido o ya no hace falta. */
  async function enUno(d, p, { pt = null, z = null, modo = "", foco = null, bmp = null } = {}) {
    const t = ++turno;
    if (base !== d || !v.doc) {
      // Si el archivo ya no está, se queda lo que hay en vez de perder el conjunto.
      espera = t;
      try { await d.archivo.slice(0, 1).arrayBuffer(); } catch { bmp?.close(); v.avisar(`No se puede leer ${d.nombre}: se ha movido, borrado o cambiado. Vuelve a añadirlo.`, 6000); return false; }
      if (t !== turno) { bmp?.close(); return false; }
      espera = 0;
      await v.abrirArchivo(d.archivo, d.pase, d.mango, { giro: d.giro, capas: d.capas, leido: d.leido, p, bmp: bmp ?? await copiaMini(d, p), modo: modo || v.modo });
      if (t !== turno || base !== d || !v.doc) return false;
    } else bmp?.close();
    if (modo) v.encajar(p, modo);
    else if (pt) v.mirar(p, pt, z);
    else v.irA(p);
    foco1 = null;
    if (foco) {
      const alto = Math.hypot(foco[3][0] - foco[0][0], foco[3][1] - foco[0][1]) || 1;
      v.mirar(p, medio(foco), Math.max(v.cam.z, 13 / alto));
      foco1 = { p, q: foco, t: performance.now() };
    }
    cabecera();
    marcarHoja();
    return true;
  }
  /** Lo de la ventana 2 pasa a la principal, tal como se está viendo. */
  async function subir() {
    if (!L.d?.cajas) return false;
    const a = { pt: deVer(L.cam.x, L.cam.y), z: L.cam.z, modo: L.modo };
    let bmp = null;
    if (L.d !== base && L.previa) try { bmp = await createImageBitmap(L.previa.bmp); } catch { /* sin ella se espera un poco más */ }
    return enUno(L.d, L.p, { ...a, bmp });
  }
  /** Se ha seguido un enlace: su hoja se abre en la ventana 2. Si se ha tocado en la 2,
   *  esa pasa antes a la principal: el plano del que se viene y el enlazado quedan a la vista. */
  async function llevar(d, p, op) {
    paso();
    const de = op.de;
    if (de?.ventana === 2 && abierto() && de.d === L.d && de.p === L.p) {
      // Mientras se abre la principal, ya se va pintando la otra.
      if (d !== base && d !== L.d && !pintandoMini && !v.movil && !minis.has(claveMini(d, p))) hacerMini(d, p);
      if (!await subir()) return;
      op = { ...op, de: { ...de, ventana: 1 } };
    }
    return mostrar(d, p, op);
  }
  /** Una hoja de la lista, en la ventana `n`. */
  function abrirEn(n, d, p, foco = null) {
    ocultarMini();
    if (v.movil) $("cerrarLateral").click();
    if (n === 1 && d === base && v.doc && p === v.pagina() && !foco) { if (espera === turno) turno++; return; } // (y ya no se va a otro)
    paso();
    if (n === 1) enUno(d, p, { foco }); else mostrar(d, p, { foco });
  }
  /** Clic derecho (o dejar el dedo puesto) en una hoja de una lista. */
  function menuDe(fila, d, p, x, y, foco = null) {
    ocultarMini();
    v.menu(fila, `${nombreDe(d, p)}${d.fichas[p]?.titulo ? " · " + d.fichas[p].titulo : ""}`, () => [
      ["Abrir en la ventana 1 (principal)", false, () => { cerrarHallazgos(); abrirEn(1, d, p, foco); }, true, "ventana1"],
      ["Abrir en la ventana 2 (al lado)", false, () => { cerrarHallazgos(); abrirEn(2, d, p, foco); }, true, "ventana2"],
      ...(fila.codigo ? [["Cambiar el código", false, fila.codigo, true, "lapiz"]] : []),
      ...(fila.codigo && d !== base ? [[d.n > 1 ? "Quitar su PDF del conjunto" : "Quitar del conjunto", false, () => quitar(d), true, "cerrar"]] : []),
    ], [x, y]);
  }
  /** Lo común a las filas de las dos listas: miniatura al pasar por encima y menú. */
  function conMenu(fila, d, p, foco = null) {
    let reloj = 0, desde = null, largo = false, callada = false;
    const nada = () => { clearTimeout(reloj); desde = null; };
    // Solo si el puntero se mueve por ella, y no otra vez después de elegirla: taparía lo que se acaba de abrir.
    fila.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !e.buttons && !callada && mini?.fila !== fila && (e.movementX || e.movementY)) pedirMini(fila, d, p, foco); });
    fila.addEventListener("pointerdown", () => { callada = true; ocultarMini(); });
    fila.addEventListener("pointerleave", () => { callada = false; ocultarMini(true); });
    fila.addEventListener("contextmenu", (e) => { if (e.target.tagName === "INPUT") return; e.preventDefault(); if (!largo && !desde) menuDe(fila, d, p, e.clientX, e.clientY, foco); });
    // Safari en el iPhone y el iPad no avisa de la pulsación larga: se cuenta aquí.
    fila.addEventListener("pointerdown", (e) => {
      largo = false;
      if (e.pointerType === "mouse") return;
      desde = [e.clientX, e.clientY];
      reloj = setTimeout(() => { largo = true; desde = null; menuDe(fila, d, p, e.clientX, e.clientY, foco); }, 500);
    });
    fila.addEventListener("pointermove", (e) => { if (desde && Math.hypot(e.clientX - desde[0], e.clientY - desde[1]) > 8) nada(); });
    for (const t of ["pointerup", "pointercancel"]) fila.addEventListener(t, nada);
    fila.addEventListener("click", (e) => { if (largo) { largo = false; e.preventDefault(); e.stopPropagation(); } }, true);
  }

  // ---------- Miniaturas ----------

  const minis = new Map(), MINI = cota(Math.round(420 * (window.devicePixelRatio || 1)), 600, 900), MAX_MINIS = v.movil || v.tableta ? 12 : 60;
  let mini = null, relojMini = 0, pintandoMini = false; // mini: la fila que se señala
  const claveMini = (d, p) => { const c = d === base && v.peticion ? v.peticion.capas : d.capas; return `${d.id}|${p}|${v.finas}|${giroDe(d)}${c ? JSON.stringify(c) : ""}`; };
  function olvidarMinis(d) {
    v.olvidarTrozos(d);
    for (const [k, b] of minis) if (!d || k.startsWith(d.id + "|")) { b.close(); minis.delete(k); }
    ocultarMini();
  }
  async function copiaMini(d, p) { const b = minis.get(claveMini(d, p)); try { return b ? await createImageBitmap(b) : null; } catch { return null; } }
  function ocultarMini(suave) {
    clearTimeout(relojMini);
    mini = null;
    const f = () => { $("mini").hidden = true; };
    if (suave === true) relojMini = setTimeout(f, 90); else f();
  }
  function pedirMini(fila, d, p, foco) {
    clearTimeout(relojMini);
    mini = { fila, d, p, foco };
    // Al recorrer la lista con una ya abierta, la siguiente sale sin esperar.
    relojMini = setTimeout(verMini, $("mini").hidden ? 180 : 30);
  }
  async function verMini() {
    const m = mini;
    if (!m) return;
    if (!m.fila.isConnected) return ocultarMini();
    ponerMini(m);
    if (pintandoMini || minis.has(claveMini(m.d, m.p))) return;
    await hacerMini(m.d, m.p);
    if (mini === m) ponerMini(m); else seguirMini();
  }
  const seguirMini = () => { if (mini && !$("mini").hidden) verMini(); }; // mientras se hacía una, el puntero ha pasado a otra
  async function hacerMini(d, p) {
    pintandoMini = true;
    try {
      if (await leerCajas(d)) {
        const k = claveMini(d, p), [w, h] = tamDe(d, p), zoom = MINI / Math.max(w, h), e = await lector(d);
        const r = e.estado ? {} : await e.pedir({ tipo: "pintar", pagina: p, zoom, x: 0, y: 0, w: Math.max(1, Math.ceil(w * zoom)), h: Math.max(1, Math.ceil(h * zoom)), finas: v.finas });
        if (r.bitmap && docs.includes(d)) { minis.get(k)?.close(); minis.set(k, r.bitmap); if (abierto() && L.d === d && L.p === p) provisional(); } else r.bitmap?.close();
        while (minis.size > MAX_MINIS) { const [a, b] = minis.entries().next().value; b.close(); minis.delete(a); }
      }
    } finally { pintandoMini = false; }
  }
  /** Con las hojas ya leídas, y las referencias encendidas o la lista a la vista, se van preparando las miniaturas de una en
   *  una: así salen al momento, y también sirven para que un plano se vea nada más elegirlo. */
  let adelantando = false;
  async function adelantar() {
    if (adelantando || v.movil || v.tableta || docs.length < 2 || total() > MAX_MINIS) return;
    adelantando = true;
    try {
      const vistos = new Set();
      while ((activo || (raiz.isConnected && !$("lateral").hidden)) && !leyendo && !tandas) {
        const x = docs.flatMap((d) => (d.fallo ? [] : Array.from({ length: d.n }, (_, p) => ({ d, p, k: claveMini(d, p) })))).find((x) => !vistos.has(x.k) && !minis.has(x.k));
        if (!x) break;
        // Primero, lo que se ha pedido ver.
        if (!v.doc || pintandoMini || !v.quieto || L.pidiendo) { await new Promise((ok) => setTimeout(ok, 120)); continue; }
        vistos.add(x.k);
        await hacerMini(x.d, x.p);
        seguirMini();
      }
    } finally { adelantando = false; }
  }
  /** La tarjeta, al lado de la fila; con el texto buscado señalado, si lo hay. */
  function ponerMini({ fila, d, p, foco }) {
    const caja = $("mini"), l = $("lienzoMini"), c = l.getContext("2d"), k = claveMini(d, p), b = minis.get(k);
    const [w, h] = b ? [b.width, b.height] : d.cajas ? tamDe(d, p) : [1414, 1000], lado = Math.min(380, innerWidth * 0.4, innerHeight * 0.6) / Math.max(w, h), e = window.devicePixelRatio || 1;
    l.style.width = Math.round(w * lado) + "px"; l.style.height = Math.round(h * lado) + "px";
    l.width = Math.max(1, Math.round(w * lado * e)); l.height = Math.max(1, Math.round(h * lado * e));
    c.fillStyle = "#fff";
    c.fillRect(0, 0, l.width, l.height);
    if (b) {
      minis.delete(k); minis.set(k, b);
      c.imageSmoothingQuality = "high";
      c.drawImage(b, 0, 0, l.width, l.height);
      if (foco && d.cajas) {
        const P = foco.map((pt) => { const [x, y] = R.relativo(cajaVista(d, p), pt); return [x * l.width, y * l.height]; }), X = P.map((q) => q[0]), Y = P.map((q) => q[1]), m = 5 * e;
        c.fillStyle = "rgb(255 190 0 / .3)"; c.strokeStyle = "#f0a000"; c.lineWidth = 2 * e;
        c.beginPath();
        c.rect(Math.min(...X) - m, Math.min(...Y) - m, Math.max(...X) - Math.min(...X) + 2 * m, Math.max(...Y) - Math.min(...Y) + 2 * m);
        c.fill(); c.stroke();
      }
    }
    caja.classList.toggle("cargando", !b);
    $("rotuloMini").replaceChildren(crear("b", "", nombreDe(d, p)), crear("span", "", senas(d.fichas[p])), crear("small", "", [etiqueta(d), d.nombre].filter(Boolean).join(" › ")));
    caja.hidden = false;
    const r = fila.getBoundingClientRect(), o = (fila.closest("#lateral, #hallazgos") ?? fila).getBoundingClientRect(), an = caja.offsetWidth, al = caja.offsetHeight;
    caja.style.left = cota(o.right + 8 + an <= innerWidth - 8 ? o.right + 8 : o.left - 8 - an, 8, Math.max(8, innerWidth - an - 8)) + "px";
    caja.style.top = cota(r.top + r.height / 2 - al / 2, 8, Math.max(8, innerHeight - al - 8)) + "px";
  }

  // ---------- Dónde más aparece un texto ----------

  let hallDe = null, hallReloj = 0;
  function cerrarHallazgos() { $("hallazgos").hidden = true; hallDe = null; ocultarMini(); }
  function colocar(cx, cy) {
    const m = $("hallazgos");
    m.hidden = false;
    if (matchMedia("(max-width: 760px)").matches) { m.style.left = m.style.top = ""; return; }
    m.style.left = cota(cx + 12, 8, innerWidth - m.offsetWidth - 8) + "px";
    m.style.top = cota(cy + 12, 8, Math.max(8, innerHeight - Math.max(m.offsetHeight, 320) - 8)) + "px";
  }
  function hallazgos(t, cx, cy, de) {
    hallDe = de;
    $("textoHallar").value = t;
    $("filaHallar").hidden = false;
    $("rotuloHallar").textContent = "En todos los planos";
    hallar();
    colocar(cx, cy);
    leerTodo();
  }
  /** Buscar en todos los planos, escribiendo el texto. */
  function buscarEnTodos() {
    if (!base) return;
    const r = $("vista").getBoundingClientRect();
    hallazgos("", r.left + r.width / 2 - 180, r.top + 90, null);
    $("textoHallar").focus();
  }
  const exacto = () => $("exactoHallar").getAttribute("aria-pressed") === "true";
  function hallar() {
    const t = $("textoHallar").value.trim(), filas = [], de = hallDe;
    if (t) for (const d of docs) d.hojas.forEach((h, p) => {
      if (!h) return;
      let L = R.lineasCon(h, t, exacto());
      if (hallDe && hallDe.d === d && hallDe.p === p) L = L.filter((i) => !R.dentro(hallDe.q, R.centro(h.q, i), 1)); // no él mismo
      if (!L.length) return;
      const i = L.reduce((a, b) => (R.alto(h.q, b) > R.alto(h.q, a) * 1.02 ? b : a)); // la más grande de la hoja
      filas.push({ d, p, i, n: L.length, h: R.alto(h.q, i) / Math.hypot(...tamDe(d, p)), t: h.t[i].trim() });
    });
    // Un texto grande suele ser el título del detalle; los pequeños, llamadas a él.
    filas.sort((a, b) => b.h - a.h);
    const titulo = filas.length > 1 && filas[0].h >= 1.8 * filas[1].h ? filas[0] : null;
    pintarFilas(filas.slice(0, 200).map((f) => ({ ...f, marca: f === titulo ? "Título" : f.n > 1 ? `×${f.n}` : "", sub: f.t, foco: R.esquinas(f.d.hojas[f.p].q, f.i), va: () => llevar(f.d, f.p, { foco: R.esquinas(f.d.hojas[f.p].q, f.i), de }) })));
    const falta = total() - leidas();
    $("cuentaHallar").textContent = !t ? "Escribe lo que buscas." : (filas.length ? `En ${varios(filas.length, "hoja", "hojas")}` : "No está en ninguna otra hoja") + (falta ? ` · leyendo ${varios(falta, "hoja", "hojas")}…` : "");
  }
  function pintarFilas(F) {
    ocultarMini();
    $("listaHallar").replaceChildren(...F.map((f) => {
      const li = crear("li"), b = crear("button"), txt = crear("span", "txt");
      txt.append(crear("b", "", nombreDe(f.d, f.p)), crear("small", "", f.sub));
      b.append(txt);
      if (f.marca) b.append(crear("i", "", f.marca));
      b.onclick = () => { cerrarHallazgos(); f.va(); };
      conMenu(b, f.d, f.p, f.foco);
      li.append(b);
      return li;
    }));
  }
  function elegir(codigo, L, cx, cy, de) {
    hallDe = de;
    $("filaHallar").hidden = true;
    $("rotuloHallar").textContent = codigo;
    $("cuentaHallar").textContent = `${varios(L.length, "hoja lleva", "hojas llevan")} este código`;
    pintarFilas(L.map((x) => ({ ...x, sub: [etiqueta(x.d), x.d.nombre].filter(Boolean).join(" › "), va: () => ir(x, null, de) })));
    colocar(cx, cy);
  }
  $("textoHallar").addEventListener("input", () => { clearTimeout(hallReloj); hallReloj = setTimeout(hallar, 160); });
  $("exactoHallar").onclick = () => { $("exactoHallar").setAttribute("aria-pressed", String(!exacto())); hallar(); };
  $("cerrarHallar").onclick = cerrarHallazgos;
  $("hallazgos").addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { cerrarHallazgos(); v.lienzo.focus(); }
    if (e.key === "Enter" && e.target === $("textoHallar")) { clearTimeout(hallReloj); hallar(); $("listaHallar").querySelector("button")?.click(); }
  });
  addEventListener("pointerdown", (e) => { if (!$("hallazgos").hidden && !$("hallazgos").contains(e.target)) cerrarHallazgos(); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("hallazgos").hidden) cerrarHallazgos(); });

  // ---------- La vista de al lado ----------

  // L: lo que enseña. `cam`: el punto de la hoja (como se ve) en el centro y el zoom (px por punto).
  const L = { d: null, p: 0, cam: { x: 0, y: 0, z: 1 }, modo: "entera", previa: null, nitida: null, foco: null, de: null, pidiendo: false, otra: false };
  let W = 0, H = 0, dpr = 1, pendiente = false, relojN = 0;
  const abierto = () => !$("lado").hidden;
  function olvidar() { L.previa?.bmp.close(); L.nitida?.bmp.close(); L.previa = L.nitida = null; }

  function acomodar() {
    const si = abierto(), B = document.body, derecha = innerWidth >= 900 && innerWidth > innerHeight * 0.9, t = derecha ? innerWidth : innerHeight;
    const px = Math.round(cota(leer(derecha ? "lado" : "ladoAlto", 0.5) * t, derecha ? 320 : 180, t - (derecha ? 420 : 260)));
    B.classList.toggle("ladoDer", si && derecha);
    B.classList.toggle("ladoAbajo", si && !derecha);
    B.classList.toggle("estrecho", si && derecha && innerWidth - px < 1080);
    B.classList.toggle("muyEstrecho", si && derecha && innerWidth - px < 760);
    B.classList.toggle("minimo", si && derecha && innerWidth - px < 580);
    B.style.setProperty("--lado", px + "px");
    $("divisor").setAttribute("aria-orientation", derecha ? "vertical" : "horizontal");
  }
  function abrirLado(si) {
    if (si === abierto()) return;
    $("lado").hidden = !si;
    $("dividir").setAttribute("aria-pressed", String(si));
    if (!si) document.body.classList.remove("ladoEntero");
    acomodar();
  }
  function cerrarLado() {
    if (!abierto()) return;
    abrirLado(false);
    olvidar();
    if (L.d) soltar(L.d); // si hace falta, se vuelve a abrir en un momento
    L.d = L.foco = L.de = null;
    v.lienzo.focus({ preventScroll: true });
    v.redibujar();
  }

  /** Enseña al lado la hoja `p` de `d`. `foco`: 4 puntos que resaltar; `amplio`: con sitio
   *  alrededor (el título de un detalle, no un texto suelto); `de`: desde dónde se ha llegado. */
  async function mostrar(d, p, { foco = null, amplio = false, de = null, cam = null } = {}) {
    if (!base) return;
    const otra = L.d !== d || L.p !== p;
    abrirLado(true);
    medir(true);
    if (otra) olvidar();
    Object.assign(L, { d, p, de, fallo: false, foco: foco ? { q: foco, t: performance.now() } : null });
    provisional();
    let c = await leerCajas(d);
    if (c === null) c = await leerCajas(d); // justo se cerraba su motor
    if (!c) return v.avisar(`No se pudo abrir ${d.nombre}.`, 5000);
    if (L.d !== d || L.p !== p) return;
    if (cam) { L.cam = { ...cam.cam }; L.modo = cam.modo ?? ""; limitar(); }
    else if (foco) enfocar(foco, amplio);
    else encajar("entera");
    cabecera();
    pedirPrevia();
    verLado();
    leerTodo();
  }

  const aVer = (pt) => { const c = cajaVista(L.d, L.p), [w, h] = tamDe(L.d, L.p), [a, b] = R.relativo(c, pt); return [a * w, b * h]; };
  function deVer(x, y) {
    const [x0, y0, x1, y1, g] = cajaVista(L.d, L.p);
    return g === 90 ? [x0 + y, y0 + x] : g === 180 ? [x1 - x, y0 + y] : g === 270 ? [x1 - y, y1 - x] : [x0 + x, y1 - y];
  }
  const aPantalla = (pt) => { const [a, b] = aVer(pt); return [(a - L.cam.x) * L.cam.z + W / 2, (b - L.cam.y) * L.cam.z + H / 2]; };
  const deEn = (x, y) => deVer(L.cam.x + (x - W / 2) / L.cam.z, L.cam.y + (y - H / 2) / L.cam.z);

  // Arriba y abajo hay controles encima de la hoja.
  const ARRIBA = 60, ABAJO = 58;
  function encajar(modo) {
    if (!L.d?.cajas) return;
    const [w, h] = tamDe(L.d, L.p), za = (W - 24) / w, zh = (H - ARRIBA - ABAJO) / h;
    L.modo = modo;
    const z = cota(modo === "ancho" ? za : Math.min(za, zh), ZOOM_MIN, ZOOM_MAX);
    L.cam = { x: w / 2, y: modo === "ancho" ? H / 2 / z - ARRIBA / z : h / 2 - (ARRIBA - ABAJO) / 2 / z, z };
    limitar();
    verLado();
  }
  function enfocar(q, amplio) {
    const [w, h] = tamDe(L.d, L.p), P = q.map(aVer), an = Math.max(...P.map((p) => p[0])) - Math.min(...P.map((p) => p[0])), al = Math.max(...P.map((p) => p[1])) - Math.min(...P.map((p) => p[1]));
    const alto = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) || 1, entera = Math.min((W - 24) / w, (H - ARRIBA - ABAJO) / h);
    // Un texto, a un cuarto del ancho; el título de un detalle, con lo que lo rodea.
    const z = amplio ? Math.max(entera * 1.9, 13 / alto) : Math.min((W * 0.3) / Math.max(an, 1), (H * 0.3) / Math.max(al, 1), 34 / alto);
    const [cx, cy] = [P.reduce((s, p) => s + p[0], 0) / 4, P.reduce((s, p) => s + p[1], 0) / 4];
    L.modo = "";
    L.cam = { x: cx, y: cy, z: cota(Math.max(z, entera), ZOOM_MIN, ZOOM_MAX) };
    // El título suele ir debajo de su dibujo: se deja algo más de sitio encima.
    if (amplio) L.cam.y -= (H * 0.22) / L.cam.z;
    limitar();
  }
  function limitar() {
    const [w, h] = tamDe(L.d, L.p), { z } = L.cam, m = 24 / z, mw = W / z / 2, ma = (H / 2 - ARRIBA) / z, mb = (H / 2 - ABAJO) / z;
    L.cam.x = w + 2 * m <= 2 * mw ? w / 2 : cota(L.cam.x, mw - m, w + m - mw);
    L.cam.y = h + 2 * m <= ma + mb ? h / 2 + (mb - ma) / 2 : cota(L.cam.y, ma - m, h + m - mb);
  }
  function zoomEn(z, x = W / 2, y = H / 2) {
    if (!L.d?.cajas) return;
    z = cota(z, ZOOM_MIN, ZOOM_MAX);
    const k = 1 / L.cam.z - 1 / z;
    L.cam = { x: L.cam.x + (x - W / 2) * k, y: L.cam.y + (y - H / 2) * k, z };
    L.modo = "";
    limitar();
    verLado();
  }
  function mover(dx, dy) {
    if (!L.d?.cajas) return;
    L.cam.x += dx / L.cam.z; L.cam.y += dy / L.cam.z;
    if (dx || dy) L.modo = "";
    limitar();
    verLado();
  }

  /** Mientras se pinta la hoja de al lado, su miniatura. */
  async function provisional() {
    const { d, p } = L, bmp = L.previa ? null : await copiaMini(d, p);
    if (!bmp) return;
    if (L.d !== d || L.p !== p || L.previa || !d.cajas) return bmp.close();
    L.previa = { bmp, z: bmp.width / tamDe(d, p)[0], x: 0, y: 0 };
    verLado();
  }
  async function pedirPrevia() {
    const { d, p } = L, vv = v.vista, m = await motorDe(d), [w, h] = tamDe(d, p), zoom = 1000 / Math.max(w, h);
    const r = m.estado ? m.r ?? {} : await m.pedir({ tipo: "pintar", pagina: p, zoom, x: 0, y: 0, w: Math.max(1, Math.ceil(w * zoom)), h: Math.max(1, Math.ceil(h * zoom)), finas: v.finas });
    if (r.soltado) return L.d === d && L.p === p ? pedirPrevia() : undefined; // su motor se ha cerrado a medias
    if (!r.bitmap && L.d === d && L.p === p) L.fallo = true, verLado();
    if (!r.bitmap) return void (L.d === d && L.p === p && v.avisar(`Esa hoja no se puede mostrar. ${r.error ?? ""}`, 5000));
    if (L.d !== d || L.p !== p || vv !== v.vista) return r.bitmap.close();
    L.previa?.bmp.close();
    L.previa = { bmp: r.bitmap, z: zoom, x: 0, y: 0 };
    verLado();
  }

  /** El trozo que se ve, nítido, cuando la hoja se queda quieta. */
  function zonaVisible() {
    const s = L.cam.z * dpr, [w, h] = tamDe(L.d, L.p), pw = Math.max(1, Math.ceil(w * s)), ph = Math.max(1, Math.ceil(h * s));
    const x = L.cam.x * s - lienzo.width / 2, y = L.cam.y * s - lienzo.height / 2;
    return { s, pw, ph, x0: cota(Math.floor(x), 0, pw), y0: cota(Math.floor(y), 0, ph), x1: cota(Math.ceil(x + lienzo.width), 0, pw), y1: cota(Math.ceil(y + lienzo.height), 0, ph) };
  }
  const cubre = (n, a) => n && n.z === a.s && n.finas === v.finas && n.x <= a.x0 && n.y <= a.y0 && n.x + n.bmp.width >= a.x1 && n.y + n.bmp.height >= a.y1;
  async function pedirNitida() {
    if (!abierto() || !L.d?.cajas) return;
    if (L.pidiendo) { L.otra = true; return; }
    const a = zonaVisible();
    if (a.x1 <= a.x0 || a.y1 <= a.y0 || cubre(L.nitida, a)) return;
    // Con un margen, para que un desplazamiento corto no se vea borroso.
    const mx = Math.round(lienzo.width * 0.15), my = Math.round(lienzo.height * 0.15), x = Math.max(0, a.x0 - mx), y = Math.max(0, a.y0 - my), w = Math.min(a.pw, a.x1 + mx) - x, h = Math.min(a.ph, a.y1 + my) - y;
    const { d, p } = L, vv = v.vista, finas = v.finas;
    L.pidiendo = true;
    try {
      const m = await motorDe(d), r = m.estado ? {} : await m.pedir({ tipo: "pintar", pagina: p, zoom: a.s, x, y, w, h, finas });
      if (r.bitmap) {
        if (L.d !== d || L.p !== p || vv !== v.vista) r.bitmap.close();
        else { L.nitida?.bmp.close(); L.nitida = { bmp: r.bitmap, z: a.s, x, y, finas }; }
        L.otra = true;
      } else if (r.soltado) L.otra = true;
    } finally { L.pidiendo = false; }
    if (L.otra) { L.otra = false; verLado(); } // si falla, no se insiste
  }

  function verLado() {
    if (!abierto()) return;
    clearTimeout(relojN);
    relojN = setTimeout(pedirNitida, 70);
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; pintarLado(); });
  }
  const oscuro = matchMedia("(prefers-color-scheme: dark)");
  oscuro.addEventListener("change", verLado);
  function pintarLado() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = oscuro.matches ? "#1d2022" : "#d9dcdf";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    if (!L.d?.cajas) return;
    const s = L.cam.z * dpr, [w, h] = tamDe(L.d, L.p), ox = Math.round(lienzo.width / 2 - L.cam.x * s), oy = Math.round(lienzo.height / 2 - L.cam.y * s);
    ctx.fillStyle = "#fff";
    ctx.fillRect(ox, oy, Math.ceil(w * s), Math.ceil(h * s));
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, Math.ceil(w * s), Math.ceil(h * s)); ctx.clip();
    const pon = (m) => {
      const k = s / m.z, x = ox + m.x * k, y = oy + m.y * k;
      if (k === 1) return ctx.drawImage(m.bmp, x, y);
      const x0 = cota(Math.floor(-x / k) - 1, 0, m.bmp.width), x1 = cota(Math.ceil((lienzo.width - x) / k) + 1, 0, m.bmp.width), y0 = cota(Math.floor(-y / k) - 1, 0, m.bmp.height), y1 = cota(Math.ceil((lienzo.height - y) / k) + 1, 0, m.bmp.height);
      if (x1 > x0 && y1 > y0) ctx.drawImage(m.bmp, x0, y0, x1 - x0, y1 - y0, x + x0 * k, y + y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    };
    const nitida = cubre(L.nitida, zonaVisible());
    $("vistaLado").classList.toggle("pintando", !nitida && !L.fallo);
    if (L.previa && !nitida) pon(L.previa);
    if (L.nitida) pon(L.nitida);
    ctx.restore();
    if (L.d === base) v.anotacionesEn(ctx, lienzo, L.p, L.cam, dpr);
    const P = (pt) => aPantalla(pt).map((x) => x * dpr);
    if (activo) marcar(ctx, referenciasDe(L.d, L.p), P, dpr);
    if (L.foco && !resaltar(ctx, L.foco, P, dpr, verLado)) L.foco = { ...L.foco, t: -1e9 };
    $("zoomLado").textContent = Math.round((L.cam.z / (96 / 72)) * 100).toLocaleString("es") + " %";
  }

  /** El recuadro ámbar que enseña adónde se ha llegado; se apaga solo (y entonces devuelve false). */
  function resaltar(c, foco, P, k, otraVez) {
    const t = performance.now() - foco.t, q = foco.q.map(P), a = Math.min(1, (FOCO_MS - t) / 500);
    if (a <= 0) return false;
    const x0 = Math.min(...q.map((p) => p[0])), x1 = Math.max(...q.map((p) => p[0])), y0 = Math.min(...q.map((p) => p[1])), y1 = Math.max(...q.map((p) => p[1])), m = 9 * k;
    c.save();
    c.globalAlpha = a;
    c.beginPath();
    const marco = [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m];
    if (c.roundRect) c.roundRect(...marco, 8 * k); else c.rect(...marco);
    c.fillStyle = "rgb(255 190 0 / .16)"; c.fill();
    c.lineWidth = 3 * k; c.strokeStyle = "#f0a000"; c.stroke();
    c.restore();
    setTimeout(otraVez, a < 1 ? 16 : FOCO_MS - 500 - t);
    return true;
  }

  /** Recuadros de las referencias: con destino, en el color del visor; sin él, a trazos. */
  function marcar(c, refs, P, k) {
    if (!refs?.length) return;
    c.save();
    c.lineJoin = "round";
    for (const r of refs) {
      const va = r.enlace || r.destinos || r.pagina != null, q = r.q.map(P);
      const u = [q[1][0] - q[0][0], q[1][1] - q[0][1]], w = [q[3][0] - q[0][0], q[3][1] - q[0][1]], U = Math.hypot(...u) || 1, V = Math.hypot(...w) || 1, hol = Math.min(2.5 * k, V * 0.18);
      if (Math.max(U, V) < 4 * k) continue; // de lejos solo ensuciaría
      const e = (p, a, b) => [p[0] + (u[0] / U) * a * hol + (w[0] / V) * b * hol, p[1] + (u[1] / U) * a * hol + (w[1] / V) * b * hol];
      const o = [e(q[0], -1, -1), e(q[1], 1, -1), e(q[2], 1, 1), e(q[3], -1, 1)];
      c.beginPath();
      o.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fillStyle = va ? "rgb(11 124 143 / .14)" : "rgb(190 100 0 / .08)";
      c.fill();
      c.setLineDash(va ? [] : [4 * k, 3 * k]);
      c.lineWidth = (r.enlace ? 2 : 1.25) * k;
      c.strokeStyle = va ? "#0b7c8f" : "#b86400";
      c.stroke();
    }
    c.restore();
  }

  function medir(callado) {
    const r = $("vistaLado").getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (r.width === W && r.height === H && d === dpr) return;
    W = r.width; H = r.height; dpr = d;
    if (!W || !H) return;
    lienzo.width = Math.max(1, Math.round(W * dpr)); lienzo.height = Math.max(1, Math.round(H * dpr));
    if (!L.d?.cajas || callado) return;
    if (L.modo) encajar(L.modo); else limitar();
    pintarLado();
    verLado();
  }
  new ResizeObserver(() => { if (abierto()) medir(); }).observe($("vistaLado"));
  addEventListener("resize", acomodar);

  // ---------- Controles de la vista de al lado ----------

  function cabecera() {
    if (!L.d) return;
    const f = L.d.fichas[L.p], t = $("tituloLado");
    t.replaceChildren(crear("b", "", nombreDe(L.d, L.p)), crear("span", "", senas(f) || L.d.nombre));
    t.title = [senas(f), L.d.nombre, `hoja ${L.p + 1} de ${L.d.n}`].filter(Boolean).join(" · ");
    marcarHoja();
    $("anteriorLado").disabled = L.p < 1;
    $("siguienteLado").disabled = L.p >= L.d.n - 1;
    const o = L.de, c = $("origenLado");
    c.hidden = !o;
    if (o) {
      $("deLado").replaceChildren(crear("b", "", o.rotulo || nombreDe(L.d, L.p)), crear("span", "", `en ${nombreDe(o.d, o.p)}`));
      const e = enlaceDe(o), b = $("fijarLado");
      b.hidden = !o.q;
      b.setAttribute("aria-pressed", String(!!e));
      b.title = e ? "Quitar el enlace fijo" : "Dejar enlazado: ese texto llevará siempre a este sitio";
      b.setAttribute("aria-label", b.title);
      $("otrosLado").hidden = !o.t;
    }
  }
  const enlaceDe = (o) => (o?.q ? (propias(o.d).enlaces ?? []).find((e) => e.p === o.p && R.dentro(e.q, medio(o.q), 0.5)) : null);
  function fijar() {
    const o = L.de;
    if (!o?.q) return;
    const ya = enlaceDe(o), E = (propias(o.d).enlaces ?? []).filter((e) => !(e.p === o.p && R.dentro(e.q, medio(o.q), 0.5)));
    const q3 = (q) => q.map((p) => p.map((x) => +x.toFixed(2)));
    if (!ya) E.push({ p: o.p, q: q3(o.q), t: o.t, a: { n: L.d.nombre, ...(L.d.carpeta ? { c: L.d.carpeta } : null), p: L.p, q: L.foco ? q3(L.foco.q) : null } });
    apuntar(o.d, { enlaces: E });
    enPagina.delete(`${o.d.id}|${o.p}`);
    v.avisar(ya ? "Enlace quitado." : `«${o.t}» llevará siempre aquí.`, 2500);
    cabecera();
    if (!activo) poner(true);
    v.redibujar();
    verLado();
  }
  const pasar = (k) => { const p = L.p + k; if (L.d && p >= 0 && p < L.d.n) { const q = L.modo ? null : { cam: L.cam, modo: "" }; mostrar(L.d, p, { cam: q }); } };

  /** Cambia los lados: lo de aquí pasa a la vista principal (para medir o anotar) y al revés. */
  async function intercambiar() {
    if (!L.d?.cajas) return;
    const b = foto()?.uno;
    if (!b) return;
    paso();
    if (!await subir()) return;
    if (!await leerCajas(b.d)) return;
    const [x, y] = R.relativo(cajaVista(b.d, b.p), b.pt), [w, h] = tamDe(b.d, b.p);
    mostrar(b.d, b.p, { cam: { cam: { x: x * w, y: y * h, z: b.z }, modo: "" } });
  }

  const quitarLado = () => { if (abierto()) { paso(); cerrarLado(); } };
  $("dividir").onclick = () => (abierto() ? quitarLado() : dividir());
  function dividir() { if (base) { paso(); mostrar(base, v.pagina()); } }
  $("cerrarLado").onclick = quitarLado;
  $("atras").onclick = atras;
  $("adelante").onclick = adelante;
  $("atrasLado").onclick = atras;
  $("anteriorLado").onclick = () => pasar(-1);
  $("siguienteLado").onclick = () => pasar(1);
  $("cambiarLado").onclick = intercambiar;
  $("enteroLado").onclick = () => { const si = document.body.classList.toggle("ladoEntero"); $("enteroLado").setAttribute("aria-pressed", String(si)); };
  $("menosLado").onclick = () => zoomEn(L.cam.z / 1.25);
  $("masLado").onclick = () => zoomEn(L.cam.z * 1.25);
  $("zoomLado").onclick = () => encajar(L.modo === "entera" ? "ancho" : "entera");
  $("tituloLado").onclick = () => verPlanos();
  $("fijarLado").onclick = fijar;
  $("deLado").onclick = () => { const o = L.de; if (!o) return; if (o.d !== base || o.p !== v.pagina()) paso(); enUno(o.d, o.p, { pt: o.q ? medio(o.q) : null }); };
  $("otrosLado").onclick = (e) => { const o = L.de; if (o) hallazgos(o.t, e.clientX, e.clientY - 340, o); };

  // Arrastrar la separación (o con las flechas).
  const divisor = $("divisor");
  const repartir = (x, y) => { const der = document.body.classList.contains("ladoDer"), f = der ? 1 - x / innerWidth : 1 - y / innerHeight; anotar(der ? "lado" : "ladoAlto", cota(+f.toFixed(3), 0.15, 0.85)); acomodar(); };
  divisor.addEventListener("pointerdown", (e) => { e.preventDefault(); divisor.setPointerCapture(e.pointerId); divisor.classList.add("moviendo"); });
  divisor.addEventListener("pointermove", (e) => { if (divisor.classList.contains("moviendo")) repartir(e.clientX, e.clientY); });
  for (const t of ["pointerup", "pointercancel"]) divisor.addEventListener(t, () => divisor.classList.remove("moviendo"));
  divisor.addEventListener("dblclick", () => repartir(innerWidth / 2, innerHeight / 2));
  divisor.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], r = divisor.getBoundingClientRect();
    if (k) { e.preventDefault(); e.stopPropagation(); repartir(r.left + r.width / 2 + k * 40, r.top + r.height / 2 + k * 40); }
  });

  // Ratón, dedos y teclado: lo mismo que en la vista principal.
  lienzo.addEventListener("wheel", (e) => {
    e.preventDefault();
    const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1;
    if (e.ctrlKey || e.metaKey || (v.ruedaAmplia && !e.shiftKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX))) zoomEn(L.cam.z * Math.exp(-cota(e.deltaY * u, -120, 120) * 0.0025), e.offsetX, e.offsetY);
    else if (e.shiftKey && !e.deltaX) mover(e.deltaY * u, 0);
    else mover(e.deltaX * u, e.deltaY * u);
  }, { passive: false });
  const dedos = new Map();
  let desde = null, central = null;
  lienzo.addEventListener("pointerdown", (e) => {
    if (!L.d?.cajas || (e.pointerType === "mouse" && e.button > 1)) return;
    if (e.button === 1) e.preventDefault();
    lienzo.focus({ preventScroll: true });
    try { lienzo.setPointerCapture(e.pointerId); } catch { /* ya se ha soltado */ }
    dedos.set(e.pointerId, [e.offsetX, e.offsetY]);
    desde = dedos.size === 1 && e.button === 0 ? [e.offsetX, e.offsetY] : null;
    central = e.button === 1 && e.pointerType === "mouse" ? [e.offsetX, e.offsetY] : null;
    lienzo.classList.add("arrastrando");
  });
  lienzo.addEventListener("pointermove", (e) => {
    const antes = dedos.get(e.pointerId), ahora = [e.offsetX, e.offsetY];
    if (!antes) { lienzo.classList.toggle("enlace", activo && !!L.d?.cajas && !!bajo(L.d, L.p, deEn(...ahora), L.cam.z)); return; }
    dedos.set(e.pointerId, ahora);
    if (desde && Math.hypot(ahora[0] - desde[0], ahora[1] - desde[1]) >= 6) desde = null;
    if (dedos.size === 2) {
      const otro = [...dedos].find(([id]) => id !== e.pointerId)[1], l = (p) => Math.hypot(p[0] - otro[0], p[1] - otro[1]);
      zoomEn(L.cam.z * (l(ahora) / Math.max(1, l(antes))), (ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2);
      mover((antes[0] - ahora[0]) / 2, (antes[1] - ahora[1]) / 2);
    } else if (dedos.size === 1) mover(antes[0] - ahora[0], antes[1] - ahora[1]);
  });
  const fuera = (e) => { dedos.delete(e.pointerId); if (!dedos.size) lienzo.classList.remove("arrastrando"); };
  lienzo.addEventListener("pointerup", (e) => {
    fuera(e);
    const t = desde;
    desde = null;
    if (central && e.button === 1 && Math.hypot(e.offsetX - central[0], e.offsetY - central[1]) < 6) empezarRapido(lienzo, mover, e.clientX, e.clientY);
    central = null;
    if (!t || !activo) return;
    const x = bajo(L.d, L.p, deEn(...t), L.cam.z);
    if (x) seguir(x, e.clientX, e.clientY, e.pointerType !== "mouse", 2);
  });
  lienzo.addEventListener("pointercancel", (e) => { desde = null; fuera(e); });
  lienzo.addEventListener("dblclick", (e) => { if (!activo || !bajo(L.d, L.p, deEn(e.offsetX, e.offsetY), L.cam.z)) zoomEn(L.cam.z * 2, e.offsetX, e.offsetY); });
  lienzo.addEventListener("contextmenu", (e) => e.preventDefault());
  // El pellizco del trackpad en Safari llega como gesto.
  let gesto = null;
  lienzo.addEventListener("gesturestart", (e) => { e.preventDefault(); const r = lienzo.getBoundingClientRect(); gesto = dedos.size ? null : { z: L.cam.z, x: e.clientX - r.left, y: e.clientY - r.top }; e.stopPropagation(); });
  lienzo.addEventListener("gesturechange", (e) => { e.preventDefault(); e.stopPropagation(); if (gesto) zoomEn(gesto.z * e.scale, gesto.x, gesto.y); });
  lienzo.addEventListener("gestureend", (e) => { e.preventDefault(); e.stopPropagation(); gesto = null; });
  $("lado").addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !L.d) return;
    const enBoton = e.target.tagName === "BUTTON";
    const f = {
      ArrowDown: () => mover(0, 60), ArrowUp: () => mover(0, -60), ArrowRight: () => mover(60, 0), ArrowLeft: () => mover(-60, 0),
      PageDown: () => pasar(1), PageUp: () => pasar(-1), " ": enBoton ? null : () => mover(0, H * (e.shiftKey ? -0.8 : 0.8)),
      "+": () => zoomEn(L.cam.z * 1.25), "=": () => zoomEn(L.cam.z * 1.25), "-": () => zoomEn(L.cam.z / 1.25),
      0: () => encajar("entera"), 1: () => zoomEn(96 / 72), 2: () => encajar("ancho"), Backspace: atras, Escape: quitarLado,
    }[e.key];
    if (f) { e.preventDefault(); e.stopPropagation(); f(); }
  });

  // ---------- Lista de planos (panel lateral) ----------

  const raiz = crear("div", "planos"), filtro = crear("input"), filas = crear("div"), aviso = crear("p", "nada"), pie = crear("div", "piePlanos");
  filtro.type = "search"; filtro.placeholder = "Filtrar por código o título"; filtro.setAttribute("aria-label", filtro.placeholder); filtro.autocomplete = "off";
  filtro.oninput = () => lista();
  filtro.onkeydown = (e) => { if (e.key === "Enter") filas.querySelector(".irPlano")?.click(); };
  const mas = crear("button", "conTexto", "Añadir PDF al conjunto"), senala = crear("button", "conTexto", "Señalar el código en la hoja");
  mas.insertAdjacentHTML("afterbegin", icono("mas"));
  senala.insertAdjacentHTML("afterbegin", icono("recuadro"));
  mas.title = "Otros PDF del mismo proyecto: estructuras, instalaciones, detalles…";
  senala.title = "Marca con un recuadro dónde está el código en el cajetín, y se lee ahí en todas las hojas de este PDF";
  mas.onclick = () => elegirMas();
  const masCarpeta = crear("button", "conTexto", "Añadir una carpeta");
  masCarpeta.insertAdjacentHTML("afterbegin", icono("carpeta"));
  masCarpeta.title = "Todos los planos de una carpeta y de sus subcarpetas";
  masCarpeta.hidden = !v.conCarpetas;
  masCarpeta.onclick = () => v.elegirCarpeta(true);
  senala.onclick = () => senalar();
  pie.append(mas, masCarpeta, senala);
  raiz.append(filtro, aviso, filas, pie);

  function elegirMas() {
    if (!base) return;
    if (!window.showOpenFilePicker) return $("archivoConjunto").click();
    showOpenFilePicker({ id: "planos", multiple: true, types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }] })
      .then(async (M) => anadir(await Promise.all(M.map((m) => m.getFile())), M), (e) => { if (e.name !== "AbortError") $("archivoConjunto").click(); });
  }
  $("archivoConjunto").onchange = (e) => { const F = [...e.target.files]; e.target.value = ""; if (F.length) anadir(F); };

  function progreso() {
    const n = leidas(), t = total();
    indicador(n, t);
    aviso.textContent = n < t && leyendo ? `Leyendo las hojas… ${n} de ${t}` : docs.some((d) => d.hojas.some((h) => h?.t.length)) || !n ? "" : "Este PDF no lleva texto: el código se pone a mano, con el lápiz.";
    aviso.hidden = !aviso.textContent;
    if (!$("hallazgos").hidden && !$("filaHallar").hidden && $("textoHallar").value.trim() && (n % 10 === 0 || n === t)) hallar();
  }
  /** Lo que falta por cargar, a la vista aunque la lista esté cerrada: primero se abren los PDF y luego se leen. */
  let hallando = null; // cuántos PDF van, mientras se recorre una carpeta
  function buscando(n) { hallando = n; progreso(); }
  function indicador(n, t) {
    if (hallando !== null) {
      $("carga").hidden = false;
      $("textoCarga").textContent = v.tableta ? "Buscando planos" : "Buscando planos (Esc para dejarlo)";
      $("cuentaCarga").textContent = hallando.toLocaleString("es");
      $("barraCarga").removeAttribute("value");
      return;
    }
    const abre = tandas > 0, lee = !abre && leyendo && n < t && t > 1, c = $("carga");
    c.hidden = !abre && !lee;
    if (c.hidden) return;
    const [a, b] = abre ? [abiertos, porAbrir] : [n, t];
    $("textoCarga").textContent = abre ? "Abriendo planos" : "Leyendo hojas";
    $("cuentaCarga").textContent = `${a.toLocaleString("es")} de ${b.toLocaleString("es")}`;
    $("barraCarga").max = 100;
    // Abrir es la mitad del camino; leer, la otra.
    $("barraCarga").value = Math.round((abre ? 0 : 50) + (50 * a) / Math.max(1, b));
  }
  /** Pone `nodos` dentro de `caja` sin tocar los que ya están en su sitio: un clic a medias no se pierde. */
  function casar(caja, nodos) {
    const van = new Set(nodos);
    for (const h of [...caja.childNodes]) if (!van.has(h)) h.remove();
    let i = caja.firstChild;
    for (const n of nodos) if (n === i) i = i.nextSibling; else caja.insertBefore(n, i);
  }
  /** La carpeta de un plano, sin la parte que es común a todos. */
  function etiqueta(d) {
    if (!d.carpeta) return "";
    const T = d.carpeta.split("/"), raices = new Set(docs.filter((o) => o.carpeta).map((o) => o.carpeta.split("/", 1)[0]));
    return (raices.size > 1 || T.length === 1 ? T : T.slice(1)).join(" › ");
  }
  /** Con planos de varias carpetas, cada una lleva su encabezado, que la pliega. */
  const plegadas = new Set();
  function porCarpetas(ya, hacer, filtrando) {
    const C = porCarpeta();
    if (C.size < 2) return docs.flatMap(hacer);
    return [...C].flatMap(([ruta, D]) => {
      const F = D.flatMap(hacer);
      if (!F.length) return [];
      const c = ya(`carpeta|${ruta}`, () => {
        const c = crear("button", "cabCarpeta"), t = crear("span"), n = crear("small");
        c.innerHTML = icono("menu");
        c.append(t, n);
        c.onclick = () => { if (!plegadas.delete(ruta)) plegadas.add(ruta); lista(); };
        c.poner = (e, k, abierta) => { if (t.textContent !== e) t.textContent = c.title = e; if (n.textContent !== k) n.textContent = k; c.setAttribute("aria-expanded", String(abierta)); };
        return c;
      });
      const abierta = filtrando || !plegadas.has(ruta);
      c.poner(etiqueta(D[0]) || "Sueltos", F.filter((x) => x.matches(".plano")).length.toLocaleString("es"), abierta);
      return abierta ? [c, ...F] : [c];
    });
  }
  /** Las filas ya hechas: con cada plano que llega solo cambia lo que cambia. */
  let hechas = new Map();
  function lista() {
    cabecera();
    progreso();
    if (!raiz.isConnected) return;
    const f = R.llano(filtro.value).trim(), k = R.clave(filtro.value), escribe = filas.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
    if (escribe) return;
    const p0 = v.doc ? v.pagina() : 0;
    losCodigos();
    const viejas = hechas;
    hechas = new Map();
    const ya = (k, hacer) => { const n = viejas.get(k) ?? hacer(); hechas.set(k, n); return n; };
    casar(filas, porCarpetas(ya, (d) => {
      const F = [];
      for (let p = 0; p < d.n; p++) {
        if (F.length === MAX_FILAS) { F.push(crear("p", "nada", `Hay más de ${MAX_FILAS} hojas: usa el filtro.`)); break; }
        const x = d.fichas[p] ?? { codigo: "", titulo: "" };
        if (f && !R.llano(x.titulo).includes(f) && !(k && [x.codigo, ...(x.otros ?? [])].some((c) => R.clave(c).includes(k)))) continue;
        const n = ya(`${d.id}|${p}`, () => fila(d, p));
        n.poner();
        F.push(n);
      }
      // Con un PDF por hoja, el nombre de cada uno solo haría la lista el doble de larga (está en la miniatura).
      if (docs.length < 2 || docs.every((o) => o.n === 1)) return F;
      const c = ya(`${d.id}|${d === base ? "base" : "cab"}`, () => {
        const c = crear("div", "cabPlano");
        c.append(crear("span", "", d.nombre));
        c.title = d.nombre;
        if (d !== base) c.append(boton("cerrar", "Quitar del conjunto", () => quitar(d)));
        return c;
      });
      return F.length ? [c, ...F] : [];
    }, !!f));
    if (mini && !mini.fila.isConnected) ocultarMini();
    marcada = "";
    marcarHoja();
  }
  function fila(d, p) {
    const f = crear("div", "plano"), b = crear("button", "irPlano"), n = crear("i", "ventana"), cod = crear("b"), tit = crear("small");
    const codigo = () => d.fichas[p]?.codigo ?? "";
    f.dataset.hoja = `${d.id}|${p}`;
    const dice = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    f.poner = () => {
      if (b.parentNode !== f) f.replaceChildren(...partes);
      cod.className = codigo() ? "" : "sin";
      dice(cod, codigo() || `Hoja ${p + 1}`);
      dice(tit, senas(d.fichas[p] ?? { codigo: "", titulo: "" }) || (!d.hojas[p] ? "…" : d.hojas[p].t.length ? "Sin título" : "Sin texto que leer (imagen o letras dibujadas)"));
    };
    b.append(cod, tit);
    b.onclick = () => abrirEn(1, d, p);
    f.codigo = () => {
      const i = crear("input");
      i.value = codigo(); i.maxLength = 60; i.placeholder = "A-101"; i.setAttribute("aria-label", "Código de la hoja");
      const listo = (si) => {
        i.onblur = null;
        if (si && i.value.trim() !== codigo()) { apuntar(d, { codigos: { ...propias(d).codigos, [p]: i.value.trim() } }); i.remove(); identificar(d); if (d.n === 1) identificarSueltas(); } else { i.remove(); lista(); }
      };
      i.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") listo(true); if (e.key === "Escape") listo(false); };
      i.onblur = () => listo(true);
      f.replaceChildren(i);
      i.focus(); i.select();
    };
    const partes = [b, n, boton("lapiz", "Cambiar el código", f.codigo), boton("ventana2", "Abrir en la ventana 2", () => abrirEn(2, d, p))];
    f.append(...partes);
    conMenu(f, d, p);
    return f;
  }
  let marcada = "", vista1 = "";
  function marcarHoja() {
    if (!raiz.isConnected) return;
    if (!base) return;
    const uno = v.doc ? `${base.id}|${v.pagina()}` : "", dos = abierto() && L.d ? `${L.d.id}|${L.p}` : "";
    if (!uno || uno + "/" + dos === marcada) return;
    marcada = uno + "/" + dos;
    for (const f of filas.querySelectorAll(".plano")) {
      const a = f.dataset.hoja === uno, b = f.dataset.hoja === dos, n = f.querySelector(".ventana");
      f.classList.toggle("actual", a);
      f.classList.toggle("segunda", b);
      f.querySelector(".irPlano")?.setAttribute("aria-current", a ? "page" : "false");
      // En qué ventana está, cuando hay dos.
      if (n) { n.textContent = dos ? [a && 1, b && 2].filter(Boolean).join(" y ") : ""; n.title = n.textContent ? `En la ventana ${n.textContent}` : ""; }
    }
    if (uno !== vista1) { vista1 = uno; filas.querySelector(".plano.actual")?.scrollIntoView({ block: "nearest" }); }
  }
  function verPlanos() { v.verPestana("planos"); }

  /** Un recuadro sobre el cajetín: el código se lee ahí en todas las hojas. */
  function senalar() {
    if (!base?.cajas) return;
    if (v.movil) $("cerrarLateral").click();
    const capa = $("capaZona"), caja = capa.firstElementChild, p = v.pagina();
    let a = null;
    capa.hidden = false;
    caja.hidden = true;
    v.avisar("Arrastra un recuadro alrededor del código de esta hoja (Esc para dejarlo).", 9000);
    const fin = () => { capa.hidden = true; capa.onpointerdown = capa.onpointermove = capa.onpointerup = null; removeEventListener("keydown", tecla, true); v.avisar(); };
    const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); fin(); } };
    addEventListener("keydown", tecla, true);
    capa.onpointerdown = (e) => { capa.setPointerCapture(e.pointerId); a = [e.offsetX, e.offsetY]; };
    capa.onpointermove = (e) => {
      if (!a) return;
      const x = Math.min(a[0], e.offsetX), y = Math.min(a[1], e.offsetY);
      Object.assign(caja.style, { left: x + "px", top: y + "px", width: Math.abs(e.offsetX - a[0]) + "px", height: Math.abs(e.offsetY - a[1]) + "px" });
      caja.hidden = false;
    };
    capa.onpointerup = async (e) => {
      if (!a) return;
      const c = cajaDe(base, p), A = R.relativo(c, v.aHoja(...a, p).pt), B = R.relativo(c, v.aHoja(e.offsetX, e.offsetY, p).pt);
      if (Math.hypot(e.offsetX - a[0], e.offsetY - a[1]) < 8) { a = null; return; }
      fin();
      const zona = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[0], B[0]), Math.max(A[1], B[1])].map((x) => +x.toFixed(4));
      const h = base.hojas[p];
      if (!h || !R.enZona(h, c, zona).length) return v.avisar("Ahí no hay texto que leer. Prueba con un recuadro algo más grande, o escribe el código con el lápiz.", 6000);
      apuntar(base, { zona, codigos: {} });
      identificar(base);
      const n = base.fichas.filter((f) => f.codigo).length;
      v.avisar(`Leído el código de ${varios(n, "hoja", "hojas")} de ${base.n}.`, 4000);
    };
  }

  // ---------- Encender y apagar ----------

  function poner(si, dicho = false) {
    activo = si;
    anotar("refs", si);
    $("verRefs").setAttribute("aria-pressed", String(si));
    if (si && base) { if (dicho) { avisado = false; if (!leyendo && total() && leidas() === total()) v.avisar("Toca una referencia, o cualquier texto, para verlo al lado.", 3500); } leerTodo(); }
    if (!si) { cerrarHallazgos(); v.lienzo.classList.remove("enlace"); }
    v.redibujar();
    verLado();
  }
  $("verRefs").onclick = () => poner(!activo, true);
  activo = leer("refs", false) === true;
  $("verRefs").setAttribute("aria-pressed", String(activo));

  return {
    /** Cuántos planos hay (o habrá, si se están abriendo), y cómo se llama el principal. */
    get tamano() { return tandas > 0 ? Math.max(docs.length, porAbrir) : docs.length; },
    get principalEs() { return base?.nombre ?? ""; },
    /** Cuántos de `F` ya están. */
    repetidos: (F) => F.filter((f) => docs.some((d) => mismo(d, f))).length,
    buscando,
    get base() { return base; },
    recordar, cajaVista, soltarMotor: soltar,
    /** Lo que necesita la vista de corrido (seguido.js). */
    dentro: {
      orden, base: () => base, tam: tamDe, caja: cajaVista, leerCajas, motorDe, releer,
      /** Cierra la copia del motor de un plano: la memoria que ha pedido no se devuelve de otra manera. */
      aligerar(d) { if (d !== L.d) soltar(d); }, etiqueta,
      mini: (d, p) => minis.get(claveMini(d, p)),
      marcar(g, d, p, P) { if (activo) marcar(g, referenciasDe(d, p), P, v.dpr); },
    },
    principal, vaciar, anadir, elegirMas, cerrarLado: quitarLado, dividir, paso, atras, adelante, abrirEn, buscarEnTodos, poner, verPlanos,
    get activo() { return activo; },
    get abierto() { return abierto(); },
    /** El plano se ha guardado encima: el archivo de antes ya no se puede leer. */
    guardado(archivo) { if (base) { base.archivo = archivo; soltar(base); } },
    /** Lista de planos, dentro del panel lateral. */
    planos(caja) { caja.replaceChildren(raiz); marcada = vista1 = ""; lista(); leerTodo(); adelantar(); },
    /** Referencia o texto en (x, y) de la vista principal. */
    en(x, y) {
      if (!activo || !base || !v.doc) return null;
      const c = v.aHoja(x, y);
      if (c) return bajo(base, c.pag, c.pt, v.cam.z);
      const o = v.vecinoEn(x, y);
      return o?.pt ? bajo(o.d, o.p, o.pt, v.cam.z) : null;
    },
    tocar: seguir,
    /** Un enlace del propio PDF a otra de sus hojas. */
    alLado(hoja, tactil) { if (tactil) sinClic(); paso(); mostrar(base, hoja); },
    pintar(c) {
      if (!base || !v.doc) return;
      if (vistaDe !== v.vista) { // girada, o con otras capas
        vistaDe = v.vista;
        soltar(base);
        if (abierto() && L.d === base) { olvidar(); if (L.modo) encajar(L.modo); else limitar(); pedirPrevia(); }
      }
      marcarHoja();
      if (abierto() && L.d === base) verAnotaciones();
      if (foco1 && !resaltar(c, foco1, (pt) => v.aPantalla(foco1.p, pt), v.dpr, v.redibujar)) foco1 = null;
      if (!activo) return;
      const [a, b] = v.visibles();
      for (let p = a; p <= b; p++) marcar(c, referenciasDe(base, p), (pt) => v.aPantalla(p, pt), v.dpr);
    },
    // Para las pruebas.
    enPantalla: (pt) => aPantalla(pt),
    textoDe(q) { const h = L.d?.hojas[L.p], i = h ? R.lineaEn(h, medio(q)) : -1; return i < 0 ? null : h.t[i]; },
    estado: () => ({ docs: docs.map((d) => ({ nombre: d.nombre, carpeta: d.carpeta, n: d.n, fichas: d.fichas, motor: !!d.motor, enlaces: propias(d).enlaces ?? [] })), base: docs.indexOf(base), leyendo, L: { ...L, d: docs.indexOf(L.d) }, refs: (i, p) => referenciasDe(docs[i], p), pasos: pasos.length, luego: luego.length, minis: minis.size, foco1 }),
  };
  // Lo que se dibuja en la vista principal se ve también al lado, sin repintar a cada fotograma.
  function verAnotaciones() {
    const m = v.marcas;
    if (m === verAnotaciones.de) return;
    verAnotaciones.de = m;
    if (!pendiente) { pendiente = true; requestAnimationFrame(() => { pendiente = false; pintarLado(); }); }
  }
}
