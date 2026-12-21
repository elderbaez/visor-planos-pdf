// Puente entre JavaScript y el motor en WebAssembly (navegador y Node).

export class Motor {
  /** @param modulo WebAssembly.Module
   *  @param leerFuente (nombre) => Uint8Array | null, síncrona */
  static async crear(modulo, leerFuente) {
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
    m.x.iniciar();
    return m;
  }

  // Los punteros llegan con signo: por encima de 2 GB hay que pasarlos a positivo.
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
}
