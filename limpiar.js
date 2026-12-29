// Antes de leer un plano se borra lo que no puede ser letra: marcos, muros, líneas de cota, los
// círculos de las burbujas… Lo que queda suelto y del tamaño de una letra es lo que se lee.

const CLARO = 48640, OSCURO = 25600; // lo que cuenta como tinta: más oscuro que 190; y la letra sobre un relleno gris, que 100
const luz = (c) => (c & 255) * 77 + ((c >> 8) & 255) * 151 + ((c >> 16) & 255) * 28;

/** Las piezas (dibujos de un solo trazo o que se tocan) de la imagen RGBA `px`, w × h:
 *  { n, X0, X1, Y } las tiras de píxeles oscuros y, de cada una, `de(i)`, su pieza { x0, x1, y0, y1, t (tinta) }. */
function piezas(px, w, h, tinta = CLARO) {
  // Tiras seguidas de píxeles oscuros, unidas con las que tocan de la fila de arriba.
  let cabe = 1 << 16, n = 0, X0 = new Int32Array(cabe), X1 = new Int32Array(cabe), Y = new Int32Array(cabe), P = new Int32Array(cabe);
  const raiz = (i) => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
  let a0 = 0, a1 = 0; // tiras de la fila de arriba
  for (let y = 0; y < h; y++) {
    const ini = n, f = y * w;
    let k = a0;
    for (let x = 0; x < w; x++) {
      if (luz(px[f + x]) > tinta) continue;
      const x0 = x;
      while (++x < w && luz(px[f + x]) <= tinta);
      if (n === cabe) {
        cabe *= 2;
        const mas = (A) => { const B = new Int32Array(cabe); B.set(A); return B; };
        X0 = mas(X0); X1 = mas(X1); Y = mas(Y); P = mas(P);
      }
      X0[n] = x0; X1[n] = x; Y[n] = y; P[n] = n;
      while (k < a1 && X1[k] < x0) k++;
      for (let j = k; j < a1 && X0[j] <= x; j++) { const r = raiz(j), s = raiz(n); if (r < s) P[s] = r; else P[r] = s; }
      n++;
    }
    a0 = ini; a1 = n;
  }
  // Caja, tinta y punto más oscuro de cada pieza.
  const C = new Map();
  for (let i = 0; i < n; i++) {
    const r = raiz(i);
    let c = C.get(r);
    if (!c) C.set(r, c = { x0: X0[i], x1: X1[i], y0: Y[i], y1: Y[i], t: 0, o: 255 });
    for (let j = Y[i] * w + X0[i], f = j + X1[i] - X0[i]; j < f; j++) { const v = (px[j] >> 8) & 255; if (v < c.o) c.o = v; }
    if (X0[i] < c.x0) c.x0 = X0[i];
    if (X1[i] > c.x1) c.x1 = X1[i];
    c.y1 = Y[i];
    c.t += X1[i] - X0[i];
  }
  return { n, X0, X1, Y, C, de: (i) => C.get(raiz(i)) };
}

/** Borra (en blanco) cada pieza que mida más de `tope` píxeles. Los rellenos se dejan: pueden
 *  llevar letras blancas dentro.
 *  Devuelve { Z, con }: las que quedan, con los puntos `P` de su borde (x, y seguidos), y la imagen con las
 *  letras que se habían ido con lo borrado (solo para lo que va girado). */
