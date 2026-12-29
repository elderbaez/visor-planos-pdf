// El signo de diámetro (Ø), que el lector no conoce y le estropea la palabra entera. Se busca por su
// forma, se borra para que lea lo demás, y luego se vuelve a poner en su sitio.

const tinta = (c) => (c & 255) * 77 + ((c >> 8) & 255) * 151 + ((c >> 16) & 255) * 28 < 43520; // más oscuro que 170

/** ¿Hay un Ø en esa caja de la imagen? Un aro entero, y una raya que lo cruza subiendo a la derecha. */
export function esDiametro(px, w, h, x0, y0, x1, y1) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  const en = (r, a) => { const x = Math.floor(cx + r * rx * Math.cos(a)), y = Math.floor(cy - r * ry * Math.sin(a)); return x >= 0 && y >= 0 && x < w && y < h && tinta(px[y * w + x]); };
  if (!en(0, 0) && !en(0.12, 0.8) && !en(0.12, 3.9)) return false;
  // El aro, visto desde dentro hacia fuera.
  let aro = 0;
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; for (let r = 0.62; r < 1.06; r += 0.06) if (en(r, a)) { aro++; break; } }
  if (aro < 24) return false;
  // La raya; y a los lados, hueco (si no, es un 8, una @ o un borrón).
  for (let a = 0.55; a < 1.25; a += 0.07) {
    let si = 0, no = 0;
    for (let r = 0.1; r < 0.62; r += 0.08) for (const s of [0, Math.PI]) if (en(r, a + s)) si++;
    if (si < 13) continue;
    for (const d of [1.2, 1.57, 1.94]) for (const s of [0, Math.PI]) for (const r of [0.34, 0.44, 0.54]) if (en(r, a + s + d)) no++;
    if (no <= 1) return true;
  }
  return false;
}

/** Los Ø de un renglón derecho, entre las alturas `y0` e `y1`: [{ x0, x1 }]. */
export function diametros(px, w, h, y0, y1) {
  const R = [], alto = y1 - y0;
  for (let x = 0; x < w - 0.7 * alto; x += 1) {
    for (let a = 0.8; a <= 1.16; a += 0.06) if (esDiametro(px, w, h, x, y0, x + a * alto, y1)) { R.push({ x0: x, x1: Math.ceil(x + a * alto) }); x += a * alto; break; }
  }
  return R;
}

/** Junta cada signo con la palabra que lo sigue (y la que lo toca por delante: «4Ø12»). `W` y `D`: [{ t, x0, x1, y0, y1, … }], de un mismo renglón
 *  o de toda la hoja. Los que quedan solos no se cuentan: serán un símbolo del dibujo. */
export function juntar(W, D) {
  for (const d of D) {
    const alto = d.y1 - d.y0, junto = (o) => Math.min(o.y1, d.y1) - Math.max(o.y0, d.y0) > 0.5 * Math.min(alto, o.y1 - o.y0) && o.y1 - o.y0 < 2 * alto;
    let der = null, izq = null;
    for (const o of W) {
      if (!junto(o)) continue;
      if (o.x0 > d.x0 && o.x0 - d.x1 < 0.45 * alto && (!der || o.x0 < der.x0)) der = o;
      if (o !== der && o.x1 < d.x1 && d.x0 - o.x1 < 0.25 * alto && (!izq || o.x1 > izq.x1)) izq = o;
    }
    if (!der) continue; // (al final de una palabra no va nunca)
    der.t = (izq ? izq.t : "") + "Ø" + der.t;
    der.x0 = Math.min(der.x0, d.x0);
    if (izq) { der.x0 = izq.x0; der.y0 = Math.min(der.y0, izq.y0); der.y1 = Math.max(der.y1, izq.y1); izq.fuera = true; }
    W = W.filter((o) => !o.fuera);
  }
  return W;
}
