// Puente entre JavaScript y el motor en WebAssembly (navegador y Node).

export class Motor {
  /** @param modulo WebAssembly.Module
   *  @param leerFuente (nombre) => Uint8Array | null, síncrona
   *  @param maxMB memoria para páginas ya interpretadas
   *  @param maxMpx millones de píxeles, como mucho, por imagen
   *  @param textoJunto sacar el texto al preparar cada hoja (menos memoria, algo más lento) */
  static async crear(modulo, leerFuente, maxMB = 384, maxMpx = 40, textoJunto = false) {
    const m = new Motor();
    m.ultimoAviso = "";
    let fuente = null;
    const texto = (p, n) => new TextDecoder().decode(m.mem(p, n));
    const inst = await WebAssembly.instantiate(modulo, {
      cota: {
        aviso: (p, n) => { m.ultimoAviso = texto(p, n); console.warn("[motor]", m.ultimoAviso); },
        fuente_tam: (p, n) => { fuente = leerFuente(texto(p, n)); return fuente ? fuente.length : 0; },
        fuente_copia: (p) => { m.mem(p, fuente.length).set(fuente); fuente = null; },
      },
    });
    m.x = inst.exports;
    m.x.iniciar(maxMB);
    m.x.limite_imagenes(maxMpx);
    m.maxMpx = m.mpx = maxMpx;
    m.x.texto_junto(textoJunto ? 1 : 0);
    m.finas = false;
    return m;
  }

  // Los punteros llegan con signo: por encima de 2 GB hay que pasarlos a positivo.
  /** Memoria que ocupa esta copia del motor, en bytes (no baja nunca: WebAssembly no la devuelve). */
  memoria() { return this.x.memory.buffer.byteLength; }
  mem(p, n) { return new Uint8Array(this.x.memory.buffer, p >>> 0, n >>> 0); }

  reservar(n) {
    const p = this.x.reservar(n) >>> 0;
    if (!p) throw new Error("No hay memoria suficiente para este PDF");
    return p;
  }

  /** `escribir(destino: (desde, n) => Uint8Array)` copia el PDF por trozos.
   *  Devuelve 0 = bien, 1 = pide contraseña, 2 = no se puede abrir. */
  abrir(tamano, escribir, clave = "") {
    const p = this.reservar(tamano);
    escribir((desde, n) => this.mem(p + desde, n));
    const c = new TextEncoder().encode(clave);
    const pc = this.x.reservar(c.length) >>> 0;
    this.mem(pc, c.length).set(c);
    return this.x.abrir(p, tamano, pc, c.length);
  }

  paginas() { return this.x.paginas() >>> 0; }

  tam(n) {
    const p = this.x.tam(n) >>> 0;
    return p ? Array.from(new Float64Array(this.x.memory.buffer, p, 2)) : null;
  }

  preparar(n) { return this.x.preparar(n) === 1; }

  /** Píxeles RGBA (vista directa: hay que copiarla antes de volver a llamar). */
  pintar(n, zoom, x, y, w, h) {
    const p = this.x.pintar(n, zoom, x, y, w, h) >>> 0;
    return p ? this.mem(p, w * h * 4) : null;
  }

  /** Recorte visible y giro de la hoja: [x0, y0, x1, y1, grados]. */
  hoja(n) {
    const p = this.x.hoja(n) >>> 0;
    return p ? Array.from(new Float64Array(this.x.memory.buffer, p, 5)) : null;
  }

  lineasFinas(si) {
    if (si === this.finas) return;
    this.finas = si;
    this.x.lineas_finas(si ? 1 : 0);
  }

  /** Punto del dibujo más cercano a menos de `r`: [x, y, tipo] o null.
   *  `tipos`: suma de 1 extremo, 2 cruce, 4 punto medio y 8 línea. */
  iman(n, x, y, r, tipos = 15) {
    const p = this.x.iman(n, x, y, r, tipos) >>> 0;
    return p ? Array.from(new Float64Array(this.x.memory.buffer, p, 7)) : null;
  }

  escalas(n) {
    const p = this.x.escalas(n);
    return new TextDecoder().decode(this.mem(p, this.x.largo())).split("\n").filter(Boolean).map((l) => {
      const [porPt, unidad, nombre] = l.split("\t");
      return { porPt: +porPt, unidad: unidad || "ud", nombre: nombre || "propia" };
    });
  }

  /** Texto que deja el motor en su salida (tras una llamada que la rellena). */
  salida(p) { return p >>> 0 ? new TextDecoder().decode(this.mem(p, this.x.largo())) : ""; }
  static cajas(c) {
    const v = c.split(" ").map(Number), r = [];
    for (let i = 0; i + 7 < v.length; i += 8) r.push([[v[i], v[i + 1]], [v[i + 2], v[i + 3]], [v[i + 4], v[i + 5]], [v[i + 6], v[i + 7]]]);
    return r;
  }
  static destino(hoja, y, web) { return +hoja >= 0 ? { hoja: +hoja, y: y === "" ? null : +y } : web ? { web } : null; }