export function limpiar(px, w, h, tope) {
  const antes = px.slice(), { n, X0, X1, Y, C, de } = piezas(px, w, h);
  for (const c of C.values()) {
    const a = c.x1 - c.x0, b = c.y1 - c.y0 + 1;
    c.fuera = Math.max(a, b) > tope && !(Math.min(a, b) > tope / 5 && c.t > 0.45 * a * b);
    c.P = Math.max(a, b) <= tope ? [] : null;
  }
  // Se borra con un píxel de más alrededor: el borde difuminado.
  for (let i = 0; i < n; i++) {
    const c = de(i);
    c.P?.push(X0[i], Y[i], X1[i], Y[i], X0[i], Y[i] + 1, X1[i], Y[i] + 1);
    if (!c.fuera) continue;
    const y = Y[i], a = Math.max(0, X0[i] - 1), b = Math.min(w, X1[i] + 1);
    for (let k = Math.max(0, y - 1); k <= Math.min(h - 1, y + 1); k++) px.fill(0xffffffff, k * w + a, k * w + b);
  }
  const Q = [...C.values()].filter((c) => c.P);
  if (![...C.values()].some((c) => c.fuera)) return { Z: Q, con: px };
  // Letras negras que iban sobre un relleno gris, o pegadas a una línea más clara: vuelven, ellas solas.
  // (Aparte: en una tabla vuelven también trozos de la cuadrícula, y estorban a lo que va derecho.)
  const con = px.slice(), D = piezas(antes, w, h, OSCURO);
  for (const c of D.C.values()) { const a = c.x1 - c.x0, b = c.y1 - c.y0 + 1; c.P = Math.max(a, b) <= tope && Math.max(a, b) > tope / 40 ? [] : null; }
  for (let i = 0; i < D.n; i++) {
    const c = D.de(i), x = D.X0[i], y = D.Y[i], f = y * w;
    if (!c.P || luz(px[f + x]) <= OSCURO) continue; // (o no se había borrado)
    c.P.push(x, y, D.X1[i], y, x, y + 1, D.X1[i], y + 1);
    for (let j = x; j < D.X1[i]; j++) con[f + j] = antes[f + j];
  }
  pegadas(antes, px, w, h, tope, Q);
  for (const c of D.C.values()) if (c.P?.length) Q.push(c);
  return { Z: Q, con };
}

/** Las letras que tocaban una línea se han ido con ella (la tilde de «ÇÃO» en el título de una tabla, lo
 *  subrayado): se quita la línea sola y vuelve a `px` lo que queda, si sigue a otra letra, que si no
 *  volverían también trozos de la cuadrícula. `antes`: la imagen sin limpiar; `S`: las piezas que quedaron. */
function pegadas(antes, px, w, h, tope, S) {
  const largo = Math.round(tope / 2), sin = antes.slice(), alto = new Int32Array(w);
  for (let y = 0; y <= h; y++) for (let x = 0, f = y * w, r = 0; x <= w; x++) {
    const negro = y < h && x < w && luz(antes[f + x]) <= OSCURO;
    if (negro) r++; else { if (r >= largo) sin.fill(0xffffffff, f + x - r, f + x); r = 0; }
    if (x === w) break;
    if (negro) alto[x]++; else { if (alto[x] >= largo) for (let k = y - alto[x]; k < y; k++) sin[k * w + x] = 0xffffffff; alto[x] = 0; }
  }
  const E = piezas(sin, w, h, OSCURO), min = tope * 0.075, max = tope * 0.67, borrada = new Set();
  for (let i = 0; i < E.n; i++) if (luz(px[E.Y[i] * w + E.X0[i]]) > CLARO) borrada.add(E.de(i));
  const medida = (c) => { const a = c.x1 - c.x0, b = c.y1 - c.y0 + 1; return b >= min && b <= max && a <= 1.5 * b && a >= 0.2 * b && c.t > 0.12 * a * b && c.t < 0.93 * a * b; };
  let F = [...borrada].filter(medida);
  if (!F.length || F.length > 3000) return;
  // Al lado de otra letra: igual de alta, en el mismo renglón y sin hueco.
  const L = S.filter(medida), vuelven = new Set(), sigue = (c, s) => {
    const b = c.y1 - c.y0 + 1, d = s.y1 - s.y0 + 1, m = Math.min(b, d), hueco = Math.max(c.x0 - s.x1, s.x0 - c.x1);
    return hueco < 0.45 * m && hueco > -0.3 * m && Math.max(b, d) < 1.6 * m && Math.min(c.y1, s.y1) - Math.max(c.y0, s.y0) > 0.7 * m && (Math.abs(c.y1 - s.y1) < 0.2 * m || Math.abs(c.y0 - s.y0) < 0.15 * m);
  };
  for (let N = L; N.length;) { const M = F.filter((c) => N.some((s) => sigue(c, s))); for (const c of M) vuelven.add(c); F = F.filter((c) => !vuelven.has(c)); N = M; }
  // (y su acento, si iba suelto)
  const A = [...vuelven];
  for (const c of borrada) { const b = c.y1 - c.y0 + 1, a = c.x1 - c.x0; if (!vuelven.has(c) && A.some((s) => { const d = s.y1 - s.y0 + 1, x = (c.x0 + c.x1) / 2; return b < 0.4 * d && b > 0.07 * d && a > 0.2 * d && a < 0.8 * d && c.t < 0.9 * a * b && x > s.x0 && x < s.x1 && c.y1 < s.y0 + 0.1 * d && s.y0 - c.y1 < 0.25 * d; })) vuelven.add(c); }
  if (!vuelven.size) return;
  // Con su borde difuminado.
  for (let i = 0; i < E.n; i++) if (vuelven.has(E.de(i))) {
    const a = Math.max(0, E.X0[i] - 1), b = Math.min(w, E.X1[i] + 1);
    for (let y = Math.max(0, E.Y[i] - 1); y <= Math.min(h - 1, E.Y[i] + 1); y++) for (let x = a, f = y * w; x < b; x++) if (luz(sin[f + x]) < luz(px[f + x])) px[f + x] = sin[f + x];
  }
}

