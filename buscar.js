// Buscar texto en todo el PDF (Ctrl+F): las coincidencias se resaltan en la
// hoja y se recorren con Intro / Mayús+Intro o las flechas de la barra.

const $ = (id) => document.getElementById(id);

export function crearBuscador(v) {
  const barra = $("buscador"), campo = $("textoBuscar"), cuenta = $("cuentaBuscar"), contexto = $("contextoBuscar");
  let hallados = [], actual = null, buscado = "", sesion = 0, buscando = false, docDe = null, reloj = 0;

  function abrir() {
    barra.hidden = false;
    $("pista").classList.remove("visible"); // en el teléfono flotaría encima
    campo.focus();
    campo.select();
  }

  function cerrar() {
    barra.hidden = true;
    sesion++;
    buscando = false;
    hallados = [];
    actual = null;
    buscado = "";
    v.redibujar();
    v.lienzo.focus();
  }

  /** Busca en todas las hojas, empezando por la que se ve, y va enseñando lo hallado. */
  async function buscar() {
    const t = campo.value.trim(), s = ++sesion;
    clearTimeout(reloj);
    hallados = [];
    actual = null;
    buscado = t;
    docDe = v.doc;
    if (!t || !v.doc) { buscando = false; mostrar(); return v.redibujar(); }
    buscando = true;
    mostrar();
    const n = v.doc.n, p0 = v.pagina();
    for (let i = 0; i < n; i++) {
      const p = (p0 + i) % n, r = await v.geo({ tipo: "buscar", pagina: p, texto: t });
      if (s !== sesion) return;
      if (r.error) { buscando = false; mostrar(); return v.avisar(r.error, 5000); }
      poner(p, r.hallados ?? []);
    }
    buscando = false;
    mostrar();
    if (!hallados.length) v.ocr.ofrecer();
  }

  function poner(p, L) {
    const nuevos = L.map((h) => ({ pag: p, ...h }));
    // En el orden del documento, aunque se empiece por la hoja que se ve.
    const k = hallados.findIndex((h) => h.pag > p);
    hallados.splice(k < 0 ? hallados.length : k, 0, ...nuevos);
    if (!actual && nuevos.length) ir(nuevos[0]);
    mostrar();
    v.redibujar();
  }

  function mostrar() {
    const i = actual ? hallados.indexOf(actual) : -1, N = hallados.length;
    cuenta.textContent = !buscado ? "" : N ? `${i + 1} de ${N}${buscando ? "…" : ""}` : buscando ? "Buscando…" : "Sin resultados";
    cuenta.classList.toggle("nada", !!buscado && !N && !buscando);
    if (actual) {
      contexto.replaceChildren((actual.antes ? "…" + actual.antes : ""), Object.assign(document.createElement("mark"), { textContent: actual.hallado }), actual.despues ? actual.despues + "…" : "");
      contexto.title = `Hoja ${actual.pag + 1}`;
    } else contexto.replaceChildren();
    $("anteriorBuscar").disabled = $("siguienteBuscar").disabled = N < 2;
  }

  /** Lleva la coincidencia al centro y, si su letra se ve muy pequeña, acerca. */
  function ir(h) {
    actual = h;
    const c = h.cajas.flat(), x = c.reduce((s, q) => s + q[0], 0) / c.length, y = c.reduce((s, q) => s + q[1], 0) / c.length;
    const [, b, d] = h.cajas[0], alto = Math.hypot(d[0] - b[0], d[1] - b[1]) || 1;
    v.mirar(h.pag, [x, y], alto * v.cam.z < 11 || alto * v.cam.z > v.H / 3 ? 24 / alto : null);
    mostrar();
  }

  function paso(k) {
    if (!hallados.length) return;
    const i = actual ? hallados.indexOf(actual) : -1;
    ir(hallados[(i + k + hallados.length) % hallados.length]);
  }

  /** Resalta lo hallado en las hojas a la vista (lo actual, en naranja). */
  function pintar(ctx) {
    if (!hallados.length) return;
    if (v.doc !== docDe) { hallados = []; actual = null; mostrar(); return; }
    const [p0, p1] = v.visibles();
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    for (const h of hallados) {
      if (h.pag < p0 || h.pag > p1) continue;
      const es = h === actual;
      ctx.fillStyle = es ? "rgb(255 140 0 / .7)" : "rgb(255 220 0 / .55)";
      for (const q of h.cajas) {
        ctx.beginPath();
        q.forEach((pt, i) => { const [x, y] = v.aPantalla(h.pag, pt); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath();
        ctx.fill();
        if (es) { ctx.strokeStyle = "#e05a00"; ctx.lineWidth = 2 * v.dpr; ctx.stroke(); }
      }
    }
    ctx.restore();
  }

  campo.addEventListener("input", () => { clearTimeout(reloj); reloj = setTimeout(buscar, 300); });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (campo.value.trim() !== buscado) buscar(); else paso(e.shiftKey ? -1 : 1);
    } else if (e.key === "Escape") { e.preventDefault(); cerrar(); }
  });
  $("siguienteBuscar").onclick = () => paso(1);
  $("anteriorBuscar").onclick = () => paso(-1);
  $("cerrarBuscar").onclick = cerrar;
  $("buscar").onclick = () => (barra.hidden ? abrir() : cerrar());
  mostrar();

  return {
    abrir, cerrar, pintar,
    /** Hay texto nuevo (OCR) en esas hojas: lo que se buscaba, también en ellas. */
    async repetir(hojas) {
      const s = sesion, t = buscado;
      if (barra.hidden || !t || !hojas.length || v.doc !== docDe) return;
      for (const p of hojas) {
        const r = await v.geo({ tipo: "buscar", pagina: p, texto: t });
        if (s !== sesion) return;
        if (r.hallados && !hallados.some((h) => h.pag === p)) poner(p, r.hallados);
      }
    },
    get abierto() { return !barra.hidden; }, get ocupado() { return !barra.hidden && (buscando || hallados.length > 0); }, estado: () => ({ n: hallados.length, i: actual ? hallados.indexOf(actual) : -1, buscando, actual }) };
}
