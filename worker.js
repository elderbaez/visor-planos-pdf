// Un worker = una copia del motor con el documento abierto.
import { Motor } from "./motor.js?v=10";

const TROZO = 16 << 20;
let motor = null;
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

async function abrir({ modulo, archivo, clave, maxMB, maxMpx, textoJunto }) {
  ultimo = { modulo, archivo, clave, maxMB, maxMpx, textoJunto };
  motor = await Motor.crear(modulo, leerFuente, maxMB, maxMpx, textoJunto);
  const lector = new FileReaderSync();
  return motor.abrir(archivo.size, (destino) => {
    for (let i = 0; i < archivo.size; i += TROZO) {
      const b = new Uint8Array(lector.readAsArrayBuffer(archivo.slice(i, i + TROZO)));
      destino(i, b.length).set(b);
    }
  }, clave);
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
      const img = new ImageData(new Uint8ClampedArray(px), m.w, m.h);
      const t2 = performance.now();
      return { bitmap: await createImageBitmap(img), msLeer: t1 - t0, msPintar: t2 - t1, mem: motor.memoria() };
    }
    // Lo que piden las herramientas de medir y dibujar.
    case "calentar": return { iman: motor.iman(m.pagina, -1e6, -1e6, 1) };
    case "iman": return { iman: motor.iman(m.pagina, m.x, m.y, m.r, m.tipos) };
    case "escalas": return { escalas: motor.escalas(m.pagina) };
    case "buscar": return { hallados: motor.buscar(m.pagina, m.texto) };
    case "anotar": {
      const cola = motor.anotar(m.lote);
      return { cola, error: motor.ultimoAviso };
    }
  }
}

self.onmessage = async ({ data }) => {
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
  if (motor) r.mem = motor.memoria();
  self.postMessage({ id: data.id, ...r }, r.bitmap ? [r.bitmap] : []);
};
