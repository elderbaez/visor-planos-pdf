// Script clásico a propósito: si el navegador no puede con el visor, lo dice en
// pantalla en vez de quedarse quieto.
(function () {
  var problema = "";
  function decir(t) {
    var a = document.getElementById("aviso");
    if (!a) return;
    a.textContent = t;
    a.removeAttribute("hidden");
  }
  if (typeof WebAssembly !== "object") {
    problema = "Este navegador tiene desactivado WebAssembly, que el visor necesita. En iPad ocurre con el modo de aislamiento: puedes excluir esta página en Ajustes, Privacidad y seguridad.";
  } else if (typeof HTMLDialogElement !== "function" || typeof createImageBitmap !== "function") {
    problema = "Este navegador es demasiado antiguo para el visor. En iPad hace falta iPadOS 15.4 o posterior.";
  }
  window.problemaNavegador = problema; // app.js no debe taparlo con otro aviso
  window.addEventListener("error", function (e) {
    decir(problema || "Algo ha fallado: " + (e.message || "no se pudo cargar una parte del visor") + ". Recarga la página.");
  }, true);
  window.addEventListener("unhandledrejection", function (e) {
    decir(problema || "Algo ha fallado: " + ((e.reason && e.reason.message) || e.reason) + ".");
  });
  document.addEventListener("DOMContentLoaded", function () { if (problema) decir(problema); });
})();
