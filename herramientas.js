// Medir, dibujar, contar y resaltar sobre el plano.
import { PAPEL, PT_M, aSegmento, areaBruta, areaHuecos, bordeNube, cajaFija, cajaTexto, centro, chocan, contorno, contornoNube, cota, dentro, desfaseHasta, directriz, dist, esCaja, esNube, esRaya, ladosDe, largoArco, lineaDeCota, esquinas, fondoDe, fotoDe, grados, lupaDe, mapear, moverVertice, numero, puntosArco, recorrido, renglones, rgb, selloDe, simplificar, sitioRotulo, tablaDe, trazos, valor } from "./geometria.js?v=44";
import { crearInforme, encuadre } from "./informe.js?v=44";

const LUPA_RADIO = 78, LUPA_AUMENTO = 3; // ampliador que sigue al cursor
const COLORES = ["#0b5cd5", "#d3222a", "#0e8a43", "#e07000", "#7a2fc4", "#111111", "#f4c84a", "#ffe600", "#7dea8b"];

// n = nombre, k = tecla, max = puntos con los que acaba, min = mínimo si es abierta
const T = {
  mano: { n: "Mover y seleccionar", k: "v", pista: "Arrastra para moverte. Toca una anotación para editarla." },
  seltexto: { n: "Seleccionar texto", k: "s", pista: "Arrastra sobre el texto para seleccionarlo y copiarlo." },
  recuadro: { n: "Seleccionar con un recuadro", k: "u", sinLupa: true, pista: "Arrastra a la derecha para coger lo que quede dentro; a la izquierda, también lo que toque." },
  distancia: { n: "Distancia", k: "d", clase: "medir", max: 2, pista: "Marca los dos extremos." },
  cadena: { n: "Recorrido de varios tramos", k: "c", clase: "medir", min: 2, pista: "Marca cada vértice y termina con Intro." },
  arco: { n: "Arco por tres puntos", k: "q", clase: "medir", max: 3, pista: "Marca el inicio, un punto de la curva y el final." },
  area: { n: "Área y perímetro", k: "a", clase: "medir", min: 3, pista: "Marca el contorno y cierra en el primer punto." },
  hueco: { n: "Descontar un hueco", k: "⇧p", clase: "medir", min: 3, pista: "Dentro de un área ya medida: arrastra un rectángulo o marca el contorno del hueco." },
  angulo: { n: "Ángulo", k: "⇧a", clase: "medir", max: 3, pista: "Marca un lado, el vértice y el otro lado." },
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
  sello: { n: "Sello", k: "⇧s", clase: "sellar", max: 1, sinLupa: true, pista: "Elige el sello y toca donde quieras ponerlo." },
  foto: { n: "Insertar una foto", k: "⇧f", clase: "insertar", sinLupa: true, pista: "Elige una imagen." },
  subrayado: { n: "Subrayar texto", k: "⇧u", clase: "rayar", pista: "Arrastra sobre el texto que quieras subrayar." },
  tachado: { n: "Tachar texto", k: "⇧t", clase: "rayar", pista: "Arrastra sobre el texto que quieras tachar." },
  marcador: { n: "Marcador fluorescente", k: "h", clase: "resaltar", libre: true, pista: "Pasa el marcador por encima." },
  resalte: { n: "Resaltar una zona", k: "x", clase: "resaltar", max: 2, caja: true, sinLupa: true, pista: "Arrastra sobre la zona." },
  detalle: { n: "Lupa de detalle", k: "z", clase: "detallar", max: 2, caja: true, sinLupa: true, pista: "Arrastra sobre la zona que quieres ampliar." },
  calibrar: { n: "Calibrar", clase: "medir", max: 2, pista: "Marca los extremos de una medida que conozcas." },
};
const GRUPOS = [["mano", "recuadro", "seltexto"], ["distancia", "cadena", "arco", "area", "hueco", "angulo"], ["conteo", "tabla"], ["linea", "polilinea", "flecha", "lapiz"], ["rect", "circulo"], ["texto", "llamada", "foto"], ["nube", "nubep", "sello"], ["marcador", "resalte", "subrayado", "tachado"], ["detalle"]];
/** Tecla de una herramienta tal como se enseña («⇧a» es Mayús+A). */
const teclaDe = (h) => T[h].k.replace("⇧", "Mayús+").replace(/.$/, (c) => c.toUpperCase());
const SEPARA = new Set([1, 3, 6]); // raya antes de estos grupos
const ORDEN = ["mano", "recuadro", "seltexto", "", "distancia", "cadena", "arco", "area", "hueco", "angulo", "conteo", "tabla", "", "linea", "polilinea", "rect", "circulo", "flecha", "lapiz", "texto", "llamada", "foto", "", "nube", "nubep", "sello", "marcador", "resalte", "subrayado", "tachado", "", "detalle"];
// Un solo juego de iconos: rejilla de 24, trazo de 1,6 con puntas redondas, sin
// rellenos ni transparencias (solo puntos pequeños donde hacen falta).
const pto = (x, y, r = 1.15) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ICONOS = {
  // Herramientas
  mano: '<path d="M6.5 4.5l11 6.6-4.9 1.5-2.6 4.9z"/>',
  seltexto: '<path d="M9 4.5c1.8 0 3 .9 3 2.6v9.8c0 1.7 1.2 2.6 3 2.6M15 4.5c-1.8 0-3 .9-3 2.6M9 19.5c1.8 0 3-.9 3-2.6M10 12h4"/>',
  recuadro: '<rect x="4.5" y="5.5" width="15" height="13" rx=".5" stroke-dasharray="3 2.6"/>',
  distancia: '<path d="M4 8v8M20 8v8M4 12h16M7 10l-3 2 3 2M17 10l3 2-3 2"/>',
  cadena: `<path d="M4.5 17.5l5-9 5 6 5-8"/>${pto(4.5, 17.5, 1.9)}${pto(9.5, 8.5, 1.9)}${pto(14.5, 14.5, 1.9)}${pto(19.5, 6.5, 1.9)}`,
  arco: `<path d="M5 16.5a7 7 0 0 1 14 0"/>${pto(5, 16.5, 1.9)}${pto(12, 9.5, 1.9)}${pto(19, 16.5, 1.9)}`,
  hueco: '<path d="M4 4.5h16v15H4z"/><path d="M9 9h6.5v6H9z" stroke-dasharray="2.2 1.8"/>',
  curva: '<path d="M4.5 19C4.5 10.500 10.500 4.500 19 4.500"/><circle cx="4.500" cy="19" r="1.500"/><circle cx="19" cy="4.500" r="1.500"/>',
  informe: '<path d="M6 3.500h8.500L19 8v12.500H6z"/><path d="M14 3.500V8.500h5M9 12h7M9 15.500h7"/>',
  angulo: '<path d="M18.5 18.5H5L15.5 6"/><path d="M12.5 18.5a7.5 7.5 0 0 0-2.6-5.7"/>',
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
  sello: '<path d="M9.8 14.5l.7-3.6a3.4 3.4 0 1 1 3 0l.7 3.6"/><path d="M6 14.5h12a1 1 0 0 1 1 1v2H5v-2a1 1 0 0 1 1-1zM5 20.5h14"/>',
  foto: '<path d="M4.5 8h3.2L9.5 5.5h5L16.3 8h3.2a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="12.8" r="3.3"/>',
  subrayado: '<path d="M7.5 4.5v6.5a4.5 4.5 0 0 0 9 0V4.5M5.5 19.5h13"/>',
  tachado: '<path d="M16.5 7.5c-.6-1.7-2.2-2.8-4.4-2.8-2.6 0-4.4 1.3-4.4 3.3 0 1.8 1.4 2.8 3.6 3.5M7.2 16c.6 1.9 2.4 3.2 4.9 3.2 2.7 0 4.6-1.4 4.6-3.6 0-1-.4-1.8-1-2.4M4 12h16"/>',
  comentar: '<path d="M5 5h14a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-7L7.5 20v-3.5H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 9.2h8M8 12.6h5"/>',
  duplicar: '<rect x="4" y="4" width="11" height="11" rx="1"/><path d="M15 9h4a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-4M9.5 7v5M7 9.5h5"/>',
  copiarSel: '<rect x="4" y="4" width="11" height="11" rx="1"/><path d="M15 9h4a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-4"/>',
  pegar: '<path d="M9 5.5H6.5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-13a1 1 0 0 0-1-1H15"/><rect x="9" y="3.5" width="6" height="4" rx="1"/>',
  borrar: '<path d="M5 7h14M9.5 7V4.5h5V7M6.5 7l.8 12a1 1 0 0 0 1 1h7.4a1 1 0 0 0 1-1l.8-12M10.2 10.5v6M13.8 10.5v6"/>',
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
  sacar: '<path d="M8 9.500H6v10h12v-10h-2M12 14.500V3.500M8.500 7L12 3.500 15.500 7"/>',
  meter: '<path d="M8 9.500H6v10h12v-10h-2M12 3.500v11M8.500 11l3.500 3.500 3.500-3.500"/>',
  guardar: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 16.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-2.5"/>',
  leer: '<path d="M4 8V5.5a1.5 1.5 0 0 1 1.5-1.5H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8.5 9.5V8.5h7v1M12 8.5v7M10.5 15.5h3"/>',
  rapido: '<circle cx="12" cy="12" r="1.4"/><path d="M8.5 6.5L12 3l3.5 3.5M8.5 17.5L12 21l3.5-3.5M6.5 8.5L3 12l3.5 3.5M17.5 8.5L21 12l-3.5 3.5"/>',
  carpeta: '<path d="M3.5 10v8A1.5 1.5 0 0 0 5 19.5h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-5.5L8.7 8.5H5A1.5 1.5 0 0 0 3.5 10z"/><path d="M7 5.5A1.5 1.5 0 0 1 8.3 4.5h3.4l1.8 2H19A1.5 1.5 0 0 1 20.5 8v6a1.5 1.5 0 0 1-.6 1.2"/>',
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
  referencias: '<path d="M10 14a3.8 3.8 0 0 0 5.400 0l2.800-2.800a3.820 3.820 0 0 0-5.400-5.400L11.500 7.100"/><path d="M14 10a3.800 3.800 0 0 0-5.400 0l-2.800 2.800a3.820 3.820 0 0 0 5.400 5.400l1.300-1.300"/>',
  dividir: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M12 4.500v15M15 10.500l1.700 1.500-1.700 1.500"/>',
  ventana1: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M13 4.500v15M7 10.500l1.700-1.200v5.700"/>',
  ventana2: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M11 4.500v15M14 10.500a1.500 1.500 0 1 1 2.700 1L14 15h3"/>',
  adelante: '<path d="M13.500 6l6 6-6 6M19.500 12h-15"/>',
  cambiar: '<path d="M7.500 5L4 8.500 7.500 12M4 8.500h13M16.500 12l3.500 3.500-3.500 3.500M20 15.500H7"/>',
  atras: '<path d="M10.500 6l-6 6 6 6M4.500 12h15"/>',
  fijar: '<path d="M9 4h6M10 4v6l-2.500 3.500h9L14 10V4M12 13.500V20"/>',
  buscarTodos: '<rect x="3.500" y="3.500" width="10" height="13" rx="1"/><circle cx="14.500" cy="13.500" r="4"/><path d="M17.500 16.500l3.500 3.500M6.500 7h4M6.500 10h2.500"/>',
  comparar: '<rect x="3.5" y="3.5" width="11" height="13" rx="1"/><path d="M9.5 16.5v3a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-11a1 1 0 0 0-1-1h-5"/>',
  formaRect: '<rect x="5" y="6" width="14" height="12" rx="1"/>',
  formaCirculo: '<circle cx="12" cy="12" r="7.5"/>',
};
export const icono = (n) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[n]}</svg>`;

const SUBTIPO = { distancia: "Line", linea: "Line", flecha: "Line", cadena: "PolyLine", arco: "PolyLine", angulo: "PolyLine", sello: "Stamp", foto: "Stamp", subrayado: "Underline", tachado: "StrikeOut", nube: "PolygonCloud", nubep: "PolygonCloud", polilinea: "PolyLine", area: "Polygon", rect: "Square", circulo: "Circle", conteo: "Circle", lapiz: "Ink", marcador: "Ink", resalte: "Highlight", texto: "FreeText", detalle: "Stamp", tabla: "FreeText" };
const NOMBRE = { distancia: "Distancia", cadena: "Recorrido", arco: "Arco", angulo: "Ángulo", area: "Área", conteo: "Conteo" };
// Sellos de siempre, con su color. Con «Otro…» se escribe el que haga falta.
const SELLOS = [["Aprobado", "#0e8a43"], ["Aprobado con comentarios", "#e07000"], ["Revisado", "#0b5cd5"], ["Anulado", "#d3222a"], ["Preliminar", "#7a2fc4"], ["Para construcción", "#0e8a43"]];
const hoy = () => new Date().toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
/** Observaciones: las nubes, siempre, y cualquier marca que se haya comentado. */
const esObs = (a) => !!a.estado || esNube(a);
const CON_COTAS = ["cadena", "arco", "area", "linea", "polilinea", "rect", "circulo"];
const A_MANO = ["lapiz", "marcador"];
// Familia de una medición: las medidas tipo y los totales se agrupan por ella.
// Las que pueden llevar lados curvos, y las que se editan por todos sus puntos.
const CON_CURVAS = ["cadena", "area", "polilinea", "hueco"];
const CIERRAN = ["area", "hueco", "nubep"];
/** Lados que tendría la figura al cerrarla: dos puntos y una curva ya encierran algo. */
const nLados = (a) => a.pts.length + Object.keys(a.curvas ?? {}).length;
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
  // Selección: `sel` si hay una sola anotación elegida; `varias`, sus números si son más.
  let sel = null, varias = new Set();
  let huecoSel = null; // de un área elegida, el hueco que se ha tocado
  const solo = (x) => { sel = x; varias = new Set(); huecoSel = null; };
  const elegidos = () => (varias.size ? varias : new Set(sel ? [sel] : []));
  const elegidas = () => { const s = elegidos(); return lista.filter((a) => s.has(a.id)); };
  const seleccionar = (l) => { const s = new Set(l); solo(s.size === 1 ? [...s][0] : null); if (s.size > 1) varias = s; };
  let copiado = null, veces = 0, pegadoEn = null, esperaPegar = false; // portapapeles de anotaciones
  let tamSello = null, sello = { texto: "Aprobado", otro: "", fecha: true, ...leer("sello", {}) };
  let conCurva = false, rectHueco = false; // el lado siguiente es curvo; el hueco se está haciendo arrastrando
  let verObs = false, filtroObs = "todas"; // pestaña del panel y qué observaciones enseña
  let curso = null, cursor = null, gesto = null, turno = Promise.resolve();
  // Ayudas al dibujo, como en la barra de estado de un programa de CAD.
  // Tipos del imán (bits): 1 extremo, 2 cruce, 4 punto medio, 8 cercano, 16 perpendicular, 32 paralelo.
  let iman = leer("iman", true), tipos = leer("tipos2", leer("tipos", 15) | 4 | 16 | 32), orto = leer("orto", false), polar = leer("polar", true);
  let paso = leer("paso", 45), rastreo = leer("rastreo", true), anotFinas = leer("anotFinas", true), lupa = leer("lupa", matchMedia("(pointer: coarse)").matches);
  let mayus = false, alt = false, boli = false, rastro = [], adquiriendo = null, paralela = null, adqPar = null;
  let detectando = new Map();
  const color = { medir: "#0b5cd5", contar: "#d3222a", dibujar: "#d3222a", resaltar: "#ffe600", detallar: "#f4c84a", tabla: "#0b5cd5", rayar: "#d3222a", sellar: "#0e8a43" };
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

  // Lo que se podía deshacer en cada plano: con varios abiertos se va y se vuelve entre ellos.
  const historias = new Map();
  /** `corrido`: se llega desplazándose desde otro plano, así que la herramienta se queda puesta. */
  function abrir(archivo, corrido = false) {
    ajenas.clear();
    if (clave) historias.set(clave, { lista, pasado, futuro });
    clave = archivo.claveDoc ?? `doc:${archivo.name}:${archivo.size}`;
    const g = leer(clave, null);
    lista = g?.lista ?? [];
    escalas = g?.escalas ?? {};
    const h = historias.get(clave), sigue = h && JSON.stringify(h.lista) === JSON.stringify(lista);
    pasado = sigue ? h.pasado : []; futuro = sigue ? h.futuro : [];
    cerrarNota();
    solo(null);
    curso = cursor = gesto = null;
    rastro = []; paralela = null;
    for (const D of nitidos.values()) D.bmp.close();
    nitidos.clear();
    pidiendo.clear();
    detectando = new Map();
    id = lista.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    if (corrido) refrescar(); else elegir("mano");
    if (lista.length && !h && !corrido) v.avisar(`Recuperadas ${lista.length} anotaciones de la última vez.`, 4000);
    if (enEspera) { const t = enEspera; enEspera = null; recibir(t); } // el trabajo que se importó antes de abrir el plano
  }

  /** Las anotaciones de otro plano, por su clave. */
  const ajenas = new Map();
  function listaDe(k) {
    if (!k) return null;
    if (historias.has(k)) return historias.get(k).lista;
    if (!ajenas.has(k)) ajenas.set(k, leer(k, null)?.lista ?? null);
    return ajenas.get(k);
  }

  // PDF guardados encima: con su tamaño y la huella de lo añadido se reconocen al volver a
  // abrirlos, aunque hayan cambiado de nombre, y se separa el original de sus anotaciones.
  const huella = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) => x.toString(16).padStart(2, "0")).join("");
  async function original(archivo) {
    try {
      const L = leer("guardados", []).filter((g) => g.tam === archivo.size && g.de < g.tam && leer(g.clave, null));
      for (const g of L) {
        if (await huella(await archivo.slice(g.de).arrayBuffer()) !== g.huella) continue;
        const f = new File([archivo.slice(0, g.de)], archivo.name, { type: "application/pdf", lastModified: archivo.lastModified });
        f.claveDoc = g.clave;
        return f;
      }
    } catch (e) { console.warn("Original:", e); }
    return archivo;
  }

  let enEspera = null, relojGuardar = 0, avisoCuota = false;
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
    if (elegidos().size) seleccionar(elegidas().map((a) => a.id)); // las borradas ya no cuentan
    cambiado();
  }
  function deshacer() {
    if (curso?.pts.length) {
      const a = curso;
      if (a.via) { delete a.via; return refrescar(); } // solo el punto de la curva a medias
      const p = a.pts.pop(), i = a.pts.length - 1, m = a.curvas?.[i], q = { p, m };
      if (m) { const { [i]: _, ...c } = a.curvas; if (Object.keys(c).length) a.curvas = c; else delete a.curvas; }
      if (!a.libre) quitados = { a, pts: [...(quitados?.a === a ? quitados.pts : []), q] };
      delete a.colocando; // la cota desplazada vuelve a pedir su segundo punto
      if (!a.pts.length) curso = null;
      return refrescar();
    }
    quitados = null;
    if (!pasado.length) return;
    futuro.push(lista);
    lista = pasado.pop();
    solo(null);
    cambiado();
  }
  function rehacer() {
    if (quitados && (!curso || curso === quitados.a)) {
      // A medio dibujar: vuelve el último punto quitado.
      const a = (curso = quitados.a);
      const { p, m } = quitados.pts.pop();
      if (m) a.curvas = { ...a.curvas, [a.pts.length - 1]: m };
      a.pts.push(p);
      if (!quitados.pts.length) quitados = null;
      if (a.tipo === "distancia" && desplazar && a.pts.length === 2) a.colocando = true;
      return refrescar();
    }
    if (curso || !futuro.length) return;
    pasado.push(lista);
    lista = futuro.pop();
    solo(null);
    cambiado();
  }
  const sustituir = (n) => poner(lista.map((a) => (a.id === n.id ? n : a)));
  const elegida = () => lista.find((a) => a.id === sel);
  const borrar = () => {
    const h = huecoSel, a = elegida();
    if (h != null && a?.huecos?.[h]) {
      const { huecos, ...b } = a, r = huecos.filter((_, i) => i !== h);
      return sustituir(r.length ? { ...b, huecos: r } : b);
    }
    borrarElegidas();
  };
  const borrarElegidas = () => { const s = elegidos(); if (s.size) poner(lista.filter((a) => !s.has(a.id))); };

  // ---------- Escala ----------

  const escalaDe = (p) => escalas[p] ?? escalas.todas ?? PAPEL;

  /** Hay texto nuevo en esas hojas: puede que ahora se lea su escala. */
  function releer(P) { for (const p of P) detectando.delete(p); if (P.includes(v.pagina()) && ["medir", "dibujar"].includes(T[herr].clase)) detectar(v.pagina()); }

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
    if (h === "foto") { fotoPara = null; return $("archivoFoto").click(); } // se inserta al elegir el archivo
    confirmarNota();
    conCurva = false;
    if (curso) terminar(true);
    herr = h;
    const gi = delGrupo(h);
    if (gi >= 0 && enGrupo[gi] !== h) { enGrupo[gi] = h; enseñar(gi, h); anotar("grupos", enGrupo); }
    curso = gesto = cursor = quitados = null;
    rastro = []; paralela = null;
    if (h !== "mano") solo(null);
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
    if (esNube(a)) Object.assign(a, { estado: "pendiente", alta: hoy() });
    if (herr === "sello") Object.assign(a, { texto: textoDeSello(), fecha: sello.fecha ? hoy() : null, tam: tamSello ?? tamDeSello(p), grosor: 1, giro: v.giro(p) });
    if (k === "medir") a.grupo = grupo;
    if (herr === "conteo") a.grupo = grupoConteo;
    if (CON_COTAS.includes(herr)) a.cotas = cotas;
    return a;
  }

  function terminar(callando) {
    const a = curso;
    curso = null;
    conCurva = false;
    delete a?.via;
    if (a && !a.libre && a.pts.length > 1 && nLados(a) >= (T[a.tipo].min ?? T[a.tipo].max)) acabar(a);
    if (!callando) refrescar();
  }

  function acabar(a) {
    curso = null;
    delete a.colocando;
    rastro = []; paralela = null;
    if (a.pts.length > 1 && recorrido(a.pts) * v.cam.z < 3) return refrescar(); // toque sin querer
    if (a.tipo === "hueco") return ponerHueco(a);
    if (a.tipo === "calibrar") { elegir("mano"); return abrirEscala(a); }
    if (a.tipo === "llamada") {
      // Texto con directriz: una nota de texto con `punta`. El cuadro se apoya en el
      // segundo punto por el lado de la flecha.
      const { nube, ...b } = a, q = a.pts[1], punta = puntaDe(a, q), g = a.giro, x = Math.cos(g) * (q[0] - punta[0]) + Math.sin(g) * (q[1] - punta[1]);
      return escribir({ ...b, tipo: "texto", punta, pts: [q], auto: true }, false, { pt: q, lado: x >= 0 ? "izq" : "der", nube: nube?.id });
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
      solo(b.id);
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
    solo(null);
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
    if (existe) solo(a.id);
    refrescar();
  }

  function confirmarNota() {
    if (!edicion) return;
    const b = borrador(), { existe, ancla } = edicion, e = nota, t = b.texto.trimEnd();
    cerrarNota();
    estilo = { alin: e.alin, borde: e.borde, grosor: e.grosor, fondo: e.fondo, opac: e.opac };
    anotar("estiloTexto", estilo);
    tam = e.tam;
    color.dibujar = e.color;
    if (!t.trim()) {
      // Una nota que se queda sin texto, se borra.
      if (existe) { solo(null); poner(lista.filter((o) => o.id !== b.id)); }
      return;
    }
    b.texto = t;
    if (existe) return sustituir(b);
    // La nota de una nube es también su comentario en la lista de observaciones.
    const nb = ancla?.nube;
    poner([...lista.map((o) => (o.id === nb && !o.coment ? { ...o, coment: t } : o)), { ...b, id: id++ }]);
  }

  function marcar({ pag, pt }) {
    if (curso && curso.pag !== pag) return;
    curso ??= nueva(pag, []);
    const a = curso, u = a.pts[a.pts.length - 1];
    if (a.colocando) { a.desfase = desfaseHasta(a.pts, pt); acabar(a); return refrescar(); }
    if (u && dist(a.via ?? u, pt) * v.cam.z < 2) return;
    if (conCurva && u && CON_CURVAS.includes(a.tipo)) {
      // Lado curvo: primero un punto de la curva y luego su final. Después, otra vez rectos.
      if (!a.via) { a.via = pt; quitados = null; return refrescar(); }
      const primero = a.pts.length > 1 && dist(a.pts[0], pt) * v.cam.z < (CIERRAN.includes(a.tipo) ? 12 : 2);
      a.curvas = { ...a.curvas, [a.pts.length - 1]: a.via };
      delete a.via;
      conCurva = false;
      if (primero) { if (!CIERRAN.includes(a.tipo)) a.pts.push([...a.pts[0]]); return terminar(); }
      a.pts.push(pt);
      return refrescar();
    }
    if (CIERRAN.includes(a.tipo) && a.pts.length > 1 && nLados(a) >= 3 && dist(a.pts[0], pt) * v.cam.z < 12) return terminar();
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
    if (!a || !["polilinea", "cadena", ...CIERRAN].includes(a.tipo) || a.pts.length < 2) return false;
    if (a.via) { a.curvas = { ...a.curvas, [a.pts.length - 1]: a.via }; delete a.via; } // cierra con la curva a medias
    if (nLados(a) < 3) return false;
    if (!CIERRAN.includes(a.tipo) && dist(a.pts[0], a.pts[a.pts.length - 1]) > 1e-6) a.pts.push([...a.pts[0]]);
    terminar();
    return true;
  }

  /** El lado que viene, curvo (o recto otra vez): botón «Lado curvo» o tecla Q al dibujar. */
  function alternarCurva() {
    conCurva = !conCurva;
    if (!conCurva && curso) delete curso.via;
    refrescar();
  }

  // ---------- Huecos de las áreas ----------

  /** ¿Se cruzan de verdad los contornos `P` y `Q`? (tocarse no cuenta) */
  function cruzan(P, Q) {
    const g = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) for (let k = 0, l = Q.length - 1; k < Q.length; l = k++) {
      if (g(P[j], P[i], Q[l]) * g(P[j], P[i], Q[k]) < 0 && g(Q[l], Q[k], P[j]) * g(Q[l], Q[k], P[i]) < 0) return true;
    }
    return false;
  }
  /** Por qué el hueco `h` no vale en el área `a` («fuera», «pisa»), o "" si vale. `sin`: hueco que no se mira. */
  function peroHueco(a, h, sin = -1) {
    // Un pelo encogido: así puede compartir borde con el área o con otro hueco.
    const q = contorno(h, true), c = centro(q), m = q.map((o) => [c[0] + (o[0] - c[0]) * 0.995, c[1] + (o[1] - c[1]) * 0.995]), A = contorno(a, true), tol = 2 / v.cam.z;
    const borde = (o) => A.some((x, i) => aSegmento(o, x, A[(i + 1) % A.length]) < tol);
    if (!m.every((o) => dentro(A, o) || borde(o)) || (cruzan(m, A) && !q.some(borde))) return "fuera";
    for (const [i, o] of (a.huecos ?? []).entries()) {
      if (i === sin) continue;
      const O = contorno(o, true);
      if (cruzan(m, O) || dentro(O, m[0]) || dentro(m, centro(O))) return "pisa";
    }
    return "";
  }
  const AVISO_HUECO = { fuera: "El hueco tiene que quedar dentro de un área ya medida.", pisa: "Ese hueco pisa otro: se descontaría dos veces." };

  function ponerHueco({ pag, pts, curvas }) {
    const h = { pts, ...(curvas ? { curvas } : {}) };
    // Si hay varias áreas debajo, la más pequeña que lo contiene.
    const L = lista.filter((a) => a.tipo === "area" && a.pag === pag).map((a) => [a, peroHueco(a, h)]).sort((a, b) => areaBruta(a[0]) - areaBruta(b[0]));
    const a = L.find(([, m]) => !m)?.[0];
    if (!a) { v.avisar(AVISO_HUECO[L.some(([, m]) => m === "pisa") ? "pisa" : "fuera"], 4500); return refrescar(); }
    sustituir({ ...a, huecos: [...(a.huecos ?? []), h] });
  }

  /** Todos los puntos que se pueden arrastrar de una figura: vértices, puntos de sus curvas y
   *  los de sus huecos. `pon(q)` devuelve la anotación con ese punto movido. */
  function puntosDe(a) {
    const r = a.pts.map((q, i) => ({ q, pon: (n) => moverVertice(a, i, n) }));
    for (const i in a.curvas ?? {}) r.push({ q: a.curvas[i], curva: true, pon: (n) => ({ ...a, curvas: { ...a.curvas, [i]: n } }) });
    (a.huecos ?? []).forEach((h, j) => {
      for (const x of puntosDe(h)) r.push({ ...x, hueco: j, pon: (n) => ({ ...a, huecos: a.huecos.map((o, k) => (k === j ? x.pon(n) : o)) }) });
    });
    return r;
  }

  // ---------- Puntero: imán, orto, polar, rastreo y lupa ----------

  // Como en un programa de CAD: el imán (referencia a objetos) busca puntos del
  // dibujo; orto y polar fijan la dirección desde el último punto, y el rastreo
  // alinea con puntos del dibujo por los que se ha pasado.
  const SIN_DIRECCION = ["rect", "resalte", "detalle", "conteo", "texto", "tabla"];
  const precisa = () => !T[herr].libre && ["medir", "dibujar"].includes(T[herr].clase) && !["texto", "nube", "nubep"].includes(herr);
  const angulo = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

  /** Tramos rectos de una anotación (para punto medio, perpendicular y paralelo). */
  function tramos(a) {
    if (["cadena", "area", "polilinea"].includes(a.tipo)) {
      return [[a, a.tipo === "area"], ...(a.huecos ?? []).map((h) => [h, true])].flatMap(([f, c]) => ladosDe(f, c)).filter((l) => !l.k).map(({ A, B }) => [A, B]);
    }
    if (!["distancia", "linea", "rect", "flecha", "calibrar", "angulo"].includes(a.tipo)) return [];
    const p = a.tipo === "rect" ? esquinas(a.pts) : a.pts, r = [];
    for (let i = 1; i < p.length; i++) r.push([p[i - 1], p[i]]);
    if (a.tipo === "rect") r.push([p[p.length - 1], p[0]]);
    return r;
  }
  const vertices = (a) => (a.tipo === "rect" ? esquinas(a.pts) : a.huecos ? [...a.pts, ...a.huecos.flatMap((h) => h.pts)] : a.pts);
  /** Pie de la perpendicular desde `o` a la recta de `[a, b]` (nulo si `o` está en ella). */
  function pie(o, [a, b]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (l < 1e-9) return null;
    const t = ((o[0] - a[0]) * dx + (o[1] - a[1]) * dy) / l, q = [a[0] + t * dx, a[1] + t * dy];
    return dist(q, o) < 1e-6 ? null : q;
  }

  /** Punto desde el que van orto, polar y la medida escrita: el último; en un arco, su
   *  inicio (así el final sale recto con él) y nada para el punto de la curva. */
  const origen = (a) => (conCurva && a && !a.via ? null : a?.tipo === "arco" ? (a.pts.length === 2 ? a.pts[0] : null) : a?.pts[a.pts.length - 1]);

  /** Punto de la hoja bajo (x, y), pegado al dibujo si procede. `espera`: ms que
   *  se le dan al imán; en un plano enorme, la primera vez necesita más de uno. */
  async function apuntar(x, y, tactil, espera = 400) {
    const crudo = v.aHoja(x, y);
    const pag = curso?.pag ?? gesto?.pag ?? crudo?.pag;
    if (pag == null) return null;
    const doc = v.doc, { pt } = crudo?.pag === pag ? crudo : v.aHoja(x, y, pag);
    const plano = { pag, pt, tipo: null, x, y };
    const movida = gesto?.id && lista.find((a) => a.id === gesto.id);
    if (movida ? ["detalle", "tabla", "foto"].includes(movida.tipo) || gesto.vertice == null : !precisa()) return plano;
    const r = (tactil ? 22 : 12) / v.cam.z, tol = r * 0.6;
    const base = SIN_DIRECCION.includes(herr) || curso?.colocando || rectHueco ? null : origen(curso);
    const fijo = !!base && orto !== mayus; // orto (o Mayús) manda sobre polar
    let linea = null, seg = null; // seg: la línea más cercana al cursor (perpendicular y paralelo)
    const cerca1 = (a, b) => { const d = aSegmento(pt, a, b); if (d < r && (!seg || d < seg.d)) seg = { d, s: [a, b] }; };
    if (iman && !alt) {
      // Primero los vértices y puntos medios de las propias anotaciones.
      let m = null, mt = 0, dm = r * 0.8;
      for (const a of lista) {
        if (a.pag !== pag || a.id === gesto?.id || A_MANO.includes(a.tipo) || ["detalle", "sello", "foto"].includes(a.tipo) || esNube(a) || esRaya(a)) continue;
        if (tipos & 1) for (const q of vertices(a)) {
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
        if (!i || curso.curvas?.[i - 1]) continue; // (los lados curvos no tienen punto medio recto)
        if (tipos & 4) { const c = [(q[i - 1][0] + q[i][0]) / 2, (q[i - 1][1] + q[i][1]) / 2], d = dist(c, pt); if (d < dm && d < r * 0.6) { dm = d; m = c; mt = 2; } }
        if (tipos & 48 && i < q.length - 1) cerca1(q[i - 1], q[i]);
      }
      if (q.length > 2 && dist(q[0], pt) < r && (tipos & 1 || CIERRAN.includes(curso.tipo))) { m = q[0]; mt = 0; }
      if (m) return { pag, pt: m, tipo: mt, x, y };
      // Con orto, "cercano" no: sacaría el punto de su dirección.
      const pide = tipos & (fijo ? 7 : 15);
      const s = (pide || tipos & 48) && (await Promise.race([v.geo({ tipo: "iman", pagina: pag, x: pt[0], y: pt[1], r, tipos: pide }), new Promise((f) => setTimeout(f, espera))]));
      if (v.doc !== doc) return null; // mientras tanto se ha cambiado de plano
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
  const propia = () => (curso && !curso.colocando && CON_CURVAS.includes(curso.tipo) ? curso.pts : []);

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
  // (lo que se pulsó en un plano no se marca en otro, si se ha cambiado antes de que le toque)
  const enCola = (f) => { const doc = v.doc; return (turno = turno.then(() => (v.doc === doc ? f() : null)).catch((e) => console.error(e))); };

  /** Devuelve false si el gesto no es para las herramientas (se mueve la hoja). */
  function abajo(e) {
    const { offsetX: x, offsetY: y, pointerType } = e, tactil = pointerType !== "mouse";
    if (pointerType === "pen") boli = true;
    // Escribiendo una nota: un clic fuera la termina (con el dedo se puede mover la hoja).
    if (edicion) { if (tactil) return false; confirmarNota(); return true; }
    const suma = e.shiftKey || e.ctrlKey || e.metaKey; // añadir a lo elegido (o quitarlo)
    const recuadrar = () => {
      const c = v.aHoja(x, y) ?? v.aHoja(x, y, v.pagina()); // también desde fuera de la hoja
      gesto = { recuadro: true, pag: c.pag, a: c.pt, b: c.pt, x, y, suma };
      return true;
    };
    if (herr === "recuadro") return recuadrar();
    if (herr === "mano") {
      const t = tocada(x, y, tactil);
      if (!t) {
        if (suma && !tactil) return recuadrar();
        if (elegidos().size) { solo(null); refrescar(); }
        return false;
      }
      if (suma) { alternar(t.a.id); return true; }
      if (varias.has(t.a.id)) {
        // Arrastrar una de las elegidas las mueve todas; un clic sin mover se queda solo con ella.
        gesto = { id: t.a.id, pag: t.a.pag, varias, antes: t.a, todas: lista, desde: v.aHoja(x, y, t.a.pag).pt, movido: false };
        return true;
      }
      const ya = sel === t.a.id;
      solo(t.a.id);
      huecoSel = t.hueco ?? null;
      // Con el dedo, el primer toque solo selecciona y deja mover la hoja.
      if (!ya && tactil) { refrescar(); return false; }
      gesto = { id: t.a.id, pag: t.a.pag, vertice: t.vertice, hueco: t.hueco, antes: t.a, desde: v.aHoja(x, y, t.a.pag).pt, movido: false };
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
    rectHueco = false;
    // Con el dedo se afina mirando la lupa y se marca al levantarlo.
    if (tactil) seguir(x, y, true);
    else enCola(async () => { const q = await apuntar(x, y, false, 5000); if (q) marcar(q); });
    return true;
  }

  function mover(e) {
    if (DE_TEXTO.includes(herr)) return; // de eso se ocupa la selección de texto
    const { offsetX: x, offsetY: y } = e, tactil = e.pointerType !== "mouse";
    if (gesto?.recuadro) { Object.assign(gesto, { b: v.aHoja(x, y, gesto.pag).pt, cruza: x < gesto.x }); return v.redibujar(); }
    if (herr === "recuadro") return;
    if (curso?.libre) {
      const r = lienzo.getBoundingClientRect(), L = e.getCoalescedEvents?.() ?? [];
      for (const q of L.length ? L : [e]) {
        const { pt } = v.aHoja(q.clientX - r.left, q.clientY - r.top, curso.pag);
        if (dist(curso.pts[curso.pts.length - 1], pt) * v.cam.z > 1.5) curso.pts.push(pt);
      }
      return v.redibujar();
    }
    if (gesto?.id && !gesto.movido && dist(v.aHoja(x, y, gesto.pag).pt, gesto.desde) * v.cam.z < 4) return;
    if (gesto && !tactil && herr === "hueco" && curso?.pts.length === 1 && !conCurva && Math.hypot(x - gesto.x, y - gesto.y) > 8) rectHueco = true;
    if (gesto || (herr !== "mano" && !tactil)) seguir(x, y, tactil);
  }

  function arrastrar(c) {
    const g = gesto, a = lista.find((o) => o.id === g.id);
    if (!a) return;
    if (!g.movido) { g.movido = true; pasado.push(lista); futuro = []; }
    if (g.varias) {
      const q = v.aHoja(c.x, c.y, g.pag).pt, dx = q[0] - g.desde[0], dy = q[1] - g.desde[1];
      lista = g.todas.map((o) => (g.varias.has(o.id) ? desplazada(o, dx, dy) : o));
      return;
    }
    if (g.vertice === 1 && a.tipo === "foto") {
      lista = lista.map((o) => (o === a ? { ...a, pts: estirarFoto(g.antes, c.pt) } : o));
      return;
    }
    let pts;
    if (g.vertice === 2 && a.tipo === "distancia") {
      lista = lista.map((o) => (o === a ? { ...a, desfase: desfaseHasta(a.pts, c.pt) } : o));
      return;
    }
    if (g.vertice === 2 && esCaja(a)) {
      lista = lista.map((o) => (o === a ? { ...a, punta: c.pt } : o));
      return;
    }
    if (g.vertice != null && CON_CURVAS.includes(a.tipo)) {
      lista = lista.map((o) => (o === a ? puntosDe(g.antes)[g.vertice].pon(c.pt) : o));
      return;
    }
    if (g.vertice == null && CON_CURVAS.includes(a.tipo)) {
      const q = v.aHoja(c.x, c.y, g.pag).pt, m = (o) => [o[0] + q[0] - g.desde[0], o[1] + q[1] - g.desde[1]];
      const b = g.hueco == null ? mapear(g.antes, m) : { ...g.antes, huecos: g.antes.huecos.map((h, i) => (i === g.hueco ? mapear(h, m) : h)) };
      lista = lista.map((o) => (o === a ? b : o));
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
    if (g.recuadro) {
      const corto = Math.hypot(x - g.x, y - g.y) < 5, t = corto ? tocada(x, y, e.pointerType !== "mouse")?.a : null;
      const cogidas = corto ? (t ? [t.id] : []) : lista.filter((a) => a.pag === g.pag && enRecuadro(a, g.a, g.b, g.cruza)).map((a) => a.id);
      const l = [...(g.suma ? elegidos() : []), ...cogidas];
      if (cogidas.length && herr !== "mano") elegir("mano");
      seleccionar(l);
      return refrescar();
    }
    if (g.varias && !g.movido) { solo(g.id); return refrescar(); }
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
      if (g.movido) {
        // Un hueco no puede acabar fuera de su área ni encima de otro: vuelve a donde estaba.
        const a = lista.find((o) => o.id === g.id), i = g.hueco ?? (g.vertice != null && CON_CURVAS.includes(a.tipo) ? puntosDe(a)[g.vertice]?.hueco : null);
        const mal = i != null && a.huecos?.[i] ? peroHueco(a, a.huecos[i], i) : "";
        if (mal) { lista = pasado.pop(); v.avisar(AVISO_HUECO[mal], 4000); }
        cambiado();
      }
      return v.redibujar();
    }
    if (g.tactil) {
      siguiente = null;
      enCola(async () => { const c = await apuntar(x, y, true, 5000); cursor = null; if (c) marcar(c); v.redibujar(); });
    } else if (herr === "hueco" && !conCurva && Math.hypot(x - g.x, y - g.y) > 8) {
      // Arrastrando desde la primera esquina, el hueco es un rectángulo.
      enCola(async () => {
        const c = curso?.pts.length === 1 && (rectHueco = true, await apuntar(x, y, false, 5000));
        rectHueco = false;
        if (!c || curso?.pts.length !== 1) return;
        curso.pts = esquinas([curso.pts[0], c.pt]);
        terminar();
      });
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

  const DE_TEXTO = ["seltexto", "subrayado", "tachado"];

  function alternar(i) {
    const s = new Set(elegidos());
    if (!s.delete(i)) s.add(i);
    seleccionar(s);
    refrescar();
  }

  /** Copia de la anotación corrida (dx, dy) en la hoja. */
  function desplazada(a, dx, dy) {
    const m = (q) => [q[0] + dx, q[1] + dy], b = mapear(a, m);
    if (a.punta) b.punta = m(a.punta);
    return a.tipo === "detalle" ? sujetar(b) : b;
  }

  /** Líneas de una anotación tal como se ve: [{ q: puntos, lleno }]. */
  function contornos(a) {
    const r = [], ef = efectivos(a);
    if (esCaja(a)) { const k = cajaTexto(a, ef.tam, a.giro ?? v.giro(a.pag)).esquinas; r.push({ q: [...k, k[0]], lleno: true }); }
    for (const t of trazos(a, { giro: v.giro(a.pag), ...ef, tabla: a.tipo === "tabla" ? datosTabla(a) : undefined })) {
      if (t.t === "I") r.push({ q: [...t.q, t.q[0]], lleno: true });
      else if (t.t === "T") { const k = fondoDe(t.x, t.y, t.ang, t.texto, t.tam, t.al); r.push({ q: [...k, k[0]], lleno: false, rotulo: true }); }
      else if (t.t === "P") for (const [o, ...n] of t.d) {
        const q = r[r.length - 1]?.q;
        if (o === "m") r.push({ q: [n], lleno: !!t.relleno });
        else if (o === "h") q.push(q[0]);
        else if (o === "l") q.push(n);
        else { const p = q[q.length - 1]; q.push([0, 1].map((i) => (p[i] + 3 * n[i] + 3 * n[i + 2] + n[i + 4]) / 8), n.slice(4)); }
      }
    }
    return r;
  }
  /** Lo que ocupa: [x0, y0, x1, y1] en la hoja. */
  function cajaDe(l) {
    const c = [Infinity, Infinity, -Infinity, -Infinity];
    for (const a of l) for (const { q } of contornos(a)) for (const [x, y] of q) { c[0] = Math.min(c[0], x); c[1] = Math.min(c[1], y); c[2] = Math.max(c[2], x); c[3] = Math.max(c[3], y); }
    return c;
  }
  /** ¿La coge el recuadro? Entera dentro o, si `cruza`, con que la toque (como en CAD). */
  function enRecuadro(a, p, q, cruza) {
    const R = esquinas([p, q]), en = ([x, y]) => x >= R[0][0] && x <= R[2][0] && y >= R[0][1] && y <= R[2][1], l = contornos(a);
    // Entera dentro: cuenta el dibujo, no los rótulos de sus medidas.
    if (!cruza) return l.some((k) => !k.rotulo) && l.every((k) => k.rotulo || k.q.every(en));
    return l.some((k) => k.q.some((x, i) => en(x) || (i && chocan([k.q[i - 1], x], R))) || (k.lleno && dentro(k.q, R[0])));
  }

  // ---------- Copiar, pegar y duplicar ----------

  function copiar() {
    const l = elegidas();
    if (!l.length) return false;
    copiado = { doc: clave, lista: l.map(comoSeVe) };
    veces = 0;
    pegadoEn = null;
    anotar("copiado", copiado); // también para otra ventana o para otro plano
    // Y se anota en el portapapeles del sistema: si había una imagen, ya no es lo último copiado.
    navigator.clipboard?.writeText?.(`${l.length} ${l.length === 1 ? "anotación" : "anotaciones"} del visor de planos`).catch(() => {});
    v.avisar(`${l.length === 1 ? "Copiada 1 anotación" : `Copiadas ${l.length} anotaciones`}. Pega en esta hoja o en otra.`, 2500);
    refrescar();
    return true;
  }

  // Lo copiado se guarda tal como se ve la hoja (las hojas pueden venir giradas, y se puede
  // pegar en otro plano): así cae en el mismo sitio y del derecho.
  const conPuntos = (a, m, giro) => ({ ...mapear(a, m), ...(a.punta ? { punta: m(a.punta) } : {}), ...(a.giro != null ? { giro: a.giro + giro } : {}) });
  const comoSeVe = (a) => conPuntos(a, (q) => v.enVista(a.pag, q), -v.giro(a.pag));
  const enHoja = (a, p) => conPuntos({ ...a, pag: p }, (q) => v.deVista(p, ...q), v.giro(p));

  /** Añade copias de `l` en la hoja `p` corridas (dx, dy), y las deja elegidas. */
  function ponerCopias(l, p, dx, dy) {
    const nuevas = l.map((a) => {
      const b = { ...desplazada(a, dx, dy), id: id++ };
      if (a.escala) b.escala = escalaDe(p); // mide con la escala de la hoja en la que está
      if (esObs(a)) Object.assign(b, { estado: "pendiente", alta: hoy() });
      if (a.foto) pedirFoto(a.foto);
      return b;
    });
    elegir("mano");
    poner([...lista, ...nuevas]);
    seleccionar(nuevas.map((a) => a.id));
    refrescar();
  }

  /** Corrimiento hacia abajo a la derecha, tal como se ve la hoja: `n` pasos de 16 px. */
  const paso16 = (p, n) => { const d = (16 * n) / v.cam.z, g = v.giro(p); return [d * (Math.cos(g) + Math.sin(g)), d * (Math.sin(g) - Math.cos(g))]; };

  function duplicar() {
    const l = elegidas();
    if (!l.length) return false;
    ponerCopias(l, l[0].pag, ...paso16(l[0].pag, 1));
    return true;
  }

  function pegar() {
    copiado = leer("copiado", copiado);
    if (!copiado?.lista?.length) return v.avisar("No hay nada copiado. Elige anotaciones y pulsa Ctrl+C.", 3500);
    const p = v.pagina(), suya = pegadoEn === clave + p || (copiado.doc === clave && copiado.lista.some((a) => a.pag === p));
    // En otra hoja, en el mismo sitio; en la misma, un poco más allá para que se vea.
    if (!suya) veces = 0;
    let [dx, dy] = suya ? paso16(p, ++veces) : [0, 0];
    pegadoEn = clave + p;
    const l = copiado.lista.map((a) => enHoja(a, p));
    const c = cajaDe(l), m = [(c[0] + c[2]) / 2 + dx, (c[1] + c[3]) / 2 + dy], [w, h] = v.tam(p);
    const [u, t] = v.enVista(p, m), [sx, sy] = v.aPantalla(p, m).map((x) => x / v.dpr);
    const lejos = sx < 0 || sy < 0 || sx > v.W || sy > v.H;
    // Si cae fuera de la hoja (o en esta misma, donde ya no se está mirando), en el centro de lo que se ve.
    if (u < 0 || t < 0 || u > w || t > h || (suya && lejos)) {
      const q = v.enVista(p, v.aHoja(v.W / 2, v.H / 2, p).pt), n = v.deVista(p, cota(q[0], 0, w), cota(q[1], 0, h));
      dx += n[0] - m[0]; dy += n[1] - m[1];
    } else if (lejos) v.mirar(p, m);
    ponerCopias(l, p, dx, dy);
  }

  function todas() {
    const p = v.pagina(), l = lista.filter((a) => a.pag === p);
    if (!l.length) return v.avisar("En esta hoja no hay anotaciones.", 2500);
    elegir("mano");
    seleccionar(l.map((a) => a.id));
    refrescar();
  }

  // Pegar llega como suceso del navegador (así también vale una foto o una captura copiada).
  addEventListener("paste", (e) => {
    if (!v.doc || edicion || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    esperaPegar = false;
    const f = [...(e.clipboardData?.files ?? [])].filter((x) => /^image\//.test(x.type));
    if (f.length) ponerFotos(f); else pegar();
  });

  // ---------- Sellos ----------

  const textoDeSello = () => (sello.texto === "otro" ? sello.otro.trim() || "Sello" : sello.texto).toUpperCase();
  /** Letra del sello según el tamaño de la hoja. */
  const tamDeSello = (p) => { const q = Math.max(...v.tam(p)) / 45; return [6, 9, 12, 18, 28, 48, 72].reduce((m, x) => (Math.abs(x - q) < Math.abs(m - q) ? x : m)); };

  // ---------- Fotos ----------
  // La anotación solo lleva el número de su foto; la imagen (JPEG reducido) se guarda
  // aparte, en la base de datos del navegador, que tiene mucho más sitio.

  const LADO = 1600, fotos = new Map(); // número → { img, b64, w, h }, o la promesa mientras llega
  let base$ = null;
  const base = () => (base$ ??= new Promise((ok, mal) => {
    const r = indexedDB.open("visor-planos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fotos", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  }));
  const enBase = async (modo, f) => {
    const b = await base();
    return new Promise((ok, mal) => { const t = b.transaction("fotos", modo), r = f(t.objectStore("fotos")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => mal(t.error); });
  };
  async function aImagen(d) {
    const img = new Image();
    img.src = "data:image/jpeg;base64," + d.b64;
    await img.decode();
    return { ...d, img };
  }
  function pedirFoto(i) {
    if (!fotos.has(i)) {
      fotos.set(i, enBase("readonly", (t) => t.get(i)).then((d) => (d ? aImagen(d) : null)).catch(() => null)
        .then((f) => { fotos.set(i, f); v.redibujar(); return f; }));
    }
    return fotos.get(i);
  }

  /** Deja la imagen lista (JPEG reducido, con fondo blanco) y guardada; `sinSitio` si no se pudo guardar. */
  async function prepararFoto(f) {
    const m = await createImageBitmap(f), k = Math.min(1, LADO / Math.max(m.width, m.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(m.width * k)); c.height = Math.max(1, Math.round(m.height * k));
    const x = c.getContext("2d");
    x.fillStyle = "#ffffff"; // lo transparente, blanco
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(m, 0, 0, c.width, c.height);
    m.close();
    const d = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, b64: c.toDataURL("image/jpeg", 0.85).split(",")[1], w: c.width, h: c.height, alta: Date.now() };
    fotos.set(d.id, await aImagen(d));
    let sinSitio = false;
    await enBase("readwrite", (t) => t.put(d)).catch(() => { sinSitio = true; });
    return { d, sinSitio };
  }
  const SIN_SITIO = "El navegador no deja guardar la foto: guarda el PDF antes de cerrar para no perderla.";

  /** Fotos de una observación: no van sobre el plano, sino en la lista y en el informe. */
  let fotoPara = null;
  async function adjuntar(i, archivos) {
    const nuevas = [], k = clave;
    let falla = false;
    v.avisar("Preparando la foto…");
    for (const f of archivos) {
      try { const { d, sinSitio } = await prepararFoto(f); nuevas.push(d.id); falla ||= sinSitio; } catch (e) { console.warn("Foto:", e); }
    }
    const a = clave === k && lista.find((o) => o.id === i);
    if (!nuevas.length || !a) return v.avisar("No se pudo leer esa imagen.", 4000);
    sustituir({ ...a, fotos: [...(a.fotos ?? []), ...nuevas] });
    v.avisar(falla ? SIN_SITIO.replace("guarda el PDF", "haz el informe") : nuevas.length === 1 ? "Foto añadida a la observación." : `${nuevas.length} fotos añadidas a la observación.`, falla ? 8000 : 2500);
  }

  async function ponerFotos(archivos) {
    if (!v.doc) return;
    const nuevas = [], p = v.pagina(), g = v.giro(p), [w, h] = v.tam(p);
    let sinSitio = false;
    v.avisar("Preparando la foto…");
    for (const f of archivos) {
      try {
        const r = await prepararFoto(f), { d } = r;
        sinSitio ||= r.sinSitio;
        // En el centro de lo que se ve, a un tamaño cómodo.
        const lado = Math.min((0.35 * Math.min(v.W, v.H * 1.4)) / v.cam.z, 0.4 * Math.max(w, h)), e = lado / Math.max(d.w, d.h), W = d.w * e, H = d.h * e;
        const q = v.enVista(p, v.aHoja(v.W / 2, v.H / 2, p).pt), o = v.deVista(p, cota(q[0], 0, w), cota(q[1], 0, h)), co = Math.cos(g), si = Math.sin(g), n = nuevas.length * 0.12 * lado;
        const Q = (a, b) => [o[0] + co * (a + n) + si * (b + n), o[1] + si * (a + n) - co * (b + n)];
        nuevas.push({ id: id++, tipo: "foto", pag: p, pts: [Q(-W / 2, -H / 2), Q(W / 2, H / 2)], foto: d.id, giro: g, color: "#0b5cd5", grosor: 1, tam });
      } catch (e) { console.warn("Foto:", e); }
    }
    if (!nuevas.length) return v.avisar("No se pudo leer esa imagen.", 4000);
    elegir("mano");
    poner([...lista, ...nuevas]);
    seleccionar(nuevas.map((a) => a.id));
    refrescar();
    v.avisar(sinSitio ? SIN_SITIO : "Arrastra la foto para colocarla; su esquina la cambia de tamaño.", sinSitio ? 8000 : 3500);
  }

  /** Esquinas de la foto al llevar la de abajo a la derecha hacia `q`, sin deformarla. */
  function estirarFoto(a, q) {
    const g = fotoDe(a), co = Math.cos(a.giro ?? 0), si = Math.sin(a.giro ?? 0), dx = q[0] - a.pts[0][0], dy = q[1] - a.pts[0][1];
    const k = Math.max((co * dx + si * dy) / g.W, (si * dx - co * dy) / g.H, 12 / v.cam.z / Math.min(g.W, g.H));
    return [a.pts[0], g.Q(g.W * k, g.H * k)];
  }

  // Las fotos que ya no usa ningún plano se quitan (con una semana de margen).
  setTimeout(async () => {
    try {
      const guardado = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i)) ?? "").join("\n");
      for (const i of await enBase("readonly", (t) => t.getAllKeys())) {
        if (!guardado.includes(`"${i}"`) && !fotos.has(i) && Date.now() - parseInt(i.split("-")[0], 36) > 7 * 864e5) await enBase("readwrite", (t) => t.delete(i));
      }
    } catch { /* sin base de datos (navegación privada) */ }
  }, 8000);

  // ---------- Subrayar y tachar texto ----------

  function marcarTexto({ pag, cajas, texto }) {
    const alto = cajas.reduce((m, q) => m + dist(q[0], q[3]), 0) / cajas.length;
    poner([...lista, { id: id++, tipo: herr, pag, pts: cajas.flat(), texto, color: color.rayar, grosor: +Math.max(0.3, alto * 0.07).toFixed(2), tam }]);
  }

  /** Puntos que se pueden arrastrar de la elegida. La nota con cuadro, solo la
   *  esquina de abajo a la derecha: cambia el ancho (y el alto mínimo). */
  const asas = (s) => s.tipo === "distancia" && s.pts.length === 2 ? [...s.pts, centro(lineaDeCota(s))] // la tercera mueve la línea de cota
    : s.tipo === "foto" ? [null, s.pts[1]] // la esquina de abajo a la derecha
    : esRaya(s) || s.tipo === "sello" ? []
    : esCaja(s) ? [null, cajaTexto(s, efectivos(s).tam, s.giro ?? v.giro(s.pag)).esquinas[2], s.punta] // esquina y punta de la directriz
    : CON_CURVAS.includes(s.tipo) ? puntosDe(s).map((x) => x.q)
    : A_MANO.includes(s.tipo) ? [s.pts[0], s.pts[s.pts.length - 1]] : s.pts;

  function tocada(x, y, tactil) {
    const c = v.aHoja(x, y);
    if (!c) return null;
    const r = (tactil ? 20 : 8) / v.cam.z, s = elegida();
    if (s && s.pag === c.pag && (s.pts.length > 1 || esCaja(s)) && !A_MANO.includes(s.tipo)) {
      const i = asas(s).findIndex((q) => q && dist(q, c.pt) < r * 1.2);
      if (i >= 0) return { a: s, vertice: i };
      const h = (s.huecos ?? []).findIndex((x) => dentro(contorno(x, true), c.pt));
      if (h >= 0) return { a: s, vertice: null, hueco: h }; // con el área ya elegida, un hueco suelto
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].pag === c.pag && cerca(lista[i], c.pt, r)) return { a: lista[i], vertice: null };
    return null;
  }

  function cerca(a, q, r) {
    const p = a.pts, tm = efectivos(a).tam;
    if (a.tipo === "conteo") return dist(p[0], q) < tm * 0.75 + r / 2;
    if (a.tipo === "circulo") return Math.abs(dist(p[0], q) - dist(p[0], p[1])) < r || dist(p[0], q) < r;
    if (a.tipo === "resalte") return dentro(esquinas(p), q);
    if (a.tipo === "foto") return dentro(fotoDe(a).esquinas, q);
    if (a.tipo === "sello") return dentro(selloDe(a).esquinas, q);
    if (esRaya(a)) return renglones(a).some((k) => dentro(k, q));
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
    if (a.tipo === "area" && dist(sitioRotulo(a), q) < tm * 1.5) return true;
    if (CON_CURVAS.includes(a.tipo)) {
      return [[a, a.tipo === "area"], ...(a.huecos ?? []).map((h) => [h, true])].some(([f, c]) => {
        const k = contorno(f, c);
        for (let i = 1; i < k.length + (c ? 1 : 0); i++) if (aSegmento(q, k[i - 1], k[i % k.length]) < r) return true;
        return false;
      });
    }
    const cierra = ["rect", "nube", "nubep"].includes(a.tipo), k = a.tipo === "rect" ? esquinas(p) : esNube(a) ? contornoNube(a) : a.tipo === "arco" ? puntosArco(p) : p;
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
    if (a.tipo === "tabla" || a.tipo === "sello" || imprimiendo) return { w: a.grosor, tam: a.tam, min: 0 };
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
    const veo = fina && a.tipo !== "tabla" && a.tipo !== "sello" && !esCaja(a) ? (a.tipo === "conteo" ? 0.8 : 0.55) : 1;
    for (const t of trazos(a, { giro: g, num, ...efectivos(a, fina), tabla: a.tipo === "tabla" ? datosTabla(a) : undefined })) {
      ctx.save();
      if (t.t === "Z" && imprimiendo) { /* el recuadro ampliado necesita la vista */ } else if (t.t === "Z") {
        const caja = trazar(ctx, t.d, S), [zx, zy] = S(...t.de), [cx, cy] = S(...t.a), d = v.dpr;
        ctx.clip();
        v.conCamara(t.k, zx / d, zy / d, cx / d, cy / d, () => {
          v.pintarHojas();
          nitido(ctx, "d" + a.id, a.pag, [Math.max(0, caja[0]), Math.max(0, caja[1]), Math.min(lienzo.width, caja[2]), Math.min(lienzo.height, caja[3])]);
        });
      } else if (t.t === "I") {
        const [q0, q1, , q3] = t.q.map((q) => S(...q)), f = fotos.get(t.foto);
        if (f?.img) {
          ctx.imageSmoothingQuality = "high";
          ctx.transform(q1[0] - q0[0], q1[1] - q0[1], q3[0] - q0[0], q3[1] - q0[1], q0[0], q0[1]);
          ctx.drawImage(f.img, 0, 0, 1, 1);
        } else {
          // Aún no ha llegado, o no está en este equipo.
          if (f === undefined) pedirFoto(t.foto);
          trazar(ctx, [["m", ...t.q[0]], ["l", ...t.q[1]], ["l", ...t.q[2]], ["l", ...t.q[3]], ["h"], ["m", ...t.q[0]], ["l", ...t.q[2]], ["m", ...t.q[1]], ["l", ...t.q[3]]], S);
          ctx.strokeStyle = "#7b8794";
          ctx.lineWidth = v.dpr;
          ctx.stroke();
        }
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
  function pintarAnotaciones(ctx, pag, otras = null) {
    const mias = lista;
    imprimiendo = true;
    if (otras) lista = otras; // las de otro plano
    try { for (const o of lista) if (o.pag === pag) pintarUna(ctx, o, numeros().get(o.id), false); } finally { imprimiendo = false; lista = mias; }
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
    const vista = curso.via && pts.length > curso.pts.length ? { ...curso, pts, curvas: { ...curso.curvas, [curso.pts.length - 1]: curso.via } }
      : curso.tipo === "hueco" && rectHueco && pts.length === 2 ? { ...curso, pts: esquinas(pts) }
      : curso.tipo === "llamada" ? { ...curso, tipo: "flecha", pts: [pts[1], puntaDe(curso, pts[1])] } : curso.colocando ? { ...curso, desfase: cursor?.pag === curso.pag ? desfaseHasta(curso.pts, cursor.pt) : 0 } : curso.tipo === "detalle" ? colocar({ ...curso, pts }) : curso.tipo === "texto" ? { ...curso, pts, auto: false, borde: curso.borde ?? "#7b8794" } : { ...curso, pts };
    pintarUna(ctx, vista, undefined, true, curso.tipo === "detalle" ? 1 : 0.45);
    if (curso.via) {
      // El punto de la curva ya marcado: con el dedo no hay cursor que enseñe el arco.
      const [x, y] = v.aPantalla(curso.pag, curso.via), d = v.dpr;
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, 5 * d, 0, 7);
      ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.lineWidth = 2 * d; ctx.strokeStyle = "#0b5cd5"; ctx.stroke();
      ctx.restore();
    }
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
      const refs = CON_CURVAS.includes(s.tipo) ? puntosDe(s) : null;
      if (s.huecos?.[huecoSel]) {
        const q = contorno(s.huecos[huecoSel], true);
        trazar(ctx, [...q.map((o, i) => [i ? "l" : "m", ...o]), ["h"]], (x, y) => v.aPantalla(s.pag, [x, y]));
        ctx.save(); ctx.fillStyle = "rgb(11 92 213 / .14)"; ctx.fill(); ctx.stroke(); ctx.restore();
      }
      for (const [i, q] of asas(s).entries()) {
        if (!q) continue;
        const [x, y] = v.aPantalla(s.pag, q);
        ctx.beginPath();
        // El recuadro de la lupa se mueve con su punto amarillo.
        if (s.tipo === "detalle" && i === 2) { ctx.save(); ctx.fillStyle = "#f4c84a"; ctx.strokeStyle = "#ffffff"; ctx.arc(x, y, 7 * d, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); continue; }
        if (refs?.[i]?.curva) ctx.arc(x, y, 5 * d, 0, 7); // el punto de una curva, redondo
        else ctx.rect(x - 5 * d, y - 5 * d, 10 * d, 10 * d);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    // Sin esquinas que arrastrar (o con varias elegidas): un marco alrededor de cada una.
    const marco = ([x0, y0, x1, y1], pag, m) => {
      const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((o) => v.aPantalla(pag, o)), xs = q.map((o) => o[0]), ys = q.map((o) => o[1]), x = Math.min(...xs) - m, y = Math.min(...ys) - m;
      return [x, y, Math.max(...xs) + m - x, Math.max(...ys) + m - y];
    };
    ctx.save();
    ctx.lineWidth = 1.5 * d;
    ctx.strokeStyle = "#0b5cd5";
    ctx.setLineDash([5 * d, 3 * d]);
    for (const a of varias.size ? elegidas() : s && !asas(s).some(Boolean) ? [s] : []) ctx.strokeRect(...marco(cajaDe([a]), a.pag, 4 * d));
    if (gesto?.recuadro) {
      // Como en CAD: azul y continuo si coge lo de dentro; verde a trazos si también lo que toca.
      const r = marco([...gesto.a, ...gesto.b], gesto.pag, 0);
      ctx.strokeStyle = gesto.cruza ? "#0e8a43" : "#0b5cd5";
      ctx.fillStyle = gesto.cruza ? "rgb(14 138 67 / .10)" : "rgb(11 92 213 / .10)";
      if (!gesto.cruza) ctx.setLineDash([]);
      ctx.fillRect(...r);
      ctx.strokeRect(...r);
    }
    ctx.restore();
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
    const a = curso, u = origen(a) ?? a.pts[a.pts.length - 1], g = v.giro(a.pag), k = 1 / a.escala.porPt, [co, si] = [Math.cos(g), Math.sin(g)];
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
    if (c && k === "s") { guardar(e.shiftKey); return true; }
    if (c && !e.altKey && !e.shiftKey && !curso) {
      if (k === "a") { todas(); return true; }
      if (k === "d") { duplicar(); return true; } // (que el navegador no abra sus favoritos)
      if (k === "c") return copiar();
      if (k === "x") { if (!copiar()) return false; borrar(); return true; }
      if (k === "v") {
        // Lo atiende el suceso «paste»; si el navegador no lo manda, se pega desde aquí.
        esperaPegar = true;
        setTimeout(() => { if (esperaPegar) { esperaPegar = false; pegar(); } }, 200);
        return false;
      }
    }
    const f = { F3: "iman", F8: "orto", F10: "polar", F11: "rastreo" }[e.key];
    if (f) { conmutar(f); return true; }
    if (c || e.altKey) return false;
    if (e.key === "Escape") {
      rastro = []; paralela = null;
      quitados = null;
      if (curso) { curso = null; conCurva = false; $("medida").value = ""; refrescar(); }
      else if (elegidos().size) { solo(null); refrescar(); }
      else if (herr !== "mano") elegir("mano");
      return true;
    }
    if (e.key === "Enter" && curso) { if (!escrita()) terminar(); return true; }
    if (e.key === "Enter" && !curso && elegida()?.tipo === "texto") { escribir(elegida(), true); return true; }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (curso) deshacer(); else if (elegidos().size) borrar(); else return false;
      return true;
    }
    if (curso && k === "c" && !e.shiftKey && cerrar()) return true;
    if (curso && k === "q" && !e.shiftKey && CON_CURVAS.includes(curso.tipo)) { alternarCurva(); return true; }
    if (curso && k === "u" && !e.shiftKey) { deshacer(); return true; }
    if (curso?.escala && !curso.libre && /^[\d,.]$/.test(e.key)) {
      $("medida").focus();
      $("medida").value += e.key;
      return true;
    }
    if (e.shiftKey && k === "o") { comentar(); return true; }
    // Las demás con Mayús son atajos de la aplicación.
    const h = Object.keys(T).find((n) => T[n].k === (e.shiftKey ? "⇧" + k : k));
    if (h) elegir(h);
    return !!h;
  }

  // ---------- Guardar y exportar ----------

  /** Anotaciones en el formato de `motor::lote`. */
  function enLote() {
    const L = [], n = numeros(), N = (x) => +x.toFixed(3);
    for (const a of lista) {
      const e = a.escala ?? PAPEL, g = v.giro(a.pag), tb = a.tipo === "tabla" ? datosTabla(a) : undefined;
      const pts = a.tipo === "resalte" ? esquinas(a.pts) : tb ? tablaDe(a, tb, g).esquinas : esNube(a) ? contornoNube(a) : a.tipo === "arco" ? puntosArco(a.pts) : a.curvas ? contorno(a, a.tipo === "area") : a.pts;
      // Con curvas o huecos no es una medida estándar del PDF: otro programa la recalcularía
      // con sus vértices y daría otra cifra. Va como polígono, con su valor escrito.
      const suyo = !!(a.curvas || a.huecos) && !!NOMBRE[a.tipo];
      const texto = tb ? tb.filas.map((f) => `${f.nombre}: ${f.x}`).join(" · ") : a.tipo === "arco" ? `${a.grupo || "Arco"}: ${numero(largoArco(a.pts) * e.porPt, e.unidad)} ${e.unidad}` : a.tipo === "angulo" ? `Ángulo: ${numero(grados(a.pts), "°")}°` : a.tipo === "sello" ? [a.texto, a.fecha].filter(Boolean).join(" ") : suyo ? `${a.grupo || NOMBRE[a.tipo]}: ${textoValor(a)}` : a.texto;
      // El comentario y el estado de las observaciones van también en el PDF.
      const nota = esObs(a) ? [a.coment, `(${ESTADOS[a.estado ?? "pendiente"]})`].filter(Boolean).join(" ") : "";
      L.push(["A", a.pag, SUBTIPO[a.tipo], rgb(a.color), limpio([texto, nota].filter(Boolean).join(" - ")), limpio(a.grupo), NOMBRE[a.tipo] && !suyo ? a.tipo : "-", e.porPt, e.unidad, e.nombre, n.get(a.id) ?? 0, pts.flat().map(N).join(",")]);
      for (const t of trazos(a, { giro: g, num: n.get(a.id), tabla: tb })) {
        if (t.t === "P") L.push(["P", t.trazo ? rgb(t.trazo) : "-", N(t.w), t.dash ? t.dash.map(N).join(",") : "-", t.relleno ? rgb(t.relleno) : "-", t.alfa, t.mult ? 1 : 0, t.d.map(([o, ...q]) => [o, ...q.map(N)].join(" ")).join(" ")]);
        else if (t.t === "I") {
          const f = fotos.get(t.foto), [q0, , q2, q3] = t.q; // arriba-izq., abajo-der. y abajo-izq.
          if (f?.b64) L.push(["I", [q2[0] - q3[0], q2[1] - q3[1], q0[0] - q3[0], q0[1] - q3[1], ...q3].map(N).join(","), f.w, f.h, f.b64]);
        }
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

  /** «12,30 m²», y en un área con huecos, de dónde sale. */
  function textoValor(a) {
    const x = valor(a), n = a.huecos?.length;
    return `${cifra(x.v, x.u)} ${x.u}` + (n ? ` (${cifra(x.bruta, x.u)} - ${cifra(x.resta, x.u)}, ${n} ${n === 1 ? "hueco" : "huecos"})` : "");
  }

  /** Ctrl+S: en el mismo archivo si el navegador lo permite; si no (o con `copia`), se descarga una copia. */
  let guardando = false;
  const guardar = v.atar(async (copia = false) => {
    if (!v.doc || guardando) return;
    if (curso) terminar();
    if (!lista.length && !v.ocr.enLote() && (copia || !v.conMarcas)) return v.avisar("Todavía no hay anotaciones que guardar.", 4000);
    guardando = true;
    try { await guardarYa(copia); } finally { guardando = false; }
  });
  async function guardarYa(copia) {
    const doc = v.doc, k = clave;
    let encima = !copia && v.encima, porque = "";
    if (encima && !(await v.permisoGuardar())) { encima = false; porque = "Sin permiso para guardar en el archivo: se ha descargado una copia."; }
    v.avisar("Guardando…");
    const sinFoto = (await Promise.all(lista.filter((a) => a.foto).map((a) => pedirFoto(a.foto)))).filter((f) => !f).length;
    const lote = [lista.length ? enLote() : "", v.ocr.enLote()].filter(Boolean).join("\n");
    const r = lote ? await v.geo({ tipo: "anotar", lote }) : { cola: null };
    if (v.doc !== doc) return;
    if (lote && !r.cola) {
      return v.avisar(/cifrad/i.test(r.error ?? "")
        ? "Este PDF está protegido y no admite anotaciones dentro. Las mediciones sí se pueden exportar a Excel."
        : `No se pudo guardar. ${r.error ?? ""}`, 9000);
    }
    const falta = sinFoto ? ` Faltan ${sinFoto} fotos que no están en este equipo.` : "";
    if (encima) {
      const de = v.archivo.size;
      // Se apunta antes de escribir: si se cierra justo después, al abrirlo se reconoce.
      const este = r.cola && { tam: de + r.cola.length, de, clave: k, huella: await huella(r.cola) };
      if (este) anotar("guardados", [...leer("guardados", []), este].slice(-300));
      anotar(k, { lista, escalas });
      const mal = await v.guardarEncima(r.cola);
      // Escrito: lo que se apuntó de guardados anteriores de este plano ya no hace falta.
      if (!mal) anotar("guardados", leer("guardados", []).filter((g) => g.clave !== k || g.huella === este?.huella));
      if (!mal) return v.avisar(`Guardado en «${v.archivo.name}».${falta}`, falta ? 9000 : 3500);
      porque = mal === "cambiado" ? "Otro programa ha cambiado el archivo desde que lo abriste. Para no pisarlo, se ha descargado una copia."
        : `No se pudo escribir en el archivo (¿está abierto en otro programa?). Se ha descargado una copia.`;
      console.warn("Guardar encima:", mal);
      if (!r.cola) return v.avisar("No se pudo escribir en el archivo.", 6000);
    }
    // El original no se toca: las anotaciones van añadidas al final.
    descargar(new Blob([v.archivo, r.cola], { type: "application/pdf" }), "-anotado.pdf");
    v.avisar((porque || (lista.length ? "PDF descargado con las anotaciones." : "PDF descargado con el texto reconocido.")) + falta, porque || falta ? 9000 : 5000);
  }

  const mediciones = () => lista.filter((a) => NOMBRE[a.tipo]).sort((a, b) => a.pag - b.pag);

  /** Suma por grupo (medida tipo); `pag` limita a una hoja. */
  function totales(pag = null) {
    const m = new Map();
    for (const a of mediciones()) {
      if (pag != null && a.pag !== pag) continue;
      if (!familia(a.tipo)) continue; // los ángulos no se suman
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

  const tiposBuenos = (L) => (Array.isArray(L) ? L : []).filter((m) => typeof m?.nombre === "string" && m.nombre.trim() && familia(m.herr) && /^#[0-9a-f]{6}$/i.test(m.color))
    .map((m, i) => ({ id: Date.now().toString(36) + i, nombre: m.nombre.trim().slice(0, 80), herr: m.herr, color: m.color.toLowerCase(), grosor: cota(+m.grosor || 1, 0.25, 8) }));
  const misma = (a, b) => a.nombre === b.nombre && familia(a.herr) === familia(b.herr);

  function importarTipos() {
    const e = document.createElement("input");
    e.type = "file";
    e.accept = ".json,application/json";
    e.onchange = async () => {
      try {
        const bien = tiposBuenos(JSON.parse(await e.files[0].text()).medidasTipo);
        if (!bien.length) return v.avisar("Ese archivo no tiene medidas tipo.", 5000);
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
  // ---------- Seguir en otro equipo ----------
  // Un archivo con todo lo hecho sobre un plano (anotaciones, escalas, observaciones y sus
  // fotos) para seguir editándolo en otro equipo. El PDF no va dentro.

  const FORMATO = "visor-planos/trabajo", son = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const fotosDe = (L) => [...new Set(L.flatMap((a) => [...(a.foto ? [a.foto] : []), ...(a.fotos ?? [])]))];
  /** Con qué se reconoce el plano aunque cambie de nombre: su principio y su final. */
  const muestra = async (b) => huella(await new Blob([b.slice(0, 65536), b.slice(Math.max(0, b.size - 65536))]).arrayBuffer());

  /** Da a cada anotación un nombre propio que conserva al editarla: así, al volver de otro equipo,
   *  se sabe cuál es cuál. Una copia lleva el de la original hasta aquí, que estrena el suyo. */
  function nombrar(L) {
    const vistos = new Set();
    for (const a of L) {
      if (!a.uid || vistos.has(a.uid)) a.uid = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
      vistos.add(a.uid);
    }
    return L;
  }

  const exportarTrabajo = v.atar(async () => {
    if (!v.doc) return;
    if (edicion) confirmarNota();
    if (curso) terminar();
    if (!lista.length) return v.avisar("Todavía no hay anotaciones que llevar a otro equipo.", 4000);
    const doc = v.doc, L = nombrar(lista), ids = fotosDe(L);
    cambiado();
    v.avisar("Preparando el archivo…");
    const F = (await Promise.all(ids.map((i) => pedirFoto(i)))).filter(Boolean).map(({ id, b64, w, h }) => ({ id, b64, w, h }));
    const t = {
      formato: FORMATO, version: 1, fecha: new Date().toISOString(),
      plano: { nombre: v.archivo.name, tam: v.archivo.size, muestra: await muestra(v.archivo), hojas: v.doc.n },
      escalas, lista: L, medidasTipo: catalogo.filter((c) => L.some((a) => a.grupo === c.nombre && familia(a.tipo) === familia(c.herr))), fotos: F,
    };
    if (v.doc !== doc) return;
    const blob = new Blob([JSON.stringify(t)], { type: "application/json" }), sufijo = "-trabajo.json", faltan = ids.length - F.length;
    const hecho = `${son(L.length, "anotación", "anotaciones")} y ${son(F.length, "foto", "fotos")}.${faltan ? ` Faltan ${son(faltan, "foto", "fotos")} que no están en este equipo.` : ""}`;
    // En el teléfono, el menú de compartir: así se manda por correo o AirDrop, o se guarda en Archivos.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare) {
      const f = new File([blob], v.archivo.name.replace(/(\.pdf)?$/i, "") + sufijo, { type: "application/json" });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f] }); return v.avisar(`Archivo listo: ${hecho}`, 5000); } catch (e) {
          if (e.name === "AbortError") return v.avisar();
        }
      }
    }
    descargar(blob, sufijo);
    v.avisar(`Archivo descargado: ${hecho} En el otro equipo, abre el plano y elige «Importar trabajo de otro equipo».`, 9000);
  });

  function importarTrabajo() {
    const e = document.createElement("input");
    e.type = "file";
    e.accept = ".json,application/json";
    e.onchange = () => { if (e.files[0]) leerTrabajo(e.files[0]); };
    e.click();
  }

  /** Una anotación que llega de fuera, comprobada (un archivo estropeado no debe romper el plano), o null. */
  function sana(a) {
    const num = Number.isFinite, punto = (q) => Array.isArray(q) && q.length === 2 && q.every(num), curvas = (c) => c === undefined || (c && typeof c === "object" && Object.entries(c).every(([i, q]) => /^\d+$/.test(i) && punto(q)));
    const figura = (f) => Array.isArray(f?.pts) && f.pts.length > 0 && f.pts.every(punto) && curvas(f.curvas), nFoto = (i) => typeof i === "string" && /^[\w-]{1,40}$/.test(i), hex = /^#[0-9a-f]{6}$/i;
    const texto = (x) => x == null || typeof x === "string", tinta = (x) => x == null || hex.test(x);
    if (!a || !Object.hasOwn(T, a.tipo) || ["mano", "seltexto", "recuadro", "hueco", "calibrar"].includes(a.tipo) || !Number.isInteger(a.pag) || a.pag < 0 || !figura(a)) return null;
    if (!hex.test(a.color) || !tinta(a.borde) || !tinta(a.fondo) || !(a.grosor >= 0 && a.grosor < 1000) || !(a.tam > 0 && a.tam < 5000) || (a.punta != null && !punto(a.punta)) || (a.giro != null && !num(a.giro))) return null;
    if (![a.texto, a.grupo, a.coment, a.alta, a.fecha].every(texto) || (a.estado != null && !Object.hasOwn(ESTADOS, a.estado))) return null;
    if ((a.huecos !== undefined && !(Array.isArray(a.huecos) && a.huecos.every(figura))) || (a.fotos !== undefined && !(Array.isArray(a.fotos) && a.fotos.every(nFoto))) || (a.tipo === "foto" && !nFoto(a.foto))) return null;
    if ((a.escala != null && !escalaSana(a.escala)) || (a.uid != null && !nFoto(a.uid))) return null;
    return a;
  }
  const escalaSana = (e) => e && e.porPt > 0 && Number.isFinite(e.porPt) && ["m", "cm", "mm"].includes(e.unidad) && typeof e.nombre === "string" && !/[\t\r\n]/.test(e.nombre);

  async function leerTrabajo(f) {
    let t;
    try { t = JSON.parse(await f.text()); } catch { return v.avisar("No se pudo leer ese archivo.", 5000); }
    if (t?.formato !== FORMATO) return v.avisar(t?.medidasTipo ? "Ese archivo es de medidas tipo: se importa desde el panel de mediciones." : "Ese archivo no es un trabajo de este visor.", 6000);
    if (t.version > 1) return v.avisar("Ese archivo es de una versión más nueva del visor. Recarga la página y prueba otra vez.", 7000);
    const L = (Array.isArray(t.lista) ? t.lista : []).filter(sana);
    if (!L.length || !(t.plano?.tam > 0)) return v.avisar("Ese archivo no tiene anotaciones que se puedan leer.", 5000);
    const r = {
      plano: { nombre: String(t.plano.nombre), tam: t.plano.tam, muestra: t.plano.muestra }, lista: L, malas: t.lista.length - L.length,
      escalas: Object.fromEntries(Object.entries(t.escalas ?? {}).filter(([k, e]) => /^(\d+|todas)$/.test(k) && escalaSana(e))),
      tipos: tiposBuenos(t.medidasTipo),
      fotos: (Array.isArray(t.fotos) ? t.fotos : []).filter((x) => /^[\w-]{1,40}$/.test(x?.id) && typeof x.b64 === "string" && /^[A-Za-z0-9+/]+=*$/.test(x.b64) && x.w > 0 && x.h > 0),
    };
    if (v.doc) return recibir(r);
    enEspera = r;
    v.avisar(`Trabajo leído. Ahora abre el plano «${r.plano.nombre}».`, 15000);
  }

  /** Pregunta qué hacer; devuelve "sustituir", "sumar" o "" (nada). */
  function preguntarTrabajo(textos, sumar, si) {
    const d = $("dlgTrabajo");
    $("textoTrabajo").replaceChildren(...textos.map((x) => crear("p", "", x)));
    $("sumarTrabajo").hidden = !sumar;
    $("siTrabajo").textContent = si;
    d.returnValue = "";
    d.showModal();
    return new Promise((ok) => d.addEventListener("close", () => ok(d.returnValue), { once: true }));
  }

  /** Pone en el plano abierto el trabajo `t` traído de otro equipo. */
  const recibir = v.atar(async (t) => {
    const doc = v.doc, archivo = v.archivo, { plano } = t;
    // (lo que no se pueda dibujar tampoco entra: dejaría el plano sin pintar)
    const cabe = (a) => { try { contornos(a); return a.pag < doc.n; } catch { return false; } };
    const L = t.lista.filter((a) => a.pag < doc.n && cabe(a)), fuera = t.lista.length - L.length + t.malas;
    // El plano abierto puede ser el mismo, el mismo con anotaciones ya guardadas dentro, u otro.
    const mismo = archivo.size >= plano.tam && (await muestra(archivo.slice(0, plano.tam))) === plano.muestra, conDentro = mismo && archivo.size > plano.tam;
    if (v.doc !== doc) return;
    if (!L.length) return v.avisar("Las anotaciones de ese archivo son de hojas que este plano no tiene.", 6000);
    if (edicion) confirmarNota();
    if (curso) terminar();
    const k = conDentro ? `doc:${plano.nombre}:${plano.tam}` : clave, g = conDentro ? leer(k, null) : null;
    const seña = ({ id: _, uid: _u, ...a }) => JSON.stringify(a), vienen = new Set(L.map(seña)), conocidas = new Set(L.map((a) => a.uid).filter(Boolean));
    // Lo de aquí que no viene igual: unas son otra versión de una del archivo; las demás solo están aquí.
    const distintas = nombrar([...lista, ...(g?.lista ?? [])]).filter((a) => !vienen.has(seña(a))), propias = distintas.filter((a) => !conocidas.has(a.uid)), n = distintas.length - propias.length;
    const textos = [
      ...(mismo ? [] : [`Este trabajo se hizo sobre «${plano.nombre}», que no es el mismo archivo que tienes abierto («${archivo.name}»). Si es otra revisión del plano, las marcas pueden quedar fuera de sitio.`]),
      ...(n ? [`${son(n, "anotación ha cambiado", "anotaciones han cambiado")} y ${n === 1 ? "quedará" : "quedarán"} como en el archivo.`] : []),
      ...(propias.length ? [`En este plano hay ${son(propias.length, "anotación que no está", "anotaciones que no están")} en el archivo. ¿Lo juntas todo o te quedas solo con lo del archivo?`] : []),
    ];
    const que = textos.length ? await preguntarTrabajo(textos, propias.length > 0, propias.length ? "Solo lo del archivo" : "Importar") : "sustituir";
    if (!que || v.doc !== doc) return;
    v.avisar("Importando…");
    let sinSitio = false;
    for (const x of t.fotos) {
      if (await pedirFoto(x.id)) continue;
      const d = { id: x.id, b64: x.b64, w: x.w, h: x.h, alta: Date.now() };
      try { fotos.set(d.id, await aImagen(d)); } catch { fotos.set(d.id, null); continue; } // imagen estropeada
      await enBase("readwrite", (q) => q.put(d)).catch(() => { sinSitio = true; });
    }
    const faltan = (await Promise.all(fotosDe(L).map((i) => pedirFoto(i)))).filter((f) => !f).length;
    if (v.doc !== doc) return;
    const nuevos = t.tipos.filter((m) => !catalogo.some((c) => misma(c, m)));
    if (nuevos.length) { catalogo = [...catalogo, ...nuevos]; guardarCatalogo(); }
    const antes = { ...(g?.escalas ?? {}), ...escalas }, E = { ...antes, ...t.escalas };
    // Al juntar, una escala puesta a mano aquí se respeta.
    if (que === "sumar") for (const i in antes) if (antes[i].origen !== "detectada") E[i] = antes[i];
    const junta = [...L, ...(que === "sumar" ? propias : [])].map((a, i) => ({ ...a, id: i + 1 }));
    const dicho = `${son(L.length, "anotación importada", "anotaciones importadas")}${t.fotos.length ? ` con ${son(t.fotos.length, "foto", "fotos")}` : ""}.`
      + (fuera ? ` ${son(fuera, "no se ha podido", "no se han podido")} poner en este plano.` : "") + (faltan ? ` Faltan ${son(faltan, "foto", "fotos")}.` : "") + (sinSitio ? ` ${SIN_SITIO}` : "");
    const dura = fuera || faltan || sinSitio ? 9000 : 5000;
    if (conDentro) {
      // El PDF abierto ya lleva marcas dentro: se separan del original, para no verlas dos veces.
      const este = { tam: archivo.size, de: plano.tam, clave: k, huella: await huella(await archivo.slice(plano.tam).arrayBuffer()) };
      if (!anotar(k, { lista: junta, escalas: E }) || !anotar("guardados", [...leer("guardados", []).filter((x) => x.huella !== este.huella), este].slice(-300))) return v.avisar("El navegador no tiene sitio para guardar el trabajo.", 7000);
      await v.reabrir();
      return v.avisar(dicho, dura);
    }
    escalas = E;
    solo(null);
    poner(junta);
    id = junta.length + 1;
    v.avisar(dicho, dura);
  });

  const cifra = (x, u) => (u === "ud" ? String(x) : numero(x, u));

  // Un texto que empiece por = + - @ Excel lo tomaría por una fórmula.
  const q = (s) => `"${String(s).replace(/^([=+@-])/, "'$1").replace(/"/g, '""')}"`;
  const enCsv = (F, sufijo) => descargar(new Blob(["\ufeff" + F.map((f) => f.join(";")).join("\r\n")], { type: "text/csv" }), sufijo);

  function excel() {
    const d = (x) => x.toFixed(3).replace(".", ",");
    const F = [["Hoja", "Tipo", "Grupo", "Valor", "Unidad", "Perímetro", "Escala", "Área bruta", "Huecos"].map(q)];
    for (const a of mediciones()) {
      const x = valor(a), ct = a.tipo === "conteo";
      F.push([a.pag + 1, q(NOMBRE[a.tipo]), q(a.grupo ?? ""), ct ? 1 : d(x.v), q(x.u), x.per ? d(x.per) : "", ct ? "" : q(a.escala.nombre), a.huecos ? d(x.bruta) : "", a.huecos ? d(x.resta) : ""]);
    }
    F.push([], ["Total por grupo", "Cantidad", "Suma", "Unidad"].map(q));
    for (const t of totales()) F.push([q(t.grupo), t.n, t.u === "ud" ? t.x : d(t.x), q(t.u)]);
    enCsv(F, "-mediciones.csv");
  }

  // ---------- Observaciones ----------

  const ESTADOS = { pendiente: "Pendiente", resuelto: "Resuelto" };
  const estadoDe = (a) => a.estado ?? "pendiente";
  const nombreObs = (a) => (esNube(a) ? "Nube" : NOMBRE[a.tipo] ?? T[a.tipo].n);
  const textoObs = (a) => a.coment ?? (a.tipo === "texto" || a.tipo === "sello" || esRaya(a) ? a.texto : "") ?? "";
  const observaciones = () => lista.filter(esObs).sort((a, b) => a.pag - b.pag || a.id - b.id);

  /** Abre la lista de observaciones; si hay una marca elegida, la apunta y deja escribir su comentario. */
  function comentar() {
    const s = elegida();
    if (s && !esObs(s)) sustituir({ ...s, estado: "pendiente", alta: hoy() });
    if (s) filtroObs = "todas";
    verObs = true;
    $("panel").hidden = false;
    refrescar();
    if (s) { const t = filasObs.get(s.id)?.querySelector("textarea"); t?.scrollIntoView({ block: "nearest" }); t?.focus(); }
  }

  function excelObs() {
    const F = [["Nº", "Hoja", "Tipo", "Comentario", "Estado", "Fecha"].map(q)];
    observaciones().forEach((a, i) => F.push([i + 1, a.pag + 1, q(nombreObs(a)), q(textoObs(a)), q(ESTADOS[estadoDe(a)]), q(a.alta ?? "")]));
    enCsv(F, "-observaciones.csv");
  }

  /** Una foto de una observación, en grande. */
  function verFoto(i, x) {
    const d = fotos.get(x);
    if (!d?.img) return v.avisar("Esa foto no está en este equipo.", 3000);
    $("fotoGrande").src = d.img.src;
    $("quitarFoto").onclick = () => {
      const { fotos: F, ...o } = lista.find((q) => q.id === i), r = F.filter((q) => q !== x);
      sustituir(r.length ? { ...o, fotos: r } : o);
      $("dlgFoto").close();
    };
    $("dlgFoto").showModal();
  }

  // ---------- Informe de observaciones ----------

  function pedirInforme() {
    const d = { titulo: "Informe de observaciones", autor: "", incluye: "todas", ...leer("informe", {}) };
    $("tituloInforme").value = d.titulo;
    $("autorInforme").value = d.autor;
    $("incluyeInforme").value = d.incluye;
    $("dlgInforme").showModal();
  }

  const hacerInforme = v.atar(async ({ titulo, autor, incluye }) => {
    const doc = v.doc, l = observaciones().map((a, i) => ({ a, n: i + 1 })).filter(({ a }) => incluye === "todas" || estadoDe(a) === incluye);
    if (!l.length) return v.avisar(incluye === "resuelto" ? "No hay observaciones resueltas." : "No hay observaciones pendientes.", 4000);
    const obs = [];
    let faltan = 0;
    $("informe").disabled = true;
    try {
      // Las fotos puestas sobre el plano también salen en los recortes.
      await Promise.all(lista.filter((a) => a.foto).map((a) => pedirFoto(a.foto)));
      for (const { a, n } of l) {
        v.avisar(`Preparando el informe… ${obs.length + 1} de ${l.length}`);
        const c = cajaDe([a]), E = [[c[0], c[1]], [c[2], c[3]]].map((q) => v.enVista(a.pag, q)), en = (f, k) => f(E[0][k], E[1][k]);
        const t = await v.recorte(a.pag, encuadre([en(Math.min, 0), en(Math.min, 1), en(Math.max, 0), en(Math.max, 1)], v.tam(a.pag)), 1000);
        if (v.doc !== doc) return;
        const F = (await Promise.all([...(a.foto ? [a.foto] : []), ...(a.fotos ?? [])].map((x) => pedirFoto(x))));
        faltan += F.filter((x) => !x).length;
        obs.push({
          n, tipo: nombreObs(a), hoja: a.pag + 1, fecha: a.alta, estado: estadoDe(a), coment: textoObs(a),
          img: { b64: t.toDataURL("image/jpeg", 0.88).split(",")[1], w: t.width, h: t.height },
          fotos: F.filter(Boolean).map(({ b64, w, h }) => ({ b64, w, h })),
        });
      }
      descargar(crearInforme({ titulo: titulo || "Informe de observaciones", autor, plano: v.archivo.name, fecha: hoy(), obs }), "-observaciones.pdf");
      v.avisar(faltan ? `Informe descargado, pero faltan ${faltan} fotos que no están en este equipo.` : "Informe descargado.", faltan ? 8000 : 4000);
    } catch (e) {
      console.warn("Informe:", e);
      v.avisar("No se pudo hacer el informe: " + e.message, 6000);
    } finally { $("informe").disabled = false; }
  });

  // Cada fila se reaprovecha: así no se pierde el foco ni el clic mientras se escribe.
  const filasObs = new Map();
  function filaObs(i) {
    const f = crear("li"), cab = crear("div", "cab"), t = crear("textarea"), a = () => lista.find((o) => o.id === i);
    const ir = boton("", () => {
      const o = a(), c = cajaDe([o]);
      elegir("mano");
      solo(i);
      v.mirar(o.pag, [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]);
      refrescar();
    });
    const es = boton("", () => sustituir({ ...a(), estado: estadoDe(a()) === "resuelto" ? "pendiente" : "resuelto" }));
    const fuera = boton("", () => { const { estado, alta, coment, fotos: _, ...o } = a(); sustituir(o); });
    ir.className = "ir"; es.className = "estadoObs"; fuera.className = "ico quitar";
    ir.title = "Ir a la marca";
    fuera.innerHTML = icono("cerrar");
    fuera.title = "Quitar de la lista (la marca se queda en el plano)";
    fuera.setAttribute("aria-label", "Quitar de la lista");
    t.rows = 2;
    t.placeholder = "Comentario";
    t.onchange = () => sustituir({ ...a(), coment: t.value.trim() });
    t.onkeydown = (e) => { if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); t.blur(); lienzo.focus(); } };
    cab.append(ir, es, fuera);
    const tira = crear("div", "fotosObs"), mas = boton("", () => { fotoPara = i; $("archivoFoto").click(); });
    mas.className = "masFoto";
    mas.innerHTML = icono("foto");
    mas.title = "Añadir una foto a esta observación";
    mas.append(crear("span", "", "Foto"));
    f.append(cab, t, tira);
    let puestas = null;
    /** Miniaturas de sus fotos (se rehacen solo si cambian). */
    const pintaFotos = (o, n) => {
      const k = (o.fotos ?? []).map((x) => x + (fotos.get(x)?.img ? "" : "?")).join();
      if (k === puestas) return;
      puestas = k;
      tira.replaceChildren(...(o.fotos ?? []).map((x, j) => {
        const b = boton("", () => verFoto(i, x)), d = fotos.get(x);
        b.className = "fotito";
        b.title = "Ver la foto";
        b.setAttribute("aria-label", `Ver la foto ${j + 1} de la observación ${n}`);
        if (d?.img) { const g = crear("img"); g.src = d.img.src; g.alt = ""; b.append(g); }
        else { b.innerHTML = icono("foto"); if (d === undefined) pedirFoto(x).then(() => refrescar()); }
        return b;
      }), mas);
    };
    f.pinta = (o, n) => {
      const e = estadoDe(o);
      if (f.dataset.icono !== o.tipo) { f.dataset.icono = o.tipo; ir.innerHTML = icono(o.tipo); ir.append(crear("b"), crear("small")); }
      ir.children[1].textContent = `${n}. ${nombreObs(o)}`;
      ir.children[2].textContent = `Hoja ${o.pag + 1}${o.alta ? " · " + o.alta : ""}`;
      ir.firstChild.style.color = o.color;
      ir.setAttribute("aria-pressed", String(elegidos().has(o.id)));
      es.textContent = ESTADOS[e];
      es.title = e === "resuelto" ? "Volver a dejarla pendiente" : "Darla por resuelta";
      f.dataset.estado = e;
      fuera.hidden = esNube(o);
      if (document.activeElement !== t) t.value = textoObs(o);
      t.setAttribute("aria-label", `Comentario de la observación ${n}`);
      pintaFotos(o, n);
    };
    return f;
  }

  function pintarObs() {
    const l = observaciones(), pend = l.filter((a) => estadoDe(a) === "pendiente").length;
    $("cuentaObs").textContent = l.length ? `${l.length} ${l.length === 1 ? "observación" : "observaciones"} · ${pend} ${pend === 1 ? "pendiente" : "pendientes"}` : "Las nubes de revisión aparecen aquí solas. Para apuntar cualquier otra marca, elígela y pulsa Comentar.";
    for (const b of $("filtroObs").children) b.setAttribute("aria-pressed", String(b.dataset.ver === filtroObs));
    $("filtroObs").hidden = !l.length;
    $("excelObs").disabled = $("informe").disabled = !l.length;
    for (const i of filasObs.keys()) if (!l.some((a) => a.id === i)) { filasObs.get(i).remove(); filasObs.delete(i); }
    let antes = null;
    l.forEach((a, n) => {
      if (!filasObs.has(a.id)) filasObs.set(a.id, filaObs(a.id));
      const f = filasObs.get(a.id);
      f.pinta(a, n + 1);
      f.hidden = filtroObs !== "todas" && estadoDe(a) !== filtroObs;
      // Solo se mueve si no está ya en su sitio (moverla le quitaría el foco).
      const sitio = antes ? antes.nextSibling : $("listaObs").firstChild;
      if (sitio !== f) $("listaObs").insertBefore(f, sitio);
      antes = f;
    });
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
    const b = botonesG[i], t = `${T[h].n} (${teclaDe(h)})`;
    b.innerHTML = icono(h);
    b.dataset.h = h;
    b.title = t;
    b.setAttribute("aria-label", t);
  }
  GRUPOS.forEach((g, i) => enseñar(i, enGrupo[i]));
  function desplegar(i, alternar = true) {
    const f = botonesG[i].nextElementSibling;
    if (!alternar && menuDe === f) return;
    abrirMenu(f, null, () => GRUPOS[i].map((h) => [T[h].n, herr === h, () => elegir(h), true, h, teclaDe(h), h]));
    // En la barra del costado, el grupo se abre a la derecha del botón.
    if (!estrecha()) {
      const r = botonesG[i].getBoundingClientRect(), m = $("menu");
      m.style.maxHeight = "";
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
      if (varias.size) return poner(lista.map((a) => (varias.has(a.id) ? { ...a, color: c } : a)));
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
    if (tipoActual() === "tabla") tamTabla = n; else if (tipoActual() === "sello") tamSello = n; else tam = n;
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
  $("duplicar").onclick = duplicar;
  $("copiarSel").onclick = copiar;
  $("pegar").onclick = pegar;
  $("comentar").onclick = comentar;
  $("excelObs").onclick = excelObs;
  $("informe").onclick = pedirInforme;
  $("llevar").onclick = exportarTrabajo;
  $("noTrabajo").onclick = () => $("dlgTrabajo").close("");
  $("cerrarInforme").onclick = () => $("dlgInforme").close();
  $("formInforme").onsubmit = (e) => {
    e.preventDefault();
    const d = { titulo: $("tituloInforme").value.trim(), autor: $("autorInforme").value.trim(), incluye: $("incluyeInforme").value };
    anotar("informe", d);
    $("dlgInforme").close();
    hacerInforme(d);
  };
  $("archivoFoto").onchange = (e) => { const f = [...e.target.files]; e.target.value = ""; if (!f.length) return; if (fotoPara != null) adjuntar(fotoPara, f); else ponerFotos(f); };
  for (const b of document.querySelectorAll("[data-panel]")) b.onclick = () => { verObs = b.dataset.panel === "obs"; refrescar(); };
  for (const b of $("filtroObs").children) b.onclick = () => { filtroObs = b.dataset.ver; refrescar(); };
  // Sello: el elegido en la lista (con su color) o uno propio.
  $("textoSello").append(...SELLOS.map(([t]) => new Option(t, t)), new Option("Otro…", "otro"));
  const cambiaSello = (n) => {
    Object.assign(sello, n);
    anotar("sello", sello);
    const s = elegida(), c = n.texto && SELLOS.find(([t]) => t === n.texto)?.[1];
    if (c) color.sellar = c;
    if (s?.tipo === "sello") sustituir({ ...s, texto: textoDeSello(), color: c ?? s.color, fecha: sello.fecha ? s.fecha ?? hoy() : null });
    else refrescar();
  };
  color.sellar = SELLOS.find(([t]) => t === sello.texto)?.[1] ?? color.sellar;
  $("textoSello").onchange = (e) => { cambiaSello({ texto: e.target.value }); if (sello.texto === "otro") $("otroSello").focus(); else lienzo.focus(); };
  $("otroSello").onchange = (e) => cambiaSello({ otro: e.target.value });
  $("otroSello").onkeydown = (e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); lienzo.focus(); } };
  $("fechaSello").onchange = (e) => { cambiaSello({ fecha: e.target.checked }); lienzo.focus(); };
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
  function abrirMenu(b, titulo, filas, punto = null) {
    if (menuDe === b && !punto) return cerrarMenu();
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
    m.scrollTop = 0;
    m.style.maxHeight = "";
    const r = b.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(innerWidth - m.offsetWidth - 4, r.right - m.offsetWidth)) + "px";
    if (punto) { // donde se ha hecho clic
      m.style.left = Math.max(4, Math.min(innerWidth - m.offsetWidth - 4, punto[0])) + "px";
      m.style.top = Math.max(4, Math.min(innerHeight - m.offsetHeight - 4, punto[1])) + "px";
      m.style.bottom = "auto";
      return;
    }
    // Hacia arriba desde la barra de abajo; hacia abajo desde la de arriba.
    const abajo = r.top < innerHeight / 2;
    m.style.top = abajo ? r.bottom + 6 + "px" : "auto";
    m.style.bottom = abajo ? "auto" : innerHeight - r.top + 6 + "px";
    m.style.maxHeight = (abajo ? innerHeight - r.bottom : r.top) - 14 + "px"; // si no cabe, se desplaza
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
  $("guardar").onclick = () => guardar();
  $("ladoCurvo").onclick = () => { alternarCurva(); lienzo.focus(); };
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
    lienzo.classList.toggle("preciso", herr !== "mano" && !DE_TEXTO.includes(herr));
    lienzo.classList.toggle("texto", DE_TEXTO.includes(herr));
    const pista = varias.size ? `${varias.size} anotaciones elegidas` : s ? (huecoSel != null && s.huecos?.[huecoSel] ? `Hueco de ${cifra(areaBruta(s.huecos[huecoSel]) * s.escala.porPt ** 2, s.escala.unidad + "²")} ${s.escala.unidad}²` : T[t].n) : conCurva ? (!curso ? "El primer lado será curvo: marca dónde empieza." : curso.via ? "Marca dónde acaba la curva." : "Marca un punto por el que pase la curva.") : curso?.nube ? "Marca dónde va el texto de la nube (Intro: sin nota)." : t === "distancia" && desplazar ? (curso?.colocando ? "Marca por dónde pasa la cota (Intro: sin desplazar)." : "Marca los dos extremos y luego dónde va la cota.") : T[t].pista;
    if ($("pista").textContent !== pista) { $("pista").textContent = pista; mostrarPista(); }

    const unColor = new Set(elegidas().map((a) => a.color)), hayElegidas = elegidos().size > 0;
    $("colores").hidden = varias.size ? false : !k || calibra || t === "foto" || t === "hueco";
    const c = varias.size ? (unColor.size === 1 || estrecha() ? [...unColor][0] : null) : s?.color ?? color[k];
    $("acciones").hidden = !hayElegidas;
    $("comentar").hidden = !s;
    $("pegar").hidden = herr !== "mano" || !copiado; // también con algo elegido: se copia y se cambia de hoja
    $("campoSello").hidden = t !== "sello";
    if (t === "sello") {
      const de = s ? SELLOS.find(([x]) => x.toUpperCase() === s.texto)?.[0] ?? "otro" : sello.texto;
      $("textoSello").value = de;
      $("otroSello").hidden = de !== "otro";
      if (document.activeElement !== $("otroSello")) $("otroSello").value = s ? s.texto : sello.otro;
      $("fechaSello").checked = s ? !!s.fecha : sello.fecha;
    }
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
    $("campoGrosor").hidden = !k || calibra || ["texto", "llamada", "conteo", "resalte", "tabla", "sello", "foto", "subrayado", "tachado", "hueco"].includes(t);
    $("tamTexto").value = s?.tam ?? (t === "tabla" ? tamTabla ?? tamDeTabla(v.pagina()) : t === "sello" ? tamSello ?? tamDeSello(v.pagina()) : tam);
    $("campoTam").hidden = !["texto", "distancia", "conteo", "tabla", "angulo", "sello", ...CON_COTAS].includes(t);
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
    $("campoGrupo").hidden = calibra || t === "hueco" || (k !== "medir" && k !== "contar");
    if (document.activeElement !== $("grupo")) $("grupo").value = s ? s.grupo ?? "" : t === "conteo" ? grupoConteo : grupo;
    const deTipo = catalogo.filter((c) => familia(c.herr) === familia(t)).map((c) => c.nombre);
    $("grupos").replaceChildren(...[...new Set([...deTipo, ...lista.filter((a) => (a.tipo === "conteo") === (t === "conteo")).map((a) => a.grupo).filter(Boolean)])].map((g) => new Option(g)));
    const nom = s ? s.grupo : t === "conteo" ? grupoConteo : grupo;
    $("guardarTipo").hidden = $("campoGrupo").hidden || !familia(t) || !!tipoDe(nom, t);

    const abierta = !!curso && !curso.libre && !curso.colocando && curso.tipo !== "texto";
    $("pista").hidden = abierta && !!curso.escala && !calibra && !conCurva; // deja sitio a la medida
    $("campoMedida").hidden = !abierta || !curso.escala || calibra || conCurva;
    $("ladoCurvo").hidden = !!s || !CON_CURVAS.includes(herr);
    $("ladoCurvo").setAttribute("aria-pressed", String(conCurva));
    $("unidadMedida").textContent = curso?.escala?.unidad ?? "";
    $("terminar").hidden = !abierta || !T[t].min;
    $("editarTexto").hidden = s?.tipo !== "texto";

    $("guardar").title = v.encima ? "Guardar en el mismo archivo (Ctrl+S)" : "Descargar el PDF con las anotaciones (Ctrl+S)";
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
    $("tabMedidas").hidden = verObs;
    $("tabObs").hidden = !verObs;
    for (const b of document.querySelectorAll("[data-panel]")) b.setAttribute("aria-selected", String((b.dataset.panel === "obs") === verObs));
    if (!$("panel").hidden) { if (verObs) pintarObs(); else pintarPanel(); }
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
      const b = boton("", () => { herr = "mano"; solo(a.id); v.mirar(a.pag, a.tipo === "area" ? sitioRotulo(a) : a.pts[0]); refrescar(); });
      b.setAttribute("aria-pressed", String(a.id === sel));
      b.append(crear("span", "", NOMBRE[a.tipo] + (a.grupo ? " · " + a.grupo : "")), crear("b", "", `${cifra(x.v, x.u)} ${x.u}`), crear("small", "", `Hoja ${a.pag + 1} · ${a.escala.nombre}${a.huecos ? ` · ${cifra(x.bruta, x.u)} - ${cifra(x.resta, x.u)}` : ""}`));
      f.append(b);
      return f;
    }));
  }

  return {
    get activa() { return herr !== "mano"; },
    /** A medio dibujar, mover o escribir. */
    get ocupada() { return !!(curso || gesto || edicion); },
    listaDe, releer,
    get marcas() { return lista; }, // cambia de objeto con cada cambio
    menu: abrirMenu,
    marcarTexto, ponerFotos, original, guardar, exportarTrabajo, importarTrabajo, leerTrabajo, abrir, abajo, mover, arriba, cancelarGesto, salir, tecla, pintar, pintarAnotaciones, refrescar, terminar,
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
    estado: () => ({ lista, escalas, herr, curso, cursor, catalogo, sel, varias: [...varias], fotos }), // para las pruebas
    /** Herramientas con su tecla, en el orden de la barra (para la lista de atajos). */
    atajos: () => ORDEN.filter(Boolean).map((h) => [T[h].n, teclaDe(h)]),
    enLote,
  };
}
