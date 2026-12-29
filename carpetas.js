// Carpetas con planos: se recorren enteras, con sus subcarpetas, y salen sus PDF.
// Todas las funciones devuelven { L: [[archivo, mango], …], faltan: [carpetas que no se han podido leer] }.

export const esPdf = (f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";
// Ni lo oculto, ni las copias que dejan macOS («._plano.pdf») y otros programas («~$plano.pdf»).
const vale = (n) => !/^(\.|~\$)/.test(n) && n !== "__MACOSX";
const HONDO = 40, A_LA_VEZ = 8;

const rutas = new WeakMap();
/** Dónde estaba un archivo: «Proyecto/Estructuras/Detalles», o "" si se abrió suelto. */
export const carpetaDe = (f) => rutas.get(f) ?? "";

const COMPARA = new Intl.Collator("es", { numeric: true }).compare;
/** Por carpetas (lo de cada una, antes que lo de sus subcarpetas) y, dentro, por nombre. */
export function ordenar(L) {
  const K = new Map(L.map(([f]) => [f, carpetaDe(f) ? carpetaDe(f).split("/") : []]));
  return [...L].sort(([a], [b]) => {
    const A = K.get(a), B = K.get(b);
    for (let i = 0; i < Math.min(A.length, B.length); i++) { const c = COMPARA(A[i], B[i]); if (c) return c; }
    return A.length - B.length || COMPARA(a.name, b.name);
  });
}

/** Recorre varias carpetas a la vez: en una unidad de red, de una en una se hace largo.
 *  `abrir(carpeta)` da lo que tiene dentro: [{ nombre, carpeta }] o [{ nombre, archivo: () => [archivo, mango] }]. */
async function recorrer(raices, abrir, mas, sigue) {
  const L = [], faltan = [], cola = raices.map((c) => ({ c: c.carpeta, ruta: c.nombre, hondo: 0 }));
  let enMarcha = 0;
  await new Promise((fin) => {
    const otra = () => {
      if ((!cola.length && !enMarcha) || !sigue()) return fin();
      while (cola.length && enMarcha < A_LA_VEZ) { enMarcha++; una(cola.shift()).catch(() => {}).finally(() => { enMarcha--; otra(); }); }
    };
    const una = async ({ c, ruta, hondo }) => {
      let dentro;
      try { dentro = await abrir(c); } catch { faltan.push(ruta.split("/").pop()); return; }
      const F = [];
      for (const x of dentro) {
        if (!vale(x.nombre)) continue;
        if (x.carpeta) { if (hondo < HONDO) cola.push({ c: x.carpeta, ruta: `${ruta}/${x.nombre}`, hondo: hondo + 1 }); } else if (/\.pdf$/i.test(x.nombre)) F.push(x);
      }
      otra();
      await Promise.all(F.map(async (x) => {
        try {
          const [f, m] = await x.archivo();
          rutas.set(f, ruta);
          L.push([f, m]);
          mas(1);
        } catch { faltan.push(x.nombre); }
      }));
    };
    otra();
  });
  return { L: ordenar(L), faltan };
}

/** Carpetas de verdad (FileSystemDirectoryHandle): se podrá guardar en el mismo archivo. */
const conMangos = async (d) => { const R = []; for await (const h of d.values()) R.push(h.kind === "directory" ? { nombre: h.name, carpeta: h } : { nombre: h.name, archivo: async () => [await h.getFile(), h] }); return R; };
/** Lo mismo en Safari y Firefox, con lo que se suelta (FileSystemDirectoryEntry): los da por tandas. */
const conEntradas = async (d) => {
  const lector = d.createReader(), R = [];
  for (;;) {
    const t = await new Promise((ok, no) => lector.readEntries(ok, no));
    if (!t.length) return R;
    for (const e of t) R.push(e.isDirectory ? { nombre: e.name, carpeta: e } : { nombre: e.name, archivo: () => new Promise((ok, no) => e.file((f) => ok([f, null]), no)) });
  }
};

/** `D`: carpetas, cada una como { nombre, mango, entrada } (basta con una de las dos). */
export function deCarpetas(D, mas = () => {}, sigue = () => true) {
  const abrir = async (c) => {
    // Edge no deja entrar así en algunas (Descargas, Escritorio): entonces, de la otra manera.
    if (c.values) return conMangos(c);
    if (c.createReader) return conEntradas(c);
    try { return await conMangos(c.mango); } catch (e) { if (!c.entrada) throw e; return conEntradas(c.entrada); }
  };
  return recorrer(D.map((d) => ({ nombre: d.nombre, carpeta: { mango: d.mango, entrada: d.entrada } })), abrir, mas, sigue);
}

/** Lo que da <input webkitdirectory>: todos los archivos, cada uno con su ruta. */
export function deLista(archivos) {
  const L = [];
  for (const f of archivos) {
    const T = (f.webkitRelativePath || f.name).split("/");
    if (!/\.pdf$/i.test(f.name) || !T.every(vale)) continue;
    rutas.set(f, T.slice(0, -1).join("/"));
    L.push([f, null]);
  }
  return { L: ordenar(L), faltan: [] };
}
