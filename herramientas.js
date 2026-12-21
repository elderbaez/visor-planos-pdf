// Medir, dibujar, contar y resaltar sobre el plano.
import { PAPEL, PT_M, aSegmento, centro, cota, dentro, dist, esquinas, numero, recorrido, rgb, simplificar, trazos, valor } from "./geometria.js?v=2";

const LUPA_RADIO = 78, LUPA_AUMENTO = 3; // como la lupa de AECTOUR
const COLORES = ["#0b5cd5", "#d3222a", "#0e8a43", "#e07000", "#7a2fc4", "#111111", "#ffe600", "#7dea8b"];

// n = nombre, k = tecla, max = puntos con los que acaba, min = mínimo si es abierta
const T = {
  mano: { n: "Mover y seleccionar", k: "v", pista: "Arrastra para moverte. Toca una anotación para editarla." },
  distancia: { n: "Distancia", k: "d", clase: "medir", max: 2, pista: "Marca los dos extremos." },
  cadena: { n: "Recorrido de varios tramos", k: "c", clase: "medir", min: 2, pista: "Marca cada vértice y termina con Intro." },
  area: { n: "Área y perímetro", k: "a", clase: "medir", min: 3, pista: "Marca el contorno y cierra en el primer punto." },
  conteo: { n: "Contar elementos", k: "n", clase: "contar", max: 1, pista: "Ponle nombre y toca cada elemento." },
  linea: { n: "Línea", k: "l", clase: "dibujar", max: 2, pista: "Marca los extremos o escribe la medida." },
  polilinea: { n: "Polilínea", k: "p", clase: "dibujar", min: 2, pista: "Marca cada vértice y termina con Intro." },
  rect: { n: "Rectángulo", k: "r", clase: "dibujar", max: 2, pista: "Marca dos esquinas o escribe ancho x alto." },
  circulo: { n: "Círculo", k: "o", clase: "dibujar", max: 2, pista: "Marca centro y borde, o escribe el radio." },
  flecha: { n: "Flecha", k: "f", clase: "dibujar", max: 2, pista: "Marca el origen y la punta." },
  lapiz: { n: "Lápiz", k: "b", clase: "dibujar", libre: true, pista: "Dibuja a mano alzada." },
  texto: { n: "Texto", k: "t", clase: "dibujar", max: 1, pista: "Toca donde quieras escribir." },
  marcador: { n: "Marcador fluorescente", k: "h", clase: "resaltar", libre: true, pista: "Pasa el marcador por encima." },
  resalte: { n: "Resaltar una zona", k: "z", clase: "resaltar", max: 2, pista: "Marca dos esquinas de la zona." },
  calibrar: { n: "Calibrar", clase: "medir", max: 2, pista: "Marca los extremos de una medida que conozcas." },
};
const ORDEN = ["mano", "", "distancia", "cadena", "area", "conteo", "", "linea", "polilinea", "rect", "circulo", "flecha", "lapiz", "texto", "", "marcador", "resalte"];
const ICONOS = {
  mano: '<path d="M5 3l14 8-6 2-3 6z"/>',
  distancia: '<path d="M4 7v10M20 7v10M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>',
  cadena: '<path d="M4 18L9 8l6 6 5-9"/><circle cx="4" cy="18" r="1.6"/><circle cx="9" cy="8" r="1.6"/><circle cx="15" cy="14" r="1.6"/><circle cx="20" cy="5" r="1.6"/>',
  area: '<path d="M4 19V8l8-4 8 6v9z"/><path d="M8 15l6-6M12 16l5-5" opacity=".7"/>',
  conteo: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9.5L12.5 8v8"/>',
  linea: '<path d="M5 19L19 5"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>',
  polilinea: '<path d="M4 17l6-9 4 6 6-8"/>',
  rect: '<path d="M4 6h16v12H4z"/>',
  circulo: '<circle cx="12" cy="12" r="8"/><path d="M12 12h8"/>',
  flecha: '<path d="M5 19L18.5 5.5M10 5.5h8.5V14"/>',
  lapiz: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  texto: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  marcador: '<path d="M9 13l-3 3v2h4l2-2M9 13l6-9 5 3-6 10zM4 21h16"/>',
  resalte: '<path d="M4 7h16v10H4z" fill="currentColor" fill-opacity=".3"/>',
  deshacer: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>',
  rehacer: '<path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3"/>',
};
const icono = (n) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[n]}</svg>`;

const SUBTIPO = { distancia: "Line", linea: "Line", flecha: "Line", cadena: "PolyLine", polilinea: "PolyLine", area: "Polygon", rect: "Square", circulo: "Circle", conteo: "Circle", lapiz: "Ink", marcador: "Ink", resalte: "Highlight", texto: "FreeText" };
const NOMBRE = { distancia: "Distancia", cadena: "Recorrido", area: "Área", conteo: "Conteo" };
const CON_COTAS = ["cadena", "area", "linea", "polilinea", "rect", "circulo"];
const A_MANO = ["lapiz", "marcador"];

const $ = (id) => document.getElementById(id);
const aNumero = (s) => parseFloat(String(s).trim().replace(",", "."));
const limpio = (s) => String(s ?? "").replace(/[\t\r\n]+/g, " ");
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem("visor-" + k)) ?? d; } catch { return d; } };
const anotar = (k, x) => { try { localStorage.setItem("visor-" + k, JSON.stringify(x)); return true; } catch { return false; } };
const crear = (t, clase, texto) => {
  const e = document.createElement(t);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
};
const boton = (t, f) => { const b = crear("button", "", t); b.type = "button"; b.onclick = f; return b; };

export function crearHerramientas(v) {
  const { lienzo } = v;
  let herr = "mano", lista = [], pasado = [], futuro = [], escalas = {}, clave = "", id = 1;
  let sel = null, curso = null, cursor = null, gesto = null, turno = Promise.resolve();
  let iman = leer("iman", true), lupa = leer("lupa", true), orto = false, mayus = false, alt = false, boli = false;
  let detectando = new Map(), detalle = null, pidiendoDetalle = false;
  const color = { medir: "#0b5cd5", contar: "#d3222a", dibujar: "#d3222a", resaltar: "#ffe600" };
  let grosor = 1, tam = 9, anchoMarca = 12, cotas = true, grupo = "", grupoConteo = "Elemento";

  // ---------- Documento, historial y autoguardado ----------

  function abrir(archivo) {
    clave = `doc:${archivo.name}:${archivo.size}`;
    const g = leer(clave, null);
    lista = g?.lista ?? [];
    escalas = g?.escalas ?? {};
    pasado = []; futuro = [];
    sel = curso = cursor = gesto = null;
    detalle?.bmp.close();
    detalle = null;
    detectando = new Map();
    id = lista.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    elegir("mano");
    if (lista.length) v.avisar(`Recuperadas ${lista.length} anotaciones de la última vez.`, 4000);
  }

  let relojGuardar = 0, avisoCuota = false;
  function cambiado() {
    clearTimeout(relojGuardar);
    const k = clave, d = { lista, escalas };
    relojGuardar = setTimeout(() => {
      if (anotar(k, d) || avisoCuota) return;
      avisoCuota = true;
      v.avisar("El autoguardado no tiene sitio: guarda el PDF para no perder nada.", 8000);
    }, 300);
    refrescar();
  }

  // Las anotaciones no se modifican: se sustituyen. Así deshacer es volver a la lista anterior.
  function poner(nueva) {
    pasado.push(lista);
    if (pasado.length > 200) pasado.shift();
    futuro = [];
    lista = nueva;
    if (sel && !lista.some((a) => a.id === sel)) sel = null;
    cambiado();
  }
  function deshacer() {
    if (curso?.pts.length) {
      curso.pts.pop();
      if (!curso.pts.length) curso = null;
      return refrescar();
    }
    if (!pasado.length) return;
    futuro.push(lista);
    lista = pasado.pop();
    sel = null;
    cambiado();
  }
  function rehacer() {
    if (!futuro.length) return;
    pasado.push(lista);
    lista = futuro.pop();
    sel = null;
    cambiado();
  }
  const sustituir = (n) => poner(lista.map((a) => (a.id === n.id ? n : a)));
  const elegida = () => lista.find((a) => a.id === sel);
  const borrar = () => { if (sel) poner(lista.filter((a) => a.id !== sel)); };

  // ---------- Escala ----------

  const escalaDe = (p) => escalas[p] ?? escalas.todas ?? PAPEL;

  async function detectar(p) {
    if (detectando.has(p)) return;
    detectando.set(p, []);
    const doc = v.doc, r = await v.geo({ tipo: "escalas", pagina: p });
    if (v.doc !== doc) return;
    const L = (r.escalas ?? []).filter((e) => e.porPt > 0 && e.unidad !== "ud");
    detectando.set(p, L);
    if (L.length && !escalas[p] && !escalas.todas) {
      escalas = { ...escalas, [p]: { ...L[0], origen: "detectada" } };
      if (curso?.pag === p && curso.escala?.origen === "papel") curso.escala = escalas[p];
      const varias = [...new Set(L.map((e) => e.nombre))];
      v.avisar(varias.length > 1
        ? `Esta hoja tiene varias escalas (${varias.slice(0, 4).join(", ")}). Elige en «Escala» la del dibujo que midas.`
        : `Escala ${L[0].nombre} leída del plano. Compruébala con una medida conocida.`, 7000);
      cambiado();
    }
    refrescar();
  }

  function ponerEscala(p, e, todas, recalcular) {
    escalas = todas ? { todas: e } : { ...escalas, [p]: e };
    const toca = (a) => a.escala && (todas || a.pag === p);
    if (recalcular && lista.some(toca)) poner(lista.map((a) => (toca(a) ? { ...a, escala: e } : a)));
    else cambiado();
  }

  /** `calibrado` = línea recién marcada cuya longitud real hay que preguntar. */
  function abrirEscala(calibrado = null) {
    const p = calibrado?.pag ?? v.pagina(), d = $("dlgEscala");
    const aplicar = (e) => { ponerEscala(p, e, $("todasHojas").checked, $("recalcular").checked); d.close(); };
    const uno = (n) => ({ porPt: n * PT_M, unidad: "m", nombre: `1:${String(n).replace(".", ",")}`, origen: "manual" });
    $("calibrado").hidden = !calibrado;
    $("fijas").hidden = !!calibrado;
    $("escalaPropia").value = $("medidaReal").value = "";
    const vistas = new Set();
    const L = (detectando.get(p) ?? []).filter((e) => !vistas.has(e.nombre) && vistas.add(e.nombre)).slice(0, 8);
    $("detectadas").hidden = !L.length || !!calibrado;
    $("detectadas").replaceChildren(...L.map((e) => boton(`${e.nombre} (del plano)`, () => aplicar({ ...e, origen: "manual" }))));
    $("escalasFijas").replaceChildren(...[20, 25, 50, 75, 100, 125, 200, 250, 500, 1000].map((n) => boton(`1:${n}`, () => aplicar(uno(n)))));
    $("formEscala").onsubmit = (ev) => {
      ev.preventDefault();
      if (calibrado) {
        const x = aNumero($("medidaReal").value) * { m: 1, cm: 0.01, mm: 0.001 }[$("unidadReal").value];
        if (!(x > 0)) return $("medidaReal").focus();
        const porPt = x / dist(...calibrado.pts), n = porPt / PT_M;
        aplicar({ porPt, unidad: "m", nombre: `≈1:${n >= 20 ? Math.round(n) : n.toFixed(1).replace(".", ",")}`, origen: "manual" });
      } else {
        const n = aNumero($("escalaPropia").value.replace(/^\s*1\s*[:/]/, ""));
        if (!(n > 0)) return $("escalaPropia").focus();
        aplicar(uno(n));
      }
    };
    d.showModal();
    if (calibrado) $("medidaReal").focus();
  }

  // ---------- Herramienta activa ----------

  function elegir(h) {
    if (curso) terminar(true);
    herr = h;
    curso = gesto = cursor = null;
    if (h !== "mano") sel = null;
    if (T[h].clase && v.doc) {
      const p = v.pagina();
      v.geo({ tipo: "calentar", pagina: p });
      if (T[h].clase === "medir" || T[h].clase === "dibujar") detectar(p);
    }
    refrescar();
  }

  function nueva(p, pts) {
    const k = T[herr].clase, a = { id: 0, tipo: herr, pag: p, pts, color: color[k], grosor, tam };
    if (herr === "marcador") a.grosor = anchoMarca;
    if (k === "medir" || k === "dibujar") a.escala = escalaDe(p);
    if (k === "medir") a.grupo = grupo;
    if (herr === "conteo") a.grupo = grupoConteo;
    if (CON_COTAS.includes(herr)) a.cotas = cotas;
    return a;
  }

  function terminar(callando) {
    const a = curso;
    curso = null;
    if (a && !a.libre && a.pts.length > 1 && a.pts.length >= (T[a.tipo].min ?? T[a.tipo].max)) acabar(a);
    if (!callando) refrescar();
  }

  function acabar(a) {
    curso = null;
    if (a.pts.length > 1 && recorrido(a.pts) * v.cam.z < 3) return refrescar(); // toque sin querer
    if (a.tipo === "calibrar") { elegir("mano"); return abrirEscala(a); }
    if (a.tipo === "texto") return escribir(a);
    a.id = id++;
    poner([...lista, a]);
  }

  function escribir(a, existe = false) {
    const d = $("dlgTexto");
    $("textoNota").value = a.texto ?? "";
    d.returnValue = "no";
    d.showModal();
    d.addEventListener("close", () => {
      const t = $("textoNota").value.trimEnd();
      if (d.returnValue !== "si" || !t.trim()) return;
      if (existe) sustituir({ ...a, texto: t });
      else poner([...lista, { ...a, id: id++, texto: t }]);
    }, { once: true });
  }

  function marcar({ pag, pt }) {
    if (curso && curso.pag !== pag) return;
    curso ??= nueva(pag, []);
    const a = curso, u = a.pts[a.pts.length - 1];
    if (u && dist(u, pt) * v.cam.z < 2) return;
    if (a.tipo === "area" && a.pts.length >= 3 && dist(a.pts[0], pt) * v.cam.z < 12) return terminar();
    a.pts.push(pt);
    if (a.pts.length >= (T[a.tipo].max ?? Infinity)) acabar(a);
    refrescar();
  }

  // ---------- Puntero: imán, orto y lupa ----------

  const conIman = () => iman && !alt && !T[herr].libre && !["resaltar", "contar"].includes(T[herr].clase) && herr !== "texto";

  /** Punto de la hoja bajo (x, y), pegado al dibujo si procede. `espera`: ms que
   *  se le dan al imán; en un plano enorme, la primera vez necesita más de uno. */
  async function apuntar(x, y, tactil, espera = 400) {
    const crudo = v.aHoja(x, y);
    const pag = curso?.pag ?? gesto?.pag ?? crudo?.pag;
    if (pag == null) return null;
    const { pt } = crudo?.pag === pag ? crudo : v.aHoja(x, y, pag);
    const base = curso?.pts[curso.pts.length - 1];
    if (orto !== mayus && base) return { pag, pt: enOrto(pag, base, pt), tipo: "orto", x, y };
    if (!conIman()) return { pag, pt, tipo: null, x, y };
    const r = (tactil ? 22 : 12) / v.cam.z;
    // Primero, los vértices de las propias anotaciones.
    let m = null, dm = r * 0.8;
    for (const a of lista) {
      if (a.pag !== pag || a.id === gesto?.id || A_MANO.includes(a.tipo)) continue;
      for (const q of a.tipo === "rect" ? esquinas(a.pts) : a.pts) {
        const d = dist(q, pt);
        if (d < dm) { dm = d; m = q; }
      }
    }
    if (curso?.tipo === "area" && curso.pts.length > 2 && dist(curso.pts[0], pt) < r) m = curso.pts[0];
    if (m) return { pag, pt: m, tipo: 0, x, y };
    const s = await Promise.race([v.geo({ tipo: "iman", pagina: pag, x: pt[0], y: pt[1], r }), new Promise((f) => setTimeout(f, espera))]);
    if (s?.iman) return { pag, pt: [s.iman[0], s.iman[1]], tipo: s.iman[2], x, y };
    return { pag, pt, tipo: null, x, y };
  }

  /** Lleva `b` a la dirección múltiplo de 45° más cercana desde `a`. */
  function enOrto(pag, a, b) {
    const g = v.giro(pag), f0 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const f = Math.round((f0 - g) / (Math.PI / 4)) * (Math.PI / 4) + g, k = dist(a, b) * Math.cos(f0 - f);
    return [a[0] + k * Math.cos(f), a[1] + k * Math.sin(f)];
  }

  // Solo interesa la última posición: las intermedias se saltan.
  let siguiente = null, siguiendo = false;
  async function seguir(x, y, tactil) {
    siguiente = [x, y, tactil];
    v.redibujar();
    if (siguiendo) return;
    siguiendo = true;
    try {
      while (siguiente) {
        const s = siguiente;
        siguiente = null;
        const c = await apuntar(...s);
        if (!c || (herr === "mano" && !gesto) || (s[2] && !gesto)) continue;
        cursor = { ...c, tactil: s[2] };
        if (gesto?.id) arrastrar(c);
        v.redibujar();
      }
    } finally {
      siguiendo = false;
    }
  }

  // Los clics se atienden en orden aunque el imán tarde en contestar.
  const enCola = (f) => (turno = turno.then(f).catch((e) => console.error(e)));

  /** Devuelve false si el gesto no es para las herramientas (se mueve la hoja). */
  function abajo(e) {
    const { offsetX: x, offsetY: y, pointerType } = e, tactil = pointerType !== "mouse";
    if (pointerType === "pen") boli = true;
    if (herr === "mano") {
      const t = tocada(x, y, tactil);
      if (!t) {
        if (sel) { sel = null; refrescar(); }
        return false;
      }
      const ya = sel === t.a.id;
      sel = t.a.id;
      // Con el dedo, el primer toque solo selecciona y deja mover la hoja.
      if (!ya && tactil) { refrescar(); return false; }
      gesto = { id: t.a.id, pag: t.a.pag, vertice: t.vertice, antes: t.a, desde: v.aHoja(x, y, t.a.pag).pt, movido: false };
      refrescar();
      return true;
    }
    if (boli && pointerType === "touch") return false; // con el lápiz en uso, los dedos mueven la hoja
    const c = v.aHoja(x, y);
    if (!c) return false;
    if (T[herr].libre) {
      curso = { ...nueva(c.pag, [c.pt]), libre: true };
      return true;
    }
    gesto = { x, y, tactil };
    // Con el dedo se afina mirando la lupa y se marca al levantarlo.
    if (tactil) seguir(x, y, true);
    else enCola(async () => { const q = await apuntar(x, y, false, 5000); if (q) marcar(q); });
    return true;
  }

  function mover(e) {
    const { offsetX: x, offsetY: y } = e, tactil = e.pointerType !== "mouse";
    if (curso?.libre) {
      const r = lienzo.getBoundingClientRect(), L = e.getCoalescedEvents?.() ?? [];
      for (const q of L.length ? L : [e]) {
        const { pt } = v.aHoja(q.clientX - r.left, q.clientY - r.top, curso.pag);
        if (dist(curso.pts[curso.pts.length - 1], pt) * v.cam.z > 1.5) curso.pts.push(pt);
      }
      return v.redibujar();
    }
    if (gesto?.id && !gesto.movido && dist(v.aHoja(x, y, gesto.pag).pt, gesto.desde) * v.cam.z < 4) return;
    if (gesto || (herr !== "mano" && !tactil)) seguir(x, y, tactil);
  }

  function arrastrar(c) {
    const g = gesto, a = lista.find((o) => o.id === g.id);
    if (!a) return;
    if (!g.movido) { g.movido = true; pasado.push(lista); futuro = []; }
    let pts;
    if (g.vertice != null) pts = g.antes.pts.map((q, i) => (i === g.vertice ? c.pt : q));
    else {
      const q = v.aHoja(c.x, c.y, g.pag).pt, dx = q[0] - g.desde[0], dy = q[1] - g.desde[1];
      pts = g.antes.pts.map((o) => [o[0] + dx, o[1] + dy]);
    }
    lista = lista.map((o) => (o === a ? { ...a, pts } : o));
  }

  function arriba(e) {
    const { offsetX: x, offsetY: y } = e, g = gesto;
    if (curso?.libre) {
      const { libre, ...a } = curso;
      curso = null;
      a.pts = simplificar(a.pts, 0.6 / v.cam.z).map((q) => q.map((n) => Math.round(n * 100) / 100));
      a.id = id++;
      return poner([...lista, a]);
    }
    gesto = null;
    if (!g) return;
    if (g.id) {
      siguiente = cursor = null;
      if (g.movido) cambiado();
      return v.redibujar();
    }
    if (g.tactil) {
      siguiente = null;
      enCola(async () => { const c = await apuntar(x, y, true, 5000); cursor = null; if (c) marcar(c); v.redibujar(); });
    } else if (Math.hypot(x - g.x, y - g.y) > 8 && T[herr].max === 2) {
      // Pulsar, arrastrar y soltar también vale como dos puntos.
      enCola(async () => { if (!curso) return; const c = await apuntar(x, y, false, 5000); if (c && curso) marcar(c); });
    }
  }

  function cancelarGesto() {
    if (curso?.libre) curso = null;
    if (gesto?.movido) { lista = pasado.pop(); cambiado(); }
    gesto = siguiente = cursor = null;
    v.redibujar();
  }
  const salir = () => { if (!gesto) { siguiente = cursor = null; v.redibujar(); } };

  // ---------- Selección ----------

  function tocada(x, y, tactil) {
    const c = v.aHoja(x, y);
    if (!c) return null;
    const r = (tactil ? 20 : 8) / v.cam.z, s = elegida();
    if (s && s.pag === c.pag && s.pts.length > 1 && !A_MANO.includes(s.tipo)) {
      const i = s.pts.findIndex((q) => dist(q, c.pt) < r * 1.2);
      if (i >= 0) return { a: s, vertice: i };
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].pag === c.pag && cerca(lista[i], c.pt, r)) return { a: lista[i], vertice: null };
    return null;
  }

  function cerca(a, q, r) {
    const p = a.pts, tm = efectivos(a).tam;
    if (a.tipo === "conteo") return dist(p[0], q) < tm * 0.75 + r / 2;
    if (a.tipo === "circulo") return Math.abs(dist(p[0], q) - dist(p[0], p[1])) < r || dist(p[0], q) < r;
    if (a.tipo === "resalte") return dentro(esquinas(p), q);
    if (a.tipo === "texto") {
      const g = v.giro(a.pag), dx = q[0] - p[0][0], dy = q[1] - p[0][1], L = a.texto.split("\n");
      const u = dx * Math.cos(g) + dy * Math.sin(g), w = dx * Math.sin(g) - dy * Math.cos(g);
      return u > -r && u < Math.max(...L.map((s) => s.length)) * tm * 0.55 + r && w > -r && w < L.length * tm * 1.25 + r;
    }
    if (a.tipo === "area" && dist(centro(p), q) < tm * 1.5) return true;
    const cierra = a.tipo === "area" || a.tipo === "rect", k = a.tipo === "rect" ? esquinas(p) : p;
    const e = r + (a.tipo === "marcador" ? a.grosor / 2 : 0);
    if (k.length === 1) return dist(k[0], q) < e;
    for (let i = 1; i < k.length + (cierra ? 1 : 0); i++) if (aSegmento(q, k[i - 1], k[i % k.length]) < e) return true;
    return false;
  }

  // ---------- Dibujo ----------

  /** De lejos, líneas y letra se agrandan lo justo para que se sigan viendo. */
  function efectivos(a) {
    const z = v.cam.z;
    return { w: Math.max(a.grosor, (a.tipo === "marcador" ? 4 : 1.5) / z), tam: Math.max(a.tam, (a.tipo === "conteo" ? 13 : 12) / z), min: 34 / z };
  }

  /** Número de orden de cada elemento contado dentro de su grupo. */
  function numeros() {
    const n = new Map(), r = new Map();
    for (const a of lista) {
      if (a.tipo !== "conteo") continue;
      const k = (n.get(a.grupo) ?? 0) + 1;
      n.set(a.grupo, k);
      r.set(a.id, k);
    }
    return r;
  }

  function pintarUna(ctx, a, num) {
    const g = v.giro(a.pag), z = v.cam.z * v.dpr, S = (x, y) => v.aPantalla(a.pag, [x, y]);
    for (const t of trazos(a, { giro: g, num, ...efectivos(a) })) {
      ctx.save();
      if (t.t === "P") {
        ctx.beginPath();
        for (const [o, ...n] of t.d) {
          const q = [];
          for (let i = 0; i < n.length; i += 2) q.push(...S(n[i], n[i + 1]));
          if (o === "h") ctx.closePath();
          else if (o === "m") ctx.moveTo(...q);
          else if (o === "l") ctx.lineTo(...q);
          else ctx.bezierCurveTo(...q);
        }
        if (t.mult) ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = t.alfa;
        ctx.lineCap = ctx.lineJoin = "round";
        if (t.relleno) { ctx.fillStyle = t.relleno; ctx.fill(); }
        if (t.trazo) {
          ctx.strokeStyle = t.trazo;
          ctx.lineWidth = t.w * z;
          if (t.dash) ctx.setLineDash(t.dash.map((d) => d * z));
          ctx.stroke();
        }
      } else {
        const s = t.tam * z;
        ctx.translate(...S(t.x, t.y));
        ctx.rotate(-(t.ang - g));
        ctx.font = `${s}px Helvetica, Arial, "Liberation Sans", sans-serif`;
        const w = ctx.measureText(t.texto).width, x = (-w * t.al) / 2;
        if (t.fondo) { ctx.fillStyle = "#ffffff"; ctx.fillRect(x - s * 0.18, -s * 0.85, w + s * 0.36, s * 1.1); }
        ctx.fillStyle = t.color;
        ctx.fillText(t.texto, x, 0);
      }
      ctx.restore();
    }
  }

  function pintarTodas(ctx) {
    const [a, b] = v.visibles(), n = numeros();
    for (const o of lista) if (o.pag >= a && o.pag <= b) pintarUna(ctx, o, n.get(o.id));
    if (!curso) return;
    const pts = !curso.libre && cursor?.pag === curso.pag ? [...curso.pts, cursor.pt] : curso.pts;
    if (pts.length > 1 || curso.libre) pintarUna(ctx, { ...curso, pts });
  }

  function pintar(ctx) {
    if (!v.doc) return;
    pintarTodas(ctx);
    const s = elegida(), d = v.dpr;
    if (s) {
      ctx.save();
      ctx.lineWidth = 2 * d;
      ctx.strokeStyle = "#0b5cd5";
      ctx.fillStyle = "#ffffff";
      for (const q of A_MANO.includes(s.tipo) ? [s.pts[0], s.pts[s.pts.length - 1]] : s.pts) {
        const [x, y] = v.aPantalla(s.pag, q);
        ctx.beginPath();
        ctx.rect(x - 5 * d, y - 5 * d, 10 * d, 10 * d);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (!cursor || (herr === "mano" && gesto?.vertice == null)) return;
    if (lupa && !T[herr].libre) pintarLupa(ctx);
    else marcaIman(ctx);
  }

  /** Marca según a qué se ha pegado el cursor, como en un programa de CAD. */
  function marcaIman(ctx) {
    if (typeof cursor?.tipo !== "number") return;
    const d = v.dpr, [x, y] = v.aPantalla(cursor.pag, cursor.pt), r = 7 * d;
    ctx.save();
    ctx.strokeStyle = "#0e9f4f";
    ctx.lineWidth = 2.5 * d;
    ctx.beginPath();
    if (cursor.tipo === 0) ctx.rect(x - r, y - r, 2 * r, 2 * r); // extremo
    else if (cursor.tipo === 1) { ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); } // cruce
    else if (cursor.tipo === 2) { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); } // punto medio
    else ctx.arc(x, y, r * 0.8, 0, 7); // sobre una línea
    ctx.stroke();
    ctx.restore();
  }

  /** Lo que hay bajo el puntero, ampliado en un círculo corrido para que no lo tape. */
  function pintarLupa(ctx) {
    const d = v.dpr, r = LUPA_RADIO, { x, y } = cursor, hueco = r + 22;
    let cx = x + hueco + r > v.W ? x - hueco : x + hueco, cy = y - hueco - r < 0 ? y + hueco : y - hueco;
    if (cursor.tactil) {
      // Con el dedo va justo encima; si no cabe, al lado.
      if (y - hueco - r >= 0) cx = cota(x, r + 4, v.W - r - 4);
      else { cx = x - hueco - r < 0 ? x + hueco : x - hueco; cy = r + 4; }
    }
    const circulo = () => { ctx.beginPath(); ctx.arc(cx * d, cy * d, r * d, 0, 7); };
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 12 * d;
    circulo();
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.clip();
    // Se vuelve a pintar todo con la cámara acercada y corrida al centro de la lupa.
    v.conCamara(LUPA_AUMENTO, x, y, cx, cy, () => {
      v.pintarHojas();
      pintarDetalle(ctx);
      pintarTodas(ctx);
      marcaIman(ctx);
    });
    ctx.strokeStyle = "rgba(211,34,42,.9)";
    ctx.lineWidth = d;
    ctx.beginPath();
    for (const [a, b, e, f] of [[-r, 0, -5, 0], [5, 0, r, 0], [0, -r, 0, -5], [0, 5, 0, r]]) {
      ctx.moveTo((cx + a) * d, (cy + b) * d);
      ctx.lineTo((cx + e) * d, (cy + f) * d);
    }
    ctx.stroke();
    ctx.restore();
    circulo();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 3 * d;
    ctx.stroke();
    pedirDetalle();
  }

  function pintarDetalle(ctx) {
    const D = detalle;
    if (!D || D.pag !== cursor.pag || D.finas !== v.finas) return;
    const [ox, oy] = v.origen(D.pag), k = (v.cam.z * v.dpr) / D.zoom;
    if (k < 0.4 || k > 2.5) return;
    ctx.drawImage(D.bmp, ox + D.x * k, oy + D.y * k, D.bmp.width * k, D.bmp.height * k);
  }

  /** Pide al motor el trozo de debajo de la lupa a su resolución real. */
  async function pedirDetalle() {
    if (pidiendoDetalle || !cursor) return;
    const pag = cursor.pag, zoom = v.cam.z * v.dpr * LUPA_AUMENTO, [w, h] = v.tam(pag), R = LUPA_RADIO * v.dpr;
    const [cx, cy] = v.enVista(pag, v.aHoja(cursor.x, cursor.y, pag).pt).map((n) => n * zoom);
    const caja = (M) => [Math.max(0, Math.floor(cx - M)), Math.max(0, Math.floor(cy - M)), Math.min(Math.ceil(w * zoom), Math.ceil(cx + M)), Math.min(Math.ceil(h * zoom), Math.ceil(cy + M))];
    const n = caja(R), D = detalle;
    if (n[2] - n[0] < 2 || n[3] - n[1] < 2) return;
    if (D && D.pag === pag && D.zoom === zoom && D.finas === v.finas && n[0] >= D.x && n[1] >= D.y && n[2] <= D.x + D.bmp.width && n[3] <= D.y + D.bmp.height) return;
    const [x, y, x1, y1] = caja(R * 1.7), doc = v.doc, finas = v.finas;
    pidiendoDetalle = true;
    const r = await v.geo({ tipo: "pintar", pagina: pag, zoom, x, y, w: x1 - x, h: y1 - y, finas });
    pidiendoDetalle = false;
    if (!r.bitmap || v.doc !== doc) return r.bitmap?.close();
    detalle?.bmp.close();
    detalle = { pag, zoom, finas, x, y, bmp: r.bitmap };
    v.redibujar();
  }

  // ---------- Medida escrita, como en CAD ----------

  /** "3,5" en la dirección del cursor · "3,5<45" con ángulo · "4x3" en cada eje. */
  function escrita() {
    const s = $("medida").value.trim().toLowerCase().replace(/,/g, ".");
    if (!s || !curso?.pts.length) return false;
    const a = curso, u = a.pts[a.pts.length - 1], g = v.giro(a.pag), k = 1 / a.escala.porPt, [co, si] = [Math.cos(g), Math.sin(g)];
    // Lo que se escribe va en las direcciones en que se ve la hoja.
    const punto = (x, y) => [u[0] + (x * co - y * si) * k, u[1] + (x * si + y * co) * k];
    const [dx, dy] = cursor?.pag === a.pag ? [cursor.pt[0] - u[0], cursor.pt[1] - u[1]] : [co, si];
    const vx = dx * co + dy * si, vy = dy * co - dx * si, signo = (n) => (n < 0 ? -1 : 1);
    let m, pt;
    if (a.tipo === "circulo" && (m = s.match(/^([dø]?)\s*([\d.]+)$/))) pt = punto(+m[2] / (m[1] ? 2 : 1), 0);
    else if (a.tipo === "rect" && (m = s.match(/^([\d.]+)(?:\s*[x*;]\s*([\d.]+))?$/))) pt = punto(+m[1] * signo(vx), +(m[2] ?? m[1]) * signo(vy));
    else if ((m = s.match(/^([\d.]+)\s*[<@]\s*(-?[\d.]+)$/))) pt = punto(+m[1] * Math.cos((+m[2] * Math.PI) / 180), +m[1] * Math.sin((+m[2] * Math.PI) / 180));
    else if ((m = s.match(/^(-?[\d.]+)\s*[x*;]\s*(-?[\d.]+)$/))) pt = punto(+m[1], +m[2]);
    else if (/^[\d.]+$/.test(s)) { const l = Math.hypot(vx, vy) || 1; pt = punto((+s * vx) / l, (+s * vy) / l); }
    if (!pt || !pt.every(Number.isFinite) || dist(pt, u) < 1e-6) {
      v.avisar("Medida no válida. Ejemplos: 3,5 · 3,5<45 · 4x3", 4000);
      return true;
    }
    $("medida").value = "";
    marcar({ pag: a.pag, pt });
    return true;
  }

  function tecla(e) {
    if (!v.doc) return false;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === "z") { if (e.shiftKey) rehacer(); else deshacer(); return true; }
    if (c && k === "y") { rehacer(); return true; }
    if (c && k === "s") { guardar(); return true; }
    if (c || e.altKey) return false;
    if (e.key === "Escape") {
      if (curso) { curso = null; $("medida").value = ""; refrescar(); }
      else if (sel) { sel = null; refrescar(); }
      else if (herr !== "mano") elegir("mano");
      return true;
    }
    if (e.key === "Enter" && curso) { if (!escrita()) terminar(); return true; }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (curso) deshacer(); else if (sel) borrar(); else return false;
      return true;
    }
    if (curso?.escala && !curso.libre && /^[\d,.]$/.test(e.key)) {
      $("medida").focus();
      $("medida").value += e.key;
      return true;
    }
    const h = Object.keys(T).find((n) => T[n].k === k);
    if (h) elegir(h);
    return !!h;
  }

  // ---------- Guardar y exportar ----------

  /** Anotaciones en el formato de `motor::lote`. */
  function enLote() {
    const L = [], n = numeros(), N = (x) => +x.toFixed(3);
    for (const a of lista) {
      const e = a.escala ?? PAPEL, pts = a.tipo === "resalte" ? esquinas(a.pts) : a.pts;
      L.push(["A", a.pag, SUBTIPO[a.tipo], rgb(a.color), limpio(a.texto), limpio(a.grupo), NOMBRE[a.tipo] ? a.tipo : "-", e.porPt, e.unidad, e.nombre, n.get(a.id) ?? 0, pts.flat().map(N).join(",")]);
      for (const t of trazos(a, { giro: v.giro(a.pag), num: n.get(a.id) })) {
        if (t.t === "P") L.push(["P", t.trazo ? rgb(t.trazo) : "-", N(t.w), t.dash ? t.dash.map(N).join(",") : "-", t.relleno ? rgb(t.relleno) : "-", t.alfa, t.mult ? 1 : 0, t.d.map(([o, ...q]) => [o, ...q.map(N)].join(" ")).join(" ")]);
        else L.push(["T", N(t.x), N(t.y), t.ang.toFixed(6), N(t.tam), rgb(t.color), t.al, t.fondo ? 1 : 0, limpio(t.texto)]);
      }
    }
    return L.map((f) => f.join("\t")).join("\n");
  }

  function descargar(blob, sufijo) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = v.archivo.name.replace(/(\.pdf)?$/i, "") + sufijo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  async function guardar() {
    if (!v.doc) return;
    if (curso) terminar();
    if (!lista.length) return v.avisar("Todavía no hay anotaciones que guardar.", 4000);
    v.avisar("Guardando…");
    const r = await v.geo({ tipo: "anotar", lote: enLote() });
    if (!r.cola) {
      return v.avisar(/cifrad/i.test(r.error ?? "")
        ? "Este PDF está protegido y no admite anotaciones dentro. Las mediciones sí se pueden exportar a Excel."
        : `No se pudo guardar. ${r.error ?? ""}`, 9000);
    }
    // El original no se toca: las anotaciones van añadidas al final.
    descargar(new Blob([v.archivo, r.cola], { type: "application/pdf" }), "-anotado.pdf");
    v.avisar("PDF descargado con las anotaciones.", 5000);
  }

  const mediciones = () => lista.filter((a) => NOMBRE[a.tipo]).sort((a, b) => a.pag - b.pag);

  function totales() {
    const m = new Map();
    for (const a of mediciones()) {
      const { v: x, u } = valor(a), k = `${a.tipo === "cadena" ? "distancia" : a.tipo}|${a.grupo}|${u}`;
      const t = m.get(k) ?? { grupo: a.grupo || (a.tipo === "area" ? "Áreas" : "Longitudes"), u, x: 0, n: 0, color: a.color };
      t.x += x;
      t.n++;
      m.set(k, t);
    }
    return [...m.values()];
  }
  const cifra = (x, u) => (u === "ud" ? String(x) : numero(x, u));

  function excel() {
    // Un texto que empiece por = + - @ Excel lo tomaría por una fórmula.
    const q = (s) => `"${String(s).replace(/^([=+@-])/, "'$1").replace(/"/g, '""')}"`, d = (x) => x.toFixed(3).replace(".", ",");
    const F = [["Hoja", "Tipo", "Grupo", "Valor", "Unidad", "Perímetro", "Escala"].map(q)];
    for (const a of mediciones()) {
      const x = valor(a), ct = a.tipo === "conteo";
      F.push([a.pag + 1, q(NOMBRE[a.tipo]), q(a.grupo ?? ""), ct ? 1 : d(x.v), q(x.u), x.per ? d(x.per) : "", ct ? "" : q(a.escala.nombre)]);
    }
    F.push([], ["Total por grupo", "Cantidad", "Suma", "Unidad"].map(q));
    for (const t of totales()) F.push([q(t.grupo), t.n, t.u === "ud" ? t.x : d(t.x), q(t.u)]);
    descargar(new Blob(["\ufeff" + F.map((f) => f.join(";")).join("\r\n")], { type: "text/csv" }), "-mediciones.csv");
  }

  // ---------- Interfaz ----------

  const barra = $("herramientas");
  const enBarra = (n, titulo, f) => {
    const b = boton("", f);
    b.innerHTML = icono(n);
    b.title = titulo;
    b.setAttribute("aria-label", titulo);
    barra.append(b);
    return b;
  };
  for (const h of ORDEN) {
    if (!h) barra.append(crear("hr"));
    else enBarra(h, `${T[h].n} (${T[h].k.toUpperCase()})`, () => elegir(herr === h ? "mano" : h)).dataset.h = h;
  }
  barra.append(crear("hr"));
  enBarra("deshacer", "Deshacer (Ctrl+Z)", deshacer).id = "deshacer";
  enBarra("rehacer", "Rehacer (Ctrl+Y)", rehacer).id = "rehacer";

  const tipoActual = () => elegida()?.tipo ?? herr;
  const claseActual = () => T[tipoActual()].clase;
  for (const c of COLORES) {
    const b = boton("", () => {
      const s = elegida();
      if (claseActual()) color[claseActual()] = c;
      if (!s) return refrescar();
      // El color identifica al elemento contado: cambia en todos los suyos.
      const toca = s.tipo === "conteo" ? (a) => a.tipo === "conteo" && a.grupo === s.grupo : (a) => a === s;
      poner(lista.map((a) => (toca(a) ? { ...a, color: c } : a)));
    });
    b.className = "color";
    b.dataset.c = c;
    b.style.background = c;
    b.setAttribute("aria-label", "Color " + c);
    $("colores").append(b);
  }
  const alCambiar = (n, f) => { $(n).onchange = (e) => { f(e.target, elegida()); lienzo.focus(); }; };
  alCambiar("grosor", (e, s) => { const n = +e.value; if (tipoActual() === "marcador") anchoMarca = n; else grosor = n; if (s) sustituir({ ...s, grosor: n }); });
  alCambiar("tamTexto", (e, s) => { tam = +e.value; if (s) sustituir({ ...s, tam }); });
  alCambiar("cotas", (e, s) => { cotas = e.checked; if (s) sustituir({ ...s, cotas }); });
  $("grupo").onchange = (e) => {
    const g = e.target.value.trim(), s = elegida(), ct = tipoActual() === "conteo";
    if (ct) {
      grupoConteo = g || "Elemento";
      // Cada elemento contado conserva su color; uno nuevo estrena otro.
      const deConteo = lista.filter((a) => a.tipo === "conteo"), usados = new Set(deConteo.map((a) => a.color));
      color.contar = deConteo.find((a) => a.grupo === grupoConteo)?.color ?? COLORES.slice(0, 6).find((c) => !usados.has(c)) ?? COLORES[usados.size % 6];
    } else grupo = g;
    if (s) sustituir({ ...s, grupo: ct ? grupoConteo : g, color: ct ? color.contar : s.color });
    refrescar();
  };
  $("grupo").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); lienzo.focus(); } });
  $("medida").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); if (!escrita()) terminar(); lienzo.focus(); }
    else if (e.key === "Escape") { e.target.value = ""; lienzo.focus(); }
  });
  $("terminar").onclick = () => { if (!escrita()) terminar(); };
  $("borrar").onclick = borrar;
  $("editarTexto").onclick = () => escribir(elegida(), true);
  $("escala").onclick = async () => { if (v.doc) { await Promise.race([detectar(v.pagina()), new Promise((f) => setTimeout(f, 1500))]); abrirEscala(); } };
  $("calibrar").onclick = () => { $("dlgEscala").close(); elegir("calibrar"); };
  $("cerrarEscala").onclick = () => $("dlgEscala").close();
  $("opciones").addEventListener("wheel", (e) => { if (!e.ctrlKey) $("opciones").scrollLeft += e.deltaY; }, { passive: true });
  $("iman").onclick = () => { iman = !iman; anotar("iman", iman); refrescar(); };
  $("lupa").onclick = () => { lupa = !lupa; anotar("lupa", lupa); refrescar(); };
  $("orto").onclick = () => { orto = !orto; refrescar(); };
  $("guardar").onclick = guardar;
  $("excel").onclick = excel;
  $("verPanel").onclick = () => { $("panel").hidden = !$("panel").hidden; refrescar(); };
  for (const t of ["keydown", "keyup"]) {
    addEventListener(t, (e) => {
      if (e.shiftKey === mayus && e.altKey === alt) return;
      mayus = e.shiftKey;
      alt = e.altKey;
      if (cursor && curso) seguir(cursor.x, cursor.y, false);
    });
  }

  function refrescar() {
    const s = elegida(), t = tipoActual(), k = claseActual(), calibra = t === "calibrar";
    const poner = (n, x) => $(n).setAttribute("aria-pressed", String(x));
    for (const b of barra.querySelectorAll("[data-h]")) b.setAttribute("aria-pressed", String(b.dataset.h === herr));
    $("deshacer").disabled = !pasado.length && !curso;
    $("rehacer").disabled = !futuro.length;
    lienzo.classList.toggle("preciso", herr !== "mano");
    $("pista").textContent = s ? T[t].n : T[t].pista;

    $("colores").hidden = !k || calibra;
    const c = s?.color ?? color[k];
    for (const b of $("colores").children) b.setAttribute("aria-pressed", String(b.dataset.c === c));
    const op = t === "marcador" ? [6, 12, 20, 32] : [0.5, 1, 2, 4];
    if (+$("grosor").options[0]?.value !== op[0]) $("grosor").replaceChildren(...op.map((x) => new Option(`${String(x).replace(".", ",")} pt`, x)));
    $("grosor").value = s?.grosor ?? (t === "marcador" ? anchoMarca : grosor);
    $("campoGrosor").hidden = !k || calibra || ["texto", "conteo", "resalte"].includes(t);
    $("tamTexto").value = s?.tam ?? tam;
    $("campoTam").hidden = !["texto", "distancia", "conteo", ...CON_COTAS].includes(t);
    $("cotas").checked = s ? !!s.cotas : cotas;
    $("campoCotas").hidden = !CON_COTAS.includes(t);
    $("rotuloGrupo").textContent = t === "conteo" ? "Elemento" : "Grupo";
    $("campoGrupo").hidden = calibra || (k !== "medir" && k !== "contar");
    if (document.activeElement !== $("grupo")) $("grupo").value = s ? s.grupo ?? "" : t === "conteo" ? grupoConteo : grupo;
    $("grupos").replaceChildren(...[...new Set(lista.filter((a) => (a.tipo === "conteo") === (t === "conteo")).map((a) => a.grupo).filter(Boolean))].map((g) => new Option(g)));

    const abierta = !!curso && !curso.libre;
    $("pista").hidden = abierta && !!curso.escala && !calibra; // deja sitio a la medida
    $("campoMedida").hidden = !abierta || !curso.escala || calibra;
    $("unidadMedida").textContent = curso?.escala?.unidad ?? "";
    $("terminar").hidden = !abierta || !T[t].min;
    $("borrar").hidden = !s;
    $("editarTexto").hidden = s?.tipo !== "texto";

    if (v.doc) {
      const e = escalaDe(v.pagina());
      $("escala").textContent = e.origen === "papel" ? "Sin escala" : `Escala ${e.nombre}`;
      $("escala").classList.toggle("falta", e.origen !== "manual");
      $("escala").title = { papel: "Se mide el papel en mm. Pulsa para asignar la escala.", detectada: "Leída del plano, sin confirmar. Pulsa para cambiarla." }[e.origen] ?? "Cambiar la escala de esta hoja";
    }
    poner("iman", iman); poner("lupa", lupa); poner("orto", orto); poner("verPanel", !$("panel").hidden);
    if (!$("panel").hidden) pintarPanel();
    v.redibujar();
  }

  function pintarPanel() {
    const n = mediciones();
    $("excel").disabled = !n.length;
    $("vacio").hidden = !!n.length;
    $("totales").replaceChildren(...totales().map((t) => {
      const f = crear("li"), m = crear("i");
      m.style.background = t.color;
      f.append(m, crear("span", "", t.grupo), crear("b", "", `${cifra(t.x, t.u)} ${t.u}`));
      return f;
    }));
    // Los conteos ya salen sumados arriba: aquí, solo lo medido.
    $("detalle").replaceChildren(...n.filter((a) => a.tipo !== "conteo").map((a) => {
      const x = valor(a), f = crear("li");
      const b = boton("", () => { herr = "mano"; sel = a.id; v.mirar(a.pag, a.tipo === "area" ? centro(a.pts) : a.pts[0]); refrescar(); });
      b.setAttribute("aria-pressed", String(a.id === sel));
      b.append(crear("span", "", NOMBRE[a.tipo] + (a.grupo ? " · " + a.grupo : "")), crear("b", "", `${cifra(x.v, x.u)} ${x.u}`), crear("small", "", `Hoja ${a.pag + 1} · ${a.escala.nombre}`));
      f.append(b);
      return f;
    }));
  }

  return {
    get activa() { return herr !== "mano"; },
    abrir, abajo, mover, arriba, cancelarGesto, salir, tecla, pintar, refrescar, terminar,
    /** true si el doble clic ya ha servido para algo y no debe hacer zoom. */
    dobleClic(x, y) {
      if (herr !== "mano") { if (T[herr].min) enCola(() => terminar()); return true; }
      const t = tocada(x, y);
      if (t?.a.tipo === "texto") escribir(t.a, true);
      return !!t;
    },
    cambioDeHoja() {
      if (["medir", "dibujar"].includes(T[herr].clase)) detectar(v.pagina());
      refrescar();
    },
    estado: () => ({ lista, escalas, herr, curso, cursor }), // para las pruebas
    enLote,
  };
}
