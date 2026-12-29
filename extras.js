// Lo que tiene cualquier visor de PDF: hojas en miniatura, índice, capas,
// enlaces, seleccionar y copiar texto, girar la vista, imprimir, guardar como
// imagen y comparar dos revisiones de un plano.

const $ = (id) => document.getElementById(id);
const TABLETA = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const MOVIL = TABLETA && Math.min(screen.width, screen.height) < 600;
// Lienzo más grande que se puede pedir sin que Safari lo deje en blanco.
const MAX_PX = MOVIL ? 12e6 : TABLETA ? 16e6 : 36e6;

const crear = (t, clase, texto) => {
  const e = document.createElement(t);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
};

function descargar(blob, nombre) {
  const a = crear("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
const comoBlob = (c, tipo, q) => new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("El navegador no pudo crear la imagen"))), tipo, q));
const base = (n) => n.replace(/\.pdf$/i, "");

export function crearExtras(v) {
  // ---------- Panel lateral: hojas, índice y capas ----------
  const lateral = $("lateral");
  let pestana = "hojas", docDe = null, vistaDe = -1, actual = -1, observador = null;
  const minis = [];
  let cola = Promise.resolve();

  function verLateral(si = lateral.hidden) {
    lateral.hidden = !si;
    $("verLateral").setAttribute("aria-pressed", String(si));
    $("pista").classList.remove("visible"); // en el teléfono flotaría encima
    v.recolocar();
    if (si) rellenar();
  }

  function elegirPestana(p) {
    pestana = p;
    for (const b of lateral.querySelectorAll("[data-pestana]")) b.setAttribute("aria-selected", String(b.dataset.pestana === p));
    rellenar(true);
  }

  async function rellenar(forzar = false) {
    if (lateral.hidden || !v.doc) return;
    const cambio = docDe !== v.doc || vistaDe !== v.vista;
    if (!cambio && !forzar) return;
    docDe = v.doc; vistaDe = v.vista;
    const caja = $("contenidoLateral");
    observador?.disconnect();
    minis.length = 0;
    actual = -1;
    if (pestana === "hojas") return hojas(caja);
    if (pestana === "planos") return v.conjunto.planos(caja);
    caja.replaceChildren(crear("p", "nada", "Cargando…"));
    if (pestana === "indice") {
      const r = await v.geo({ tipo: "indice" });
      if (docDe !== v.doc) return;
      const l = r.indice ?? [];
      if (!l.length) return caja.replaceChildren(crear("p", "nada", "Este PDF no trae índice (marcadores)."));
      caja.replaceChildren(...l.map((it) => {
        const b = crear("button", "entrada", it.titulo);
        b.style.paddingLeft = 8 + it.nivel * 14 + "px";
        b.title = it.titulo;
        b.disabled = !it.destino;
        b.onclick = () => { seguir(it.destino); if (MOVIL) verLateral(false); };
        return b;
      }));
    } else {
      const r = await v.geo({ tipo: "capas" });
      if (docDe !== v.doc) return;
      const l = r.capas ?? [];
      if (!l.length) return caja.replaceChildren(crear("p", "nada", "Este PDF no tiene capas."));
      const todas = (si) => { for (const c of l) c.visible = si; aplicarCapas(l); };
      const fila = crear("div", "dos");
      const a = crear("button", "", "Todas"), b = crear("button", "", "Ninguna");
      a.onclick = () => todas(true); b.onclick = () => todas(false);
      fila.append(a, b);
      caja.replaceChildren(fila, ...l.map((c) => {
        const e = crear("label", "capa"), x = crear("input");
        x.type = "checkbox";
        x.checked = c.visible;
        x.onchange = () => { c.visible = x.checked; aplicarCapas(l); };
        e.append(x, " ", c.nombre || "(sin nombre)");
        return e;
      }));
    }
  }

  const aplicarCapas = v.atar(async (l) => {
    v.avisar("Aplicando las capas…");
    await v.ajustarMotores({ capas: l.map(({ num, gen, visible }) => ({ num, gen, visible })) });
    v.avisar();
    rellenar(true);
  });

  function hojas(caja) {
    const n = v.doc.n, mostrar = new Set();
    caja.replaceChildren();
    observador = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { const i = +e.target.dataset.i; if (!mostrar.has(i)) { mostrar.add(i); pedirMini(i); } }
    }, { root: caja, rootMargin: "300px" });
    for (let i = 0; i < n; i++) {
      const b = crear("button", "mini"), c = crear("canvas"), [w, h] = v.tam(i), k = (150 / Math.max(w, h)) * Math.min(2, devicePixelRatio || 1);
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      b.dataset.i = i;
      b.append(c, crear("span", "", String(i + 1)));
      b.onclick = () => { v.conjunto.paso(); v.irA(i); if (MOVIL) verLateral(false); };
      caja.append(b);
      minis.push(b);
      observador.observe(b);
    }
    marcarActual();
  }

  function pedirMini(i) {
    const d = v.doc, vi = v.vista;
    cola = cola.then(async () => {
      if (d !== v.doc || vi !== v.vista || lateral.hidden) return;
      const c = minis[i]?.querySelector("canvas");
      if (!c) return;
      const [w] = v.tam(i), zoom = c.width / w;
      const r = await v.geo({ tipo: "pintar", pagina: i, zoom, x: 0, y: 0, w: c.width, h: c.height, finas: v.finas, comparar: v.comparando });
      if (r.bitmap) { c.getContext("2d").drawImage(r.bitmap, 0, 0, c.width, c.height); r.bitmap.close(); }
    });
  }

  function marcarActual() {
    if (lateral.hidden || pestana !== "hojas" || !minis.length) return;
    const p = v.pagina();
    if (p === actual) return;
    minis[actual]?.classList.remove("actual");
    actual = p;
    minis[p]?.classList.add("actual");
    minis[p]?.scrollIntoView({ block: "nearest" });
  }

  // ---------- Enlaces ----------
  const enlaces = new Map(); // hoja -> lista (o promesa mientras llega)
  let enlacesDe = null;

  function pedirEnlaces() {
    if (enlacesDe !== v.doc) { enlaces.clear(); enlacesDe = v.doc; }
    const [a, b] = v.visibles();
    for (let p = a; p <= b; p++) {
      if (enlaces.has(p)) continue;
      const d = v.doc;
      enlaces.set(p, []);
      v.geo({ tipo: "enlaces", pagina: p }).then((r) => { if (d === v.doc) enlaces.set(p, r.enlaces ?? []); });
    }
  }

  function enlaceEn(x, y) {
    if (!v.doc || textoActivo()) return null;
    const c = v.aHoja(x, y);
    if (!c) return null;
    const [px, py] = c.pt, k = 2 / v.cam.z; // un poco de holgura con el dedo
    return (enlaces.get(c.pag) ?? []).find((l) => {
      const [x0, y0, x1, y1] = l.rect;
      return px >= Math.min(x0, x1) - k && px <= Math.max(x0, x1) + k && py >= Math.min(y0, y1) - k && py <= Math.max(y0, y1) + k;
    })?.destino ?? null;
  }

  function seguir(d) {
    if (!d) return;
    if (d.web) {
      if (/^(https?:|mailto:)/i.test(d.web) && confirm(`¿Abrir este enlace en otra pestaña?\n\n${d.web}`)) window.open(d.web, "_blank", "noopener");
      return;
    }
    v.conjunto.paso();
    if (d.y == null) return v.irA(d.hoja);
    const [x0, , x1] = v.caja(d.hoja);
    v.mirar(d.hoja, [(x0 + x1) / 2, d.y]);
    v.mover(0, v.H / 2 - 60); // el destino arriba, como en otros visores
  }

  // ---------- Seleccionar y copiar texto ----------
  // Es una herramienta más de la barra (debajo de la flecha).
  let sel = null, arrastre = null, pidiendo = false, otra = null;
  const textoActivo = () => ["seltexto", "subrayado", "tachado"].includes(v.herramienta); // las dos últimas marcan lo seleccionado

  function quitarSeleccion() {
    sel = null;
    $("copiar").hidden = true;
    v.redibujar();
  }

  function abajo(e) {
    if (!textoActivo() || !v.doc) return false;
    const c = v.aHoja(e.offsetX, e.offsetY);
    if (!c) { quitarSeleccion(); return false; }
    arrastre = { pag: c.pag, a: c.pt, b: c.pt };
    sel = null;
    $("copiar").hidden = true;
    return true;
  }

  function mover(e) {
    if (!arrastre) return;
    const c = v.aHoja(e.offsetX, e.offsetY, arrastre.pag);
    if (c) arrastre.b = c.pt;
    preguntar();
  }

  async function preguntar() {
    if (pidiendo) { otra = true; return; }
    pidiendo = true;
    do {
      otra = false;
      const { pag, a, b } = arrastre ?? {};
      if (pag == null) break;
      const r = await v.geo({ tipo: "seleccion", pagina: pag, a, b });
      sel = r.sel ? { pag, ...r.sel } : null;
      v.redibujar();
    } while (otra);
    pidiendo = false;
  }

  async function arriba() {
    if (!arrastre) return;
    while (pidiendo) await new Promise((ok) => setTimeout(ok, 20));
    await preguntar();
    while (pidiendo) await new Promise((ok) => setTimeout(ok, 20));
    arrastre = null;
    if (v.herramienta !== "seltexto") {
      if (sel?.cajas.length) v.marcarTexto(sel); else { v.avisar("Aquí no hay texto que marcar.", 3000); v.ocr.ofrecer(); }
      return quitarSeleccion();
    }
    const t = sel?.texto ?? "";
    if (!t) v.ocr.ofrecer();
    $("copiar").hidden = !t;
    $("copiar").textContent = t.length > 40 ? `Copiar «${t.slice(0, 38).replace(/\n/g, " ")}…»` : `Copiar «${t.replace(/\n/g, " ")}»`;
  }

  function copiar() {
    const t = sel?.texto;
    if (!t || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || getSelection()?.toString()) return false;
    const listo = () => v.avisar(`Copiado: ${t.length} caracteres`, 2000);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(listo, () => copiarViejo(t) && listo());
    else if (copiarViejo(t)) listo();
    return true;
  }
  function copiarViejo(t) {
    const a = crear("textarea");
    a.value = t;
    document.body.append(a);
    a.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* sin portapapeles */ }
    a.remove();
    return ok;
  }

  // ---------- Girar la vista ----------
  let giro = 0;
  const girar = v.atar(async (k) => {
    if (!v.doc) return;
    giro = (giro + k + 360) % 360;
    v.avisar("Girando…");
    await v.ajustarMotores({ giro });
    await v.rehacerHojas();
    v.avisar(giro ? `Vista girada ${giro}°` : "Vista sin girar", 1500);
  });

  // ---------- Imprimir y guardar como imagen ----------
  async function hojaComoLienzo() {
    const p = v.pagina(), [w, h] = v.tam(p), s = Math.min(300 / 72, Math.sqrt(MAX_PX / (w * h)));
    v.avisar("Preparando la hoja…");
    try {
      return { p, c: await v.pintarHojaEntera(p, s, (a, n) => v.avisar(`Preparando la hoja… ${Math.round((a / n) * 100)} %`)) };
    } finally { v.avisar(); }
  }

  const imprimir = v.atar(async () => {
    if (!v.doc) return;
    let r;
    try { r = await hojaComoLienzo(); } catch (e) { return v.avisar("No se pudo preparar la hoja: " + e.message, 6000); }
    // La imagen solo existe mientras se imprime (vacía no pinta nada en la página).
    let img = $("impresion");
    if (!img) { img = crear("img"); img.id = "impresion"; img.alt = `Hoja ${r.p + 1} para imprimir`; document.body.append(img); }
    const b = await comoBlob(r.c, "image/jpeg", 0.92);
    img.className = r.c.width > r.c.height ? "horizontal" : "vertical";
    img.src = URL.createObjectURL(b);
    await img.decode().catch(() => {});
    const fuera = () => { URL.revokeObjectURL(img.src); img.remove(); removeEventListener("afterprint", fuera); };
    addEventListener("afterprint", fuera);
    print();
  });

  const guardarHoja = v.atar(async () => {
    if (!v.doc) return;
    try {
      const r = await hojaComoLienzo();
      descargar(await comoBlob(r.c, "image/png"), `${base(v.nombre)} - hoja ${r.p + 1}.png`);
    } catch (e) { v.avisar("No se pudo guardar la imagen: " + e.message, 6000); }
  });

  async function guardarVista() {
    if (!v.doc) return;
    descargar(await comoBlob(v.lienzo, "image/png"), `${base(v.nombre)} - vista.png`);
  }

  // ---------- Comparar con otro PDF ----------
  const comparar = v.atar(async (archivo) => {
    if (!v.doc || !archivo) return;
    const p = v.peticion;
    v.avisar(`Abriendo ${archivo.name} para comparar…`);
    v.comparando = archivo.name;
    const r = await v.ajustarMotores({ tipo: "comparar", modulo: p.modulo, archivo, maxMB: p.maxMB, maxMpx: p.maxMpx, giro });
    const bien = r.length && r.every((x) => x.estado === 0);
    if (!bien) {
      await v.ajustarMotores({ tipo: "comparar", archivo: null });
      v.comparando = false;
      leyenda();
      return v.avisar(`No se pudo abrir ${archivo.name} (si tiene contraseña, quítasela antes de comparar).`, 7000);
    }
    v.avisar();
    leyenda();
    if (r[0].paginas !== v.doc.n) v.avisar(`Ojo: este PDF tiene ${v.doc.n} hojas y el otro ${r[0].paginas}. Se compara cada hoja con la del mismo número.`, 7000);
  });

  async function dejarDeComparar() {
    v.comparando = false;
    await v.ajustarMotores({ tipo: "comparar", archivo: null });
    leyenda();
  }

  function leyenda() {
    const l = $("leyenda");
    l.hidden = !v.comparando;
    $("comparar").setAttribute("aria-pressed", String(!!v.comparando));
    if (v.comparando) {
      $("leyendaA").textContent = v.nombre;
      $("leyendaB").textContent = v.comparando;
    }
    rellenar(true);
  }

  // ---------- Menú «Más» ----------
  $("masOpciones").onclick = () => v.menu($("masOpciones"), "Más", () => [
    [lateral.hidden ? "Hojas, índice y capas" : "Ocultar hojas, índice y capas", false, () => verLateral(), true, "lateral"],
    [v.conjunto.abierto ? "Quitar la pantalla dividida (Mayús+B)" : "Pantalla dividida (Mayús+B)", false, () => $("dividir").click(), true, "dividir"],
    [v.conjunto.activo ? "Ocultar las referencias entre planos (Mayús+L)" : "Referencias entre planos (Mayús+L)", false, () => $("verRefs").click(), true, "referencias"],
    ["Buscar en todos los planos (Ctrl+Mayús+F)", false, () => v.conjunto.buscarEnTodos(), true, "buscarTodos"],
    ...(v.conCarpetas ? [["Abrir una carpeta de planos… (Ctrl+Mayús+O)", false, () => v.elegirCarpeta(), true, "carpeta"]] : []),
    ["Añadir PDF al conjunto…", false, () => v.conjunto.elegirMas(), true, "mas"],
    ...(v.conCarpetas ? [["Añadir una carpeta al conjunto…", false, () => v.elegirCarpeta(true), true, "carpeta"]] : []),
    ["Reconocer el texto de esta hoja (Mayús+T)", false, () => v.ocr.estaHoja(), true, "leer"],
    ...(v.doc?.n > 1 ? [["Reconocer el texto de todo el documento", false, () => v.ocr.esteDoc(), true, "leer"]] : []),
    ...(v.conjunto.tamano > 1 ? [["Reconocer el texto de todos los planos", false, () => v.ocr.todos(), true, "leer"]] : []),
    ["Girar la vista a la derecha (G)", false, () => girar(90), true, "girarDer"],
    ["Girar la vista a la izquierda (Mayús+G)", false, () => girar(-90), true, "girarIzq"],
    ["Imprimir la hoja (Ctrl+P)", false, imprimir, true, "imprimir"],
    ...(v.encima ? [["Guardar una copia del PDF (Ctrl+Mayús+S)", false, () => v.guardarCopia(), true, "guardar"]] : []),
    ["Llevar el trabajo a otro equipo…", false, () => v.exportarTrabajo(), true, "sacar"],
    ["Importar trabajo de otro equipo…", false, () => v.importarTrabajo(), true, "meter"],
    ["Guardar la hoja como imagen (Mayús+I)", false, guardarHoja, true, "imagen"],
    ["Guardar lo que se ve como imagen", false, guardarVista, true, "vista"],
    v.comparando ? ["Dejar de comparar", false, dejarDeComparar, true, "comparar"] : ["Comparar con otra revisión…", false, () => $("archivoComparar").click(), true, "comparar"],
    ...(v.instalable() ? [["Instalar como aplicación", false, () => v.instalar(), true, "instalar"]] : []),
    ["Atajos de teclado (?)", false, () => v.verAtajos(), true, "atajos"],
  ]);
  $("girar").onclick = () => girar(90);
  $("imprimir").onclick = imprimir;
  $("guardarImagen").onclick = guardarHoja;
  $("comparar").onclick = () => (v.comparando ? dejarDeComparar() : $("archivoComparar").click());
  $("verLateral").onclick = () => verLateral();
  $("cerrarLateral").onclick = () => verLateral(false);
  for (const b of lateral.querySelectorAll("[data-pestana]")) b.onclick = () => elegirPestana(b.dataset.pestana);
  $("copiar").onclick = () => { copiar(); };
  $("dejarComparar").onclick = dejarDeComparar;
  $("archivoComparar").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; comparar(f); };

  /** Cada fotograma: selección, enlaces de las hojas a la vista y hoja actual en el panel. */
  function pintar(ctx) {
    if (!v.doc) return;
    if (docDe !== v.doc && !lateral.hidden) rellenar();
    if (vistaDe !== v.vista && !lateral.hidden && pestana === "hojas") rellenar();
    if (sel && !textoActivo() && !arrastre) quitarSeleccion(); // se ha cambiado de herramienta
    if (v.doc !== enlacesDe) { sel = null; giro = v.peticion?.giro ?? 0; $("copiar").hidden = true; $("leyenda").hidden = true; } // otro PDF
    pedirEnlaces();
    marcarActual();
    if (!sel?.cajas.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgb(60 130 255 / .35)";
    for (const q of sel.cajas) {
      ctx.beginPath();
      q.forEach((pt, i) => { const [x, y] = v.aPantalla(sel.pag, pt); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    verPestana(p) { if (lateral.hidden) verLateral(true); elegirPestana(p); },
    pintar, enlaceEn, seguir, abajo, mover, arriba, copiar, imprimir, girar, comparar,
    get textoActivo() { return textoActivo(); },
    estado: () => ({ sel, giro, lateral: !lateral.hidden, pestana, enlaces: [...enlaces.entries()] }),
  };
}
