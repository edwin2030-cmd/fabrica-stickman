/* ==========================================================
   Calendario de Shorts: 2 temas por día, a qué hora publicar,
   metas por día, semana y mes, y vistas esperadas por Short.
   Los temas salen de un banco propio (no gasta cupo de Gemini);
   Gemini solo se usa si se piden temas nuevos.
   Se guarda en el navegador (localStorage), igual que la fábrica.
   ========================================================== */

(function () {
  'use strict';

  var CLAVE = 'fabricaStickman.calendario';
  var DIAS_POR_TANDA = 28;
  var ESTADOS = [
    { id: 'pendiente', nombre: 'Pendiente' },
    { id: 'creado', nombre: 'Creado' },
    { id: 'exportado', nombre: 'Exportado' },
    { id: 'publicado', nombre: 'Publicado' }
  ];
  var DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  // Horas pensadas para el público latino (hora de Panamá, UTC-5): una al mediodía,
  // cuando la gente revisa el celular en el almuerzo, y otra al empezar la noche,
  // la hora de más uso. El fin de semana todo empieza un poco antes.
  var HORAS = { semana: ['12:00', '19:00'], finde: ['11:00', '18:00'] };

  // Vistas por Short que son razonables para un canal nuevo, por etapa (días desde el inicio).
  // Likes ≈ 4 % de las vistas y suscriptores ≈ 0,3 %: valores comunes en Shorts de curiosidades.
  var FASES = [
    { nombre: 'Semana 1', desde: 0, hasta: 6, vistas: [100, 500], nota: 'YouTube prueba tus Shorts con poca gente.' },
    { nombre: 'Semana 2', desde: 7, hasta: 13, vistas: [200, 800], nota: 'Empieza a saber a quién mostrárselos.' },
    { nombre: 'Semana 3', desde: 14, hasta: 20, vistas: [300, 1500], nota: 'Algún Short puede despegar.' },
    { nombre: 'Semana 4', desde: 21, hasta: 27, vistas: [500, 2500], nota: 'Con constancia, la media sube.' },
    { nombre: 'Mes 2', desde: 28, hasta: 55, vistas: [1000, 5000], nota: 'Si repites los temas que funcionaron.' },
    { nombre: 'Mes 3', desde: 56, hasta: 99999, vistas: [2000, 10000], nota: 'Meta: varios Shorts por encima de 10.000.' }
  ];
  var TASA_LIKES = 0.04, TASA_SUBS = 0.003;

  // Banco de temas por categoría. Se reparten sin repetirse y alternando categorías.
  var BANCO = {
    'Cuerpo humano': [
      '¿Por qué bostezar es contagioso?', '¿Por qué se nos arrugan los dedos en el agua?', '¿Cuánto mide todo tu intestino estirado?',
      '¿Por qué nos da hipo?', '¿Qué pasa en tu cuerpo si no duermes en 3 días?', '¿Por qué tenemos huellas dactilares?',
      '¿Cuántas veces late tu corazón en toda tu vida?', '¿Por qué nos da "piel de gallina"?', '¿Por qué los ojos no crecen como el resto del cuerpo?',
      '¿Qué pasa si aguantas un estornudo?'
    ],
    'Animales': [
      '¿Por qué los flamencos son rosados?', '¿El pulpo de verdad tiene tres corazones?', '¿Cómo duermen los delfines sin ahogarse?',
      '¿Por qué los gatos siempre caen de pie?', '¿Qué animal vive más años?', '¿Por qué las cebras tienen rayas?',
      '¿Cómo encuentran las abejas el camino a casa?', '¿Por qué los mosquitos pican a unas personas más que a otras?',
      '¿Qué animal tiene la mordida más fuerte?', '¿Por qué los perros mueven la cola?'
    ],
    'Espacio': [
      '¿Qué pasaría si la Luna desapareciera?', '¿Por qué Venus es más caliente que Mercurio?', '¿Cuánto pesarías en Júpiter?',
      '¿Por qué el cielo es negro en el espacio?', '¿Qué le pasa a tu cuerpo en el espacio sin traje?', '¿Por qué Marte es rojo?',
      '¿Cuánto tarda la luz del Sol en llegar a la Tierra?', '¿Qué es un agujero negro, explicado fácil?', '¿Por qué los astronautas crecen en el espacio?',
      '¿Hay un día en Venus más largo que su año?'
    ],
    'Historia': [
      '¿Por qué las pirámides de Egipto siguen en pie?', '¿Cómo se comunicaban los romanos a distancia?', '¿Por qué la Torre de Pisa está inclinada?',
      '¿Quién inventó el chocolate caliente?', '¿Cómo se construyó el Canal de Panamá?', '¿Por qué los vikingos no usaban cascos con cuernos?',
      '¿Cuánto duró la guerra más corta de la historia?', '¿Cómo era la higiene en la Edad Media?', '¿Por qué la Gran Muralla China no se ve desde el espacio?',
      '¿Cómo se medía el tiempo antes de los relojes?'
    ],
    'Comida': [
      '¿Por qué la cebolla nos hace llorar?', '¿Por qué el chile pica?', '¿La miel de verdad nunca se echa a perder?',
      '¿Por qué las palomitas explotan?', '¿Por qué el pan se pone duro?', '¿De dónde viene el sabor del café?',
      '¿Por qué el hielo flota en el agua?', '¿Es cierto que la zanahoria mejora la vista?', '¿Por qué el chocolate se derrite en la boca?',
      '¿Por qué la sandía tiene tanta agua?'
    ],
    'Tecnología': [
      '¿Cómo sabe tu celular dónde estás?', '¿Por qué los aviones vuelan tan alto?', '¿Cómo funciona una pantalla táctil?',
      '¿Por qué la batería del celular se gasta más con frío?', '¿Cómo viaja internet por debajo del mar?', '¿Cómo funciona un microondas?',
      '¿Por qué los teclados no están en orden alfabético?', '¿Cómo funciona el código QR?', '¿Qué pasaría si internet se apagara un día?',
      '¿Cómo se hace un chip de computadora?'
    ],
    'Dinero': [
      '¿Por qué no se imprime más dinero para todos?', '¿De qué están hechos los billetes?', '¿Por qué el oro vale tanto?',
      '¿Cómo ganan dinero las apps gratis?', '¿Qué es la inflación, explicado fácil?', '¿Por qué los precios terminan en 99?',
      '¿Cuánto cuesta fabricar una moneda?', '¿Por qué los diamantes son caros?', '¿Cómo funciona una tarjeta de crédito?',
      '¿Cuánto dinero hay en el mundo?'
    ],
    'Mundo': [
      '¿Por qué el mar es salado?', '¿Cuál es el lugar más frío de la Tierra?', '¿Por qué hay países donde no anochece?',
      '¿Cómo se forman los volcanes?', '¿Por qué el Amazonas es tan importante?', '¿Cuál es el país más pequeño del mundo?',
      '¿Por qué los relámpagos hacen zigzag?', '¿Cómo se forma un arcoíris?', '¿Por qué la Tierra es redonda y no plana?',
      '¿Qué tan profundo es el punto más hondo del océano?'
    ],
    'Ciencia de todos los días': [
      '¿Por qué el cielo es azul?', '¿Por qué los espejos invierten izquierda y derecha?', '¿Por qué el agua apaga el fuego?',
      '¿Por qué nos da corriente al tocar a alguien?', '¿Por qué el hielo resbala?', '¿Por qué los globos de helio suben?',
      '¿Por qué la sal derrite el hielo?', '¿Por qué los imanes se atraen?', '¿Por qué hace más frío en la montaña si está más cerca del sol?',
      '¿Por qué el viento sopla?'
    ]
  };
  var CATEGORIAS = Object.keys(BANCO);

  var cal = cargar();

  function $(id) { return document.getElementById(id); }
  function escapar(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function miles(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function rango(r) { return miles(r[0]) + '–' + miles(r[1]); }

  function aviso(mensaje, tipo) {
    var el = document.createElement('div');
    el.className = 'toast' + (tipo === 'error' ? ' toast-error' : '');
    el.textContent = mensaje;
    $('avisos').appendChild(el);
    setTimeout(function () { el.classList.add('saliendo'); setTimeout(function () { el.remove(); }, 200); }, tipo === 'error' ? 6000 : 3000);
  }

  /* ---------------- Fechas (en la hora local de la computadora) ---------------- */

  function aTexto(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function deTexto(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function sumarDias(s, n) { var d = deTexto(s); d.setDate(d.getDate() + n); return aTexto(d); }
  function diasEntre(a, b) { return Math.round((deTexto(b) - deTexto(a)) / 86400000); }
  function hoy() { return aTexto(new Date()); }
  function esFinde(s) { var d = deTexto(s).getDay(); return d === 0 || d === 6; }
  function fechaBonita(s) { var d = deTexto(s); return DIAS_SEMANA[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; }
  function hora12(h) {
    var p = h.split(':'), n = +p[0];
    return (n % 12 || 12) + ':' + p[1] + (n < 12 ? ' a. m.' : ' p. m.');
  }

  /* ---------------- Guardar ---------------- */

  function cargar() {
    try {
      var c = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      if (c && c.slots && c.inicio) return c;
    } catch (e) { /* dañado: se arma de nuevo */ }
    return null;
  }

  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify(cal)); } catch (e) { aviso('No se pudo guardar el calendario en este navegador.', 'error'); }
  }

  /* ---------------- Armar el plan ---------------- */

  function faseDe(dia) {
    for (var i = 0; i < FASES.length; i++) if (dia >= FASES[i].desde && dia <= FASES[i].hasta) return FASES[i];
    return FASES[FASES.length - 1];
  }

  // El siguiente tema sin usar, empezando por la categoría que toca.
  function siguienteTema(usados, turno, evitarCategoria) {
    for (var k = 0; k < CATEGORIAS.length; k++) {
      var cat = CATEGORIAS[(turno + k) % CATEGORIAS.length];
      if (cat === evitarCategoria) continue;
      var lista = BANCO[cat];
      for (var i = 0; i < lista.length; i++) {
        if (!usados[lista[i]]) { usados[lista[i]] = true; return { tema: lista[i], categoria: cat }; }
      }
    }
    // Se acabó el banco: se vuelve a empezar (para entonces conviene pedir temas a Gemini).
    for (var t in usados) delete usados[t];
    var c = CATEGORIAS[turno % CATEGORIAS.length];
    usados[BANCO[c][0]] = true;
    return { tema: BANCO[c][0], categoria: c };
  }

  function horasDe(fecha) { return esFinde(fecha) ? cal.horas.finde : cal.horas.semana; }

  function crearSlot(fecha, n, elegido) {
    var hora = horasDe(fecha)[n];
    return { id: fecha + '-' + n, fecha: fecha, n: n, tema: elegido.tema, categoria: elegido.categoria,
      hora: hora, horaTexto: hora12(hora), fechaTexto: fechaBonita(fecha), estado: 'pendiente', vistas: null, likes: null };
  }

  // Agrega "dias" días de temas a partir de "desde" (sin tocar los que ya existen).
  function agregarDias(desde, dias) {
    var usados = {};
    Object.keys(cal.slots).forEach(function (id) { usados[cal.slots[id].tema] = true; });
    for (var d = 0; d < dias; d++) {
      var fecha = sumarDias(desde, d), turno = cal.turno || 0;
      if (cal.slots[fecha + '-0']) continue;
      var a = siguienteTema(usados, turno, null);
      var b = siguienteTema(usados, turno + 4, a.categoria);
      cal.slots[fecha + '-0'] = crearSlot(fecha, 0, a);
      cal.slots[fecha + '-1'] = crearSlot(fecha, 1, b);
      cal.turno = turno + 1;
    }
    cal.dias = Math.max(cal.dias || 0, diasEntre(cal.inicio, sumarDias(desde, dias - 1)) + 1);
  }

  function armar(inicio, horas) {
    cal = { version: 1, inicio: inicio, horas: horas, slots: {}, subs: {}, turno: 0, dias: 0 };
    agregarDias(inicio, DIAS_POR_TANDA);
    guardar();
  }

  function slotsOrdenados() {
    return Object.keys(cal.slots).map(function (id) { return cal.slots[id]; })
      .sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.n - b.n; });
  }

  /* ---------------- Metas ---------------- */

  function esperado(slot) {
    var r = faseDe(diasEntre(cal.inicio, slot.fecha)).vistas;
    return { vistas: r, likes: [r[0] * TASA_LIKES, r[1] * TASA_LIKES], subs: [r[0] * TASA_SUBS, r[1] * TASA_SUBS] };
  }

  function sumar(lista) {
    var t = { shorts: lista.length, hechos: 0, vistas: [0, 0], likes: [0, 0], subs: [0, 0], vistasReales: 0, likesReales: 0, conDatos: 0 };
    lista.forEach(function (s) {
      var e = esperado(s);
      for (var i = 0; i < 2; i++) { t.vistas[i] += e.vistas[i]; t.likes[i] += e.likes[i]; t.subs[i] += e.subs[i]; }
      if (s.estado === 'publicado') t.hechos++;
      if (typeof s.vistas === 'number') { t.vistasReales += s.vistas; t.conDatos++; }
      if (typeof s.likes === 'number') t.likesReales += s.likes;
    });
    return t;
  }

  function semanaDe(fecha) { return Math.floor(diasEntre(cal.inicio, fecha) / 7); }

  function tarjetaMeta(titulo, sub, t, subsReales) {
    var mitad = (t.vistas[0] + t.vistas[1]) / 2;
    var avance = mitad ? Math.min(100, Math.round(t.vistasReales / mitad * 100)) : 0;
    var subsMeta = Math.max(1, Math.round((t.subs[0] + t.subs[1]) / 2));
    return '<article class="meta">' +
      '<h3>' + titulo + '</h3><p class="meta-sub">' + sub + '</p>' +
      '<dl>' +
      '<dt>Shorts</dt><dd>' + t.hechos + ' de ' + t.shorts + ' publicados</dd>' +
      '<dt>Vistas esperadas</dt><dd>' + rango(t.vistas) + '</dd>' +
      '<dt>Meta de likes</dt><dd>' + rango(t.likes) + (t.likesReales ? ' <span class="real">(llevas ' + miles(t.likesReales) + ')</span>' : '') + '</dd>' +
      '<dt>Meta de suscriptores</dt><dd>+' + rango([Math.max(1, Math.round(t.subs[0])), Math.max(1, Math.round(t.subs[1]))]) +
        (typeof subsReales === 'number' ? ' <span class="real">(llevas +' + miles(subsReales) + ')</span>' : '') + '</dd>' +
      '</dl>' +
      '<div class="barra-meta" title="Vistas reales frente a la mitad del rango esperado"><i style="width:' + avance + '%"></i></div>' +
      '<p class="meta-pie">' + (t.conDatos ? miles(t.vistasReales) + ' vistas reales registradas · ' + avance + ' % de la meta' : 'Registra las vistas reales de cada Short para ver tu avance.') + '</p>' +
      '</article>';
  }

  function pintarMetas() {
    var todos = slotsOrdenados(), h = hoy();
    var deHoy = todos.filter(function (s) { return s.fecha === h; });
    var sem = semanaDe(h) < 0 ? 0 : semanaDe(h);
    var deSemana = todos.filter(function (s) { return semanaDe(s.fecha) === sem; });
    var mes = Math.floor(sem / 4);
    var deMes = todos.filter(function (s) { var w = semanaDe(s.fecha); return w >= mes * 4 && w < mes * 4 + 4; });
    var subsSemana = cal.subs['s' + sem];
    var subsMes = 0, hayMes = false;
    for (var w = mes * 4; w < mes * 4 + 4; w++) if (typeof cal.subs['s' + w] === 'number') { subsMes += cal.subs['s' + w]; hayMes = true; }

    $('metas').innerHTML =
      tarjetaMeta('Hoy', deHoy.length ? fechaBonita(h) : 'Hoy no hay Shorts en el plan', sumar(deHoy)) +
      tarjetaMeta('Esta semana', 'Semana ' + (sem + 1) + ' · ' + faseDe(sem * 7).nota, sumar(deSemana), subsSemana) +
      tarjetaMeta('Este mes', 'Mes ' + (mes + 1) + ' del canal', sumar(deMes), hayMes ? subsMes : undefined) +
      '<article class="meta meta-subs"><h3>Suscriptores nuevos</h3><p class="meta-sub">Anota cuántos ganaste esta semana (YouTube Studio → Estadísticas).</p>' +
      '<label class="campo">Semana ' + (sem + 1) + '<input type="number" min="0" step="1" id="subsSemana" value="' + (typeof subsSemana === 'number' ? subsSemana : '') + '" placeholder="0"></label>' +
      '<p class="meta-pie">Referencia: para monetizar Shorts YouTube pide, entre otras cosas, 1.000 suscriptores. Revisa los requisitos actuales en YouTube Studio.</p></article>';

    $('tablaFases').innerHTML = '<table class="fases"><thead><tr><th>Etapa</th><th>Vistas por Short</th><th>Likes por Short</th><th>Suscriptores por Short</th><th></th></tr></thead><tbody>' +
      FASES.map(function (f) {
        return '<tr><td>' + f.nombre + '</td><td>' + rango(f.vistas) + '</td><td>' + rango([f.vistas[0] * TASA_LIKES, f.vistas[1] * TASA_LIKES]) +
          '</td><td>' + rango([Math.max(0, Math.round(f.vistas[0] * TASA_SUBS)), Math.round(f.vistas[1] * TASA_SUBS)]) + '</td><td class="suave">' + f.nota + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------------- Plan por semanas ---------------- */

  var semanaVista = 0;

  function pintarPestanas() {
    var semanas = Math.ceil((cal.dias || DIAS_POR_TANDA) / 7);
    if (semanaVista >= semanas) semanaVista = semanas - 1;
    $('pestanas').innerHTML = Array.apply(null, { length: semanas }).map(function (x, i) {
      return '<button type="button" class="btn' + (i === semanaVista ? ' activo' : '') + '" role="tab" aria-selected="' + (i === semanaVista) + '" data-semana="' + i + '">Semana ' + (i + 1) + '</button>';
    }).join('');
  }

  function pintarSemana() {
    var h = hoy(), html = '';
    for (var d = 0; d < 7; d++) {
      var fecha = sumarDias(cal.inicio, semanaVista * 7 + d);
      var slots = [cal.slots[fecha + '-0'], cal.slots[fecha + '-1']].filter(Boolean);
      if (!slots.length) continue;
      var dia = deTexto(fecha);
      html += '<div class="dia' + (fecha === h ? ' hoy' : '') + (fecha < h ? ' pasado' : '') + '">' +
        '<div class="dia-cabeza"><span class="dia-nombre">' + DIAS_CORTOS[dia.getDay()] + '</span><span class="dia-num">' + dia.getDate() + ' ' + MESES[dia.getMonth()] + '</span>' +
        (fecha === h ? '<span class="pill-hoy">Hoy</span>' : '') + '</div>' +
        slots.map(pintarSlot).join('') + '</div>';
    }
    $('semana').innerHTML = html;
  }

  function pintarSlot(s) {
    var e = esperado(s);
    return '<article class="slot estado-' + s.estado + '" data-id="' + s.id + '">' +
      '<div class="slot-hora"><b>' + s.horaTexto + '</b><span>Hora de publicar · tenlo listo 1 h antes</span></div>' +
      '<span class="cat">' + escapar(s.categoria) + '</span>' +
      '<p class="slot-tema" contenteditable="true" spellcheck="true" data-id="' + s.id + '" aria-label="Tema del Short">' + escapar(s.tema) + '</p>' +
      '<p class="slot-meta">👁 ' + rango(e.vistas) + ' vistas esperadas · 👍 meta ' + rango(e.likes) + '</p>' +
      '<div class="slot-acciones">' +
      '<a class="btn btn-chico btn-principal" href="index.html?cal=' + encodeURIComponent(s.id) + '">🎬 Crear</a>' +
      '<select class="sel-estado" data-id="' + s.id + '" aria-label="Estado">' +
      ESTADOS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === s.estado ? ' selected' : '') + '>' + x.nombre + '</option>'; }).join('') +
      '</select></div>' +
      (s.estado === 'publicado'
        ? '<div class="slot-reales"><label>Vistas reales<input type="number" min="0" class="num-real" data-campo="vistas" data-id="' + s.id + '" value="' + (s.vistas == null ? '' : s.vistas) + '"></label>' +
          '<label>Likes<input type="number" min="0" class="num-real" data-campo="likes" data-id="' + s.id + '" value="' + (s.likes == null ? '' : s.likes) + '"></label>' +
          veredicto(s, e) + '</div>'
        : '') +
      '</article>';
  }

  function veredicto(s, e) {
    if (typeof s.vistas !== 'number') return '<p class="slot-veredicto">Anota las vistas a las 48 horas.</p>';
    if (s.vistas >= e.vistas[1]) return '<p class="slot-veredicto bien">🔥 Superó lo esperado: haz otro de ' + escapar(s.categoria) + '.</p>';
    if (s.vistas >= e.vistas[0]) return '<p class="slot-veredicto">✅ Dentro de lo esperado.</p>';
    return '<p class="slot-veredicto bajo">Por debajo: prueba un gancho más fuerte o un tema de otra categoría.</p>';
  }

  function pintarTodo() {
    pintarMetas();
    pintarPestanas();
    pintarSemana();
  }

  /* ---------------- Recordatorios (.ics para Google Calendar o el celular) ---------------- */

  function descargarIcs() {
    var desde = hoy();
    var lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fabrica Stickman//Calendario de Shorts//ES', 'CALSCALE:GREGORIAN'];
    var n = 0;
    slotsOrdenados().forEach(function (s) {
      if (s.fecha < desde || s.estado === 'publicado') return;
      var inicio = s.fecha.replace(/-/g, '') + 'T' + s.hora.replace(':', '') + '00';
      var p = s.hora.split(':'), minutos = +p[0] * 60 + +p[1] + 15;
      var fin = s.fecha.replace(/-/g, '') + 'T' + ('0' + Math.min(23, Math.floor(minutos / 60))).slice(-2) + ('0' + (minutos >= 1440 ? 59 : minutos % 60)).slice(-2) + '00';
      var e = esperado(s);
      lineas.push('BEGIN:VEVENT', 'UID:' + s.id + '@fabrica-stickman', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        'DTSTART:' + inicio, 'DTEND:' + fin,
        'SUMMARY:' + icsTexto('📲 Publicar Short: ' + s.tema),
        'DESCRIPTION:' + icsTexto('Categoría: ' + s.categoria + '. Vistas esperadas: ' + rango(e.vistas) + '. Recuerda #shorts en la descripción.'),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT60M', 'DESCRIPTION:' + icsTexto('Exporta el Short: ' + s.tema), 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:' + icsTexto('Es hora de publicar: ' + s.tema), 'END:VALARM',
        'END:VEVENT');
      n++;
    });
    lineas.push('END:VCALENDAR');
    if (!n) { aviso('No hay Shorts pendientes desde hoy.', 'error'); return; }
    var url = URL.createObjectURL(new Blob([lineas.join('\r\n')], { type: 'text/calendar' }));
    var a = document.createElement('a');
    a.href = url; a.download = 'calendario-shorts.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    aviso(n + ' recordatorios descargados. Ábrelos con Google Calendar o el calendario de tu celular.');
  }

  function icsTexto(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }

  /* ---------------- Temas nuevos con Gemini (1 solo pedido) ---------------- */

  function temasGemini() {
    var desde = hoy() < cal.inicio ? cal.inicio : hoy();
    var objetivo = [];
    for (var d = 0; d < 7; d++) {
      [0, 1].forEach(function (n) {
        var s = cal.slots[sumarDias(desde, d) + '-' + n];
        if (s && s.estado === 'pendiente') objetivo.push(s);
      });
    }
    if (!objetivo.length) { aviso('Los próximos 7 días ya no tienen Shorts pendientes.', 'error'); return; }
    var ya = slotsOrdenados().map(function (s) { return s.tema; }).slice(-60);
    var prompt = [
      'Eres guionista de un canal de YouTube Shorts en español latino de curiosidades, animado con stickman.',
      'Propón ' + objetivo.length + ' temas NUEVOS y muy virales, cada uno respondible en menos de 1 minuto.',
      'Cada tema es una pregunta corta (máximo 70 caracteres) que dé curiosidad inmediata.',
      'Reparte entre estas categorías: ' + CATEGORIAS.join(', ') + '.',
      'No repitas ninguno de estos: ' + ya.join(' | '),
      'Responde SOLO con JSON válido: {"temas": [{"tema": "...", "categoria": "una de las categorías"}]}'
    ].join('\n');
    var boton = $('botonGemini');
    boton.disabled = true;
    $('estado').textContent = '✨ Gemini está buscando ' + objetivo.length + ' temas…';
    IA.pedirJSON(prompt, function (r) { return Array.isArray(r.temas) && r.temas.length; }).then(function (r) {
      var nuevos = r.temas.map(function (t) {
        return typeof t === 'string' ? { tema: t } : { tema: String(t && t.tema || '').trim(), categoria: t && t.categoria };
      }).filter(function (t) { return t.tema; });
      var hechos = 0;
      objetivo.forEach(function (s, i) {
        var t = nuevos[i];
        if (!t) return;
        s.tema = t.tema.slice(0, 120);
        if (CATEGORIAS.indexOf(t.categoria) !== -1) s.categoria = t.categoria;
        hechos++;
      });
      guardar();
      pintarTodo();
      $('estado').textContent = '✅ ' + hechos + ' temas nuevos para los próximos 7 días.';
    }).catch(function (e) {
      $('estado').textContent = '';
      aviso(e.message, 'error');
    }).finally(function () { boton.disabled = false; });
  }

  /* ---------------- Controles ---------------- */

  function leerHoras() {
    return {
      semana: [$('horaSemana1').value || HORAS.semana[0], $('horaSemana2').value || HORAS.semana[1]].sort(),
      finde: [$('horaFinde1').value || HORAS.finde[0], $('horaFinde2').value || HORAS.finde[1]].sort()
    };
  }

  function mostrarConfig() {
    $('fechaInicio').value = cal.inicio;
    $('horaSemana1').value = cal.horas.semana[0];
    $('horaSemana2').value = cal.horas.semana[1];
    $('horaFinde1').value = cal.horas.finde[0];
    $('horaFinde2').value = cal.horas.finde[1];
    var zona = '';
    try { zona = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* sin zona */ }
    $('notaZona').textContent = 'Las horas son de tu computadora' + (zona ? ' (' + zona + ')' : '') +
      '. Están pensadas para el público latino: el mediodía y el inicio de la noche, cuando más se usa el celular. Si en YouTube Studio → Estadísticas → Público ves otra hora fuerte, cámbialas aquí.';
  }

  // Cambiar solo las horas no borra el plan: se actualizan los Shorts que faltan.
  function aplicarHoras() {
    cal.horas = leerHoras();
    slotsOrdenados().forEach(function (s) {
      s.hora = horasDe(s.fecha)[s.n];
      s.horaTexto = hora12(s.hora);
    });
    guardar();
    pintarTodo();
  }

  $('botonRehacer').addEventListener('click', function () {
    var inicio = $('fechaInicio').value || hoy();
    var hayAvance = slotsOrdenados().some(function (s) { return s.estado !== 'pendiente' || typeof s.vistas === 'number'; });
    if (hayAvance && !confirm('Se armará un calendario nuevo desde el ' + fechaBonita(inicio) + ' y se perderán los estados y las vistas que anotaste. ¿Seguir?')) return;
    armar(inicio, leerHoras());
    semanaVista = 0;
    mostrarConfig();
    pintarTodo();
    aviso('Calendario armado: ' + DIAS_POR_TANDA + ' días, 2 Shorts por día.');
  });
  $('botonMas').addEventListener('click', function () {
    agregarDias(sumarDias(cal.inicio, cal.dias), DIAS_POR_TANDA);
    guardar();
    pintarTodo();
    aviso('Se agregaron 4 semanas más.');
  });
  $('botonIcs').addEventListener('click', descargarIcs);
  $('botonGemini').addEventListener('click', temasGemini);
  ['horaSemana1', 'horaSemana2', 'horaFinde1', 'horaFinde2'].forEach(function (id) { $(id).addEventListener('change', aplicarHoras); });

  $('pestanas').addEventListener('click', function (e) {
    var b = e.target.closest('[data-semana]');
    if (!b) return;
    semanaVista = +b.getAttribute('data-semana');
    pintarPestanas();
    pintarSemana();
  });

  $('semana').addEventListener('change', function (e) {
    var id = e.target.getAttribute('data-id'), s = id && cal.slots[id];
    if (!s) return;
    if (e.target.classList.contains('sel-estado')) {
      s.estado = e.target.value;
    } else if (e.target.classList.contains('num-real')) {
      var v = e.target.value === '' ? null : Math.max(0, Math.round(+e.target.value));
      s[e.target.getAttribute('data-campo')] = v;
    }
    guardar();
    pintarMetas();
    pintarSemana();
  });

  // El tema se puede corregir escribiendo encima.
  $('semana').addEventListener('focusout', function (e) {
    if (!e.target.classList.contains('slot-tema')) return;
    var s = cal.slots[e.target.getAttribute('data-id')];
    var nuevo = e.target.textContent.replace(/\s+/g, ' ').trim();
    if (!s || !nuevo || nuevo === s.tema) { if (s) e.target.textContent = s.tema; return; }
    s.tema = nuevo.slice(0, 120);
    guardar();
  });
  $('semana').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.classList.contains('slot-tema')) { e.preventDefault(); e.target.blur(); }
  });

  $('metas').addEventListener('change', function (e) {
    if (e.target.id !== 'subsSemana') return;
    var sem = Math.max(0, semanaDe(hoy()));
    cal.subs['s' + sem] = e.target.value === '' ? undefined : Math.max(0, Math.round(+e.target.value));
    guardar();
    pintarMetas();
  });

  /* ---------------- Inicio ---------------- */

  if (!cal) armar(hoy(), { semana: HORAS.semana.slice(), finde: HORAS.finde.slice() });
  semanaVista = Math.max(0, Math.min(Math.floor(diasEntre(cal.inicio, hoy()) / 7), Math.ceil(cal.dias / 7) - 1));
  mostrarConfig();
  pintarTodo();
})();
