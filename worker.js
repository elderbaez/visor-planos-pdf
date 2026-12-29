// Un worker = una copia del motor con el documento abierto.
import { Motor } from "./motor.js?v=44";

const TROZO = 16 << 20;
let motor = null;
let otro = null; // el PDF con el que se compara (otra copia del motor)
let ultimo = null; // para reabrir si el motor se cae con una página rota

// Las fuentes se piden solo si el PDF no las lleva dentro. El motor las
// necesita en el acto, por eso la petición es síncrona (permitido en workers).
function leerFuente(nombre) {
  if (!nombre.startsWith("Liberation")) return null;
  const r = new XMLHttpRequest();
  r.open("GET", new URL("fuentes/" + nombre, import.meta.url), false);
  r.responseType = "arraybuffer";
  try { r.send(); } catch { return null; }
  return r.status === 200 ? new Uint8Array(r.response) : null;
}

function cargar(m, archivo, clave) {
  const lector = new FileReaderSync();
  // Un archivo de la nube o recién copiado puede fallar una vez y leerse a la siguiente.
  const leer = (a, b) => { for (let k = 0; ; k++) try { return lector.readAsArrayBuffer(archivo.slice(a, b)); } catch (e) { if (k > 7) throw e; } };
  return m.abrir(archivo.size, (destino) => {
    for (let i = 0; i < archivo.size; i += TROZO) {
      const b = new Uint8Array(leer(i, i + TROZO));
      destino(i, b.length).set(b);
    }
  }, clave);
}

/** Giro de la vista y capas apagadas: lo que el visor tiene puesto ahora. */
function ajustes(m, { giro, capas }) {
  if (giro != null) m.girar(giro);
  for (const c of capas ?? []) m.capa(c.num, c.gen, c.visible);
}

/** Texto reconocido (OCR) en las hojas: [[hoja, texto], …]. */
function ponerLeido(hojas) { for (const [p, s] of hojas ?? []) motor.reconocido(p, s); }

async function abrir(p) {
  const { modulo, archivo, clave, maxMB, maxMpx, textoJunto } = p;
  ultimo = p;
  motor = await Motor.crear(modulo, leerFuente, maxMB, maxMpx, textoJunto);
  const r = cargar(motor, archivo, clave);
  if (r === 0) { ajustes(motor, p); ponerLeido(p.leido); }
  if (r === 0 && p.comparar) await abrirOtro(p.comparar);
  return r;
}

async function abrirOtro({ modulo, archivo, maxMB, maxMpx, giro }) {
  otro = null;
  if (!archivo) return 0;
  const m = await Motor.crear(modulo, leerFuente, maxMB, maxMpx);
  const r = cargar(m, archivo, "");
  if (r === 0) { if (giro) m.girar(giro); otro = m; }
  return r;
}

/** Superpone dos mosaicos: lo que solo está en este PDF, en rojo; lo que solo
 *  está en el otro, en azul; lo que está en los dos, en negro. */
function superponer(a, b) {
  for (let i = 0; i < a.length; i += 4) {
    const x = 255 - (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11), y = 255 - (b[i] * 0.3 + b[i + 1] * 0.59 + b[i + 2] * 0.11);
    a[i] = 255 - y; a[i + 1] = 255 - Math.max(x, y); a[i + 2] = 255 - x; a[i + 3] = 255;
  }
}

