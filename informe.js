// Informe de observaciones en PDF, para enviarlo: una ficha por observación con su
// recorte del plano, comentario, estado y fotos. El PDF se escribe aquí mismo, sin
// bibliotecas: texto en Helvetica y fotos JPEG tal cual.
import { ancho, cota } from "./geometria.js?v=30";

const W = 595, H = 842, M = 42, UTIL = W - 2 * M, PIE = 48;
const NEGRO = "0.11 0.13 0.15", GRIS = "0.36 0.40 0.44", ACENTO = "0.05 0.37 0.44", RAYA = "0.80 0.83 0.85";
const ESTADO = { pendiente: ["Pendiente", "0.98 0.92 0.85", "0.60 0.29 0.00"], resuelto: ["Resuelto", "0.85 0.93 0.93", ACENTO] };

// Lo que WinAnsi tiene fuera de Latin-1.
const EXTRA = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99, "−": 0x2d };
function cadena(s) {
  let r = "";
  for (const ch of String(s).normalize("NFC")) {
    const c = EXTRA[ch] ?? ch.codePointAt(0), b = c === 9 ? 32 : c < 32 || c > 255 || (c > 126 && c < 160 && !(ch in EXTRA)) ? 63 : c;
    r += b === 40 || b === 41 || b === 92 ? "\\" + String.fromCharCode(b) : String.fromCharCode(b);
  }
  return `(${r})`;
}
const mide = (s, t, negrita) => ancho(s, t) * (negrita ? 1.07 : 1);

/** Parte un texto en renglones de `w` puntos como mucho (una palabra larguísima, por donde toque). */
export function partir(s, t, w, negrita = false) {
  const r = [];
  for (const linea of String(s).split(/\r?\n/)) {
    let u = "";
    for (let p of linea.split(/\s+/).filter(Boolean)) {
      if (u && mide(`${u} ${p}`, t, negrita) <= w) { u += " " + p; continue; }
      if (u) r.push(u);
      while (mide(p, t, negrita) > w && p.length > 1) {
        let n = p.length - 1;
        while (n > 1 && mide(p.slice(0, n), t, negrita) > w) n--;
        r.push(p.slice(0, n));
        p = p.slice(n);
      }
      u = p;
    }
    r.push(u);
  }
  while (r.length && !r[r.length - 1]) r.pop();
  return r;
}
const corta = (s, t, w) => { const l = partir(s, t, w); return l.length > 1 ? partir(s, t, w - ancho("…", t) * 1.8)[0] + "…" : l[0] ?? ""; };

