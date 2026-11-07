/* ==========================================================
   La voz: Gemini narra cada escena y su audio fija cuánto dura.
   Los audios se guardan en el navegador (IndexedDB), así que
   recargar la página o cambiar la dirección no gasta cupo:
   solo se vuelve a pedir la voz si cambia la narración o el locutor.
   ========================================================== */

var Voz = (function () {
  'use strict';

  var LOCUTORES = [
    { id: 'Puck', nombre: 'Puck — alegre' },
    { id: 'Kore', nombre: 'Kore — firme' },
    { id: 'Zephyr', nombre: 'Zephyr — luminosa' },
    { id: 'Fenrir', nombre: 'Fenrir — emocionado' },
    { id: 'Aoede', nombre: 'Aoede — tranquila' },
    { id: 'Charon', nombre: 'Charon — informativo' }
  ];
  var PAUSA = 0.35;          // silencio después de cada frase
  var DURACION_MINIMA = 2;   // para que ninguna escena pase volando
  var REINTENTOS_CUPO = 4;   // si Gemini pide esperar (límite por minuto)
  var ESPERA_CUPO = 25;      // segundos entre esos reintentos

  /* ---------------- Guardado en el navegador ---------------- */

  var base = null;
  function abrir() {
    if (base) return base;
    base = new Promise(function (ok, mal) {
      // Algunos navegadores (modo privado) nunca responden: sin guardado, pero sin colgarse.
      setTimeout(function () { mal(new Error('IndexedDB no responde')); }, 3000);
      var p = indexedDB.open('fabricaStickman', 1);
      p.onupgradeneeded = function () { p.result.createObjectStore('voces'); };
      p.onsuccess = function () { ok(p.result); };
      p.onerror = function () { mal(p.error); };
    });
    return base;
  }

  function guardar(clave, clip) {
    return abrir().then(function (db) {
      return new Promise(function (ok) {
        var tx = db.transaction('voces', 'readwrite');
        tx.objectStore('voces').put({ pcm: clip.pcm.buffer, frecuencia: clip.frecuencia }, clave);
        tx.oncomplete = ok;
        tx.onerror = ok;   // si no se puede guardar, igual seguimos
      });
    }).catch(function () {});
  }

  function leer(clave) {
    return abrir().then(function (db) {
      return new Promise(function (ok) {
        var p = db.transaction('voces').objectStore('voces').get(clave);
        p.onsuccess = function () { ok(p.result ? { pcm: new Int16Array(p.result.pcm), frecuencia: p.result.frecuencia } : null); };
        p.onerror = function () { ok(null); };
      });
    }).catch(function () { return null; });
  }

  /* ---------------- Pedir la voz ---------------- */

  function clave(texto, locutor) { return locutor + '|' + texto; }

  function decodificar(base64) {
    var bin = atob(base64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  }

  function esperar(seg, alEsperar) {
    return new Promise(function (ok) {
      var queda = seg;
      (function tic() {
        if (alEsperar) alEsperar(queda);
        if (queda <= 0) return ok();
        queda--;
        setTimeout(tic, 1000);
      })();
    });
  }

  function pedir(texto, locutor, alEsperar, intento) {
    intento = intento || 0;
    return IA.pedirVoz(texto, locutor).then(function (d) {
      return { pcm: decodificar(d.audio), frecuencia: d.frecuencia || 24000 };
    }, function (e) {
      var cupo = e.estado === 429, ocupado = e.estado === 503 || e.estado === 500 || e.estado === 524;
      if ((cupo || ocupado) && intento < REINTENTOS_CUPO) {
        return esperar(cupo ? ESPERA_CUPO : 5, alEsperar).then(function () {
          return pedir(texto, locutor, alEsperar, intento + 1);
        });
      }
      if (cupo) e.message = 'Se acabó por ahora el cupo gratuito de voz de Gemini. Las escenas ya narradas quedan guardadas: vuelve a pulsar 🎙 más tarde para seguir.';
      throw e;
    });
  }

  // Devuelve el clip de una frase: del guardado si ya existe, si no lo pide a Gemini.
  function obtener(texto, locutor, alEsperar) {
    var k = clave(texto, locutor);
    return leer(k).then(function (clip) {
      if (clip) return clip;
      return pedir(texto, locutor, alEsperar).then(function (nuevo) {
        return guardar(k, nuevo).then(function () { return nuevo; });
      });
    });
  }

  /* ---------------- Varias escenas en un solo pedido ---------------- */

  // El cupo de Gemini cuenta pedidos, no segundos de audio: varias escenas seguidas se
  // piden juntas y el audio se corta luego en un trozo por escena.
  var MAX_BLOQUE = 1400;           // caracteres por pedido (el Worker acepta hasta 1500)
  var SEPARADOR = '\n\n';          // el salto de párrafo invita a Gemini a hacer una pausa
  var VENTANA_CORTE = 2.5;         // segundos alrededor del punto estimado donde buscar el silencio
  var MARGEN_TROZO = 0.05;         // segundos de silencio que se dejan a cada lado de un trozo
  var CARACTERES_POR_SEG_MAX = 35; // más rápido que esto no es voz: Gemini cortó el audio

  // Reparte los textos en bloques de posiciones, sin pasar de MAX_BLOQUE caracteres.
  function agrupar(textos) {
    var bloques = [], actual = [], largo = 0;
    textos.forEach(function (texto, i) {
      var suma = texto.length + SEPARADOR.length;
      if (actual.length && largo + suma > MAX_BLOQUE) { bloques.push(actual); actual = []; largo = 0; }
      actual.push(i);
      largo += suma;
    });
    if (actual.length) bloques.push(actual);
    return bloques;
  }

  // Tramos de silencio del audio: [{ desde, hasta }] en muestras.
  function buscarSilencios(pcm, frecuencia) {
    var paso = Math.max(1, Math.round(frecuencia * 0.02));   // ventanas de 20 ms
    var energias = [], pico = 0;
    for (var i = 0; i < pcm.length; i += paso) {
      var suma = 0, fin = Math.min(pcm.length, i + paso);
      for (var j = i; j < fin; j++) suma += pcm[j] * pcm[j];
      var e = Math.sqrt(suma / (fin - i));
      energias.push(e);
      if (e > pico) pico = e;
    }
    var umbral = pico * 0.03;
    var tramos = [], inicio = -1;
    for (var k = 0; k <= energias.length; k++) {
      var callado = k < energias.length && energias[k] <= umbral;
      if (callado && inicio < 0) inicio = k;
      if (!callado && inicio >= 0) {
        tramos.push({ desde: inicio * paso, hasta: Math.min(pcm.length, k * paso) });
        inicio = -1;
      }
    }
    return tramos;
  }

  // Quita el silencio de los bordes de un trozo: la pausa entre escenas ya la pone duracionDe.
  function recortarBordes(pcm, desde, hasta, frecuencia, silencios) {
    var margen = Math.round(frecuencia * MARGEN_TROZO);
    var a = desde, b = hasta;
    silencios.forEach(function (s) {
      if (s.desde <= a && s.hasta > a) a = s.hasta;
      if (s.hasta >= b && s.desde < b) b = s.desde;
    });
    if (b <= a) return pcm.slice(desde, hasta);   // el trozo es todo silencio: se deja como está
    return pcm.slice(Math.max(desde, a - margen), Math.min(hasta, b + margen));
  }

  // Corta el audio de un bloque en un clip por texto. Calcula dónde debería terminar cada
  // texto según sus caracteres y corta en la pausa más clara cercana a ese punto. Tras cada
  // corte vuelve a calcular con lo que queda, para que un error no se arrastre.
  function cortar(clip, textos) {
    var pcm = clip.pcm, frecuencia = clip.frecuencia;
    var silencios = buscarSilencios(pcm, frecuencia);
    var ventana = VENTANA_CORTE * frecuencia;
    var restante = textos.reduce(function (s, t) { return s + t.length; }, 0);
    var cortes = [0], inicio = 0;

    textos.slice(0, -1).forEach(function (texto) {
      var estimado = inicio + (pcm.length - inicio) * texto.length / restante;
      restante -= texto.length;
      var mejor = null, mejorNota = -1;
      silencios.forEach(function (s) {
        var medio = (s.desde + s.hasta) / 2;
        var distancia = Math.abs(medio - estimado);
        if (medio <= inicio || distancia > ventana) return;
        var pausa = Math.min(0.8, (s.hasta - s.desde) / frecuencia);   // las pausas largas son finales de frase
        var nota = pausa * (1 - distancia / ventana);
        if (nota > mejorNota) { mejorNota = nota; mejor = medio; }
      });
      inicio = Math.round(mejor === null ? estimado : mejor);
      cortes.push(inicio);
    });
    cortes.push(pcm.length);

    return textos.map(function (t, i) {
      return { pcm: recortarBordes(pcm, cortes[i], cortes[i + 1], frecuencia, silencios), frecuencia: frecuencia };
    });
  }

  // Devuelve un clip por texto y los deja guardados. Si Gemini no puede con el bloque
  // (tarda demasiado, falla o corta el audio), lo parte en dos y pide cada mitad.
  function narrarBloque(textos, locutor, alEsperar) {
    if (textos.length === 1) {
      return obtener(textos[0], locutor, alEsperar).then(function (clip) { return [clip]; });
    }
    var caracteres = textos.join('').length;
    return pedir(textos.join(SEPARADOR), locutor, alEsperar).then(function (clip) {
      if (clip.pcm.length / clip.frecuencia < caracteres / CARACTERES_POR_SEG_MAX) {
        var corto = new Error('Gemini devolvió un audio incompleto. Intenta de nuevo.');
        corto.estado = 502;
        throw corto;
      }
      var trozos = cortar(clip, textos);
      return Promise.all(trozos.map(function (trozo, i) {
        return guardar(clave(textos[i], locutor), trozo);
      })).then(function () { return trozos; });
    }).catch(function (e) {
      if ([500, 502, 503, 504, 524].indexOf(e.estado) === -1) throw e;
      var mitad = Math.ceil(textos.length / 2);
      return narrarBloque(textos.slice(0, mitad), locutor, alEsperar).then(function (primera) {
        return narrarBloque(textos.slice(mitad), locutor, alEsperar).then(function (segunda) {
          return primera.concat(segunda);
        });
      });
    });
  }

  function duracionDe(clip) {
    return Math.max(DURACION_MINIMA, Math.round((clip.pcm.length / clip.frecuencia + PAUSA) * 100) / 100);
  }

  /* ---------------- Reproducir ---------------- */

  var contexto = null, fuente = null, arranque = 0, desdeSeg = 0;

  function ctx() {
    if (!contexto) contexto = new (window.AudioContext || window.webkitAudioContext)();
    return contexto;
  }

  // Une los clips en una sola pista: cada uno empieza donde empieza su escena.
  // clips[i] puede ser null (escena sin voz: queda en silencio).
  function unir(clips, inicios, total) {
    var frecuencia = 24000;
    clips.forEach(function (c) { if (c) frecuencia = c.frecuencia; });
    var pista = ctx().createBuffer(1, Math.ceil((total + 1) * frecuencia), frecuencia);
    var canal = pista.getChannelData(0);
    clips.forEach(function (c, i) {
      if (!c) return;
      var desde = Math.round(inicios[i] * frecuencia);
      for (var j = 0; j < c.pcm.length && desde + j < canal.length; j++) canal[desde + j] = c.pcm[j] / 32768;
    });
    return pista;
  }

  function detener() {
    if (fuente) { try { fuente.stop(); } catch (e) { /* ya parado */ } fuente.disconnect(); fuente = null; }
  }

  function reproducir(pista, seg) {
    detener();
    var c = ctx();
    if (c.state === 'suspended') c.resume();
    if (seg >= pista.duration) return;
    fuente = c.createBufferSource();
    fuente.buffer = pista;
    fuente.connect(c.destination);
    fuente.start(0, Math.max(0, seg));
    arranque = c.currentTime;
    desdeSeg = seg;
  }

  // Segundo del video según el reloj del audio (más preciso que contar fotogramas).
  function tiempo() { return fuente ? desdeSeg + (contexto.currentTime - arranque) : null; }

  return {
    LOCUTORES: LOCUTORES,
    clave: clave,
    leer: leer,
    agrupar: agrupar,
    cortar: cortar,
    narrarBloque: narrarBloque,
    duracionDe: duracionDe,
    unir: unir,
    reproducir: reproducir,
    detener: detener,
    tiempo: tiempo
  };
})();
