// Reconocer el texto (OCR) de las hojas que son una imagen, o que traen las letras dibujadas.
// Se lee en este equipo, por trozos y en segundo plano. Lo leído se le da al motor como si fuera
// texto del PDF: así se busca, se copia y sirve para las referencias entre planos. Queda guardado
// en el navegador y, al guardar el PDF, va dentro (invisible).
import { idiomaDe } from "./idioma.js?v=44";

const $ = (id) => document.getElementById(id);
const poco = (a) => a.letras < 60 && (a.imagen > 0.5 || (a.letras < 8 && (a.imagen > 0.25 || a.trazos > 400)));

/** `v`, el visor (app.js); `c`, el conjunto por dentro (conjunto.js). */
export function crearOcr(v, c) {
  // ---------- Lo leído, guardado en el navegador: una entrada por hoja ----------

  let base = null;
  const abrirBase = () => (base ??= new Promise((ok, mal) => {
    // Lo que una versión nueva leería mejor se olvida, para que se vuelva a ofrecer.
    // (2: los textos inclinados, así que todo. 3: el portugués, así que solo lo que lo esté.)
    const r = indexedDB.open("visor-ocr", 3);
    r.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion === 2) {
        const q = r.transaction.objectStore("hojas").openCursor();
        q.onsuccess = () => { const x = q.result; if (!x) return; if (idiomaDe([x.value]) === "por") x.delete(); x.continue(); };
        return;
      }
      if (oldVersion) r.result.deleteObjectStore("hojas");
      r.result.createObjectStore("hojas");
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  }));
  async function enBase(modo, f) {
    const b = await abrirBase();
    return new Promise((ok, mal) => { const t = b.transaction("hojas", modo), r = f(t.objectStore("hojas")); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => mal(t.error); });
  }
  const clave = (d, p) => `${d.guardado}|${String(p).padStart(6, "0")}`;

  /** Al entrar un plano: lo que ya se leyó de él otra vez. */
  async function alAbrir(d) {
    if (!d.leido) {
      d.leido = new Map();
      try {
        const r = IDBKeyRange.bound(clave(d, 0), `${d.guardado}|~`);
        let K, V;
        await enBase("readonly", (t) => { K = t.getAllKeys(r); V = t.getAll(r); });
        K.result.forEach((k, i) => { const p = +k.split("|").at(-1); if (!d.leido.has(p)) d.leido.set(p, V.result[i]); });
      } catch (e) { console.warn("Texto reconocido:", e); }
      if (!d.leido.size) return;
      repartir(d, [...d.leido.keys()]);
    } else if (d.leido.size && d === c.base() && !v.peticion?.leido) repartir(d, []);
  }
  /** Se lo da a todas las copias del motor que tienen abierto ese plano. */
  function repartir(d, nuevas) {
    const hojas = [...d.leido], m = { tipo: "reconocido", hojas };
    if (d === c.base() && v.peticion) { v.peticion.leido = hojas; v.aTodos(m); }
    d.motor?.pedir({ ...m });
    if (nuevas.length) c.releer(d, nuevas);
    if (d === c.base()) v.hayTexto(nuevas);
  }

  // ---------- Los que leen ----------

  const CUANTOS = v.movil || v.tableta ? 1 : Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 4) / 2)));
  let lectores = [], piezas = null, relojSoltar = 0;
  const modelos = {}; // lo que hay que saber de cada idioma: el portugués solo se trae si hace falta
  const modeloDe = (k) => (modelos[k] ??= traer(`ocr/${k}.traineddata`).catch((e) => { delete modelos[k]; throw e; }));
  const esperan = [];
  async function traer(f) {
    const r = await fetch(new URL(f, import.meta.url));
    if (!r.ok) throw new Error(`No se pudo descargar ${f}`);
    return r.arrayBuffer();
  }
  async function preparar() {
    clearTimeout(relojSoltar);
    if (lectores.length) return;
    piezas ??= import("./ocr/tesseract-wasm-0.11.0.js").then(({ supportsFastBuild }) => Promise.all([traer(supportsFastBuild() ? "ocr/tesseract-core.wasm" : "ocr/tesseract-core-fallback.wasm"), modeloDe("spa")]));
    let wasm, modelo;
    try { [wasm, modelo] = await piezas; } catch (e) { piezas = null; throw e; }
    lectores = Array.from({ length: CUANTOS }, () => {
      const w = new Worker("lector.js?v=44", { type: "module" }), l = { libre: true, w };
      l.pedir = (m, t = []) => new Promise((ok) => {
        w.onmessage = ({ data }) => ok(data);
        w.onerror = (e) => ok({ error: e.message || "El lector se ha parado" });
        w.postMessage(m, t);
      });
      l.abierto = l.pedir({ wasm, modelo });
      l.idioma = "spa";
      return l;
    });
    const r = await lectores[0].abierto;
    if (r.error) { soltar(); throw new Error(r.error); }
  }
  function soltar() { for (const l of lectores) l.w.terminate(); lectores = []; }
  function coger() {
    const l = lectores.find((x) => x.libre);
    if (l) { l.libre = false; return l; }
    return new Promise((ok) => esperan.push(ok));
  }
  function dejar(l) { const f = esperan.shift(); if (f) f(l); else l.libre = true; }

  // ---------- Una hoja ----------

  /** Encargo al motor de un plano. Si se ha cerrado a medias (se cambia de plano), se repite. */
  async function alMotor(d, m) {
    for (let k = 0; k < 20 && !tarea?.parar; k++) {
      const e = await c.motorDe(d);
      if (e.estado && !e.r?.soltado) return {};
      const r = e.estado ? { soltado: true } : await e.pedir(m);
      if (!r.soltado) return r;
      await new Promise((ok) => setTimeout(ok, 200));
    }
    return {};
  }

  const dentroDe = (q, i, x, y) => { let s = 0; for (let k = 0; k < 4; k++) { const a = i + k * 2, b = i + ((k + 1) % 4) * 2, z = (q[b] - q[a]) * (y - q[a + 1]) - (q[b + 1] - q[a + 1]) * (x - q[a]); if (z) { if (s && Math.sign(z) !== s) return false; s = Math.sign(z); } } return true; };

  /** Lee la hoja `p`; `paso` recibe la parte hecha, de 0 a 1. Devuelve cuántas palabras tiene, o null si se para. */
  async function leerHoja(d, p, paso) {
    if (!(await c.leerCajas(d))) return null;
    const [w, h] = c.tam(d, p), caja = c.caja(d, p), largo = Math.max(w, h), chica = largo <= 1300;
    // Una hoja de informe, entera y con detalle: así salen los párrafos en su orden. Un plano, por trozos.
    const z = Math.min((chica && !v.movil ? 300 : 200) / 72, 10000 / largo), W = Math.round(w * z), H = Math.round(h * z);
    const lado = chica ? (v.movil ? 2400 : 5000) : 1500, solape = 240, T = [];
    for (let y = 0; y < H; y += lado) for (let x = 0; x < W; x += lado) T.push({ x, y, x0: Math.max(0, x - solape), y0: Math.max(0, y - solape), x1: Math.min(W, x + lado + solape), y1: Math.min(H, y + lado + solape) });
    if (d.leido.has(p)) { d.leido.set(p, ""); repartir(d, []); }
    let hechos = 0, idioma = d.idioma ?? "spa", cambia = null, vistos = [];
    async function trozo(t, giro) {
      const l = await coger();
      try {
        if (tarea?.parar || cambia) return { ...t, L: [], buenas: 0 };
        await l.abierto;
        if (l.idioma !== idioma) {
          const r = await l.pedir({ modelo: await modeloDe(idioma) });
          l.idioma = r.error ? null : idioma;
          if (r.error) throw new Error(r.error);
        }
        const a = t.x1 - t.x0, b = t.y1 - t.y0, r = await alMotor(d, { tipo: "pixeles", pagina: p, zoom: z, x: t.x0, y: t.y0, w: a, h: b, detalle: v.movil ? 0 : v.tableta ? 40 : 100 });
        if (!r.px) return { ...t, L: [], buenas: 0 };
        const s = await l.pedir({ px: r.px, w: a, h: b, giro, ppp: 72 * z }, [r.px]);
        if (s.error) throw new Error(s.error);
        // Si ya se ve que está en otro idioma, no se sigue con este.
        if (vistos) { vistos.push(...s.L.flat().map((o) => o.t)); const k = idiomaDe(vistos); if (k && k !== idioma) cambia = k; }
        // Cada palabra, del trozo en que cae su centro (los trozos se pisan para no cortar ninguna).
        const suya = (o) => { const x = (o.q[0][0] + o.q[2][0]) / 2 + t.x0, y = (o.q[0][1] + o.q[2][1]) / 2 + t.y0; return x >= t.x && x < t.x + lado && y >= t.y && y < t.y + lado; };
        return { ...t, buenas: s.buenas, L: s.L.map((l) => l.filter(suya)).filter((l) => l.length) };
      } finally { dejar(l); paso(Math.min(1, ++hechos / T.length)); }
    }
    let bien = 0; // cómo está puesta la hoja (cuartos de vuelta)
    /** Todos los trozos; y otra vez, si resulta que está en otro idioma. */
    async function entera() {
      hechos = 0; vistos = []; cambia = null;
      let R = await Promise.all(T.map((t) => trozo(t, bien)));
      const k = cambia;
      cambia = vistos = null;
      if (tarea?.parar || !k) return R;
      try { await modeloDe(k); } catch (e) { console.warn("Idioma:", e); if (T.length === 1) return R; } // (sin conexión: con el que hay)
      if (modelos[k]) idioma = d.idioma = k;
      hechos = 0;
      return Promise.all(T.map((t) => trozo(t, bien)));
    }
    let R = await entera();
    if (tarea?.parar) return null;
    const buenas = (L) => L.reduce((s, r) => s + (r?.buenas ?? 0), 0);
    if (buenas(R) < 8 && R.some((r) => r.L.length)) {
      // Casi nada tiene sentido: puede estar escaneada de lado. Se prueba con lo que más texto parece llevar.
      const M = [...R].sort((a, b) => b.L.length - a.L.length).slice(0, 2), antes = buenas(M);
      let mejor = 0, cuantas = Math.max(4, antes * 2);
      for (const g of [1, 3, 2]) { const n = buenas(await Promise.all(M.map((t) => trozo(t, g)))); if (n >= cuantas) { mejor = g; cuantas = n + 1; } if (n > 25) break; }
      if (mejor && !tarea?.parar) { bien = mejor; R = await entera(); }
      if (tarea?.parar) return null;
    }
    // Lo que el PDF ya trae como texto (un sello, una nota) no se repite.
    const ya = await alMotor(d, { tipo: "lineas", pagina: p }), [x0, y0, x1, y1, g] = caja, N = (x) => +x.toFixed(2);
    const aPdf = (u, t) => (g === 90 ? [x0 + t, y0 + u] : g === 180 ? [x1 - u, y0 + t] : g === 270 ? [x1 - t, y1 - u] : [x0 + u, y1 - t]);
    const repetida = (q) => { const x = (q[0][0] + q[2][0]) / 2, y = (q[0][1] + q[2][1]) / 2; for (let i = 0; i < (ya.q?.length ?? 0); i += 8) if (dentroDe(ya.q, i, x, y)) return true; return false; };
    let n = 0;
    const s = R.flatMap((r) => r.L.map((l) => l.map((o) => ({ t: o.t.replace(/\s+/g, " "), q: o.q.map(([x, y]) => aPdf((x + r.x0) / z, (y + r.y0) / z)) })).filter((o) => !repetida(o.q)))).filter((l) => l.length)
      .map((l) => { n += l.length; return l.map((o) => `${o.q.flat().map(N).join(" ")}\t${o.t}`).join("\t"); }).join("\n");
    if (tarea?.parar) return null;
    d.leido.set(p, s);
    enBase("readwrite", (t) => t.put(s, clave(d, p))).catch((e) => console.warn("Texto reconocido:", e));
    repartir(d, [p]);
    return n;
  }

  // ---------- El encargo ----------

  let tarea = null; // { parar, hechas, total, parte }
  /** Lee las hojas `H` ([plano, hoja]); con `todas`, solo las que hagan falta. */
  async function reconocer(H, todas) {
    if (tarea || !H.length) return;
    const yo = tarea = { parar: false, hechas: 0, total: H.length, partes: new Map(), preparando: true };
    let palabras = 0, leidas = 0, error = null;
    ofrecida = null;
    mostrar();
    try {
      await preparar();
      yo.preparando = false;
      const cola = [...H];
      // Varias hojas a la vez: una de informe la lee uno solo.
      await Promise.all(Array.from({ length: Math.min(CUANTOS, cola.length) }, async () => {
        while (cola.length && !yo.parar) {
          const [d, p] = cola.shift();
          if (c.orden().includes(d)) {
            await alAbrir(d);
            const hace = !todas || (!d.leido.has(p) && poco(await aspecto(d, p)));
            const n = hace ? await leerHoja(d, p, (x) => { yo.partes.set(d.id + "|" + p, x); mostrar(); }) : null;
            if (n !== null) { palabras += n; leidas++; }
          }
          yo.partes.delete(d.id + "|" + p);
          yo.hechas++;
          mostrar();
        }
      }));
    } catch (e) { error = e; console.warn("OCR:", e); yo.parar = true; }
    const parada = yo.parar;
    // Las hojas escaneadas grandes ocupan mucho: se devuelve esa memoria, y lo que quede vuelve a su detalle de siempre.
    for (const d of new Set(H.map(([d]) => d))) { c.aligerar(d); if (d.motor) d.motor.pedir({ tipo: "detalle" }); }
    if (tarea === yo) tarea = null;
    mirada = ""; // lo que no se haya leído se puede volver a ofrecer
    clearTimeout(relojSoltar);
    if (v.movil || v.tableta || error) soltar(); else relojSoltar = setTimeout(soltar, 30000); // devuelve la memoria
    mostrar();
    if (error) return v.avisar(`No se pudo reconocer el texto. ${error.message}`, 7000);
    const hojas = leidas === 1 ? "1 hoja" : `${leidas.toLocaleString("es")} hojas`;
    if (parada) return v.avisar(leidas ? `Parado. Queda leído lo de ${hojas}.` : "Parado.", 4000);
    v.avisar(!leidas ? "Ninguna hoja lo necesita: ya tienen texto." : palabras ? `Texto reconocido en ${hojas}: ${palabras.toLocaleString("es")} palabras. Ya se puede buscar y copiar; comprueba lo importante.` : "No se ha encontrado texto que se pueda leer.", 7000);
  }
  const hojasDe = (d, primero = 0) => Array.from({ length: d.n }, (_, i) => [d, (i + primero) % d.n]);
  const estaHoja = () => v.doc && reconocer([[c.base(), v.pagina()]], false);
  const esteDoc = () => v.doc && reconocer(hojasDe(c.base(), v.pagina()), true);
  const todos = () => v.doc && reconocer([c.base(), ...c.orden().filter((d) => d !== c.base())].flatMap((d) => hojasDe(d)), true);

  // ---------- El aviso ----------

  async function aspecto(d, p) {
    d.aspectos ??= new Map();
    if (!d.aspectos.has(p)) { const r = await alMotor(d, { tipo: "aspecto", pagina: p }); if (!r.aspecto) return { letras: 1e9 }; d.aspectos.set(p, r.aspecto); }
    return d.aspectos.get(p);
  }
  let ofrecida = null, reloj = 0, mirada = "", cerrado = new WeakSet();
  /** Al quedarse en una hoja: si es una imagen, se ofrece leerla. */
  function mirar() {
    const d = c.base(), p = v.doc ? v.pagina() : -1, k = d && v.doc ? `${d.id}|${p}` : "";
    if (k === mirada) return;
    mirada = k;
    clearTimeout(reloj);
    if (ofrecida) { ofrecida = null; mostrar(); }
    if (!k || tarea || v.comparando) return;
    reloj = setTimeout(async () => {
      if (!v.quieto) { mirada = ""; return v.redibujar(); }
      await alAbrir(d);
      if (cerrado.has(d) || d.leido.has(p)) return;
      // (con el motor de las herramientas, que en el teléfono es el único que hay)
      d.aspectos ??= new Map();
      if (!d.aspectos.has(p)) { const r = await v.geo({ tipo: "aspecto", pagina: p }); if (r.aspecto) d.aspectos.set(p, r.aspecto); }
      const a = d.aspectos.get(p);
      if (mirada === k && !tarea && a && poco(a)) { ofrecida = { d, p, a }; mostrar(); }
    }, 900);
  }
  /** Se ha buscado o seleccionado texto donde no lo hay. */
  function ofrecer() {
    const d = c.base();
    if (!d) return;
    cerrado.delete(d);
    if (!ofrecida) mirada = "";
    v.redibujar();
  }
  function mostrar() {
    const o = ofrecida, varias = o?.d.n > 1;
    $("ocr").hidden = !tarea && !o;
    $("ocr").classList.toggle("leyendo", !!tarea);
    $("barraOcr").hidden = $("ocrParar").hidden = !tarea;
    $("ocrHoja").hidden = $("ocrCerrar").hidden = !!tarea;
    $("ocrTodas").hidden = !!tarea || !varias;
    if (tarea) {
      const x = (tarea.hechas + [...tarea.partes.values()].reduce((a, b) => a + b, 0)) / tarea.total;
      $("textoOcr").textContent = tarea.parar ? "Parando…" : tarea.preparando ? "Preparando el lector de texto…" : tarea.total > 1 ? `Reconociendo texto: hoja ${Math.min(tarea.total, tarea.hechas + 1).toLocaleString("es")} de ${tarea.total.toLocaleString("es")}` : "Reconociendo texto…";
      if (tarea.preparando) $("barraOcr").removeAttribute("value"); else $("barraOcr").value = x;
    } else if (o) {
      $("textoOcr").textContent = o.a.imagen > 0.25 ? "Esta hoja es una imagen: su texto no se puede buscar ni copiar." : "Las letras de esta hoja son dibujo: no se pueden buscar ni copiar.";
      $("ocrHoja").textContent = varias ? "Leer esta hoja" : "Reconocer texto";
      $("ocrHoja").classList.toggle("principal", !varias);
      $("ocrTodas").textContent = `Leer las ${o.d.n.toLocaleString("es")} hojas`;
    }
  }
  $("ocrHoja").onclick = () => { const o = ofrecida; ofrecida = null; if (o) reconocer([[o.d, o.p]], false); };
  $("ocrTodas").onclick = () => { ofrecida = null; esteDoc(); };
  $("ocrParar").onclick = () => { if (tarea) { tarea.parar = true; mostrar(); } };
  $("ocrCerrar").onclick = () => { if (ofrecida) cerrado.add(ofrecida.d); ofrecida = null; mostrar(); v.lienzo.focus(); };

  /** Lo leído del plano abierto, como lo pide el motor para guardarlo dentro del PDF. */
  function enLote() {
    const L = [], N = (x) => +x.toFixed(3);
    for (const [p, s] of c.base()?.leido ?? []) for (const l of s ? s.split("\n") : []) {
      const f = l.split("\t");
      for (let i = 0; i + 1 < f.length; i += 2) {
        const [ax, ay, bx, by, , , dx, dy] = f[i].split(" ").map(Number);
        L.push(["O", p, `${N(ax)},${N(ay)}`, Math.atan2(by - ay, bx - ax).toFixed(5), N(Math.hypot(dx - ax, dy - ay)), N(Math.hypot(bx - ax, by - ay)), f[i + 1]].join("\t"));
      }
    }
    return L.join("\n");
  }

  return {
    alAbrir, mirar, ofrecer, enLote, estaHoja, esteDoc, todos,
    get leyendo() { return !!tarea; },
    estado: () => ({ tarea: tarea && { ...tarea, partes: [...tarea.partes] }, ofrecida: ofrecida && { p: ofrecida.p, a: ofrecida.a }, lectores: lectores.length, leidas: [...(c.base()?.leido ?? [])].map(([p, s]) => [p, s.length]) }),
  };
}
