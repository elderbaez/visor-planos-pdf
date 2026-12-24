// Medir, dibujar, contar y resaltar sobre el plano.
import { PAPEL, PT_M, aSegmento, bordeNube, cajaFija, cajaTexto, centro, contornoNube, cota, dentro, desfaseHasta, directriz, dist, esCaja, esNube, largoArco, lineaDeCota, esquinas, lupaDe, numero, puntosArco, recorrido, rgb, simplificar, tablaDe, trazos, valor } from "./geometria.js?v=28";

const LUPA_RADIO = 78, LUPA_AUMENTO = 3; // ampliador que sigue al cursor
const COLORES = ["#0b5cd5", "#d3222a", "#0e8a43", "#e07000", "#7a2fc4", "#111111", "#f4c84a", "#ffe600", "#7dea8b"];

// n = nombre, k = tecla, max = puntos con los que acaba, min = mínimo si es abierta
const T = {
  mano: { n: "Mover y seleccionar", k: "v", pista: "Arrastra para moverte. Toca una anotación para editarla." },
  seltexto: { n: "Seleccionar texto", k: "s", pista: "Arrastra sobre el texto para seleccionarlo y copiarlo." },
  distancia: { n: "Distancia", k: "d", clase: "medir", max: 2, pista: "Marca los dos extremos." },
  cadena: { n: "Recorrido de varios tramos", k: "c", clase: "medir", min: 2, pista: "Marca cada vértice y termina con Intro." },
  arco: { n: "Arco por tres puntos", k: "q", clase: "medir", max: 3, pista: "Marca el inicio, un punto de la curva y el final." },
  area: { n: "Área y perímetro", k: "a", clase: "medir", min: 3, pista: "Marca el contorno y cierra en el primer punto." },
  conteo: { n: "Contar elementos", k: "n", clase: "contar", max: 1, pista: "Ponle nombre y toca cada elemento." },
  tabla: { n: "Tabla de totales", k: "k", clase: "tabla", max: 1, sinLupa: true, pista: "Toca donde quieras la esquina de arriba a la izquierda de la tabla." },
  linea: { n: "Línea", k: "l", clase: "dibujar", max: 2, pista: "Marca los extremos o escribe la medida." },
  polilinea: { n: "Polilínea", k: "p", clase: "dibujar", min: 2, pista: "Marca cada vértice y termina con Intro." },
  rect: { n: "Rectángulo", k: "r", clase: "dibujar", max: 2, caja: true, pista: "Marca dos esquinas o escribe ancho x alto." },
  circulo: { n: "Círculo", k: "o", clase: "dibujar", max: 2, pista: "Marca centro y borde, o escribe el radio." },
  flecha: { n: "Flecha", k: "f", clase: "dibujar", max: 2, pista: "Marca el origen y la punta." },
  lapiz: { n: "Lápiz", k: "b", clase: "dibujar", libre: true, pista: "Dibuja a mano alzada." },
  texto: { n: "Texto", k: "t", clase: "dibujar", pista: "Toca donde quieras escribir, o arrastra para darle ancho al cuadro." },
  llamada: { n: "Texto con directriz", k: "e", clase: "dibujar", max: 2, pista: "Marca a qué apunta la flecha y luego dónde va el texto." },
  nube: { n: "Nube de revisión", k: "j", clase: "dibujar", max: 2, caja: true, sinLupa: true, pista: "Arrastra alrededor de lo que hay que revisar." },
  nubep: { n: "Nube por puntos", k: "y", clase: "dibujar", min: 3, sinLupa: true, pista: "Marca el contorno y cierra en el primer punto." },
  marcador: { n: "Marcador fluorescente", k: "h", clase: "resaltar", libre: true, pista: "Pasa el marcador por encima." },
  resalte: { n: "Resaltar una zona", k: "x", clase: "resaltar", max: 2, caja: true, sinLupa: true, pista: "Arrastra sobre la zona." },
  detalle: { n: "Lupa de detalle", k: "z", clase: "detallar", max: 2, caja: true, sinLupa: true, pista: "Arrastra sobre la zona que quieres ampliar." },
  calibrar: { n: "Calibrar", clase: "medir", max: 2, pista: "Marca los extremos de una medida que conozcas." },
};
const GRUPOS = [["mano", "seltexto"], ["distancia", "cadena", "arco", "area"], ["conteo", "tabla"], ["linea", "polilinea", "flecha", "lapiz"], ["rect", "circulo"], ["texto", "llamada"], ["nube", "nubep"], ["marcador", "resalte"], ["detalle"]];
const SEPARA = new Set([1, 3, 6]); // raya antes de estos grupos
const ORDEN = ["mano", "seltexto", "", "distancia", "cadena", "arco", "area", "conteo", "tabla", "", "linea", "polilinea", "rect", "circulo", "flecha", "lapiz", "texto", "llamada", "", "nube", "nubep", "marcador", "resalte", "", "detalle"];
// Un solo juego de iconos: rejilla de 24, trazo de 1,6 con puntas redondas, sin
// rellenos ni transparencias (solo puntos pequeños donde hacen falta).
const pto = (x, y, r = 1.15) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ICONOS = {
  // Herramientas
  mano: '<path d="M6.5 4.5l11 6.6-4.9 1.5-2.6 4.9z"/>',
  seltexto: '<path d="M9 4.5c1.8 0 3 .9 3 2.6v9.8c0 1.7 1.2 2.6 3 2.6M15 4.5c-1.8 0-3 .9-3 2.6M9 19.5c1.8 0 3-.9 3-2.6M10 12h4"/>',
  distancia: '<path d="M4 8v8M20 8v8M4 12h16M7 10l-3 2 3 2M17 10l3 2-3 2"/>',
  cadena: `<path d="M4.5 17.5l5-9 5 6 5-8"/>${pto(4.5, 17.5, 1.9)}${pto(9.5, 8.5, 1.9)}${pto(14.5, 14.5, 1.9)}${pto(19.5, 6.5, 1.9)}`,
  arco: `<path d="M5 16.5a7 7 0 0 1 14 0"/>${pto(5, 16.5, 1.9)}${pto(12, 9.5, 1.9)}${pto(19, 16.5, 1.9)}`,
  area: '<path d="M4.5 19.5v-15h8v6h7v9z"/><path d="M8 16.5l3.5-3.5M12.5 17l3-3"/>',
  conteo: '<circle cx="12" cy="12" r="8"/><path d="M10.4 9.6L12.6 8v8"/>',
  tabla: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M10 10v9"/>',
  estrella: '<path d="M12 4.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16.3l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/>',
  linea: `<path d="M6.5 17.5l11-11"/>${pto(6, 18)}${pto(18, 6)}`,
  polilinea: '<path d="M4 17l5.5-8 4.5 6 6-8.5"/>',
  rect: '<rect x="4.5" y="6.5" width="15" height="11" rx="1"/>',
  circulo: `<circle cx="12" cy="12" r="7.5"/><path d="M12 12h7.5"/>${pto(12, 12)}`,
  flecha: '<path d="M6 18L18 6M10 6h8v8"/>',
  lapiz: '<path d="M14.5 5.5l4 4L9 19H5v-4z"/><path d="M12.5 7.5l4 4"/>',
  texto: '<path d="M5.5 7.5v-2h13v2M12 5.5v13M9.5 18.5h5"/>',
  llamada: '<rect x="11" y="4.5" width="9" height="7" rx="1"/><path d="M11.5 11L5 19M5 19l.4-3.3M5 19l3.1-1.3"/>',
  nube: '<path d="M5.5 7.5a2.6 2.6 0 0 1 4.33 0a2.6 2.6 0 0 1 4.33 0a2.6 2.6 0 0 1 4.33 0a2.6 2.6 0 0 1 0 4.5a2.6 2.6 0 0 1 0 4.5a2.6 2.6 0 0 1 -4.33 0a2.6 2.6 0 0 1 -4.33 0a2.6 2.6 0 0 1 -4.33 0a2.6 2.6 0 0 1 0 -4.5a2.6 2.6 0 0 1 0 -4.5z"/>',
  nubep: '<path d="M5.5 15A3.3 3.3 0 0 1 6 9.5A3.3 3.3 0 0 1 11 6.2A3.3 3.3 0 0 1 16.5 7.5A3.3 3.3 0 0 1 19 12.5A3.3 3.3 0 0 1 15.5 17.5A3.3 3.3 0 0 1 10 18.2A3.3 3.3 0 0 1 5.5 15z"/>',
  marcador: '<path d="M9.5 14.5l-3 3V19h4l2-2"/><path d="M9.5 14.5L16 5l3.5 2.4L13 17z"/><path d="M4 21h16"/>',
  resalte: '<rect x="4" y="6" width="16" height="12" rx="1"/><path d="M4 12l6-6M4.5 17.5L16 6M10 18l8-8"/>',
  detalle: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.5 4.5M10.5 8v5M8 10.5h5"/>',
  deshacer: '<path d="M9 5L5 9l4 4"/><path d="M5 9h9.5a4.5 4.5 0 0 1 0 9H11"/>',
  rehacer: '<path d="M15 5l4 4-4 4"/><path d="M19 9H9.5a4.5 4.5 0 0 0 0 9H13"/>',
  // Barra de estado
  orto: '<path d="M5 4.5V19h14.5"/><path d="M5 14h5v5"/>',
  polar: '<path d="M4 19h16M4 19L17 7"/><path d="M10.5 19a6.5 6.5 0 0 0-1.9-4.6"/>',
  iman: '<path d="M6 4.5V12a6 6 0 0 0 12 0V4.5h-4V12a2 2 0 0 1-4 0V4.5z"/><path d="M6 8h4M14 8h4"/>',
  rastreo: '<path d="M3 12h5.5M15.5 12H21M12 3v5.5M12 15.5V21"/><rect x="9.5" y="9.5" width="5" height="5" rx=".5"/>',
  grosores: '<path d="M4 6.5h16" stroke-width="1"/><path d="M4 12h16" stroke-width="2"/><path d="M4 17.5h16" stroke-width="3.2"/>',
  anotFinas: '<path d="M5 19L19 5" stroke-width="1"/><path d="M4 14L14 4M10 20L20 10"/>',
  rueda: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 7v3.5"/>',
  lupa: '<circle cx="12" cy="12" r="6.5"/><path d="M12 3v4.5M12 16.5V21M3 12h4.5M16.5 12H21"/>',
  verPanel: '<path d="M17 5H7l5.5 7L7 19h10"/>',
  menu: '<path d="M8.5 10.5l3.5 3.5 3.5-3.5"/>',
  // Cabecera, menús y paneles
  abrir: '<path d="M3.5 7v11a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z"/>',
  guardar: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 16.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-2.5"/>',
  lateral: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M9 4.5v15"/>',
  anterior: '<path d="M14.5 6l-6 6 6 6"/>',
  siguiente: '<path d="M9.5 6l6 6-6 6"/>',
  arriba: '<path d="M6 15l6-6 6 6"/>',
  abajo: '<path d="M6 9l6 6 6-6"/>',
  menos: '<path d="M6 12h12"/>',
  mas: '<path d="M6 12h12M12 6v12"/>',
  ancho: '<path d="M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5"/>',
  entera: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="8.5" y="7.5" width="7" height="9" rx="1"/>',
  buscar: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  tiempos: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M10 3h4"/>',
  puntos: `${pto(5.5, 12)}${pto(12, 12)}${pto(18.5, 12)}`,
  cerrar: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  atajos: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M7 10h.01M10.5 10h.01M14 10h.01M17 10h.01M7 14h10"/>',
  instalar: '<path d="M12 4v10M8 10l4 4 4-4"/><rect x="4" y="16.5" width="16" height="3.5" rx="1"/>',
  alin0: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
  alin1: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
  alin2: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
  girarDer: '<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19.2 4.3v4.2H15"/>',
  girarIzq: '<path d="M5 12a7 7 0 1 0 2.05-4.95"/><path d="M4.8 4.3v4.2H9"/>',
  imprimir: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 13.5h10V20H7z"/>',
  imagen: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>',
  vista: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="8" y="9" width="8" height="6" rx="1"/>',
  comparar: '<rect x="3.5" y="3.5" width="11" height="13" rx="1"/><path d="M9.5 16.5v3a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-11a1 1 0 0 0-1-1h-5"/>',
  formaRect: '<rect x="5" y="6" width="14" height="12" rx="1"/>',
  formaCirculo: '<circle cx="12" cy="12" r="7.5"/>',
};
export const icono = (n) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[n]}</svg>`;

const SUBTIPO = { distancia: "Line", linea: "Line", flecha: "Line", cadena: "PolyLine", arco: "PolyLine", nube: "PolygonCloud", nubep: "PolygonCloud", polilinea: "PolyLine", area: "Polygon", rect: "Square", circulo: "Circle", conteo: "Circle", lapiz: "Ink", marcador: "Ink", resalte: "Highlight", texto: "FreeText", detalle: "Stamp", tabla: "FreeText" };
const NOMBRE = { distancia: "Distancia", cadena: "Recorrido", arco: "Arco", area: "Área", conteo: "Conteo" };
const CON_COTAS = ["cadena", "arco", "area", "linea", "polilinea", "rect", "circulo"];
const A_MANO = ["lapiz", "marcador"];
// Familia de una medición: las medidas tipo y los totales se agrupan por ella.
const familia = (t) => (t === "area" ? "area" : t === "conteo" ? "cont" : ["distancia", "cadena", "arco"].includes(t) ? "lin" : null);
const estrecha = () => matchMedia("(max-width: 760px)").matches;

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
  // Ayudas al dibujo, como en la barra de estado de un programa de CAD.
  // Tipos del imán (bits): 1 extremo, 2 cruce, 4 punto medio, 8 cercano, 16 perpendicular, 32 paralelo.
  let iman = leer("iman", true), tipos = leer("tipos2", leer("tipos", 15) | 4 | 16 | 32), orto = leer("orto", false), polar = leer("polar", true);
  let paso = leer("paso", 45), rastreo = leer("rastreo", true), anotFinas = leer("anotFinas", true), lupa = leer("lupa", matchMedia("(pointer: coarse)").matches);
  let mayus = false, alt = false, boli = false, rastro = [], adquiriendo = null, paralela = null, adqPar = null;
  let detectando = new Map();
  const color = { medir: "#0b5cd5", contar: "#d3222a", dibujar: "#d3222a", resaltar: "#ffe600", detallar: "#f4c84a", tabla: "#0b5cd5" };
  let desplazar = leer("desplazar", false); // cota desplazada: un tercer punto para la línea de cota
  let grosor = 1, grosorDetalle = 2, tam = 9, anchoMarca = 12, cotas = true, grupo = "", grupoConteo = "Elemento";
  let imprimiendo = false;
  let tamArco = null, conNota = leer("conNota", false); // nubes: tamaño de los arcos (puntos) y si llevan nota
  let quitados = null; // puntos quitados con Ctrl+Z de lo que se dibuja, para rehacerlos
  let aumento = 3, forma = "rect", conGuias = true, tamTabla = null, alcance = "hoja";
  // Estilo de las notas de texto nuevas: el último que se usó.
  let estilo = { alin: 0, borde: null, grosor: 1, fondo: "#ffffff", opac: 1, ...leer("estiloTexto", {}) };
  // Medidas tipo (como el Tool Chest de Bluebeam): sirven para todos los PDF.
  let catalogo = leer("catalogo", []);

  // ---------- Documento, historial y autoguardado ----------

  function abrir(archivo) {
    clave = `doc:${archivo.name}:${archivo.size}`;
    const g = leer(clave, null);
    lista = g?.lista ?? [];
    escalas = g?.escalas ?? {};
    pasado = []; futuro = [];
    cerrarNota();
    sel = curso = cursor = gesto = null;
    rastro = []; paralela = null;
    for (const D of nitidos.values()) D.bmp.close();
    nitidos.clear();
    pidiendo.clear();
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
    futuro = []; quitados = null;
    lista = nueva;
    if (sel && !lista.some((a) => a.id === sel)) sel = null;
    cambiado();
  }
  function deshacer() {
    if (curso?.pts.length) {
      const a = curso, q = a.pts.pop();
      if (!a.libre) quitados = { a, pts: [...(quitados?.a === a ? quitados.pts : []), q] };
      delete a.colocando; // la cota desplazada vuelve a pedir su segundo punto
      if (!a.pts.length) curso = null;
      return refrescar();
    }
    quitados = null;
    if (!pasado.length) return;
    futuro.push(lista);
    lista = pasado.pop();
    sel = null;
    cambiado();
  }
  function rehacer() {
    if (quitados && (!curso || curso === quitados.a)) {
      // A medio dibujar: vuelve el último punto quitado.
      const a = (curso = quitados.a);
      a.pts.push(quitados.pts.pop());
      if (!quitados.pts.length) quitados = null;
      if (a.tipo === "distancia" && desplazar && a.pts.length === 2) a.colocando = true;
      return refrescar();
    }
    if (curso || !futuro.length) return;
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
    confirmarNota();
    if (curso) terminar(true);
    herr = h;
    const gi = delGrupo(h);
    if (gi >= 0 && enGrupo[gi] !== h) { enGrupo[gi] = h; enseñar(gi, h); anotar("grupos", enGrupo); }
    curso = gesto = cursor = quitados = null;
    rastro = []; paralela = null;
    if (h !== "mano") sel = null;
    const m = tipoDe(grupo, null);
    if (familia(h) && m && familia(m.herr) !== familia(h)) { grupo = ""; color.medir = "#0b5cd5"; }
    if (T[h].clase && v.doc) {
      const p = v.pagina();
      v.geo({ tipo: "calentar", pagina: p });
      if (T[h].clase === "medir" || T[h].clase === "dibujar") detectar(p);
    }
    refrescar();
  }

  const elegidaEnBarra = () => herr;
  /** Punta de la directriz de un texto a medio poner; si es la nota de una nube, en su borde. */
  const puntaDe = (a, q) => (a.nube ? bordeNube(a.nube, q) : a.pts[0]);

  function nueva(p, pts, herr = elegidaEnBarra()) {
    const k = T[herr].clase, a = { id: 0, tipo: herr, pag: p, pts, color: color[k], grosor, tam };
    if (herr === "marcador") a.grosor = anchoMarca;
    if (herr === "detalle") Object.assign(a, { grosor: grosorDetalle, aumento, forma, guias: conGuias });
    if (herr === "distancia") a.desfase = 0;
    if (herr === "tabla") Object.assign(a, { tam: tamTabla ?? tamDeTabla(p), alcance, grosor: 1 });
    if (herr === "texto" || herr === "llamada") Object.assign(a, { texto: "", alin: estilo.alin, borde: estilo.borde, grosor: estilo.grosor, fondo: estilo.fondo, opac: estilo.opac, giro: v.giro(p) });
    if (esNube(a)) a.arco = tamArco ?? arcoDeHoja(p);
    else if (k === "medir" || k === "dibujar") a.escala = escalaDe(p);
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
    delete a.colocando;
    rastro = []; paralela = null;
    if (a.pts.length > 1 && recorrido(a.pts) * v.cam.z < 3) return refrescar(); // toque sin querer
    if (a.tipo === "calibrar") { elegir("mano"); return abrirEscala(a); }
    if (a.tipo === "llamada") {
      // Texto con directriz: una nota de texto con `punta`. El cuadro se apoya en el
      // segundo punto por el lado de la flecha.
      const { nube, ...b } = a, q = a.pts[1], punta = puntaDe(a, q), g = a.giro, x = Math.cos(g) * (q[0] - punta[0]) + Math.sin(g) * (q[1] - punta[1]);
      return escribir({ ...b, tipo: "texto", punta, pts: [q], auto: true }, false, { pt: q, lado: x >= 0 ? "izq" : "der" });
    }
    if (a.tipo === "texto") {
      // Arrastrando, el cuadro tiene ancho fijo; con un toque, el del texto.
      if (a.pts.length > 1) { const g = cajaTexto({ ...a, auto: false }); a.pts = [g.esquinas[0], g.esquinas[2]]; a.auto = false; } else a.auto = true;
      return escribir(a);
    }
    if (a.tipo === "detalle" || a.tipo === "tabla") {
      // Queda elegida para colocarla (como la lupa del generador de reportes).
      const b = { ...(a.tipo === "detalle" ? colocar(a) : a), id: id++ };
      herr = "mano";
      sel = b.id;
      return poner([...lista, b]);
    }
    a.id = id++;
    poner([...lista, a]);
    if (esNube(a) && conNota) {
      // La nota de la nube: queda por marcar dónde va su texto.
      curso = { ...nueva(a.pag, [centro(contornoNube(a))], "llamada"), nube: a };
      delete curso.escala;
      refrescar();
    }
  }

  // ---------- Notas de texto: se escriben sobre el plano ----------
  // Un cuadro de texto editable se pone justo encima de la nota, con su letra,
  // borde, fondo y alineación de verdad, y el estilo se elige en un panel flotante.
  // La nota no se toca hasta terminar (un solo paso para deshacer).

  const FONDOS = [null, "#ffffff", "#fff6b8", "#dcecff", "#e2f5e4", "#fde2e2", ...COLORES.slice(0, 4)];
  let nota = null; // estilo elegido en el panel
  let edicion = null; // { a, existe, ancla }: la nota que se está escribiendo
  const hexA = (h, o) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" ")} / ${o})`;
  const caja$ = $("textoNota"), panel$ = $("panelTexto");

  /** La nota tal como quedaría con lo escrito y el estilo elegido. */
  function borrador() {
    const { a, ancla } = edicion, e = nota;
    let b = { ...a, texto: caja$.value, tam: e.tam, color: e.color, alin: e.alin, borde: e.borde, grosor: e.grosor, fondo: e.fondo, opac: e.opac, giro: a.giro ?? v.giro(a.pag) };
    if (e.auto) b = { ...b, auto: true, pts: [b.pts[0]] };
    else if (cajaFija(b)) b.auto = false;
    else {
      // Pasa a ancho fijo con el ancho que tiene ahora.
      const g = cajaTexto({ ...b, auto: true });
      b = { ...b, auto: false, pts: [g.esquinas[0], g.esquinas[2]] };
    }
    if (ancla) {
      // Texto con directriz recién puesto: el cuadro se apoya en el punto marcado
      // por el lado de la flecha (crece hacia el otro lado).
      const g = cajaTexto(b, efectivos(b).tam, b.giro), co = Math.cos(b.giro), si = Math.sin(b.giro);
      const dx = ancla.lado === "der" ? -g.W : 0, dy = -g.H / 2;
      const o = [ancla.pt[0] + co * dx + si * dy, ancla.pt[1] + si * dx - co * dy], m = [o[0] - b.pts[0][0], o[1] - b.pts[0][1]];
      b.pts = b.pts.map((q) => [q[0] + m[0], q[1] + m[1]]);
    }
    return b;
  }

  /** Pone el cuadro editable encima de la nota y el panel a su lado. */
  function colocarNota() {
    if (!edicion) return;
    const b = borrador(), ef = efectivos(b), g = cajaTexto(b, ef.tam, b.giro), z = v.cam.z, d = v.dpr, r = lienzo.getBoundingClientRect();
    const [x, y] = v.aPantalla(b.pag, g.esquinas[0]).map((n) => n / d), bw = b.borde ? ef.w * z : 0, s = caja$.style;
    Object.assign(s, {
      left: r.left + x + "px", top: r.top + y + "px", width: g.W * z + 2 + "px", height: g.H * z + "px",
      font: `${ef.tam * z}px/1.25 Helvetica, Arial, "Liberation Sans", sans-serif`,
      padding: `${Math.max(0, (g.pad - ef.tam * 0.07) * z - bw)}px ${Math.max(0, g.pad * z - bw)}px 0`,
      border: b.borde ? `${bw}px solid ${b.borde}` : "0", background: b.fondo ? hexA(b.fondo, b.opac) : "transparent",
      color: b.color, textAlign: ["left", "center", "right"][b.alin], whiteSpace: b.auto ? "pre" : "pre-wrap",
      transformOrigin: "0 0", transform: `rotate(${-(b.giro - v.giro(b.pag))}rad)`,
    });
    // Lo que el navegador necesite de más (su letra no mide igual que la del PDF).
    if (caja$.scrollWidth > caja$.clientWidth) s.width = caja$.scrollWidth + bw * 2 + 2 + "px";
    if (caja$.scrollHeight > caja$.clientHeight) s.height = caja$.scrollHeight + bw * 2 + "px";
    if (estrecha()) return; // en el teléfono el panel va fijo arriba
    const c = caja$.getBoundingClientRect(), pw = panel$.offsetWidth, ph = panel$.offsetHeight, cab = $("barra").getBoundingClientRect().bottom + 6;
    let top = c.top - ph - 12;
    if (top < cab) top = c.bottom + 12;
    if (top + ph > innerHeight - 8) top = Math.max(cab, innerHeight - ph - 8);
    panel$.style.left = cota(c.left, 8, innerWidth - pw - 8) + "px";
    panel$.style.top = top + "px";
  }

  function estiloEnPanel() {
    for (const [id, k] of [["colorNota", "color"], ["bordeNota", "borde"], ["fondoNota", "fondo"]]) {
      for (const b of $(id).children) b.setAttribute("aria-pressed", String((b.dataset.c || null) === nota[k]));
    }
    for (const b of $("alinNota").children) b.setAttribute("aria-pressed", String(+b.dataset.al === nota.alin));
    $("grosorNota").disabled = !nota.borde;
    $("opacNota").disabled = !nota.fondo;
    colocarNota();
    v.redibujar(); // la directriz se dibuja en el lienzo
  }
  /** Tras tocar una opción, se sigue escribiendo (en el ordenador; en el teléfono no se abre el teclado). */
  const seguirEscribiendo = () => { if (!matchMedia("(pointer: coarse)").matches) caja$.focus({ preventScroll: true }); };
  const cambiaNota = (k, x) => { nota[k] = x; estiloEnPanel(); seguirEscribiendo(); };

  function muestras(id, colores, k, ninguno) {
    for (const c of colores) {
      const b = boton("", () => cambiaNota(k, c));
      b.className = c ? "color" : "color ninguno";
      b.dataset.c = c ?? "";
      if (c) b.style.background = c;
      b.setAttribute("aria-label", c ? "Color " + c : ninguno);
      b.title = c ? "" : ninguno;
      $(id).append(b);
    }
  }
  muestras("colorNota", COLORES, "color");
  muestras("bordeNota", [null, ...COLORES], "borde", "Sin borde");
  muestras("fondoNota", FONDOS, "fondo", "Sin fondo");
  for (const b of $("alinNota").children) { b.innerHTML = icono("alin" + b.dataset.al); b.onclick = () => cambiaNota("alin", +b.dataset.al); }
  $("tamNota").innerHTML = $("tamTexto").innerHTML;
  $("tamNota").onchange = (e) => cambiaNota("tam", +e.target.value);
  $("grosorNota").onchange = (e) => cambiaNota("grosor", +e.target.value);
  $("opacNota").onchange = (e) => cambiaNota("opac", +e.target.value);
  $("autoNota").onchange = (e) => cambiaNota("auto", e.target.checked);
  caja$.addEventListener("input", colocarNota);
  caja$.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); confirmarNota(); }
    e.stopPropagation();
  });
  // Tras el toque que abre la nota, el navegador táctil manda un mousedown al lienzo
  // que le quitaría el foco al cuadro (y en el iPhone cerraría el teclado).
  lienzo.addEventListener("mousedown", (e) => { if (edicion) e.preventDefault(); });
  $("listoNota").onclick = () => confirmarNota();
  $("cancelarNota").onclick = () => cerrarNota();

  function escribir(a, existe = false, ancla = null) {
    if (edicion) confirmarNota();
    const caja = esCaja(a);
    // Las notas de antes (renglones con fondo blanco) pasan a ser un cuadro.
    nota = {
      tam: a.tam, color: a.color, alin: caja ? a.alin : 0, borde: caja ? a.borde : null, grosor: caja ? a.grosor : estilo.grosor,
      fondo: caja ? a.fondo : "#ffffff", opac: caja ? a.opac ?? 1 : 1, auto: !cajaFija(a),
    };
    edicion = { a, existe, ancla };
    sel = null;
    caja$.value = a.texto ?? "";
    $("tamNota").value = String(nota.tam);
    $("grosorNota").value = String(nota.grosor);
    $("opacNota").value = String(nota.opac);
    $("autoNota").checked = nota.auto;
    caja$.hidden = panel$.hidden = false;
    // Con la letra tan pequeña que no se leería al escribir, se acerca la vista.
    const px = efectivos(a).tam * v.cam.z;
    if (px < 9) {
      const g = cajaTexto({ ...a, alin: nota.alin, borde: nota.borde, grosor: nota.grosor, texto: a.texto ?? "" }, a.tam, a.giro ?? v.giro(a.pag));
      const [x, y] = v.aPantalla(a.pag, g.esquinas[0]).map((n) => n / v.dpr);
      v.zoomEn(v.cam.z * (14 / px), x, y);
    }
    estiloEnPanel();
    if (matchMedia("(pointer: coarse)").matches) {
      // El clic que el navegador táctil manda tras el toque caería en el panel recién abierto.
      panel$.style.pointerEvents = "none";
      setTimeout(() => { panel$.style.pointerEvents = ""; }, 500);
    }
    if (estrecha()) {
      // En el teléfono el panel va arriba y el teclado abajo: la nota, justo debajo del panel.
      const c = caja$.getBoundingClientRect(), pb = panel$.getBoundingClientRect().bottom + 12;
      if (Math.abs(c.top - pb) > 4) { v.mover(0, c.top - pb); colocarNota(); }
    }
    caja$.focus({ preventScroll: true });
    caja$.setSelectionRange(caja$.value.length, caja$.value.length);
    refrescar();
  }

  function cerrarNota() {
    if (!edicion) return;
    const { a, existe } = edicion;
    edicion = null;
    caja$.blur();
    caja$.hidden = panel$.hidden = true;
    if (existe) sel = a.id;
    refrescar();
  }

  function confirmarNota() {
    if (!edicion) return;
    const b = borrador(), { existe } = edicion, e = nota, t = b.texto.trimEnd();
    cerrarNota();
    estilo = { alin: e.alin, borde: e.borde, grosor: e.grosor, fondo: e.fondo, opac: e.opac };
    anotar("estiloTexto", estilo);
    tam = e.tam;
    color.dibujar = e.color;
    if (!t.trim()) {
      // Una nota que se queda sin texto, se borra.
      if (existe) { sel = null; poner(lista.filter((o) => o.id !== b.id)); }
      return;
    }
    b.texto = t;
    if (existe) sustituir(b);
    else poner([...lista, { ...b, id: id++ }]);
  }

  function marcar({ pag, pt }) {
    if (curso && curso.pag !== pag) return;
    curso ??= nueva(pag, []);
    const a = curso, u = a.pts[a.pts.length - 1];
    if (a.colocando) { a.desfase = desfaseHasta(a.pts, pt); acabar(a); return refrescar(); }
    if (u && dist(u, pt) * v.cam.z < 2) return;
    if (["area", "nubep"].includes(a.tipo) && a.pts.length >= 3 && dist(a.pts[0], pt) * v.cam.z < 12) return terminar();
    if (a.tipo === "arco" && a.pts.length === 2 && dist(a.pts[0], pt) * v.cam.z < 2) return;
    if (["polilinea", "cadena"].includes(a.tipo) && a.pts.length >= 3 && dist(a.pts[0], pt) * v.cam.z < 2) return cerrar();
    a.pts.push(pt);
    quitados = null;
    // Cota desplazada: falta el punto por el que pasa la línea de cota.
    if (a.tipo === "distancia" && desplazar && a.pts.length === 2) { a.colocando = true; return refrescar(); }
    if (a.pts.length >= (T[a.tipo].max ?? Infinity)) acabar(a);
    refrescar();
  }

  /** Cierra la polilínea, el recorrido o el área que se está dibujando (tecla C). */
  function cerrar() {
    const a = curso;
    if (!a || !["polilinea", "cadena", "area", "nubep"].includes(a.tipo) || a.pts.length < 3) return false;
    if (!["area", "nubep"].includes(a.tipo) && dist(a.pts[0], a.pts[a.pts.length - 1]) > 1e-6) a.pts.push([...a.pts[0]]);
    terminar();
    return true;
  }

  // ---------- Puntero: imán, orto, polar, rastreo y lupa ----------

  // Como en un programa de CAD: el imán (referencia a objetos) busca puntos del
  // dibujo; orto y polar fijan la dirección desde el último punto, y el rastreo
  // alinea con puntos del dibujo por los que se ha pasado.
  const SIN_DIRECCION = ["rect", "resalte", "detalle", "conteo", "texto", "tabla"];
  const precisa = () => !T[herr].libre && !["resaltar", "contar", "detallar", "tabla"].includes(T[herr].clase) && !["texto", "nube", "nubep"].includes(herr);
  const angulo = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

  /** Tramos rectos de una anotación (para punto medio, perpendicular y paralelo). */
  function tramos(a) {
    if (!["distancia", "cadena", "area", "linea", "polilinea", "rect", "flecha", "calibrar"].includes(a.tipo)) return [];
    const p = a.tipo === "rect" ? esquinas(a.pts) : a.pts, r = [];
    for (let i = 1; i < p.length; i++) r.push([p[i - 1], p[i]]);
    if ((a.tipo === "rect" || a.tipo === "area") && p.length > 2) r.push([p[p.length - 1], p[0]]);
    return r;
  }
  /** Pie de la perpendicular desde `o` a la recta de `[a, b]` (nulo si `o` está en ella). */
  function pie(o, [a, b]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (l < 1e-9) return null;
    const t = ((o[0] - a[0]) * dx + (o[1] - a[1]) * dy) / l, q = [a[0] + t * dx, a[1] + t * dy];
    return dist(q, o) < 1e-6 ? null : q;
  }

  /** Punto desde el que van orto, polar y la medida escrita: el último; en un arco, su
   *  inicio (así el final sale recto con él) y nada para el punto de la curva. */
  const origen = (a) => (a?.tipo === "arco" ? (a.pts.length === 2 ? a.pts[0] : null) : a?.pts[a.pts.length - 1]);

  /** Punto de la hoja bajo (x, y), pegado al dibujo si procede. `espera`: ms que
   *  se le dan al imán; en un plano enorme, la primera vez necesita más de uno. */
  async function apuntar(x, y, tactil, espera = 400) {
    const crudo = v.aHoja(x, y);
    const pag = curso?.pag ?? gesto?.pag ?? crudo?.pag;
    if (pag == null) return null;
    const { pt } = crudo?.pag === pag ? crudo : v.aHoja(x, y, pag);
    const plano = { pag, pt, tipo: null, x, y };
    const movida = gesto?.id && lista.find((a) => a.id === gesto.id);
    if (movida ? ["detalle", "tabla"].includes(movida.tipo) || gesto.vertice == null : !precisa()) return plano;
    const r = (tactil ? 22 : 12) / v.cam.z, tol = r * 0.6;
    const base = SIN_DIRECCION.includes(herr) || curso?.colocando ? null : origen(curso);
    const fijo = !!base && orto !== mayus; // orto (o Mayús) manda sobre polar
    let linea = null, seg = null; // seg: la línea más cercana al cursor (perpendicular y paralelo)
    const cerca1 = (a, b) => { const d = aSegmento(pt, a, b); if (d < r && (!seg || d < seg.d)) seg = { d, s: [a, b] }; };
    if (iman && !alt) {
      // Primero los vértices y puntos medios de las propias anotaciones.
      let m = null, mt = 0, dm = r * 0.8;
      for (const a of lista) {
        if (a.pag !== pag || a.id === gesto?.id || A_MANO.includes(a.tipo) || a.tipo === "detalle" || esNube(a)) continue;
        if (tipos & 1) for (const q of a.tipo === "rect" ? esquinas(a.pts) : a.pts) {
          const d = dist(q, pt);
          if (d < dm) { dm = d; m = q; mt = 0; }
        }
        for (const [p0, p1] of tramos(a)) {
          if (tipos & 4) { const q = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], d = dist(q, pt); if (d < dm && d < r * 0.6) { dm = d; m = q; mt = 2; } }
          if (tipos & 48) cerca1(p0, p1);
        }
      }
      // Y los de la propia figura que se está dibujando: sus vértices (el primero, para
      // cerrarla), los puntos medios de sus tramos y sus tramos (perpendicular y paralelo).
      const q = propia();
      for (let i = 0; i < q.length; i++) {
        if (tipos & 1 && i < q.length - 1) { const d = dist(q[i], pt); if (d < dm) { dm = d; m = q[i]; mt = 0; } }
        if (!i) continue;
        if (tipos & 4) { const c = [(q[i - 1][0] + q[i][0]) / 2, (q[i - 1][1] + q[i][1]) / 2], d = dist(c, pt); if (d < dm && d < r * 0.6) { dm = d; m = c; mt = 2; } }
        if (tipos & 48 && i < q.length - 1) cerca1(q[i - 1], q[i]);
      }
      if (q.length > 2 && dist(q[0], pt) < r && (tipos & 1 || curso.tipo === "area")) { m = q[0]; mt = 0; }
      if (m) return { pag, pt: m, tipo: mt, x, y };
      // Con orto, "cercano" no: sacaría el punto de su dirección.
      const pide = tipos & (fijo ? 7 : 15);
      const s = (pide || tipos & 48) && (await Promise.race([v.geo({ tipo: "iman", pagina: pag, x: pt[0], y: pt[1], r, tipos: pide }), new Promise((f) => setTimeout(f, espera))]));
      const k = s?.iman;
      if (k && k[2] >= 0 && k[2] < 3) return { pag, pt: [k[0], k[1]], tipo: k[2], x, y };
      if (k && k[2] === 3) linea = k;
      if (k && Number.isFinite(k[3])) cerca1([k[3], k[4]], [k[5], k[6]]);
      // Perpendicular: el pie, desde el último punto, sobre la línea que hay bajo el cursor.
      if (base && seg && tipos & 16) {
        const f = pie(base, seg.s);
        if (f && dist(f, pt) < r) return { pag, pt: f, tipo: 4, x, y, seg: seg.s };
      }
    }
    const sobre = seg && seg.d < tol * 1.5 ? seg.s : null; // para coger una línea como paralela
    // Direcciones: orto o polar desde el último punto, y horizontal y vertical desde los rastreados.
    const g = v.giro(pag), dir = [];
    if (base && dist(base, pt) > tol) {
      const p = fijo ? Math.PI / 2 : (paso * Math.PI) / 180;
      if (fijo || polar) dir.push({ o: base, f: g + Math.round((angulo(base, pt) - g) / p) * p, fijo });
    }
    if (rastreo) for (const q of rastro) if (q.pag === pag && dist(q.pt, pt) > tol) dir.push({ o: q.pt, f: g }, { o: q.pt, f: g + Math.PI / 2 });
    // La propia figura: alineada con sus vértices (sin tener que pasar por ellos) y, desde
    // el último punto, perpendicular o en prolongación de su último tramo.
    const q = propia();
    if (rastreo) for (const o of [q[0], ...q.slice(1, -1).slice(-5)]) if (o && q.length > 1 && dist(o, pt) > tol) dir.push({ o, f: g, propio: true }, { o, f: g + Math.PI / 2, propio: true });
    if (base && q.length > 1 && polar && !fijo && dist(base, pt) > tol) {
      const f = angulo(q[q.length - 2], base), p = fijo ? Math.PI / 2 : (paso * Math.PI) / 180, r = ((f - g) % p + p) % p;
      if (Math.min(r, p - r) > 1e-3) dir.push({ o: base, f, par: "∥" }, { o: base, f: f + Math.PI / 2, par: "⊥" });
    }
    // Paralelo (y perpendicular) a la línea cogida como referencia.
    if (base && paralela?.pag === pag && tipos & 32 && dist(base, pt) > tol) {
      const f = angulo(...paralela.s);
      dir.push({ o: base, f, par: "∥" }, { o: base, f: f + Math.PI / 2, par: "⊥" });
    }
    const cerca = dir.map((c) => {
      const u = [Math.cos(c.f), Math.sin(c.f)], t = (pt[0] - c.o[0]) * u[0] + (pt[1] - c.o[1]) * u[1], q = [c.o[0] + t * u[0], c.o[1] + t * u[1]];
      return { ...c, u, q, d: dist(q, pt) };
    }).filter((c) => c.fijo || c.d < tol).sort((a, b) => b.fijo - a.fijo || (Math.abs(a.d - b.d) > 1e-6 ? a.d - b.d : !!b.par - !!a.par)); // si coinciden, se dice que es paralela
    if (cerca.length) {
      const A = cerca[0];
      for (const B of cerca.slice(1)) {
        const det = A.u[0] * B.u[1] - A.u[1] * B.u[0];
        if (Math.abs(det) < 1e-6) continue;
        const s = ((B.o[0] - A.o[0]) * B.u[1] - (B.o[1] - A.o[1]) * B.u[0]) / det, q = [A.o[0] + s * A.u[0], A.o[1] + s * A.u[1]];
        if (dist(q, A.q) < tol * 1.5) return { pag, pt: q, tipo: "guia", guias: [A.o, B.o], par: A.par ?? B.par, x, y, sobre };
      }
      return { pag, pt: A.q, tipo: "guia", guias: [A.o], par: A.par, x, y, sobre };
    }
    if (linea) return { pag, pt: [linea[0], linea[1]], tipo: 3, x, y, sobre };
    return { ...plano, sobre };
  }

  /** Vértices de la polilínea, recorrido o área que se está dibujando (para pegarse a ellos). */
  const propia = () => (curso && !curso.colocando && ["cadena", "area", "polilinea"].includes(curso.tipo) ? curso.pts : []);

  /** Rastreo: parar un momento sobre un punto del dibujo lo deja marcado para alinearse con él. */
  function adquirir(c) {
    // Paralelo: con un punto ya marcado, parar un momento sobre una línea la coge de referencia.
    const s = tipos & 32 && iman && curso && !curso.libre && curso.pts.length && !SIN_DIRECCION.includes(herr) ? c?.sobre : null;
    if (!s) { clearTimeout(adqPar?.t); adqPar = null; }
    else if (!adqPar || adqPar.s[0] !== s[0] || adqPar.s[1] !== s[1]) {
      clearTimeout(adqPar?.t);
      adqPar = { s, t: setTimeout(() => { adqPar = null; paralela = { pag: c.pag, s }; v.redibujar(); }, 450) };
    }
    if (!rastreo || typeof c?.tipo !== "number" || c.tipo > 2) {
      clearTimeout(adquiriendo?.t);
      adquiriendo = null;
      return;
    }
    if (adquiriendo && dist(adquiriendo.pt, c.pt) < 1e-6) return;
    clearTimeout(adquiriendo?.t);
    adquiriendo = { pt: c.pt, t: setTimeout(() => {
      adquiriendo = null;
      if (rastro.some((q) => q.pag === c.pag && dist(q.pt, c.pt) < 1e-6)) return;
      rastro = [...rastro, { pag: c.pag, pt: c.pt }].slice(-4);
      v.redibujar();
    }, 350) };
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
        adquirir(c);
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
    // Escribiendo una nota: un clic fuera la termina (con el dedo se puede mover la hoja).
    if (edicion) { if (tactil) return false; confirmarNota(); return true; }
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
    // Nota de texto: se empieza a escribir al soltar (arrastrando, el cuadro toma ese ancho).
    if (herr === "texto") {
      curso = nueva(c.pag, [c.pt]);
      gesto = { x, y, texto: true };
      return true;
    }
    // Resaltar una zona y la lupa de detalle se arrastran también con el dedo.
    if (tactil && T[herr].caja && T[herr].sinLupa && !curso) {
      gesto = { x, y, tactil: false };
      seguir(x, y, true);
      enCola(async () => { const q = await apuntar(x, y, true, 5000); if (q) marcar(q); });
      return true;
    }
    gesto = { x, y, tactil };
    // Con el dedo se afina mirando la lupa y se marca al levantarlo.
    if (tactil) seguir(x, y, true);
    else enCola(async () => { const q = await apuntar(x, y, false, 5000); if (q) marcar(q); });
    return true;
  }

  function mover(e) {
    if (herr === "seltexto") return; // de eso se ocupa la selección de texto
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
    if (g.vertice === 2 && a.tipo === "distancia") {
      lista = lista.map((o) => (o === a ? { ...a, desfase: desfaseHasta(a.pts, c.pt) } : o));
      return;
    }
    if (g.vertice === 2 && esCaja(a)) {
      lista = lista.map((o) => (o === a ? { ...a, punta: c.pt } : o));
      return;
    }
    if (g.vertice != null && esCaja(a)) pts = [g.antes.pts[0], c.pt];
    else if (g.vertice != null) pts = g.antes.pts.map((q, i) => (i === g.vertice ? c.pt : q));
    else {
      const q = v.aHoja(c.x, c.y, g.pag).pt, dx = q[0] - g.desde[0], dy = q[1] - g.desde[1];
      pts = g.antes.pts.map((o) => [o[0] + dx, o[1] + dy]);
    }
    const b = a.tipo === "detalle" ? sujetar({ ...a, pts }) : esCaja(a) && g.vertice != null ? { ...a, pts, auto: false } : { ...a, pts };
    lista = lista.map((o) => (o === a ? b : o));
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
    if (g.texto) {
      // Al soltar, en el mismo gesto: así en el iPhone se abre el teclado.
      const a = curso;
      curso = siguiente = cursor = null;
      if (!a) return;
      if (Math.hypot(x - g.x, y - g.y) > 8) {
        a.pts.push(v.aHoja(x, y, a.pag).pt);
        const k = cajaTexto({ ...a, auto: false });
        a.pts = [k.esquinas[0], k.esquinas[2]];
        a.auto = false;
      } else a.auto = true;
      return escribir(a);
    }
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

  /** Puntos que se pueden arrastrar de la elegida. La nota con cuadro, solo la
   *  esquina de abajo a la derecha: cambia el ancho (y el alto mínimo). */
  const asas = (s) => s.tipo === "distancia" && s.pts.length === 2 ? [...s.pts, centro(lineaDeCota(s))] // la tercera mueve la línea de cota
    : esCaja(s) ? [null, cajaTexto(s, efectivos(s).tam, s.giro ?? v.giro(s.pag)).esquinas[2], s.punta] // esquina y punta de la directriz
    : A_MANO.includes(s.tipo) ? [s.pts[0], s.pts[s.pts.length - 1]] : s.pts;

  function tocada(x, y, tactil) {
    const c = v.aHoja(x, y);
    if (!c) return null;
    const r = (tactil ? 20 : 8) / v.cam.z, s = elegida();
    if (s && s.pag === c.pag && (s.pts.length > 1 || esCaja(s)) && !A_MANO.includes(s.tipo)) {
      const i = asas(s).findIndex((q) => q && dist(q, c.pt) < r * 1.2);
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
    if (a.tipo === "tabla") return dentro(tablaDe(a, datosTabla(a), v.giro(a.pag)).esquinas, q);
    if (a.tipo === "detalle") {
      const g = lupaDe(a), en = ([x0, y0, x1, y1]) => q[0] > x0 - r && q[0] < x1 + r && q[1] > y0 - r && q[1] < y1 + r;
      return en(g.zona) || en(g.caja);
    }
    if (esCaja(a)) {
      const k = cajaTexto(a, tm, a.giro ?? v.giro(a.pag)).esquinas, l = directriz(a, k);
      if (l && aSegmento(q, l[0], l[1]) < r) return true;
      return dentro(k, q) || k.some((e, i) => aSegmento(q, e, k[(i + 1) % 4]) < r);
    }
    if (a.tipo === "texto") {
      const g = v.giro(a.pag), dx = q[0] - p[0][0], dy = q[1] - p[0][1], L = a.texto.split("\n");
      const u = dx * Math.cos(g) + dy * Math.sin(g), w = dx * Math.sin(g) - dy * Math.cos(g);
      return u > -r && u < Math.max(...L.map((s) => s.length)) * tm * 0.55 + r && w > -r && w < L.length * tm * 1.25 + r;
    }
    if (a.tipo === "distancia" && a.desfase) {
      const [C, D] = lineaDeCota(a);
      return aSegmento(q, C, D) < r || aSegmento(q, p[0], C) < r || aSegmento(q, p[1], D) < r;
    }
    if (a.tipo === "area" && dist(centro(p), q) < tm * 1.5) return true;
    const cierra = ["area", "rect", "nube", "nubep"].includes(a.tipo), k = a.tipo === "rect" ? esquinas(p) : esNube(a) ? contornoNube(a) : a.tipo === "arco" ? puntosArco(p) : p;
    const e = r + (a.tipo === "marcador" ? a.grosor / 2 : esNube(a) ? a.arco * 0.3 : 0);
    if (k.length === 1) return dist(k[0], q) < e;
    for (let i = 1; i < k.length + (cierra ? 1 : 0); i++) if (aSegmento(q, k[i - 1], k[i % k.length]) < e) return true;
    return false;
  }

  // ---------- Dibujo ----------

  /** En pantalla, letras, números de conteo y rótulos van a su tamaño de verdad, como
   *  en el PDF guardado (antes se agrandaban de lejos y no coincidían al exportar).
   *  Las líneas, eso sí, nunca por debajo de 1 px (como en cualquier visor de PDF).
   *  `fina`: de cerca las líneas no engordan (1,5 px como mucho) y los rótulos de las
   *  medidas no pasan de 15 px, para no tapar el plano que se usa de referencia. */
  function efectivos(a, fina = anotFinas) {
    const z = v.cam.z;
    // La tabla es parte del plano; e imprimiendo (o la hoja como imagen) no cuenta la vista.
    if (a.tipo === "tabla" || imprimiendo) return { w: a.grosor, tam: a.tam, min: 0 };
    // Las notas con cuadro llevan el borde que se eligió (las finas no lo adelgazan).
    if (esCaja(a)) return { w: Math.max(a.grosor, 1 / z), tam: a.tam, min: 0 };
    const r = { w: Math.max(a.grosor, 1 / z), tam: a.tam, min: 0 };
    if (fina && a.tipo !== "marcador") r.w = Math.min(r.w, 1.5 / z);
    if (fina && a.tipo !== "texto") r.tam = Math.min(r.tam, (a.tipo === "conteo" ? 16 : 15) / z);
    return r;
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

  /** Pasa el trazado al lienzo y devuelve su caja en pantalla. */
  function trazar(ctx, d, S) {
    const c = [Infinity, Infinity, -Infinity, -Infinity];
    ctx.beginPath();
    for (const [o, ...n] of d) {
      const q = [];
      for (let i = 0; i < n.length; i += 2) {
        const [x, y] = S(n[i], n[i + 1]);
        q.push(x, y);
        c[0] = Math.min(c[0], x); c[1] = Math.min(c[1], y); c[2] = Math.max(c[2], x); c[3] = Math.max(c[3], y);
      }
      if (o === "h") ctx.closePath();
      else if (o === "m") ctx.moveTo(...q);
      else if (o === "l") ctx.lineTo(...q);
      else ctx.bezierCurveTo(...q);
    }
    return c;
  }

  /** `velo`: opacidad de todo (lo que se está dibujando va a medias para no tapar
   *  las líneas que hay que seguir ni los puntos que hay que pinchar). */
  function pintarUna(ctx, a, num, fina = anotFinas, velo = 1) {
    const g = v.giro(a.pag), z = v.cam.z * v.dpr, S = (x, y) => v.aPantalla(a.pag, [x, y]);
    // Finas, los rellenos y el fondo de los rótulos dejan ver el plano de debajo.
    const veo = fina && a.tipo !== "tabla" && !esCaja(a) ? (a.tipo === "conteo" ? 0.8 : 0.55) : 1;
    for (const t of trazos(a, { giro: g, num, ...efectivos(a, fina), tabla: a.tipo === "tabla" ? datosTabla(a) : undefined })) {
      ctx.save();
      if (t.t === "Z" && imprimiendo) { /* el recuadro ampliado necesita la vista */ } else if (t.t === "Z") {
        const caja = trazar(ctx, t.d, S), [zx, zy] = S(...t.de), [cx, cy] = S(...t.a), d = v.dpr;
        ctx.clip();
        v.conCamara(t.k, zx / d, zy / d, cx / d, cy / d, () => {
          v.pintarHojas();
          nitido(ctx, "d" + a.id, a.pag, [Math.max(0, caja[0]), Math.max(0, caja[1]), Math.min(lienzo.width, caja[2]), Math.min(lienzo.height, caja[3])]);
        });
      } else if (t.t === "P") {
        trazar(ctx, t.d, S);
        if (t.mult) ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = t.alfa;
        ctx.lineCap = ctx.lineJoin = "round";
        if (t.relleno) { ctx.fillStyle = t.relleno; ctx.globalAlpha = t.alfa * (t.mult ? 1 : veo) * velo; ctx.fill(); }
        if (t.trazo) {
          ctx.globalAlpha = t.alfa * (veo < 1 ? 0.85 : 1) * velo;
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
        if (t.fondo) { ctx.globalAlpha = veo * velo; ctx.fillStyle = "#ffffff"; ctx.fillRect(x - s * 0.18, -s * 0.85, w + s * 0.36, s * 1.1); }
        ctx.globalAlpha = velo;
        ctx.fillStyle = t.color;
        ctx.fillText(t.texto, x, 0);
      }
      ctx.restore();
    }
  }

  /** Solo las anotaciones, con su grosor y letra de verdad (para imprimir o
   *  guardar la hoja como imagen; las lupas de detalle quedan con su marco). */
  function pintarAnotaciones(ctx, pag) {
    imprimiendo = true;
    try { for (const o of lista) if (o.pag === pag) pintarUna(ctx, o, numeros().get(o.id), false); } finally { imprimiendo = false; }
  }

  function pintarTodas(ctx) {
    const [a, b] = v.visibles(), n = numeros();
    // Las lupas de detalle, encima de todo (como en el generador de reportes).
    const orden = [...lista.filter((o) => o.tipo !== "detalle"), ...lista.filter((o) => o.tipo === "detalle")];
    for (const o of orden) if (o.pag >= a && o.pag <= b && o.id !== edicion?.a.id) pintarUna(ctx, o, n.get(o.id));
    // La nota que se escribe la enseña el cuadro editable; aquí solo su directriz.
    if (edicion?.a.punta) {
      const d = borrador(), l = directriz(d, cajaTexto(d, efectivos(d).tam, d.giro).esquinas);
      if (l) pintarUna(ctx, { tipo: "flecha", pag: d.pag, pts: l, color: d.borde ?? d.color, grosor: d.grosor, tam: d.tam }, undefined, false);
    }
    for (const k of nitidos.keys()) {
      if (k !== "lupa" && k !== "d0" && !lista.some((o) => "d" + o.id === k)) { nitidos.get(k).bmp.close(); nitidos.delete(k); }
    }
    if (!curso) return;
    const pts = !curso.libre && !curso.colocando && cursor?.pag === curso.pag ? [...curso.pts, cursor.pt] : curso.pts;
    if (pts.length < 2 && !curso.libre) return;
    // Lo que se está dibujando, siempre fino y a media transparencia: hay que ver
    // bien el plano para seguirlo y pinchar sus puntos.
    const vista = curso.tipo === "llamada" ? { ...curso, tipo: "flecha", pts: [pts[1], puntaDe(curso, pts[1])] } : curso.colocando ? { ...curso, desfase: cursor?.pag === curso.pag ? desfaseHasta(curso.pts, cursor.pt) : 0 } : curso.tipo === "detalle" ? colocar({ ...curso, pts }) : curso.tipo === "texto" ? { ...curso, pts, auto: false, borde: curso.borde ?? "#7b8794" } : { ...curso, pts };
    pintarUna(ctx, vista, undefined, true, curso.tipo === "detalle" ? 1 : 0.45);
  }

  function pintar(ctx) {
    if (!v.doc) return;
    pintarTodas(ctx);
    colocarNota(); // al mover o ampliar la hoja, el cuadro que se escribe la sigue
    const s = elegida(), d = v.dpr;
    if (s) {
      ctx.save();
      ctx.lineWidth = 2 * d;
      ctx.strokeStyle = "#0b5cd5";
      ctx.fillStyle = "#ffffff";
      for (const [i, q] of asas(s).entries()) {
        if (!q) continue;
        const [x, y] = v.aPantalla(s.pag, q);
        ctx.beginPath();
        // El recuadro de la lupa se mueve con su punto amarillo.
        if (s.tipo === "detalle" && i === 2) { ctx.save(); ctx.fillStyle = "#f4c84a"; ctx.strokeStyle = "#ffffff"; ctx.arc(x, y, 7 * d, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); continue; }
        ctx.rect(x - 5 * d, y - 5 * d, 10 * d, 10 * d);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    pintarRastro(ctx);
    if (!cursor || (herr === "mano" && gesto?.vertice == null)) return;
    if (lupa && !T[herr].libre && !T[herr].sinLupa) pintarLupa(ctx);
    else marcaIman(ctx);
  }

  /** Puntos rastreados: una cruz pequeña en cada uno. */
  function pintarRastro(ctx) {
    const d = v.dpr;
    ctx.save();
    ctx.strokeStyle = "#0e9f4f";
    ctx.lineWidth = 1.5 * d;
    ctx.beginPath();
    for (const q of rastro) {
      const [x, y] = v.aPantalla(q.pag, q.pt);
      ctx.moveTo(x - 5 * d, y); ctx.lineTo(x + 5 * d, y); ctx.moveTo(x, y - 5 * d); ctx.lineTo(x, y + 5 * d);
    }
    ctx.stroke();
    if (paralela && curso) {
      // La línea cogida como referencia para el paralelo, remarcada y con su signo.
      const [a, b] = paralela.s.map((q) => v.aPantalla(paralela.pag, q));
      ctx.lineWidth = 3 * d;
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#0e9f4f";
      ctx.font = `bold ${14 * d}px sans-serif`;
      // (a un cuarto de la línea: en el centro suele estar el rótulo de su medida)
      ctx.fillText("∥", a[0] + (b[0] - a[0]) * 0.25 + 6 * d, a[1] + (b[1] - a[1]) * 0.25 - 6 * d);
    }
    ctx.restore();
  }

  /** Marca según a qué se ha pegado el cursor, como en un programa de CAD. */
  function marcaIman(ctx) {
    if (cursor?.tipo === "guia") {
      // Líneas de alineación punteadas, que siguen un poco más allá del cursor.
      const d = v.dpr, [x, y] = v.aPantalla(cursor.pag, cursor.pt);
      ctx.save();
      ctx.strokeStyle = "#0e9f4f";
      ctx.lineWidth = d;
      ctx.setLineDash([4 * d, 4 * d]);
      ctx.beginPath();
      for (const o of cursor.guias) {
        const [ox, oy] = v.aPantalla(cursor.pag, o), l = Math.hypot(x - ox, y - oy) || 1, m = 60 * d;
        ctx.moveTo(ox, oy);
        ctx.lineTo(x + ((x - ox) / l) * m, y + ((y - oy) / l) * m);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5 * d;
      ctx.beginPath();
      // Una cruz pequeña en el punto del que sale cada alineación.
      for (const o of cursor.guias) { const [ox, oy] = v.aPantalla(cursor.pag, o); ctx.moveTo(ox - 4 * d, oy); ctx.lineTo(ox + 4 * d, oy); ctx.moveTo(ox, oy - 4 * d); ctx.lineTo(ox, oy + 4 * d); }
      ctx.stroke();
      ctx.lineWidth = 2 * d;
      ctx.beginPath();
      ctx.moveTo(x - 5 * d, y - 5 * d); ctx.lineTo(x + 5 * d, y + 5 * d); ctx.moveTo(x + 5 * d, y - 5 * d); ctx.lineTo(x - 5 * d, y + 5 * d);
      ctx.stroke();
      if (cursor.par) { ctx.fillStyle = "#0e9f4f"; ctx.font = `bold ${15 * d}px sans-serif`; ctx.fillText(cursor.par, x + 9 * d, y - 9 * d); }
      ctx.restore();
      return;
    }
    if (typeof cursor?.tipo !== "number") return;
    const d = v.dpr, [x, y] = v.aPantalla(cursor.pag, cursor.pt), r = 7 * d;
    ctx.save();
    ctx.strokeStyle = "#0e9f4f";
    ctx.lineWidth = 2.5 * d;
    ctx.beginPath();
    if (cursor.tipo === 0) ctx.rect(x - r, y - r, 2 * r, 2 * r); // extremo
    else if (cursor.tipo === 1) { ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); } // cruce
    else if (cursor.tipo === 2) { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); } // punto medio
    else if (cursor.tipo === 4) { ctx.moveTo(x - r, y - r); ctx.lineTo(x - r, y + r); ctx.lineTo(x + r, y + r); ctx.moveTo(x - r, y); ctx.lineTo(x, y); ctx.lineTo(x, y + r); } // perpendicular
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
    enLupa = true;
    v.conCamara(LUPA_AUMENTO, x, y, cx, cy, () => {
      v.pintarHojas();
      nitido(ctx, "lupa", cursor.pag, [(cx - r) * d, (cy - r) * d, (cx + r) * d, (cy + r) * d], r * d * 0.7);
      pintarTodas(ctx);
      pintarRastro(ctx);
      marcaIman(ctx);
    });
    enLupa = false;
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
  }

  // ---------- Imagen nítida de las ampliaciones ----------

  // El ampliador del cursor y las lupas de detalle piden al motor su trozo de
  // hoja a la resolución a la que se ven; mientras llega, se estira lo que haya.
  const nitidos = new Map(), pidiendo = new Set();
  let enLupa = false;

  /** Pinta (y si hace falta, pide) la parte de la hoja `pag` que cae en `caja`
   *  (píxeles de pantalla), con la cámara del momento. */
  function nitido(ctx, clave, pag, caja, margen = 0) {
    const [ox, oy] = v.origen(pag), zoom = v.cam.z * v.dpr, [w, h] = v.tam(pag), D = nitidos.get(clave);
    if (D?.pag === pag && D.vista === v.vista) {
      const k = zoom / D.zoom;
      if (k > 0.25 && k < 4) ctx.drawImage(D.bmp, ox + D.x * k, oy + D.y * k, D.bmp.width * k, D.bmp.height * k);
    }
    if (enLupa && clave !== "lupa") return; // dentro del ampliador se ven más pequeñas: no se piden
    const W = Math.ceil(w * zoom), H = Math.ceil(h * zoom);
    const corte = (m) => [Math.max(0, Math.floor(caja[0] - ox - m)), Math.max(0, Math.floor(caja[1] - oy - m)), Math.min(W, Math.ceil(caja[2] - ox + m)), Math.min(H, Math.ceil(caja[3] - oy + m))];
    const [x0, y0, x1, y1] = corte(0);
    if (x1 - x0 < 2 || y1 - y0 < 2 || pidiendo.has(clave)) return;
    if (D?.pag === pag && D.zoom === zoom && D.finas === v.finas && D.vista === v.vista && x0 >= D.x && y0 >= D.y && x1 <= D.x + D.bmp.width && y1 <= D.y + D.bmp.height) return;
    const [a, b, c, e] = corte(margen), doc = v.doc, finas = v.finas, vista = v.vista;
    pidiendo.add(clave);
    v.geo({ tipo: "pintar", pagina: pag, zoom, x: a, y: b, w: c - a, h: e - b, finas, comparar: v.comparando }).then((r) => {
      pidiendo.delete(clave);
      if (!r.bitmap) return;
      if (v.doc !== doc) return r.bitmap.close();
      nitidos.get(clave)?.bmp.close();
      nitidos.set(clave, { pag, zoom, finas, vista, x: a, y: b, bmp: r.bitmap });
      v.redibujar();
    });
  }

  // ---------- Lupa de detalle ----------

  /** Deja el recuadro ampliado dentro de la hoja: fuera no se vería en el PDF. */
  function sujetar(a) {
    const g = lupaDe(a), [w, h] = v.tam(a.pag);
    const [p0, p1] = [[g.caja[0], g.caja[1]], [g.caja[2], g.caja[3]]].map((q) => v.enVista(a.pag, q)), [u, t] = v.enVista(a.pag, g.C);
    const dentroDe = (x, m, L) => (m >= L ? L / 2 : cota(x, m / 2, L - m / 2));
    const c = v.deVista(a.pag, dentroDe(u, Math.abs(p1[0] - p0[0]), w), dentroDe(t, Math.abs(p1[1] - p0[1]), h));
    return { ...a, pts: [a.pts[0], a.pts[1], c] };
  }

  /** Primer sitio del recuadro: al lado de la zona, donde quepa. */
  function colocar(a) {
    const g = lupaDe({ ...a, pts: a.pts.slice(0, 2) }), [w, h] = v.tam(a.pag);
    const [p0, p1] = [[g.zona[0], g.zona[1]], [g.zona[2], g.zona[3]]].map((q) => v.enVista(a.pag, q));
    const u0 = Math.min(p0[0], p1[0]), u1 = Math.max(p0[0], p1[0]), t0 = Math.min(p0[1], p1[1]), t1 = Math.max(p0[1], p1[1]);
    const W = g.circ ? 2 * g.R * g.k : (u1 - u0) * g.k, H = g.circ ? 2 * g.R * g.k : (t1 - t0) * g.k, aire = Math.max(12, 0.02 * w);
    let pos = [u1 + aire + W / 2, (t0 + t1) / 2];
    if (pos[0] + W / 2 > w) pos = [u0 - aire - W / 2, pos[1]];
    if (pos[0] - W / 2 < 0) pos = [(u0 + u1) / 2, t1 + aire + H / 2];
    if (pos[1] + H / 2 > h) pos = [(u0 + u1) / 2, t0 - aire - H / 2];
    return sujetar({ ...a, pts: [a.pts[0], a.pts[1], v.deVista(a.pag, ...pos)] });
  }

  // ---------- Nubes de revisión ----------

  // Tamaño de los arcos, en milímetros de papel. De entrada, según el tamaño de la hoja.
  const ARCOS = [2, 3, 5, 8, 12, 20], MM = 72 / 25.4;
  const masCerca = (x) => ARCOS.reduce((m, y) => (Math.abs(y - x) < Math.abs(m - x) ? y : m));
  const arcoDeHoja = (p) => masCerca(Math.max(...v.tam(p)) / MM / 70) * MM;

  // ---------- Medida escrita, como en CAD ----------

  /** "3,5" en la dirección del cursor · "3,5<45" con ángulo · "4x3" en cada eje. */
  function escrita() {
    const s = $("medida").value.trim().toLowerCase().replace(/,/g, ".");
    if (!s || !curso?.pts.length) return false;
    const a = curso, u = origen(a) ?? a.pts[0], g = v.giro(a.pag), k = 1 / a.escala.porPt, [co, si] = [Math.cos(g), Math.sin(g)];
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
    if (edicion) {
      // Escribiendo una nota (con el foco en el panel): Esc termina; lo demás no son atajos.
      if (e.key === "Escape") { confirmarNota(); return true; }
      return false;
    }
    if (!v.doc) return false;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === "z") { if (e.shiftKey) rehacer(); else deshacer(); return true; }
    if (c && k === "y") { rehacer(); return true; }
    if (c && k === "s") { guardar(); return true; }
    const f = { F3: "iman", F8: "orto", F10: "polar", F11: "rastreo" }[e.key];
    if (f) { conmutar(f); return true; }
    if (c || e.altKey) return false;
    if (e.key === "Escape") {
      rastro = []; paralela = null;
      quitados = null;
      if (curso) { curso = null; $("medida").value = ""; refrescar(); }
      else if (sel) { sel = null; refrescar(); }
      else if (herr !== "mano") elegir("mano");
      return true;
    }
    if (e.key === "Enter" && curso) { if (!escrita()) terminar(); return true; }
    if (e.key === "Enter" && !curso && elegida()?.tipo === "texto") { escribir(elegida(), true); return true; }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (curso) deshacer(); else if (sel) borrar(); else return false;
      return true;
    }
    if (curso && k === "c" && !e.shiftKey && cerrar()) return true;
    if (curso && k === "u" && !e.shiftKey) { deshacer(); return true; }
    if (curso?.escala && !curso.libre && /^[\d,.]$/.test(e.key)) {
      $("medida").focus();
      $("medida").value += e.key;
      return true;
    }
    if (e.shiftKey) return false; // Mayús+letra: atajos de la aplicación
    const h = Object.keys(T).find((n) => T[n].k === k);
    if (h) elegir(h);
    return !!h;
  }

  // ---------- Guardar y exportar ----------

  /** Anotaciones en el formato de `motor::lote`. */
  function enLote() {
    const L = [], n = numeros(), N = (x) => +x.toFixed(3);
    for (const a of lista) {
      const e = a.escala ?? PAPEL, g = v.giro(a.pag), tb = a.tipo === "tabla" ? datosTabla(a) : undefined;
      const pts = a.tipo === "resalte" ? esquinas(a.pts) : tb ? tablaDe(a, tb, g).esquinas : esNube(a) ? contornoNube(a) : a.tipo === "arco" ? puntosArco(a.pts) : a.pts;
      const texto = tb ? tb.filas.map((f) => `${f.nombre}: ${f.x}`).join(" · ") : a.tipo === "arco" ? `${a.grupo || "Arco"}: ${numero(largoArco(a.pts) * e.porPt, e.unidad)} ${e.unidad}` : a.texto;
      L.push(["A", a.pag, SUBTIPO[a.tipo], rgb(a.color), limpio(texto), limpio(a.grupo), NOMBRE[a.tipo] ? a.tipo : "-", e.porPt, e.unidad, e.nombre, n.get(a.id) ?? 0, pts.flat().map(N).join(",")]);
      for (const t of trazos(a, { giro: g, num: n.get(a.id), tabla: tb })) {
        if (t.t === "P") L.push(["P", t.trazo ? rgb(t.trazo) : "-", N(t.w), t.dash ? t.dash.map(N).join(",") : "-", t.relleno ? rgb(t.relleno) : "-", t.alfa, t.mult ? 1 : 0, t.d.map(([o, ...q]) => [o, ...q.map(N)].join(" ")).join(" ")]);
        else if (t.t === "Z") L.push(["Z", [t.k, t.a[0] - t.k * t.de[0], t.a[1] - t.k * t.de[1]].map(N).join(","), t.d.map(([o, ...q]) => [o, ...q.map(N)].join(" ")).join(" ")]);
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

  /** Suma por grupo (medida tipo); `pag` limita a una hoja. */
  function totales(pag = null) {
    const m = new Map();
    for (const a of mediciones()) {
      if (pag != null && a.pag !== pag) continue;
      const { v: x, u } = valor(a), clase = familia(a.tipo), k = `${clase}|${a.grupo}|${u}`;
      const t = m.get(k) ?? { grupo: a.grupo || (a.tipo === "area" ? "Áreas" : "Longitudes"), nombre: a.grupo ?? "", clase, u, x: 0, n: 0, color: a.color };
      t.x += x;
      t.n++;
      m.set(k, t);
    }
    const orden = (t) => { const i = catalogo.findIndex((c) => c.nombre === t.nombre && familia(c.herr) === t.clase); return i < 0 ? 1e9 : i; };
    return [...m.values()].sort((a, b) => orden(a) - orden(b));
  }

  // ---------- Tabla de totales en la hoja ----------

  /** Filas de una tabla de totales: se recalculan cada vez, así siempre está al día. */
  function datosTabla(a) {
    const todas = a.alcance === "todas";
    return {
      filas: totales(todas ? null : a.pag).map((t) => ({ nombre: t.grupo, n: t.n, x: `${cifra(t.x, t.u)} ${t.u}`, color: t.color, clase: t.clase })),
      sub: todas ? (v.doc && v.doc.n > 1 ? "Todas las hojas" : "") : `Hoja ${a.pag + 1}`,
    };
  }
  /** Letra de la tabla según el tamaño de la hoja: legible al imprimirla. */
  function tamDeTabla(p) {
    const [w, h] = v.tam(p), q = Math.max(w, h) / 110;
    return [1, 1.5, 2, 3, 4, 6, 9, 12, 18, 28, 48].reduce((m, x) => (Math.abs(x - q) < Math.abs(m - q) ? x : m), 9);
  }

  // ---------- Medidas tipo ----------

  const tipoDe = (nombre, h) => (nombre ? catalogo.find((c) => c.nombre === nombre && (!h || familia(c.herr) === familia(h))) : null);
  const guardarCatalogo = () => anotar("catalogo", catalogo);

  /** Deja lista la herramienta de la medida tipo, con su nombre, color y grosor. */
  function usarTipo(m) {
    elegir(m.herr);
    if (m.herr === "conteo") grupoConteo = m.nombre; else grupo = m.nombre;
    color[T[m.herr].clase] = m.color;
    if (m.herr !== "conteo") grosor = m.grosor ?? grosor;
    if (estrecha()) $("panel").hidden = true; // en el móvil el panel tapa la hoja
    v.avisar(`${m.nombre}: ${T[m.herr].pista}`, 3000);
    refrescar();
  }

  function editarTipo(m = {}) {
    const d = $("dlgTipo"), viejo = catalogo.find((c) => c.id === m.id);
    let h = m.herr ?? "cadena", c = m.color ?? COLORES[catalogo.length % 6];
    const pintar = () => {
      for (const b of $("herrTipo").children) b.setAttribute("aria-pressed", String(b.dataset.h === h));
      for (const b of $("coloresTipo").children) b.setAttribute("aria-pressed", String(b.dataset.c === c));
      $("campoGrosorTipo").hidden = h === "conteo";
    };
    for (const b of $("herrTipo").children) b.onclick = () => { h = b.dataset.h; pintar(); };
    for (const b of $("coloresTipo").children) b.onclick = () => { c = b.dataset.c; pintar(); };
    $("tituloTipo").textContent = viejo ? "Editar medida tipo" : "Nueva medida tipo";
    $("nombreTipo").value = m.nombre ?? "";
    $("grosorTipo").value = String(m.grosor ?? 1);
    $("borrarTipo").hidden = !viejo;
    pintar();
    $("borrarTipo").onclick = () => {
      catalogo = catalogo.filter((x) => x.id !== m.id);
      guardarCatalogo();
      d.close();
      v.avisar(`«${viejo.nombre}» quitada de las medidas tipo. Lo ya medido se queda.`, 4000);
      refrescar();
    };
    $("formTipo").onsubmit = (ev) => {
      ev.preventDefault();
      const nombre = $("nombreTipo").value.trim().slice(0, 80);
      if (!nombre) return $("nombreTipo").focus();
      if (catalogo.some((x) => x.id !== m.id && x.nombre === nombre && familia(x.herr) === familia(h))) {
        v.avisar(`Ya hay una medida tipo «${nombre}».`, 4000);
        return $("nombreTipo").focus();
      }
      const nuevo = { id: viejo?.id ?? Date.now().toString(36), nombre, herr: h, color: c, grosor: +$("grosorTipo").value || 1 };
      // Cambiarla cambia también lo ya medido con ella, como un material.
      if (viejo) {
        const toca = (a) => NOMBRE[a.tipo] && a.grupo === viejo.nombre && familia(a.tipo) === familia(viejo.herr);
        if (lista.some(toca)) poner(lista.map((a) => (toca(a) ? { ...a, grupo: nombre, color: c, grosor: a.tipo === "conteo" ? a.grosor : nuevo.grosor } : a)));
        if (grupo === viejo.nombre) grupo = nombre;
        if (grupoConteo === viejo.nombre) grupoConteo = nombre;
      }
      catalogo = viejo ? catalogo.map((x) => (x.id === viejo.id ? nuevo : x)) : [...catalogo, nuevo];
      guardarCatalogo();
      d.close();
      if (viejo) refrescar(); else usarTipo(nuevo);
    };
    d.showModal();
    if (!m.nombre) $("nombreTipo").focus();
  }

  function exportarTipos() {
    if (!catalogo.length) return v.avisar("Todavía no hay medidas tipo que exportar.", 4000);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ medidasTipo: catalogo }, null, 1)], { type: "application/json" }));
    a.download = "medidas-tipo.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function importarTipos() {
    const e = document.createElement("input");
    e.type = "file";
    e.accept = ".json,application/json";
    e.onchange = async () => {
      try {
        const L = JSON.parse(await e.files[0].text()).medidasTipo;
        const bien = (L ?? []).filter((m) => typeof m?.nombre === "string" && m.nombre.trim() && familia(m.herr) && /^#[0-9a-f]{6}$/i.test(m.color))
          .map((m, i) => ({ id: Date.now().toString(36) + i, nombre: m.nombre.trim().slice(0, 80), herr: m.herr, color: m.color.toLowerCase(), grosor: cota(+m.grosor || 1, 0.25, 8) }));
        if (!bien.length) return v.avisar("Ese archivo no tiene medidas tipo.", 5000);
        const misma = (a, b) => a.nombre === b.nombre && familia(a.herr) === familia(b.herr);
        catalogo = [...catalogo.filter((c) => !bien.some((b) => misma(b, c))), ...bien];
        guardarCatalogo();
        v.avisar(`${bien.length} medidas tipo importadas.`, 4000);
        refrescar();
      } catch {
        v.avisar("No se pudo leer ese archivo de medidas tipo.", 5000);
      }
    };
    e.click();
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
  // Herramientas agrupadas: cada botón enseña la última que se usó de su grupo y la
  // flechita de la esquina (o mantener pulsado, o el botón derecho) despliega las demás.
  const enGrupo = GRUPOS.map((g, i) => (g.includes(leer("grupos", [])[i]) ? leer("grupos", [])[i] : g[0]));
  const delGrupo = (h) => GRUPOS.findIndex((g) => g.includes(h));
  const botonesG = GRUPOS.map((g, i) => {
    if (SEPARA.has(i)) barra.append(crear("hr"));
    const caja = crear("div", "grupoH");
    barra.append(caja);
    let reloj = 0, largo = false;
    const b = boton("", () => { if (!largo) elegir(herr === b.dataset.h ? "mano" : b.dataset.h); });
    caja.append(b);
    if (g.length < 2) return b;
    const f = boton("", () => desplegar(i));
    f.className = "desplegar";
    f.dataset.tiene = g.join(" ");
    f.setAttribute("aria-haspopup", "menu");
    f.setAttribute("aria-expanded", "false");
    f.setAttribute("aria-label", `Más herramientas: ${g.map((h) => T[h].n.toLowerCase()).join(", ")}`);
    f.tabIndex = -1;
    caja.append(f);
    b.addEventListener("contextmenu", (e) => { e.preventDefault(); desplegar(i, false); });
    // Con el dedo: mantener pulsado despliega el grupo (y el toque no elige).
    b.addEventListener("pointerdown", (e) => { largo = false; if (e.pointerType !== "mouse") reloj = setTimeout(() => { largo = true; desplegar(i, false); }, 450); });
    for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, () => clearTimeout(reloj));
    return b;
  });
  function enseñar(i, h) {
    const b = botonesG[i], t = `${T[h].n} (${T[h].k.toUpperCase()})`;
    b.innerHTML = icono(h);
    b.dataset.h = h;
    b.title = t;
    b.setAttribute("aria-label", t);
  }
  GRUPOS.forEach((g, i) => enseñar(i, enGrupo[i]));
  function desplegar(i, alternar = true) {
    const f = botonesG[i].nextElementSibling;
    if (!alternar && menuDe === f) return;
    abrirMenu(f, null, () => GRUPOS[i].map((h) => [T[h].n, herr === h, () => elegir(h), true, h, T[h].k.toUpperCase(), h]));
    // En la barra del costado, el grupo se abre a la derecha del botón.
    if (!estrecha()) {
      const r = botonesG[i].getBoundingClientRect(), m = $("menu");
      m.style.left = r.right + 10 + "px";
      m.style.top = Math.min(innerHeight - m.offsetHeight - 8, r.top - 6) + "px";
      m.style.bottom = "auto";
    }
  }
  barra.append(crear("hr"));
  enBarra("deshacer", "Deshacer (Ctrl+Z)", deshacer).id = "deshacer";
  enBarra("rehacer", "Rehacer (Ctrl+Y)", rehacer).id = "rehacer";

  const tipoActual = () => elegida()?.tipo ?? herr;
  const claseActual = () => T[tipoActual()].clase;
  for (const c of COLORES) {
    const b = boton("", () => {
      // En el móvil se ve solo el color elegido: tocarlo despliega los demás.
      const cs = $("colores");
      if (estrecha() && !cs.classList.contains("abierto")) { cs.classList.add("abierto"); return; }
      cs.classList.remove("abierto");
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
    const t = b.cloneNode();
    t.type = "button";
    $("coloresTipo").append(t);
  }
  for (const b of $("herrTipo").children) b.insertAdjacentHTML("afterbegin", icono(b.dataset.h));
  $("guardarTipo").innerHTML = icono("estrella");
  $("guardarTipo").onclick = () => {
    const s = elegida(), t = tipoActual();
    editarTipo({ nombre: (s ? s.grupo : t === "conteo" ? grupoConteo : grupo) || "", herr: t === "distancia" ? "distancia" : familia(t) === "lin" ? "cadena" : t, color: s?.color ?? color[claseActual()], grosor: s?.grosor ?? grosor });
  };
  $("nuevoTipo").onclick = () => editarTipo();
  $("cerrarTipo").onclick = () => $("dlgTipo").close();
  $("exportarTipos").onclick = exportarTipos;
  $("importarTipos").onclick = importarTipos;
  $("ponerTabla").onclick = () => { if (estrecha()) $("panel").hidden = true; elegir("tabla"); };
  for (const [b, x] of [["tablaHoja", "hoja"], ["tablaTodas", "todas"]]) {
    $(b).onclick = () => { alcance = x; const s = elegida(); if (s?.tipo === "tabla") sustituir({ ...s, alcance: x }); else refrescar(); };
  }
  const alCambiar = (n, f) => { $(n).onchange = (e) => { f(e.target, elegida()); lienzo.focus(); }; };
  alCambiar("grosor", (e, s) => {
    const n = +e.value, t = tipoActual();
    if (t === "marcador") anchoMarca = n; else if (t === "detalle") grosorDetalle = n; else grosor = n;
    if (s) sustituir({ ...s, grosor: n });
  });
  // Lupa de detalle: forma, aumento y guías (editan la elegida, si hay).
  const deLupa = (cambio) => { const s = elegida(); if (s?.tipo === "detalle") sustituir(sujetar({ ...s, ...cambio })); else refrescar(); };
  for (const [b, f] of [["formaRect", "rect"], ["formaCirculo", "circulo"]]) {
    $(b).innerHTML = icono(b);
    $(b).onclick = () => { forma = f; deLupa({ forma: f }); };
  }
  $("aumento").oninput = (e) => { aumento = +e.target.value; $("verAumento").textContent = "×" + aumento; deLupa({ aumento }); };
  alCambiar("guias", (e) => { conGuias = e.checked; deLupa({ guias: conGuias }); });
  alCambiar("tamTexto", (e, s) => {
    const n = +e.value;
    if (tipoActual() === "tabla") tamTabla = n; else tam = n;
    if (s) sustituir({ ...s, tam: n });
  });
  alCambiar("desfase", (e, s) => {
    desplazar = e.checked;
    anotar("desplazar", desplazar);
    if (s?.tipo === "distancia") sustituir({ ...s, desfase: e.checked ? s.tam * 3 : 0 });
    else refrescar();
  });
  $("tamArco").replaceChildren(...ARCOS.map((x) => new Option(`${x} mm`, x)));
  alCambiar("tamArco", (e, s) => { tamArco = +e.value * MM; if (s && esNube(s)) sustituir({ ...s, arco: tamArco }); });
  alCambiar("conNota", (e) => { conNota = e.checked; anotar("conNota", conNota); refrescar(); });
  alCambiar("cotas", (e, s) => { cotas = e.checked; if (s) sustituir({ ...s, cotas }); });
  $("grupo").onchange = (e) => {
    const g = e.target.value.trim(), s = elegida(), ct = tipoActual() === "conteo";
    if (ct) {
      grupoConteo = g || "Elemento";
      // Cada elemento contado conserva su color; uno nuevo estrena otro.
      const deConteo = lista.filter((a) => a.tipo === "conteo"), usados = new Set(deConteo.map((a) => a.color));
      color.contar = deConteo.find((a) => a.grupo === grupoConteo)?.color ?? COLORES.slice(0, 6).find((c) => !usados.has(c)) ?? COLORES[usados.size % 6];
    } else grupo = g;
    // Si el nombre es el de una medida tipo, se toman su color y su grosor.
    const m = tipoDe(g, tipoActual());
    if (m) { color[claseActual()] = m.color; if (!ct) grosor = m.grosor; }
    if (s) sustituir({ ...s, grupo: ct ? grupoConteo : g, color: m ? m.color : ct ? color.contar : s.color, grosor: m && !ct ? m.grosor : s.grosor });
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
  // ---------- Barra de estado (abajo, con iconos como en CAD) ----------

  const NOMBRES = { iman: "Referencia a objetos", orto: "Orto", polar: "Rastreo polar", rastreo: "Rastreo de referencias", anotFinas: "Anotaciones finas", lupa: "Ampliador del cursor" };
  const estados = { iman: () => iman, orto: () => orto, polar: () => polar, rastreo: () => rastreo, anotFinas: () => anotFinas, lupa: () => lupa };
  function conmutar(n) {
    const si = !estados[n]();
    if (n === "iman") iman = si;
    if (n === "rastreo") { rastreo = si; rastro = []; }
    if (n === "lupa") lupa = si;
    if (n === "anotFinas") { anotFinas = si; v.redibujar(); }
    // Orto y polar no van juntos, como en CAD.
    if (n === "orto") { orto = si; if (si) polar = false; }
    if (n === "polar") { polar = si; if (si) orto = false; }
    for (const k of Object.keys(NOMBRES)) anotar(k, estados[k]());
    v.avisar(`${NOMBRES[n]}: ${si ? "activado" : "desactivado"}`, 1500);
    refrescar();
  }
  for (const n of Object.keys(NOMBRES)) $(n).onclick = () => conmutar(n);
  for (const b of document.querySelectorAll("[data-icono]")) b.insertAdjacentHTML("afterbegin", icono(b.dataset.icono));

  // Menús de las flechitas: tipos de punto del imán y ángulo del polar.
  let menuDe = null;
  function cerrarMenu() { $("menu").hidden = true; menuDe?.setAttribute("aria-expanded", "false"); menuDe = null; }
  function abrirMenu(b, titulo, filas) {
    if (menuDe === b) return cerrarMenu();
    cerrarMenu();
    menuDe = b;
    b.setAttribute("aria-expanded", "true");
    const m = $("menu");
    const pintarlo = () => m.replaceChildren(...(titulo ? [crear("p", "", titulo)] : []), ...filas().map(([t, on, f, cierra, ic, tecla, elige]) => {
      const o = boton(t, () => { f(); if (cierra) cerrarMenu(); else { pintarlo(); refrescar(); } });
      if (ic) { o.insertAdjacentHTML("afterbegin", icono(ic)); o.classList.add("conIcono"); }
      if (tecla) o.append(crear("kbd", "", tecla));
      if (elige) { o.dataset.elige = elige; o.classList.toggle("actual", on); }
      o.setAttribute("role", cierra ? "menuitem" : "menuitemcheckbox");
      if (!cierra) o.setAttribute("aria-checked", String(on));
      return o;
    }));
    pintarlo();
    m.hidden = false;
    const r = b.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(innerWidth - m.offsetWidth - 4, r.right - m.offsetWidth)) + "px";
    // Hacia arriba desde la barra de abajo; hacia abajo desde la de arriba.
    const abajo = r.top < innerHeight / 2;
    m.style.top = abajo ? r.bottom + 6 + "px" : "auto";
    m.style.bottom = abajo ? "auto" : innerHeight - r.top + 6 + "px";
  }
  addEventListener("pointerdown", (e) => { if (menuDe && !$("menu").contains(e.target) && !menuDe.contains(e.target)) cerrarMenu(); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && menuDe) cerrarMenu(); });
  const TIPOS = [[1, "Punto final"], [2, "Intersección"], [4, "Punto medio"], [8, "Cercano (sobre la línea)"], [16, "Perpendicular"], [32, "Paralelo (para un momento sobre una línea)"]];
  $("imanMenu").onclick = () => abrirMenu($("imanMenu"), "Referencia a objetos", () => TIPOS.map(([b, t]) => [t, !!(tipos & b), () => {
    tipos ^= b;
    if (!tipos) tipos = b; // al menos uno
    iman = true;
    anotar("tipos2", tipos);
    anotar("iman", true);
  }]));
  $("polarMenu").onclick = () => abrirMenu($("polarMenu"), "Ángulo del rastreo polar", () => [90, 45, 30, 15].map((n) => [`Cada ${n}°`, polar && paso === n, () => {
    paso = n;
    polar = true;
    orto = false;
    anotar("paso", n);
    anotar("polar", true);
    anotar("orto", false);
  }]));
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
    $("rehacer").disabled = curso ? quitados?.a !== curso : !quitados && !futuro.length;
    lienzo.classList.toggle("preciso", herr !== "mano" && herr !== "seltexto");
    lienzo.classList.toggle("texto", herr === "seltexto");
    const pista = s ? T[t].n : curso?.nube ? "Marca dónde va el texto de la nube (Intro: sin nota)." : t === "distancia" && desplazar ? (curso?.colocando ? "Marca por dónde pasa la cota (Intro: sin desplazar)." : "Marca los dos extremos y luego dónde va la cota.") : T[t].pista;
    if ($("pista").textContent !== pista) { $("pista").textContent = pista; mostrarPista(); }

    $("colores").hidden = !k || calibra;
    const c = s?.color ?? color[k];
    for (const b of $("colores").children) b.setAttribute("aria-pressed", String(b.dataset.c === c));
    $("campoLupa").hidden = t !== "detalle";
    const fm = s?.forma ?? forma, au = s?.aumento ?? aumento;
    $("formaRect").setAttribute("aria-pressed", String(fm !== "circulo"));
    $("formaCirculo").setAttribute("aria-pressed", String(fm === "circulo"));
    $("aumento").value = au;
    $("verAumento").textContent = "×" + au;
    $("guias").checked = s ? s.guias !== false : conGuias;
    const op = t === "marcador" ? [6, 12, 20, 32] : [0.5, 1, 2, 4];
    if (+$("grosor").options[0]?.value !== op[0]) $("grosor").replaceChildren(...op.map((x) => new Option(`${String(x).replace(".", ",")} pt`, x)));
    $("grosor").value = s?.grosor ?? (t === "marcador" ? anchoMarca : t === "detalle" ? grosorDetalle : grosor);
    $("campoGrosor").hidden = !k || calibra || ["texto", "llamada", "conteo", "resalte", "tabla"].includes(t);
    $("tamTexto").value = s?.tam ?? (t === "tabla" ? tamTabla ?? tamDeTabla(v.pagina()) : tam);
    $("campoTam").hidden = !["texto", "distancia", "conteo", "tabla", ...CON_COTAS].includes(t);
    $("campoTabla").hidden = t !== "tabla";
    $("tablaHoja").setAttribute("aria-pressed", String((s?.alcance ?? alcance) === "hoja"));
    $("tablaTodas").setAttribute("aria-pressed", String((s?.alcance ?? alcance) === "todas"));
    $("cotas").checked = s ? !!s.cotas : cotas;
    $("campoCotas").hidden = !CON_COTAS.includes(t);
    $("campoArco").hidden = !esNube({ tipo: t });
    if (!$("campoArco").hidden) $("tamArco").value = masCerca((s?.arco ?? tamArco ?? arcoDeHoja(v.pagina())) / MM);
    $("campoNota").hidden = !!s || !esNube({ tipo: t });
    $("conNota").checked = conNota;
    $("campoDesfase").hidden = t !== "distancia";
    $("desfase").checked = s ? !!s.desfase : desplazar;
    $("rotuloGrupo").textContent = t === "conteo" ? "Elemento" : "Grupo";
    $("campoGrupo").hidden = calibra || (k !== "medir" && k !== "contar");
    if (document.activeElement !== $("grupo")) $("grupo").value = s ? s.grupo ?? "" : t === "conteo" ? grupoConteo : grupo;
    const deTipo = catalogo.filter((c) => familia(c.herr) === familia(t)).map((c) => c.nombre);
    $("grupos").replaceChildren(...[...new Set([...deTipo, ...lista.filter((a) => (a.tipo === "conteo") === (t === "conteo")).map((a) => a.grupo).filter(Boolean)])].map((g) => new Option(g)));
    const nom = s ? s.grupo : t === "conteo" ? grupoConteo : grupo;
    $("guardarTipo").hidden = $("campoGrupo").hidden || !familia(t) || !!tipoDe(nom, t);

    const abierta = !!curso && !curso.libre && !curso.colocando && curso.tipo !== "texto";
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
      $("escala").title += " (Mayús+E)";
    }
    for (const n of Object.keys(NOMBRES)) poner(n, estados[n]());
    poner("verPanel", !$("panel").hidden);
    $("polar").title = `Rastreo polar cada ${paso}° (F10)`;
    $("iman").title = `Referencia a objetos: ${TIPOS.filter(([b]) => tipos & b).map(([, t]) => t.split(" ")[0].toLowerCase()).join(", ")} (F3)`;
    if (!$("panel").hidden) pintarPanel();
    // En el móvil la barra de opciones se esconde si no tiene nada que ofrecer.
    $("opciones").classList.toggle("vacia", [...$("opciones").children].every((e) => e.id === "pista" || e.hidden || e.tagName === "DATALIST"));
    v.redibujar();
  }

  // En el móvil la pista flota un momento sobre la hoja en vez de ocupar la barra.
  let relojPista = 0;
  function mostrarPista() {
    const e = $("pista");
    // Tras el repintado: la barra de opciones puede estar apareciendo ahora mismo.
    requestAnimationFrame(() => { e.style.top = Math.round($("vista").getBoundingClientRect().top + 8) + "px"; });
    e.classList.add("visible");
    clearTimeout(relojPista);
    relojPista = setTimeout(() => e.classList.remove("visible"), 4500);
  }

  function pintarPanel() {
    const n = mediciones(), tt = totales();
    $("sinTipos").hidden = !!catalogo.length;
    $("exportarTipos").disabled = !catalogo.length;
    $("catalogo").replaceChildren(...catalogo.map((m) => {
      const f = crear("li"), b = boton("", () => usarTipo(m)), e = boton("✎", () => editarTipo(m)), mu = crear("i");
      const t = tt.find((x) => x.nombre === m.nombre && x.clase === familia(m.herr)), activa = herr !== "mano" && familia(herr) === familia(m.herr) && (herr === "conteo" ? grupoConteo : grupo) === m.nombre;
      mu.style.background = m.color;
      b.className = "usar";
      b.title = `Medir «${m.nombre}» (${T[m.herr].n.toLowerCase()})`;
      b.setAttribute("aria-pressed", String(activa));
      b.innerHTML = icono(m.herr);
      b.prepend(mu);
      b.append(crear("span", "", m.nombre), crear("b", "", t ? `${cifra(t.x, t.u)} ${t.u}` : ""));
      e.className = "editar";
      e.title = `Editar «${m.nombre}»`;
      e.setAttribute("aria-label", e.title);
      f.append(b, e);
      return f;
    }));
    $("excel").disabled = !n.length;
    $("vacio").hidden = !!n.length;
    $("totales").replaceChildren(...tt.map((t) => {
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
    menu: abrirMenu,
    abrir, abajo, mover, arriba, cancelarGesto, salir, tecla, pintar, pintarAnotaciones, refrescar, terminar,
    get herramienta() { return herr; },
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
    estado: () => ({ lista, escalas, herr, curso, cursor, catalogo, sel }), // para las pruebas
    /** Herramientas con su tecla, en el orden de la barra (para la lista de atajos). */
    atajos: () => ORDEN.filter(Boolean).map((h) => [T[h].n, T[h].k.toUpperCase()]),
    enLote,
  };
}
