/* ==========================================================
   El director: Gemini escribe la curiosidad (guion) y decide
   qué hace cada muñequito en cada escena. Gemini solo elige
   el "qué" (acciones, gestos, objetos, textos); las posiciones
   y los tiempos los calcula este código según el formato, para
   que nada se encime ni en horizontal ni en vertical.
   ========================================================== */

var Director = (function () {
  'use strict';

  var PALABRAS_POR_SEGUNDO = 2.6;    // ritmo aproximado de la voz, hasta tener el audio real
  var PALABRAS_POR_ESCENA = 13;      // escenas cortas: en un Short la imagen cambia cada 4 o 5 s
  var ESCENAS_POR_LOTE = 14;         // un Short entero se dirige en un solo pedido a Gemini
  var DURACIONES = [30, 45, 58];     // segundos posibles de un Short (YouTube corta en 60)
  var MAX_DICE = 40;                 // caracteres máximos de un bocadillo
  var MAX_TEXTO = 40;                // caracteres máximos de un texto grande
  var ANIMACIONES = ['aparecer', 'flotar', 'latir', 'girar', 'temblar', 'caer', 'rebotar', 'cruzar', 'orbitar', 'balancear', 'crecer', 'explotar',
    'zoom', 'deslizar', 'saltar', 'parpadear', 'espiral', 'gelatina', 'brillar'];
  // Cómo entra el amigo cuando no estaba en la escena anterior (se van turnando).
  var ENTRADAS = ['caminar', 'correr', 'patinar', 'caminar', 'bici', 'moonwalk'];

  // Los dos personajes del canal. Su apariencia (color y accesorio) se puede
  // cambiar desde la página: llega en plan.reparto.
  var REPARTO = {
    presentador: { id: 'presentador', color: '#e63946', accesorio: 'lentes' },
    amigo: { id: 'amigo', color: '#2a6fdb', accesorio: 'gorra' }
  };

  // Para que Gemini entienda cada opción.
  var SIGNIFICADO_ACCIONES = {
    parado: 'quieto', hablar: 'habla moviendo las manos', saludar: 'saluda con la mano',
    saltar: 'salta de emoción', asentir: 'dice que sí con la cabeza', negar: 'dice que no con la cabeza',
    temblar: 'tiembla de miedo o frío', señalar: 'señala hacia adelante', pensar: 'se rasca la barbilla pensando',
    celebrar: 'levanta los brazos celebrando', nose: 'se encoge de hombros', sorpresa: 'se sorprende',
    triste: 'cabizbajo', explicar: 'explica con las manos abiertas', asustado: 'se asusta', enojado: 'se enoja',
    correr: 'corre con prisa en su lugar', bailar: 'baila de alegría', aplaudir: 'aplaude', reir: 'se ríe a carcajadas',
    llorar: 'llora tapándose la cara', comer: 'come algo', dormir: 'duerme de pie o se aburre', cruzar: 'cruza los brazos, escéptico',
    agacharse: 'se agacha y se cubre la cabeza', mostrar: 'levanta algo para mostrarlo con orgullo',
    verguenza: 'se tapa la cara de vergüenza', escribir: 'escribe o dibuja en la pizarra',
    patear: 'da una patada', boxear: 'lanza puñetazos', lanzar: 'lanza una pelota', empujar: 'empuja algo pesado',
    jalar: 'jala de una cuerda', levantar: 'levanta una caja pesada sobre la cabeza', pesas: 'levanta pesas',
    nadar: 'nada', volar: 'vuela como superhéroe', flotar: 'flota sin gravedad', desmayarse: 'se desmaya y cae al suelo',
    tropezar: 'se tropieza', voltereta: 'da una voltereta en el aire', gatear: 'gatea', flexiones: 'hace flexiones',
    meditar: 'medita flotando', escalar: 'escala hacia arriba', reverencia: 'hace una reverencia', sentarse: 'se sienta en una silla',
    cantar: 'canta con micrófono', guitarra: 'toca la guitarra', moonwalk: 'baila el paso lunar', robot: 'baila como robot',
    leer: 'lee un libro', telefonear: 'habla por teléfono', fotografiar: 'toma una foto', pescar: 'pesca con caña',
    barrer: 'barre', cocinar: 'cocina con un sartén', beber: 'bebe de un vaso', brindar: 'levanta su vaso para brindar',
    pintar: 'dibuja con un lápiz', martillar: 'martilla', excavar: 'excava con una pala', investigar: 'investiga con una lupa',
    patinar: 'va en patineta', bici: 'pedalea en bicicleta', paraguas: 'se cubre con un paraguas', magia: 'hace magia con una varita',
    estirarse: 'se estira y bosteza', rascarse: 'se rasca la cabeza confundido', mareado: 'está mareado',
    victoria: 'levanta el puño de victoria', enamorado: 'está enamorado, le salen corazones',
    cabezaExplota: 'le explota la cabeza de asombro: ideal para el dato más sorprendente', idea: 'se le ocurre una idea, aparece una bombilla',
    dudar: 'duda, aparece un signo de pregunta', alarma: 'da la alarma agitando los brazos', susurrar: 'cuenta un secreto',
    apuntarArriba: 'señala hacia el cielo', apuntarAbajo: 'señala hacia el suelo', mirarLejos: 'mira a lo lejos con la mano en la frente',
    cansado: 'está agotado y jadea',
    dab: 'hace el paso dab', floss: 'baila el floss', facepalm: 'se da una palmada en la cara',
    pulgarArriba: 'levanta el pulgar (me gusta)', escuchar: 'pone la mano en la oreja para escuchar',
    zombi: 'camina como zombi', ninja: 'camina a escondidas como ninja', superheroe: 'pose de superhéroe con las manos en la cintura',
    musculos: 'presume sus músculos', gritar: 'grita con un megáfono', suplicar: 'suplica de rodillas',
    selfie: 'se toma una selfie', nervioso: 'está nervioso y suda', mirarReloj: 'mira el reloj con prisa',
    karate: 'lanza una patada de karate', malabares: 'hace malabares', saltarCuerda: 'salta la cuerda',
    lanzarBeso: 'lanza un beso', aplastado: 'cae aplastado y mareado', teletransportar: 'se teletransporta con chispas'
  };

  var SIGNIFICADO_EFECTOS = {
    confeti: 'celebración', lluvia: 'lluvia o agua', nieve: 'frío o invierno', burbujas: 'bajo el agua o química',
    hojas: 'otoño o naturaleza', corazones: 'amor o salud', dinero: 'dinero o riqueza', estrellas: 'magia o algo increíble',
    humo: 'incendio, volcán o contaminación', chispas: 'fuego o electricidad', viento: 'aire o velocidad',
    rayos: 'tormenta o energía', explosion: 'una explosión o un dato impactante',
    fuegosArtificiales: 'fiesta o récord', velocidad: 'algo rapidísimo o un dato que impacta (líneas de anime)',
    glitch: 'error, tecnología o algo que no debería pasar', reflector: 'misterio o secreto, foco sobre el personaje'
  };

  var SIGNIFICADO_CAMARAS = {
    normal: 'acercamiento muy lento', acercar: 'se acerca poco a poco, para crear intriga', alejar: 'se aleja, para revelar algo grande',
    impacto: 'acercamiento brusco, para un dato impactante', sacudir: 'tiembla, para algo peligroso o enorme',
    paneo: 'se desliza de lado', balanceo: 'se mece suave, para sueños, mareos o el mar',
    golpes: 'zoom al ritmo, para dar energía', vertical: 'se desliza de abajo hacia arriba',
    mano: 'cámara en mano, como grabado con el celular', giro: 'entra girando, para el gancho o un cambio de tema'
  };

  function listaCon(significados) {
    return Object.keys(significados).map(function (k) { return k + ' (' + significados[k] + ')'; }).join(', ');
  }

  /* ---------------- Utilidades ---------------- */

  function texto(v) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; }

  function recortar(v, max) {
    v = texto(v);
    if (v.length <= max) return v;
    var corte = v.slice(0, max + 1).lastIndexOf(' ');
    return v.slice(0, corte > max * 0.5 ? corte : max).replace(/[,;:\s]+$/, '') + '…';
  }

  function contarPalabras(v) { return texto(v).split(' ').filter(Boolean).length; }

  function elegir(valor, lista, porDefecto) { return lista.indexOf(valor) !== -1 ? valor : porDefecto; }

  // Segundos estimados de una narración (el paso 3 los cambia por los del audio real).
  function duracionEstimada(narracion) {
    return Math.max(2.5, Math.round((contarPalabras(narracion) / PALABRAS_POR_SEGUNDO + 0.6) * 10) / 10);
  }

  /* ---------------- 1. Temas sugeridos ---------------- */

  function sugerirTemas() {
    var prompt = [
      'Eres guionista de un canal de YouTube Shorts en español latino de curiosidades y datos sorprendentes.',
      'Propón 6 temas ORIGINALES y variados (ciencia, cuerpo humano, animales, historia, espacio, tecnología, dinero, comida).',
      'Cada tema es una pregunta corta y llamativa que se pueda responder en menos de 1 minuto, por ejemplo: "¿Por qué el mar es salado?".',
      'Responde SOLO con JSON válido: {"temas": ["...", "..."]}'
    ].join('\n');
    return IA.pedirJSON(prompt).then(function (d) {
      var temas = (Array.isArray(d.temas) ? d.temas : []).map(function (t) { return recortar(t, 90); }).filter(Boolean);
      if (!temas.length) throw new Error('Gemini no respondió en el formato esperado. Intenta de nuevo.');
      return temas.slice(0, 6);
    });
  }

  /* ---------------- 2. Guion ---------------- */

  function escribirGuion(tema, segundos) {
    segundos = DURACIONES.indexOf(+segundos) !== -1 ? +segundos : 58;
    var palabras = Math.round(segundos * 2.35);
    var escenas = Math.max(6, Math.round(palabras / PALABRAS_POR_ESCENA));

    var prompt = [
      'Eres guionista de un canal de YouTube SHORTS en español latino de curiosidades y datos, animado con muñequitos de palitos (stickman).',
      'Tema del Short: "' + recortar(tema, 200) + '".',
      'Escribe la narración (voz en off) para un Short vertical de unos ' + segundos + ' segundos: unas ' + palabras + ' palabras en total,',
      'divididas en ' + escenas + ' escenas.',
      'Reglas para que la gente lo vea completo y lo repita:',
      '- Escena 1 = GANCHO de máximo 10 palabras: el dato más sorprendente o una pregunta que intrigue. Nada de saludos ni "hoy te voy a contar".',
      '- Cada escena tiene UNA frase corta (entre 8 y 16 palabras). Ritmo rápido, sin relleno.',
      '- A la mitad, un giro o un segundo dato que sorprenda todavía más.',
      '- La última escena remata y conecta con la primera, para que al repetirse el Short tenga sentido (bucle).',
      '  Si pides seguir el canal, que sean 3 o 4 palabras como mucho.',
      '- Cuenta datos VERDADEROS y comprobables. Si no estás seguro de una cifra, no la inventes.',
      '- Escribe los números con cifras y punto de miles (384.400 km, 1.000 millones).',
      '- Tono cercano, curioso y divertido, de tú a tú. Sin groserías.',
      'Responde SOLO con JSON válido, sin texto antes ni después:',
      '{',
      '  "titulo": "título corto y llamativo (máximo 55 caracteres), sin hashtags",',
      '  "descripcion": "1 o 2 frases y al final 3 hashtags, uno de ellos #shorts",',
      '  "etiquetas": ["5 a 8 etiquetas"],',
      '  "escenas": [{"narracion": "texto de la escena"}]',
      '}'
    ].join('\n');

    return IA.pedirJSON(prompt, function (d) {
      return texto(d.titulo) && Array.isArray(d.escenas) && d.escenas.some(function (e) { return e && texto(e.narracion || e.texto); });
    }).then(function (d) {
      var lista = (Array.isArray(d.escenas) ? d.escenas : []).map(function (e) {
        return { narracion: texto(e && (e.narracion || e.texto)) };
      }).filter(function (e) { return e.narracion; });
      if (!lista.length || !texto(d.titulo)) throw new Error('Gemini no respondió en el formato esperado. Intenta de nuevo.');
      var descripcion = texto(d.descripcion);
      if (!/#shorts/i.test(descripcion)) descripcion = (descripcion + ' #shorts').trim();
      return {
        tema: texto(tema),
        segundos: segundos,
        titulo: recortar(texto(d.titulo).replace(/#\S+/g, ''), 70),
        descripcion: descripcion,
        etiquetas: (Array.isArray(d.etiquetas) ? d.etiquetas : []).map(texto).filter(Boolean).slice(0, 12),
        escenas: lista
      };
    });
  }

  /* ---------------- 3. Dirección de escenas ---------------- */

  function promptDireccion(plan, indices) {
    var acciones = listaCon(SIGNIFICADO_ACCIONES);
    var escenas = indices.map(function (i) {
      return 'Escena ' + (i + 1) + ': "' + plan.escenas[i].narracion + '"';
    }).join('\n');
    return [
      'Eres el director de animación de un YouTube SHORT vertical (9:16) de curiosidades con muñequitos de palitos. Título: "' + plan.titulo + '".',
      'En un Short la gente desliza si algo no se mueve: cada escena necesita movimiento claro y algo nuevo en pantalla.',
      'Hay dos personajes: "presentador" (cuenta la curiosidad, aparece en TODAS las escenas) y "amigo"',
      '(aparece en algunas escenas, más o menos la mitad, para reaccionar, sorprenderse o hacer una pregunta).',
      'Para cada escena decide qué hacen mientras se escucha la narración. Opciones permitidas (usa EXACTAMENTE estos nombres):',
      '- accion: ' + acciones,
      '- expresion (opcional): ' + Stickman.EXPRESIONES.join(', '),
      '- objetos (0 a 2 por escena, relacionados con lo que se dice): ' + Stickman.OBJETOS.join(', '),
      '- animacion de cada objeto: ' + ANIMACIONES.join(', '),
      '- sostiene (opcional en una acción): un objeto de la lista que lleva en la mano, mejor con "mostrar" o "señalar"',
      '- disfraz (opcional en un personaje, solo esa escena): ' + Stickman.ACCESORIOS.join(', '),
      '- fondo: papel (neutro), pizarra (neutro para explicar), aula, laboratorio, casa, ciudad, cielo, bosque, playa, mar (bajo el agua), desierto, nieve, atardecer, noche, espacio (en la Luna)',
      '- efecto (opcional, en toda la escena): ' + listaCon(SIGNIFICADO_EFECTOS),
      '- camara (opcional): ' + listaCon(SIGNIFICADO_CAMARAS),
      'Reglas:',
      '- Cada personaje hace de 1 a 3 acciones seguidas por escena, variadas y acordes a la emoción de la narración.',
      '- Sé creativo y haz el video divertido: no repitas siempre hablar y explicar. Busca la acción o el objeto más visual para lo que se cuenta',
      '- La escena 1 (el gancho) lleva SIEMPRE camara (impacto, giro o golpes), un objeto con animacion zoom, espiral o explotar y un texto grande.',
      '- Usa las animaciones de objeto variadas (zoom, deslizar, saltar, espiral, gelatina, brillar…) y no repitas la misma acción dos escenas seguidas.',
      '  (si hablan del mar, que nade con fondo mar; si es de cocina, que cocine con disfraz chef).',
      '- El fondo debe mostrar dónde ocurre lo que se cuenta. Usa camara en la mayoría de escenas y efecto cuando sume.',
      '- "dice" es opcional: un bocadillo corto (máximo 6 palabras) que NO repite la narración. Úsalo solo en algunas escenas.',
      '- "texto" es opcional: una frase o cifra grande en pantalla (máximo 5 palabras). Si la escena tiene una cifra clave,',
      '  ponla con "contar": true para que el número suba contando (ejemplo: "384.400 km").',
      '- Cambia de fondo cada 2 o 3 escenas para que el Short se sienta rápido.',
      'Escenas a dirigir:',
      escenas,
      'Responde SOLO con JSON válido, una entrada por escena y en el mismo orden:',
      '{"escenas": [{',
      '  "escena": 1,',
      '  "fondo": "papel",',
      '  "efecto": "estrellas",',
      '  "camara": "acercar",',
      '  "personajes": [{"quien": "presentador", "disfraz": "astronauta", "acciones": [{"accion": "mostrar", "sostiene": "telescopio", "expresion": "feliz", "dice": "¡Mira esto!"}]}],',
      '  "objetos": [{"tipo": "luna", "animacion": "flotar"}],',
      '  "texto": {"texto": "384.400 km", "contar": true}',
      '}]}'
    ].join('\n');
  }

  // Limpia lo que propone Gemini: solo quedan opciones que el motor sabe dibujar.
  function normalizarDireccion(d) {
    d = d && typeof d === 'object' ? d : {};
    var acciones = Object.keys(SIGNIFICADO_ACCIONES);
    var personajes = [];
    (Array.isArray(d.personajes) ? d.personajes : []).forEach(function (p) {
      if (!p || !REPARTO[p.quien]) return;
      if (personajes.some(function (q) { return q.quien === p.quien; })) return;
      var lista = (Array.isArray(p.acciones) ? p.acciones : []).slice(0, 3).map(function (a) {
        a = a || {};
        var r = { accion: elegir(a.accion, acciones, 'hablar') };
        if (Stickman.EXPRESIONES.indexOf(a.expresion) !== -1) r.expresion = a.expresion;
        if (Stickman.OBJETOS.indexOf(a.sostiene) !== -1) r.sostiene = a.sostiene;
        if (texto(a.dice)) r.dice = recortar(a.dice, MAX_DICE);
        return r;
      });
      if (!lista.length) lista = [{ accion: 'hablar' }];
      var per = { quien: p.quien, acciones: lista };
      if (Stickman.ACCESORIOS.indexOf(p.disfraz) !== -1) per.disfraz = p.disfraz;
      personajes.push(per);
    });
    if (!personajes.some(function (p) { return p.quien === 'presentador'; })) {
      personajes.unshift({ quien: 'presentador', acciones: [{ accion: 'explicar' }] });
    }
    personajes.sort(function (a, b) { return a.quien === 'presentador' ? -1 : b.quien === 'presentador' ? 1 : 0; });

    var objetos = (Array.isArray(d.objetos) ? d.objetos : []).filter(function (o) {
      return o && Stickman.OBJETOS.indexOf(o.tipo) !== -1;
    }).slice(0, 2).map(function (o) {
      return { tipo: o.tipo, animacion: elegir(o.animacion, ANIMACIONES, 'flotar') };
    });

    var r = { fondo: elegir(d.fondo, Stickman.FONDOS, 'papel'), personajes: personajes, objetos: objetos };
    if (Stickman.EFECTOS.indexOf(d.efecto) !== -1) r.efecto = d.efecto;
    if (d.camara !== 'normal' && Stickman.CAMARAS.indexOf(d.camara) !== -1) r.camara = d.camara;
    var tx = d.texto && typeof d.texto === 'object' ? d.texto : { texto: d.texto };
    if (texto(tx.texto)) r.texto = { texto: recortar(tx.texto, MAX_TEXTO), contar: tx.contar === true && /\d/.test(tx.texto) };
    return r;
  }

  // Dirige las escenas indicadas (o todas) en lotes. progreso(hechas, total).
  function dirigir(plan, indices, progreso) {
    indices = indices || plan.escenas.map(function (e, i) { return i; });
    var lotes = [];
    for (var i = 0; i < indices.length; i += ESCENAS_POR_LOTE) lotes.push(indices.slice(i, i + ESCENAS_POR_LOTE));
    var hechas = 0;

    // Todos los lotes se piden a la vez: un video largo tarda casi lo mismo que uno corto.
    return Promise.all(lotes.map(function (lote) {
      return IA.pedirJSON(promptDireccion(plan, lote)).then(function (d) {
        var lista = Array.isArray(d.escenas) ? d.escenas : [];
        lote.forEach(function (indice, j) {
          // Se busca por número de escena; si no viene, se usa el orden.
          var propuesta = lista.filter(function (x) { return x && +x.escena === indice + 1; })[0] || lista[j];
          plan.escenas[indice].direccion = normalizarDireccion(propuesta);
        });
        hechas += lote.length;
        if (progreso) progreso(hechas, indices.length);
      });
    })).then(function () { return plan; });
  }

  /* ---------------- 4. Composición (posiciones y tiempos) ---------------- */

  // Lugares por formato. x, y en fracción del ancho y alto; tam en fracción del lado corto.
  var LUGARES = {
    '16:9': {
      solo: { presentador: 0.3, objetos: [[[0.7, 0.4, 0.24]], [[0.6, 0.4, 0.18], [0.84, 0.4, 0.18]]] },
      dos: { presentador: 0.22, amigo: 0.78, objetos: [[[0.5, 0.36, 0.2]], [[0.4, 0.36, 0.15], [0.6, 0.36, 0.15]]] },
      texto: { y: 0.12, tam: 0.075 }
    },
    '9:16': {
      solo: { presentador: 0.5, objetos: [[[0.5, 0.33, 0.3]], [[0.3, 0.33, 0.24], [0.7, 0.33, 0.24]]] },
      dos: { presentador: 0.28, amigo: 0.72, objetos: [[[0.5, 0.33, 0.3]], [[0.3, 0.33, 0.24], [0.7, 0.33, 0.24]]] },
      texto: { y: 0.12, tam: 0.085 }
    }
  };

  // Convierte la dirección de una escena en la escena que dibuja el motor.
  // amigoAntes: si el amigo ya estaba en la escena anterior (si no, entra caminando).
  // numero: cuál escena es (para que las entradas del amigo se vayan turnando).
  function componerEscena(direccion, duracion, formato, amigoAntes, reparto, numero) {
    var lugar = LUGARES[formato] || LUGARES['9:16'];
    var d = direccion || normalizarDireccion({});
    var conAmigo = d.personajes.some(function (p) { return p.quien === 'amigo'; });
    var disposicion = conAmigo ? lugar.dos : lugar.solo;

    var personajes = d.personajes.map(function (p) {
      var x = disposicion[p.quien];
      var aspecto = (reparto && reparto[p.quien]) || REPARTO[p.quien];
      var per = { id: p.quien, x: x, color: aspecto.color || REPARTO[p.quien].color, accesorio: conDisfraz(aspecto.accesorio, p.disfraz),
        mira: p.quien === 'amigo' ? 'izquierda' : 'derecha', acciones: [] };
      var resto = duracion;
      if (p.quien === 'amigo' && !amigoAntes) {
        var entrada = Math.min(1.6, duracion * 0.35);
        per.x = 1.15;
        per.acciones.push({ accion: ENTRADAS[(numero || 0) % ENTRADAS.length], hacia: x, dur: entrada });
        resto -= entrada;
      }
      var cada = resto / p.acciones.length;
      p.acciones.forEach(function (a) {
        var paso = { accion: a.accion, dur: cada };
        if (a.expresion) paso.expresion = a.expresion;
        if (a.sostiene) paso.sostiene = a.sostiene;
        if (a.dice) paso.dice = a.dice;
        if (p.quien === 'amigo') paso.mira = 'izquierda';
        per.acciones.push(paso);
      });
      return per;
    });

    var huecos = disposicion.objetos[d.objetos.length - 1] || [];
    var objetos = d.objetos.map(function (o, i) {
      var h = huecos[i];
      return { tipo: o.tipo, x: h[0], y: h[1], tam: h[2], animacion: o.animacion,
        desde: Math.round((0.3 + i * Math.min(1.2, duracion * 0.2)) * 100) / 100 };
    });

    var textos = [];
    if (d.texto) textos.push({ texto: d.texto.texto, x: 0.5, y: lugar.texto.y, tam: lugar.texto.tam,
      desde: 0.5, contar: d.texto.contar, color: d.texto.contar ? '#e63946' : undefined });

    return { duracion: duracion, fondo: d.fondo, efecto: d.efecto, camara: d.camara, personajes: personajes, objetos: objetos, textos: textos };
  }

  // El accesorio de siempre más el disfraz de la escena. Dos sombreros no caben
  // en la misma cabeza: el disfraz le gana al sombrero de siempre.
  function conDisfraz(accesorio, disfraz) {
    if (!disfraz || disfraz === accesorio) return accesorio;
    if (accesorio && Stickman.SOMBREROS.indexOf(accesorio) !== -1 && Stickman.SOMBREROS.indexOf(disfraz) !== -1) return disfraz;
    return accesorio ? [accesorio, disfraz] : disfraz;
  }

  // Todas las escenas del video listas para dibujar.
  // Cada escena usa e.duracion si ya existe (audio real) o una estimación.
  function componer(plan, formato) {
    var amigoAntes = false, transiciones = 0;
    var lista = plan.escenas.map(function (e, i) {
      var duracion = e.duracion || duracionEstimada(e.narracion);
      var escena = componerEscena(e.direccion, duracion, formato, amigoAntes, plan.reparto, i);
      amigoAntes = escena.personajes.some(function (p) { return p.id === 'amigo'; });
      escena.narracion = e.narracion;
      return escena;
    });
    // Transición cuando cambia el lugar y, si no, cada 4 escenas: en todas cansaría.
    lista.forEach(function (escena, i) {
      if (!i || (escena.fondo === lista[i - 1].fondo && i % 3)) return;
      var tipo = Stickman.TRANSICIONES[transiciones++ % Stickman.TRANSICIONES.length];
      escena.transEntra = tipo;
      lista[i - 1].transSale = tipo;
    });
    return lista;
  }

  return {
    sugerirTemas: sugerirTemas,
    escribirGuion: escribirGuion,
    dirigir: dirigir,
    normalizarDireccion: normalizarDireccion,
    componer: componer,
    duracionEstimada: duracionEstimada,
    DURACIONES: DURACIONES,
    REPARTO: REPARTO
  };
})();