async function atender(m) {
  switch (m.tipo) {
    case "abrir": {
      const t = performance.now();
      const estado = await abrir(m);
      return {
        estado,
        error: motor.ultimoAviso,
        paginas: estado ? 0 : motor.paginas(),
        primera: estado ? null : motor.tam(0),
        caja: estado ? null : motor.hoja(0),
        ms: performance.now() - t,
      };
    }
    case "tamanos": {
      const v = new Float32Array(m.n * 2), cajas = new Float64Array(m.n * 5);
      for (let i = 0; i < m.n; i++) {
        v.set(motor.tam(m.desde + i) ?? [612, 792], i * 2);
        cajas.set(motor.hoja(m.desde + i) ?? [0, 0, 612, 792, 0], i * 5);
      }
      return { desde: m.desde, v, cajas };
    }
    case "pintar": {
      motor.lineasFinas(!!m.finas);
      const t0 = performance.now();
      if (!motor.preparar(m.pagina)) return { fallo: true };
      const t1 = performance.now();
      const px = motor.pintar(m.pagina, m.zoom, m.x, m.y, m.w, m.h);
      if (!px) return { fallo: true };
      const datos = new Uint8ClampedArray(px);
      if (m.comparar && otro) {
        otro.lineasFinas(!!m.finas);
        const q = m.pagina < otro.paginas() && otro.preparar(m.pagina) ? otro.pintar(m.pagina, m.zoom, m.x, m.y, m.w, m.h) : null;
        superponer(datos, q ?? new Uint8Array(datos.length).fill(255));
      }
      const img = new ImageData(datos, m.w, m.h);
      const t2 = performance.now();
      return { bitmap: await createImageBitmap(img), msLeer: t1 - t0, msPintar: t2 - t1, mem: motor.memoria() };
    }
    // Lo que piden las herramientas de medir y dibujar.
    case "calentar": return { iman: motor.iman(m.pagina, -1e6, -1e6, 1) };
    case "iman": return { iman: motor.iman(m.pagina, m.x, m.y, m.r, m.tipos) };
    case "escalas": return { escalas: motor.escalas(m.pagina) };
    case "detalle": motor.detalle(0); return {};
    case "aspecto": return { aspecto: motor.aspecto(m.pagina) };
    case "reconocido": if (ultimo) ultimo.leido = m.hojas; ponerLeido(m.hojas); return {};
    // Un trozo de hoja tal cual, para leer su texto; nada si está en blanco.
    case "pixeles": {
      motor.detalle(m.detalle);
      const px = motor.preparar(m.pagina) && motor.pintar(m.pagina, m.zoom, m.x, m.y, m.w, m.h)?.slice();
      if (!px) return { fallo: true };
      const u = new Uint32Array(px.buffer);
      return u.every((c) => c === u[0]) ? {} : { px: px.buffer };
    }
    case "buscar": return { hallados: motor.buscar(m.pagina, m.texto) };
    case "seleccion": return { sel: motor.seleccion(m.pagina, m.a, m.b) };
    case "lineas": return motor.lineas(m.pagina, m.letras);
    case "indice": return { indice: motor.indice() };
    case "enlaces": return { enlaces: motor.enlaces(m.pagina) };
    case "capas": return { capas: motor.capas() };
    case "ajustes": ajustes(motor, m); if (otro && m.giro != null) otro.girar(m.giro); return {};
    // El PDF se ha guardado encima: el archivo de antes ya no se puede volver a leer.
    case "archivo": if (ultimo) ultimo.archivo = m.archivo; return {};
    case "comparar": {
      const estado = await abrirOtro(m);
      return { estado, paginas: otro?.paginas() ?? 0 };
    }
    case "anotar": {
      const cola = motor.anotar(m.lote);
      return { cola, error: motor.ultimoAviso };
    }
  }
}

// Abrir un PDF espera a sus propias fuentes: lo que llegue mientras, va detrás.
let abierto = Promise.resolve();
self.onmessage = async ({ data }) => {
  const antes = abierto;
  let fin = null;
  if (data.tipo === "abrir" || data.tipo === "comparar") abierto = new Promise((ok) => { fin = ok; });
  await antes;
  try { await responder(data); } finally { fin?.(); }
};

async function responder(data) {
  let r;
  try {
    r = await atender(data);
  } catch (e) {
    r = { fallo: true, error: String(e?.message ?? e) };
    // Un fallo interno deja la memoria del motor a medias: se empieza de nuevo.
    if (e instanceof WebAssembly.RuntimeError && data.tipo !== "abrir") {
      try { await abrir(ultimo); } catch { /* el siguiente trabajo avisará */ }
    }
  }
  if (motor) r.mem = motor.memoria() + (otro?.memoria() ?? 0);
  self.postMessage({ id: data.id, ...r }, r.bitmap ? [r.bitmap] : r.px ? [r.px] : []);
}