/** `obs`: [{ n, tipo, hoja, fecha, estado, coment, img, fotos }]; las imágenes, { b64, w, h }. */
export function crearInforme({ titulo, autor, plano, fecha, obs }) {
  const paginas = [], imagenes = new Map();
  let c = null, y = 0; // página en curso y altura libre (desde abajo)
  const N = (x) => +x.toFixed(2);
  const pon = (s) => c.ops.push(s);
  const pagina = () => { c = { ops: [], imgs: new Set() }; paginas.push(c); y = H - M; };
  const texto = (x, yy, s, t, { negrita = false, color = NEGRO } = {}) => pon(`BT /${negrita ? "B" : "R"} ${t} Tf ${color} rg ${N(x)} ${N(yy)} Td ${cadena(s)} Tj ET`);
  const raya = (yy, color = RAYA, w = 0.6) => pon(`${color} RG ${w} w ${M} ${N(yy)} m ${W - M} ${N(yy)} l S`);
  /** Imagen metida en el hueco (x, arriba, w, h) sin deformarla; devuelve el alto que ocupa. */
  const imagen = (im, x, arriba, w, h, marco = true) => {
    if (!imagenes.has(im.b64)) imagenes.set(im.b64, { ...im, nombre: "I" + imagenes.size });
    const k = Math.min(w / im.w, h / im.h), a = im.w * k, b = im.h * k, { nombre } = imagenes.get(im.b64);
    c.imgs.add(nombre);
    pon(`q ${N(a)} 0 0 ${N(b)} ${N(x)} ${N(arriba - b)} cm /${nombre} Do Q`);
    if (marco) pon(`${RAYA} RG 0.6 w ${N(x)} ${N(arriba - b)} ${N(a)} ${N(b)} re S`);
    return b;
  };

  pagina();
  for (const l of partir(titulo, 18, UTIL, true)) { texto(M, y - 16, l, 18, { negrita: true }); y -= 23; }
  y -= 3;
  for (const l of [`Plano: ${plano}`, [`Fecha: ${fecha}`, autor && `Preparado por: ${autor}`].filter(Boolean).join("   ·   ")]) { texto(M, y - 10, corta(l, 10, UTIL), 10, { color: GRIS }); y -= 15; }
  const pend = obs.filter((o) => o.estado !== "resuelto").length, res = obs.length - pend;
  y -= 4;
  texto(M, y - 10, `${obs.length} ${obs.length === 1 ? "observación" : "observaciones"}: ${pend} ${pend === 1 ? "pendiente" : "pendientes"} y ${res} ${res === 1 ? "resuelta" : "resueltas"}`, 10.5, { negrita: true });
  y -= 22;
  raya(y, ACENTO, 1.4);
  y -= 16;

  const IW = 240, IH = 180, X2 = M + IW + 16, W2 = W - M - X2, PASO = 14.5;
  obs.forEach((o, i) => {
    const lineas = partir(o.coment || "Sin comentario.", 10.5, W2), caben = Math.floor((IH - 50) / PASO), alLado = lineas.slice(0, caben);
    const debajo = lineas.length > caben ? partir(lineas.slice(caben).join(" "), 10.5, UTIL) : [];
    // Con una o dos fotos, grandes; con más, tres por fila.
    const f = o.fotos ?? [], col = f.length > 2 ? 3 : 2, FW = (UTIL - 10 * (col - 1)) / col, FH = FW * 0.75;
    const alto = IH + (debajo.length ? 8 + debajo.length * PASO : 0) + (f.length ? 12 + FH : 0);
    // La ficha no se parte si cabe en una hoja.
    if (y - (i ? 16 : 0) - Math.min(alto, H - 2 * M - PIE) < PIE && y < H - M) pagina();
    else if (i && y < H - M) { raya(y); y -= 16; }
    const arriba = y;
    if (o.img) imagen(o.img, M, arriba, IW, IH);
    const [en, fondo, letra] = ESTADO[o.estado] ?? ESTADO.pendiente, we = mide(en, 9, true) + 14;
    texto(X2, arriba - 11, corta(`${o.n}. ${o.tipo}`, 12.5, W2 - we - 16), 12.5, { negrita: true });
    pon(`${fondo} rg ${N(W - M - we)} ${N(arriba - 15)} ${N(we)} 16 re f`);
    texto(W - M - we + 7, arriba - 10.5, en, 9, { negrita: true, color: letra });
    texto(X2, arriba - 27, [`Hoja ${o.hoja}`, o.fecha].filter(Boolean).join(" · "), 9.5, { color: GRIS });
    alLado.forEach((l, k) => texto(X2, arriba - 48 - k * PASO, l, 10.5, { color: o.coment ? NEGRO : GRIS }));
    y = arriba - IH;
    if (debajo.length) y -= 8;
    for (const l of debajo) {
      if (y - PASO < PIE) pagina();
      texto(M, y - 10, l, 10.5);
      y -= PASO;
    }
    for (let k = 0; k < f.length; k += col) {
      if (y - 12 - FH < PIE) pagina(); else y -= 12;
      const altos = f.slice(k, k + col).map((im, j) => imagen(im, M + j * (FW + 10), y, FW, FH));
      y -= Math.max(...altos);
    }
    y -= 16;
  });
  paginas.forEach((p, i) => {
    c = p;
    raya(PIE - 14);
    const s = `Página ${i + 1} de ${paginas.length}`;
    texto(M, PIE - 26, corta(plano, 8.5, UTIL - 100), 8.5, { color: GRIS });
    texto(W - M - ancho(s, 8.5), PIE - 26, s, 8.5, { color: GRIS });
  });

  // ---------- Escritura del archivo ----------
  const trozos = [], sitios = [];
  let n = 0;
  const bytes = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  const sale = (x) => { const b = typeof x === "string" ? bytes(x) : x; trozos.push(b); n += b.length; };
  const objeto = (i, s, datos) => {
    sitios[i] = n;
    sale(`${i} 0 obj\n${s}\n`);
    if (datos) { sale("stream\n"); sale(datos); sale("\nendstream\n"); }
    sale("endobj\n");
  };
  const LI = [...imagenes.values()], im0 = 6, pg0 = im0 + LI.length, total = pg0 + paginas.length * 2;
  sale("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  objeto(1, "<< /Type /Catalog /Pages 2 0 R /Lang (es) >>");
  objeto(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${pg0 + i * 2} 0 R`).join(" ")}] >>`);
  objeto(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objeto(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objeto(5, `<< /Title ${cadena(titulo)} /Creator (Visor de planos PDF) >>`);
  LI.forEach((im, i) => {
    const d = bytes(atob(im.b64));
    objeto(im0 + i, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${d.length} >>`, d);
  });
  paginas.forEach((p, i) => {
    const d = bytes(p.ops.join("\n")), x = LI.map((im, k) => (p.imgs.has(im.nombre) ? `/${im.nombre} ${im0 + k} 0 R` : "")).filter(Boolean).join(" ");
    objeto(pg0 + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${pg0 + i * 2 + 1} 0 R /Resources << /Font << /R 3 0 R /B 4 0 R >> /XObject << ${x} >> >> >>`);
    objeto(pg0 + i * 2 + 1, `<< /Length ${d.length} >>`, d);
  });
  const xref = n;
  sale(`xref\n0 ${total}\n0000000000 65535 f \n${sitios.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(trozos, { type: "application/pdf" });
}

/** Trozo de la hoja que se enseña de una marca que ocupa `caja` ([u0, v0, u1, v1], como se ve):
 *  con sitio alrededor para reconocer dónde está, en proporción 4:3 y sin salirse de la hoja. */
export function encuadre([u0, v0, u1, v1], [w, h]) {
  let a = Math.max((u1 - u0) * 1.4, (v1 - v0) * 1.4 * (4 / 3), Math.max(w, h) * 0.2), b = a * 0.75;
  a = Math.min(a, w); b = Math.min(b, h);
  const u = cota((u0 + u1) / 2 - a / 2, 0, w - a), v = cota((v0 + v1) / 2 - b / 2, 0, h - b);
  return [u, v, u + a, v + b];
}
