// Desplazamiento rápido con el clic del botón central, como en el navegador: se deja un ancla donde
// se ha pulsado y, cuanto más se aleja el puntero, más deprisa se mueve la vista. Otro clic o Esc lo paran.
import { icono } from "./herramientas.js?v=41";

const QUIETO = 14; // px alrededor del ancla en los que no se mueve
const crear = (t, id) => Object.assign(document.createElement(t), { id, hidden: true });
const marca = crear("div", "ancla");
marca.innerHTML = icono("rapido");
marca.setAttribute("aria-hidden", "true");
let quien = null, raf = 0;

/** Píxeles por segundo a `d` px del ancla: despacio cerca, para leer, y muy deprisa lejos. */
const velocidad = (d) => (Math.abs(d) <= QUIETO ? 0 : Math.sign(d) * 0.55 * (Math.abs(d) - QUIETO) ** 1.6);

function parar() {
  if (!quien) return;
  cancelAnimationFrame(raf);
  quien.lienzo.classList.remove("rapido");
  delete quien.lienzo.dataset.va;
  quien = null;
  marca.hidden = true;
}
/** `mover(dx, dy)`: desplaza la vista de `lienzo`, en píxeles. (x, y): dónde se ha pulsado, en la ventana. */
export function empezar(lienzo, mover, x, y) {
  parar();
  if (!marca.isConnected) document.body.append(marca);
  marca.style.left = x + "px";
  marca.style.top = y + "px";
  marca.hidden = false;
  lienzo.classList.add("rapido");
  const yo = quien = { lienzo, x, y, px: x, py: y };
  let antes = performance.now();
  const paso = (t) => {
    if (quien !== yo) return;
    raf = requestAnimationFrame(paso);
    const dt = Math.min(0.05, Math.max(0, t - antes) / 1000), vx = velocidad(yo.px - yo.x), vy = velocidad(yo.py - yo.y);
    antes = t;
    lienzo.dataset.va = !vx && !vy ? "" : Math.abs(vy) >= Math.abs(vx) ? (vy > 0 ? "abajo" : "arriba") : "lado";
    if (vx || vy) mover(vx * dt, vy * dt);
  };
  raf = requestAnimationFrame(paso);
}
export const andando = () => !!quien;

addEventListener("pointermove", (e) => { if (quien) { quien.px = e.clientX; quien.py = e.clientY; } }, true);
// El clic que lo para no hace nada más.
let tragar = false;
addEventListener("pointerdown", (e) => { tragar = false; if (!quien) return; parar(); tragar = true; e.preventDefault(); e.stopPropagation(); }, true);
for (const t of ["mousedown", "pointerup", "mouseup", "click", "auxclick", "contextmenu", "dblclick"]) addEventListener(t, (e) => { if (tragar) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener("keydown", (e) => { if (!quien) return; parar(); if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener("wheel", parar, { capture: true, passive: true });
addEventListener("blur", parar);