  /** Texto entre los puntos a y b (en puntos del PDF) de la hoja n: { cajas, texto } o null. */
  seleccion(n, a, b) {
    const s = this.salida(this.x.seleccion(n, a[0], a[1], b[0], b[1]));
    if (!s) return null;
    const i = s.indexOf("\t");
    return { cajas: Motor.cajas(s.slice(0, i)), texto: s.slice(i + 1) };
  }

  /** Todo el texto de la hoja n, por líneas: { t: [texto], q: Float32Array(8 por línea),
   *  pos: [dónde empieza cada letra, de 0 a 1000, y el final] (solo con `letras`) }. */
  lineas(n, letras = false) {
    const l = this.salida(this.x.lineas(n, letras ? 1 : 0)).split("\n");
    l.pop();
    const t = [], q = new Float32Array(l.length * 8), pos = letras ? [] : null;
    l.forEach((f, i) => {
      const a = f.indexOf("\t"), b = f.indexOf("\t", a + 1);
      q.set(f.slice(0, a).split(" ").map(Number), i * 8);
      pos?.push(f.slice(a + 1, b).split(" ").map(Number));
      t.push(f.slice(b + 1));
    });
    return { t, q, pos };
  }

  /** Gira la vista de todas las hojas (0, 90, 180, 270). */
  girar(grados) { this.x.girar(grados); }

  /** Índice del PDF: [{ nivel, titulo, abierto, destino }]. */
  indice() {
    return this.salida(this.x.indice()).split("\n").filter(Boolean).map((l) => {
      const [nivel, titulo, abierto, hoja, y, web] = l.split("\t");
      return { nivel: +nivel, titulo, abierto: abierto === "1", destino: Motor.destino(hoja, y, web) };
    });
  }

  /** Enlaces de la hoja n: [{ rect: [x0, y0, x1, y1], destino }]. */
  enlaces(n) {
    return this.salida(this.x.enlaces(n)).split("\n").filter(Boolean).map((l) => {
      const [r, hoja, y, web] = l.split("\t");
      return { rect: r.split(" ").map(Number), destino: Motor.destino(hoja, y, web) };
    });
  }

  /** Capas del PDF: [{ num, gen, visible, nombre }]. */
  capas() {
    return this.salida(this.x.capas()).split("\n").filter(Boolean).map((l) => {
      const [num, gen, visible, nombre] = l.split("\t");
      return { num: +num, gen: +gen, visible: visible === "1", nombre };
    });
  }
  capa(num, gen, visible) { this.x.capa(num, gen, visible ? 1 : 0); }

  /** Dónde sale `texto` en la hoja `n`: [{ cajas: [[x,y]×4]…, antes, hallado, despues }]. */
  buscar(n, texto) {
    const b = new TextEncoder().encode(texto);
    if (!b.length) return [];
    const p = this.reservar(b.length);
    this.mem(p, b.length).set(b);
    const s = this.x.buscar(n, p, b.length) >>> 0;
    if (!s) return [];
    return new TextDecoder().decode(this.mem(s, this.x.largo())).split("\n").filter(Boolean).map((l) => {
      const [c, antes, hallado, despues] = l.split("\t"), v = c.split(" ").map(Number), cajas = [];
      for (let i = 0; i + 7 < v.length; i += 8) cajas.push([[v[i], v[i + 1]], [v[i + 2], v[i + 3]], [v[i + 4], v[i + 5]], [v[i + 6], v[i + 7]]]);
      return { cajas, antes, hallado, despues };
    });
  }

  /** Texto leído en la imagen de la hoja `n` (OCR), con el formato de `reconocido` en el motor. */
  reconocido(n, texto) {
    const b = new TextEncoder().encode(texto), p = this.reservar(b.length);
    this.mem(p, b.length).set(b);
    this.x.reconocido(n, p, b.length);
  }
  /** Millones de píxeles por imagen mientras se lee una hoja escaneada (0: los de siempre). */
  detalle(mpx) { mpx ||= this.maxMpx; if (mpx !== this.mpx) this.x.detalle(this.mpx = mpx); }
  /** De qué está hecha la hoja: { letras, imagen (parte que tapan las fotos), trazos } o null. */
  aspecto(n) {
    const s = this.salida(this.x.aspecto(n));
    if (!s) return null;
    const [letras, imagen, trazos] = s.split(" ").map(Number);
    return { letras, imagen, trazos };
  }

  /** Bytes que hay que añadir al final del PDF para guardar las anotaciones. */
  anotar(lote) {
    const b = new TextEncoder().encode(lote), p = this.reservar(b.length);
    this.mem(p, b.length).set(b);
    this.ultimoAviso = "";
    const s = this.x.anotar(p, b.length) >>> 0;
    return s ? this.mem(s, this.x.largo()).slice() : null;
  }
}
