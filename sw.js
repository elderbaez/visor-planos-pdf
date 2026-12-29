// Service worker: el visor funciona sin conexión y se puede instalar como
// aplicación. La página se pide primero a la red (así llegan las versiones
// nuevas) y, si no hay conexión o tarda, sale de la copia. Lo que lleva ?v=
// (no cambia nunca), las fuentes y los iconos salen de la copia.
const V = "?v=43";
const CACHE = "visor-planos";
const BASE = [
  "./", "manifest.webmanifest", "iconos/icono-32.png", "iconos/icono-192.png",
  ...["estilos.css", "arranque.js", "app.js", "herramientas.js", "geometria.js", "informe.js", "buscar.js", "extras.js", "conjunto.js", "carpetas.js", "seguido.js", "rapido.js", "ocr.js", "lector.js", "limpiar.js", "girados.js", "signos.js", "idioma.js", "referencias.js", "worker.js", "motor.js", "motor.wasm"].map((f) => f + V),
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Uno a uno: si falla alguno, los demás quedan guardados igual.
    await Promise.allSettled(BASE.map((f) => c.add(f)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // Fuera lo de versiones anteriores.
    const c = await caches.open(CACHE);
    for (const r of await c.keys()) {
      const u = new URL(r.url);
      if (u.searchParams.has("v") && u.search !== V) await c.delete(r);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || /\.pdf$/i.test(u.pathname) || u.pathname.includes("/pruebas/")) return;
  if (r.mode === "navigate") e.respondWith(pagina(r));
  else if (u.searchParams.has("v") || /\/(fuentes|iconos|ocr)\//.test(u.pathname)) e.respondWith(copiaPrimero(r));
  else e.respondWith(redPrimero(r, r));
});

/** La página, guardada siempre como "./" (se abra con lo que se abra detrás). */
const pagina = (r) => redPrimero(r, new URL("./", location).href);

async function redPrimero(r, clave) {
  const c = await caches.open(CACHE);
  const red = fetch(r).then((n) => {
    if (n.ok && n.type === "basic") c.put(clave, n.clone());
    return n;
  });
  // Con una red lenta (o sin red) no se espera más de 4 s si hay copia.
  const copia = await c.match(clave);
  if (!copia) return red;
  return Promise.race([red, new Promise((f) => setTimeout(() => f(copia), 4000))]).catch(() => copia);
}

async function copiaPrimero(r) {
  const c = await caches.open(CACHE), h = await c.match(r);
  if (h) return h;
  const n = await fetch(r);
  if (n.ok && n.type === "basic") c.put(r, n.clone());
  return n;
}
