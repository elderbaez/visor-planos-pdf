// Los textos escritos de lado o inclinados (cotas verticales, ejes, nombres a lo largo de un muro).
// El lector solo entiende renglones derechos: aquí se buscan las letras que van en fila en cualquier
// otra dirección, y cada fila se copia enderezada, para leerla como las demás.

const ALTO = 38, MARGEN = 40, MAXIMO = 400; // alto de letra y borde del recorte (px); filas por trozo, como mucho

/** Las filas de letras que no van de izquierda a derecha.
 *  `Z`: las piezas de la imagen ({ x0, x1, y0, y1, t, o: lo oscura que es, P: sus puntos del borde }); `ppp`, sus puntos por pulgada.
 *  Devuelve [{ a (ángulo, en radianes), u0, u1 (de dónde a dónde, en esa dirección), v0, v1 (y a lo ancho), largo, alto,
 *  o (lo oscura que es), n (sus piezas), puntos (véase `sueltos`) }]. */
export function filas(Z, ppp) {
  const min = ppp * 0.045, max = ppp * 0.4, L = [];
  for (const c of Z) {
    const a = c.x1 - c.x0, b = c.y1 - c.y0 + 1, m = Math.max(a, b);
    if (m >= min && m <= max && c.t < 0.93 * a * b + 9 && c.t > 0.08 * a * b) L.push({ ...c, c, m, x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1 + 1) / 2, filas: [], usada: false });
  }
  if (L.length < 2 || L.length > 9000) return []; // una trama, no letras
  // Quién está cerca de quién.
  const lado = max, R = new Map(), k = (x, y) => Math.floor(x / lado) * 4096 + Math.floor(y / lado);
  L.forEach((c, i) => { c.i = i; const q = k(c.x, c.y); if (R.has(q)) R.get(q).push(c); else R.set(q, [c]); });
  const cerca = (c, f) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const d of R.get(k(c.x + i * lado, c.y + j * lado)) ?? []) if (d !== c) f(d); };
  const hueco = (c, d) => Math.hypot(Math.max(0, c.x0 - d.x1, d.x0 - c.x1), Math.max(0, c.y0 - d.y1, d.y0 - c.y1));
  // (y las manchas pequeñas: el punto y la coma)
  const M = new Map();
  for (const c of Z) if (c.x1 - c.x0 <= 0.6 * min + 2 && c.y1 - c.y0 < 0.9 * min + 2) { const q = k(c.x0, c.y0); if (M.has(q)) M.get(q).push(c); else M.set(q, [c]); }
  const cerca2 = (c, f) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of M.get(k(c.x + i * lado, c.y + j * lado)) ?? []) f(d); };
  const parejas = [];
  for (const c of L) cerca(c, (d) => {
    if (d.i < c.i) return;
    const m = Math.max(c.m, d.m), h = hueco(c, d);
    if (h < 0.5 * m && Math.min(c.m, d.m) > 0.4 * m && Math.abs(c.o - d.o) < 60) parejas.push([h / m, c, d]);
  });
  parejas.sort((a, b) => a[0] - b[0]);
  // De cada pareja se tira hacia los dos lados, mientras haya letras parecidas en línea.
  const F = [];
  for (const [, c, d] of parejas) {
    if (c.filas.some((f) => d.filas.includes(f))) continue;
    const S = [c, d], u = recta(S), f = { S, u, m: Math.max(c.m, d.m) };
    for (const s of [1, -1]) for (;;) {
      const p = s > 0 ? S.at(-1) : S[0];
      let mejor = null, dm = Infinity;
      cerca(p, (e) => {
        if (S.includes(e)) return;
        const dx = e.x - p.x, dy = e.y - p.y, t = s * (dx * f.u.x + dy * f.u.y), h = hueco(p, e);
        if (t < 0.25 * f.m || h > 1.15 * f.m || t >= dm || e.m < 0.4 * f.m || e.m > 1.8 * f.m || Math.abs(e.o - p.o) >= 60) return;
        // En línea con toda la fila (o, si aún son dos, con la última).
        const o = f.u, v = Math.abs((e.x - o.cx) * o.y - (e.y - o.cy) * o.x);
        if (v > (S.length < 3 ? 0.45 : 0.4) * f.m) return;
        mejor = e; dm = t;
      });
      if (!mejor) break;
      if (s > 0) S.push(mejor); else S.unshift(mejor);
      f.u = recta(S);
      f.m = [...S].sort((a, b) => a.m - b.m)[Math.floor(S.length * 0.7)].m;
    }
    let h = 0;
    for (let i = 1; i < S.length; i++) h += hueco(S[i - 1], S[i]);
    f.nota = S.length * Math.max(0.15, 1 - 1.6 * h / (S.length - 1) / f.m);
    for (const e of S) e.filas.push(f);
    F.push(f);
  }
  // Una letra solo va en una fila: ganan las largas y apretadas. Las derechas se dejan para el lector.
  F.sort((a, b) => b.nota - a.nota);
  const G = [];
  for (const f of F) {
    const libres = f.S.filter((c) => !c.usada);
    if (libres.length < 2 || libres.length < 0.7 * f.S.length) continue;
    for (const c of libres) c.usada = true;
    // Las flechas, los símbolos y los restos de los extremos no son de la palabra.
    let S = f.S, g = enderezar(S, f.m, min);
    for (let v = 0; g && v < 4 && S.length > 2; v++) {
      const A = S.map((c) => medida(c, g).alto), m = [...A].sort((a, b) => a - b)[Math.floor(S.length / 2)], raro = (a) => a > 1.4 * m || a < 0.3 * m, i = raro(A[0]) ? 1 : 0, j = raro(A.at(-1)) ? 1 : 0;
      if (!i && !j) break;
      S = S.slice(i, S.length - j);
      g = S.length > 1 ? enderezar(S, f.m, min) : null;
    }
    if (g && (g.puntos = sueltos(S, g, cerca2))) { g.o = Math.max(...S.map((c) => c.o)); g.n = S.length; G.push(g); }
    if (G.length >= MAXIMO) return G;
  }
  // Las palabras cortas cuyas letras se tocan son una sola pieza, alargada.
  for (const c of L) {
    if (c.usada || c.m < 1.6 * min || c.P?.length < 24) continue;
    let g = enderezar([c], c.m, min, true);
    if (!g || g.largo < 1.3 * g.alto || g.largo > 5 * g.alto || c.t < 0.18 * g.largo * g.alto || c.t > 0.47 * g.largo * g.alto) continue; // (las flechas, la mitad)
    // Y lo que lleve a continuación, como un subíndice.
    const S = [c];
    cerca(c, (e) => { if (e.usada) return; const m = medida(e, g); if (m.v0 > g.v0 - 0.4 * g.alto && m.v1 < g.v1 + 0.4 * g.alto && m.alto > 0.45 * g.alto && Math.abs(m.u - (g.u0 + g.u1) / 2) < g.largo / 2 + 0.8 * g.alto) S.push(e); });
    if (S.length > 1) { const p = (e) => medida(e, g).u, h = enderezar(S.sort((a, b) => p(a) - p(b)), g.alto, min); if (h && h.alto < 1.35 * g.alto) { g = h; for (const e of S) e.usada = true; } }
    if (g.largo < 1.5 * g.alto) continue;
    g.puntos = [];
    g.o = c.o;
    g.n = 2;
    G.push(g);
    if (G.length >= MAXIMO) break;
  }
  return G;
}