/** Lo que no se ha sabido leer (`px` ya sin lo leído): cada grupo de piezas seguidas del tamaño de
 *  una letra se copia, de uno en uno y bien separado, en una imagen nueva. Así salen los códigos
 *  sueltos que rodeados de dibujo pasan por alto.
 *  Devuelve { px, w, h, F: [{ y0, y1 (en la nueva), dx, dy (lo que hay que sumar para volver) }] } o null. */
export function renglones(px, w, h, ppp) {
  const min = ppp * 0.045, max = ppp * 0.4, L = [...piezas(px, w, h).C.values()].filter((c) => { const a = c.x1 - c.x0, b = c.y1 - c.y0 + 1; return b >= min && b <= max && a <= max * 1.5 && c.t < 0.9 * a * b; }).sort((a, b) => a.x0 - b.x0);
  if (L.length > 6000) return null; // una trama, no letras
  // Se van encadenando de izquierda a derecha.
  const G = [], vivos = [];
  for (const c of L) {
    const b = c.y1 - c.y0;
    let mejor = null;
    for (let i = vivos.length - 1; i >= 0; i--) {
      const g = vivos[i], hueco = c.x0 - g.x1;
      if (hueco > 1.2 * max) { vivos.splice(i, 1); continue; }
      const u = g.fin, bu = u.y1 - u.y0, junto = Math.min(c.y1, u.y1) - Math.max(c.y0, u.y0);
      if (hueco < 0.9 * Math.max(b, bu) && hueco > -0.5 * b && junto > 0.6 * Math.min(b, bu) && Math.max(b, bu) < 1.8 * Math.min(b, bu) && (!mejor || g.x1 > mejor.x1)) mejor = g;
    }
    if (mejor) { mejor.fin = c; mejor.n++; mejor.x1 = Math.max(mejor.x1, c.x1); mejor.y0 = Math.min(mejor.y0, c.y0); mejor.y1 = Math.max(mejor.y1, c.y1); } else { const g = { x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, n: 1, fin: c }; G.push(g); vivos.push(g); }
  }
  const S = G.filter((g) => g.n > 1 && g.x1 - g.x0 > 1.1 * (g.y1 - g.y0)).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).slice(0, 120);
  if (!S.length) return null;
  const m = Math.round(ppp * 0.12), W = Math.max(...S.map((g) => g.x1 - g.x0)) + 2 * m + 2, H = S.reduce((s, g) => s + g.y1 - g.y0 + 1 + m, m), r = new Uint32Array(W * H).fill(0xffffffff), F = [];
  let y = m;
  for (const g of S) {
    // (con algo de aire: el guion y el punto son piezas muy pequeñas, y van dentro)
    const a = Math.max(0, g.x0 - 1), b = Math.min(w, g.x1 + 1), alto = g.y1 - g.y0 + 1;
    for (let k = 0; k < alto; k++) r.set(px.subarray((g.y0 + k) * w + a, (g.y0 + k) * w + b), (y + k) * W + m);
    F.push({ y0: y, y1: y + alto, dx: a - m, dy: g.y0 - y });
    y += alto + m;
  }
  return { px: r, w: W, h: H, F };
}
