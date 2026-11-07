/* ==========================================================
   Movimiento de la interfaz. Reglas:
   - Solo transform y opacity (y clip-path en la pastilla).
   - Lo que se repite mucho casi no se anima; lo raro puede lucirse.
   - Con "reducir movimiento" solo quedan los fundidos.
   ========================================================== */

var Movimiento = (function () {
  'use strict';

  var SALIDA = 'cubic-bezier(0.23, 1, 0.32, 1)';
  var UMBRAL_DESLIZAR = 60;      // px para cerrar un aviso arrastrándolo...
  var VELOCIDAD_DESLIZAR = 0.11; // ...o px/ms: un gesto rápido basta aunque sea corto

  function reducido() {
    return !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function animar(el, cuadros, opciones) {
    if (!el.animate) return null;
    return el.animate(cuadros, Object.assign({ easing: SALIDA }, opciones));
  }

  /* ---------------- Texto que cambia ---------------- */

  // Cambia un texto con un fundido corto. El desenfoque une el texto viejo y el nuevo.
  // Si solo cambia un contador ("3 de 8"), la primera palabra es la misma y no se anima.
  function cambiarTexto(el, texto, siempre) {
    texto = texto || '';
    var antes = el.textContent;
    if (antes === texto) return;
    el.textContent = texto;
    if (!texto || (!siempre && antes.split(' ')[0] === texto.split(' ')[0])) return;
    animar(el, reducido()
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'translateY(4px)', filter: 'blur(2px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
      { duration: 200 });
  }

  /* ---------------- Entradas ---------------- */

  function aparecer(el, escala) {
    animar(el, reducido()
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'scale(' + (escala || 0.97) + ')', filter: 'blur(2px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
      { duration: 220 });
  }

  // Varios elementos que llegan juntos entran en cascada. Solo los primeros:
  // que el décimo espere ya se sentiría lento.
  function escalonar(lista) {
    if (reducido()) return;
    Array.prototype.slice.call(lista, 0, 10).forEach(function (el, i) {
      animar(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
        { duration: 300, delay: i * 40, fill: 'backwards' });
    });
  }

  // Avisa una sola vez cuando el elemento entra en pantalla.
  function alVer(el, accion) {
    if (!window.IntersectionObserver) { accion(el); return; }
    var mirador = new IntersectionObserver(function (vistos) {
      if (!vistos.some(function (v) { return v.isIntersecting; })) return;
      mirador.disconnect();
      accion(el);
    }, { rootMargin: '0px 0px -60px 0px' });
    mirador.observe(el);
  }

  // Las secciones suben suavemente la primera vez que se ven.
  function revelar(selector) {
    if (reducido() || !window.IntersectionObserver) return;
    document.querySelectorAll(selector).forEach(function (el) {
      el.classList.add('revelar');
      alVer(el, function () { el.classList.add('visto'); });
    });
  }

  /* ---------------- Botones de opción ---------------- */

  // Una pastilla se desliza hasta el botón activo. Se recorta con clip-path en vez de
  // moverla: no cambia el tamaño de nada y el navegador no tiene que recalcular la página.
  // Escucha la clase .activo, así que quien cambia de opción no necesita saber que existe.
  function pastilla(grupo) {
    var fondo = document.createElement('span');
    fondo.className = 'pastilla';
    fondo.setAttribute('aria-hidden', 'true');
    grupo.insertBefore(fondo, grupo.firstChild);
    grupo.classList.add('con-pastilla');

    function colocar() {
      var activo = grupo.querySelector('.activo');
      if (!activo || !grupo.offsetWidth) return;
      var g = grupo.getBoundingClientRect(), a = activo.getBoundingClientRect();
      fondo.style.clipPath = 'inset(' + (a.top - g.top) + 'px ' + (g.right - a.right) + 'px ' + (g.bottom - a.bottom) + 'px ' + (a.left - g.left) + 'px round 8px)';
    }

    colocar();
    void fondo.offsetWidth;   // la primera posición no se anima
    fondo.classList.add('lista');
    new MutationObserver(colocar).observe(grupo, { attributes: true, attributeFilter: ['class'], subtree: true });
    if (window.ResizeObserver) new ResizeObserver(colocar).observe(grupo);
  }

  /* ---------------- Avisos ---------------- */

  // Arrastrar un aviso hacia un lado lo cierra. Un gesto rápido cuenta aunque sea corto.
  function deslizarParaCerrar(el, cerrar) {
    var dedo = null, x0 = 0, inicio = 0, dx = 0;

    el.addEventListener('pointerdown', function (e) {
      if (dedo !== null) return;   // un segundo dedo no debe hacerlo saltar
      dedo = e.pointerId;
      x0 = e.clientX;
      inicio = Date.now();
      dx = 0;
      el.setPointerCapture(dedo);
      el.classList.add('arrastrando');
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== dedo) return;
      dx = e.clientX - x0;
      el.style.transform = 'translateX(' + dx + 'px)';
      el.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / 300));
    });
    function soltar(e) {
      if (e.pointerId !== dedo) return;
      dedo = null;
      el.classList.remove('arrastrando');
      var velocidad = Math.abs(dx) / Math.max(1, Date.now() - inicio);
      if (e.type === 'pointerup' && dx !== 0 && (Math.abs(dx) >= UMBRAL_DESLIZAR || velocidad > VELOCIDAD_DESLIZAR)) {
        el.style.transform = 'translateX(' + (dx > 0 ? 110 : -110) + '%)';
        el.style.opacity = '0';
        cerrar();
      } else {
        el.style.transform = '';
        el.style.opacity = '';
      }
    }
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', soltar);
  }

  /* ---------------- Detalles ---------------- */

  // "Eso no se puede": el campo niega con la cabeza.
  function sacudir(el) {
    if (reducido()) return;
    animar(el, [0, -6, 5, -3, 2, 0].map(function (x) { return { transform: 'translateX(' + x + 'px)' }; }),
      { duration: 320, easing: 'ease-out' });
  }

  // Terminar un video es raro y costó esperar: merece una pequeña celebración.
  function celebrar(el) {
    if (reducido() || !el.animate) return;
    var caja = el.getBoundingClientRect();
    var colores = ['#e63946', '#2a6fdb', '#2b9348', '#e9b100', '#7b2cbf'];
    for (var i = 0; i < 18; i++) {
      var chispa = document.createElement('span');
      chispa.className = 'chispa';
      chispa.style.left = (caja.left + caja.width / 2) + 'px';
      chispa.style.top = (caja.top + caja.height / 2) + 'px';
      chispa.style.background = colores[i % colores.length];
      document.body.appendChild(chispa);
      var angulo = -Math.PI * (0.1 + 0.8 * Math.random());
      var lejos = 50 + Math.random() * 90;
      var x = Math.cos(angulo) * lejos, y = Math.sin(angulo) * lejos;
      var giro = Math.round(Math.random() * 540 - 270);
      chispa.animate([
        { transform: 'translate(0, 0) rotate(0deg) scale(1)', opacity: 1 },
        { transform: 'translate(' + x + 'px, ' + y + 'px) rotate(' + (giro / 2) + 'deg) scale(1)', opacity: 1, offset: 0.55 },
        { transform: 'translate(' + (x * 1.2) + 'px, ' + (y + 70) + 'px) rotate(' + giro + 'deg) scale(0.8)', opacity: 0 }
      ], { duration: 800 + Math.random() * 300, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' }).onfinish = quitar(chispa);
    }
  }

  function quitar(el) { return function () { el.remove(); }; }

  function irA(el) {
    el.scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth', block: 'start' });
  }

  function iniciar() {
    document.querySelectorAll('.grupo-botones').forEach(pastilla);
    revelar('main > .tarjeta:not(:first-child), main > .nota');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  return {
    cambiarTexto: cambiarTexto,
    aparecer: aparecer,
    escalonar: escalonar,
    alVer: alVer,
    deslizarParaCerrar: deslizarParaCerrar,
    sacudir: sacudir,
    celebrar: celebrar,
    irA: irA
  };
})();