/** Lo que ocupa una pieza puesta en la dirección de la fila `g`. */
function medida({ c }, g) {
  const x = Math.cos(g.a), y = Math.sin(g.a);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < c.P.length; i += 2) { const p = c.P[i] * x + c.P[i + 1] * y, q = c.P[i + 1] * x - c.P[i] * y; if (p < u0) u0 = p; if (p > u1) u1 = p; if (q < v0) v0 = q; if (q > v1) v1 = q; }
  return { u: (u0 + u1) / 2, v0, v1, largo: u1 - u0, alto: v1 - v0 };
}

/** ¿Parecen letras? Ya enderezadas, casi todas han de ser igual de altas y no estar vacías de tinta.
 *  Si lo parecen, dónde llevan un punto o una coma: [{ u (a lo largo de la fila), coma, n (letras que hay antes) }]. */
function sueltos(S, g, cerca) {
  const x = Math.cos(g.a), y = Math.sin(g.a), L = [];
  let altas = 0, anchas = 0;
  for (const c of S) {
    const m = medida(c, g);
    if (m.alto > 0.62 * g.alto) altas++;
    if (m.largo > 2.2 * g.alto) anchas++;
    L.push(m.u);
  }
  if (altas < 0.6 * S.length || anchas > 0.3 * S.length) return null;
  const R = new Map(), o = Math.min(...S.map((c) => c.o));
  for (const c of S) cerca(c, (d) => {
    if (R.has(d) || d.o > o + 90) return;
    const cx = (d.x0 + d.x1) / 2, cy = (d.y0 + d.y1 + 1) / 2, u = cx * x + cy * y, v = cy * x - cx * y, m = Math.max(d.x1 - d.x0, d.y1 - d.y0 + 1);
    if (u < g.u0 || u > g.u1 || m > 0.42 * g.alto || m < 0.09 * g.alto) return;
    // Abajo (o arriba, si la fila está del revés).
    const s = (v - g.v0) / g.alto;
    if (s > 0.75 || s < 0.25) R.set(d, { u, abajo: s > 0.5, coma: m > 0.33 * g.alto, t: d.t, n: L.filter((l) => l < u).length, de: S.length });
  });
  return [...R.values()].sort((a, b) => a.u - b.u);
}

/** La recta que pasa por los centros: { cx, cy, x, y } (x, y: hacia dónde va, de la primera a la última). */
function recta(S) {
  let cx = 0, cy = 0, a = 0, b = 0, c = 0;
  for (const p of S) { cx += p.x; cy += p.y; }
  cx /= S.length; cy /= S.length;
  for (const p of S) { const x = p.x - cx, y = p.y - cy; a += x * x; b += x * y; c += y * y; }
  const g = 0.5 * Math.atan2(2 * b, a - c), p = S[0], q = S.at(-1), s = (q.x - p.x) * Math.cos(g) + (q.y - p.y) * Math.sin(g) < 0 ? -1 : 1;
  return { cx, cy, x: s * Math.cos(g), y: s * Math.sin(g) };
}

/** El ángulo justo de una fila, y su caja. Nada si va derecha. */
function enderezar(S, m, min, sola) {
  const u = sola ? { x: 0, y: -1 } : recta(S);
  let a = Math.atan2(u.y, u.x);
  // Se lee de izquierda a derecha, o de abajo arriba.
  if (a > Math.PI / 2 - 0.12) a -= Math.PI; else if (a <= -Math.PI / 2 - 0.12) a += Math.PI;
  const mide = (a) => {
    const x = Math.cos(a), y = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const { c } of S) for (let i = 0; i < c.P.length; i += 2) {
      const p = c.P[i] * x + c.P[i + 1] * y, q = c.P[i + 1] * x - c.P[i] * y;
      if (p < u0) u0 = p;
      if (p > u1) u1 = p;
      if (q < v0) v0 = q;
      if (q > v1) v1 = q;
    }
    return { a, u0, u1, v0, v1, alto: v1 - v0, largo: u1 - u0 };
  };
  // El ángulo que deja la fila más baja: el de los centros baila con las comas y los subíndices.
  const paso = Math.PI / 180, margen = sola ? 5 : Math.round(Math.min(25, Math.max(3, 75 / S.length)));
  let g = mide(a);
  if (sola) for (let i = 6; i < 180; i += 6) { const h = mide(a + i * paso); if (h.alto < g.alto) g = h; } // (de un lado a otro)
  if (sola) a = g.a > Math.PI / 2 - 0.12 ? g.a - Math.PI : g.a, g = mide(a);
  for (let i = -margen; i <= margen; i++) { const h = mide(a + i * paso); if (h.alto < g.alto) g = h; }
  // Casi vertical es vertical.
  const recto = mide(-Math.PI / 2);
  if (Math.abs(g.a + Math.PI / 2) < 4 * paso && recto.alto < g.alto * 1.12) g = recto;
  if (Math.abs(g.a) < (4 + 36 / S.length) * paso || g.alto < min || g.largo < 1.05 * g.alto || g.alto > 2.2 * m) return null;
  return g;
}

/** La fila `g` de la imagen, enderezada (con `vuelta`, cabeza abajo) y sola en una imagen pequeña: entre
 *  otras, el lector las junta o las da por dibujo. Y sin el gris del papel, que también le confunde.
 *  Devuelve { px, w, h, k (px nuevos por cada uno), margen, punto(x, y) → el de la imagen de antes }. */
export function recorte(px, w, h, g, vuelta) {
  const k = Math.min(3, Math.max(0.4, ALTO / g.alto)), W = Math.ceil(g.largo * k) + 2 * MARGEN, H = Math.ceil(g.alto * k) + 2 * MARGEN, r = new Uint32Array(W * H).fill(0xffffffff);
  const gris = (i) => { const c = px[i]; return (c & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + ((c >> 16) & 255) * 0.11; };
  const s = vuelta ? -1 : 1, ax = s * Math.cos(g.a), ay = s * Math.sin(g.a), u = vuelta ? -g.u1 : g.u0, v = vuelta ? -g.v1 : g.v0;
  const punto = (X, Y) => { const p = u + (X - MARGEN) / k, q = v + (Y - MARGEN) / k; return [p * ax - q * ay, p * ay + q * ax]; };
  for (let Y = MARGEN - 3; Y < H - MARGEN + 3; Y++) for (let X = MARGEN - 3; X < W - MARGEN + 3; X++) {
    const [x, y] = punto(X + 0.5, Y + 0.5), i = Math.floor(x - 0.5), j = Math.floor(y - 0.5);
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue;
    const a = x - 0.5 - i, b = y - 0.5 - j, o = j * w + i, c = (gris(o) * (1 - a) + gris(o + 1) * a) * (1 - b) + (gris(o + w) * (1 - a) + gris(o + w + 1) * a) * b | 0;
    if (c < 200) r[Y * W + X] = 0xff000000 | c << 16 | c << 8 | c;
  }
  return { px: r, w: W, h: H, k, margen: MARGEN, punto };
}
