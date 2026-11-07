/* ==========================================================
   Intermediario de la Fábrica Stickman (Cloudflare Worker).
   Recibe desde la página publicada:
     { prompt, json }  → devuelve { texto }
     { voz, locutor }  → devuelve { audio (PCM base64), frecuencia }
   Llama a Gemini con la clave guardada como secreto. Si un modelo
   está saturado, reintenta y pasa al siguiente de la lista.
   Rechaza cualquier otro origen.
   Nada interno sale de aquí: ni los mensajes de error de Gemini
   (pueden incluir la clave o el proyecto), ni los nombres de los
   modelos, ni la configuración.
   ========================================================== */

var LOCUTORES = ['Puck', 'Kore', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus', 'Zephyr'];
var MAXIMO_CUERPO = 64 * 1024;

// Lo único que la página llega a saber de un fallo de Gemini.
var ERRORES_PUBLICOS = {
  400: 'Gemini rechazó el pedido.',
  401: 'El servicio de IA no está disponible.',
  403: 'El servicio de IA no está disponible.',
  404: 'El servicio de IA no está disponible.',
  429: 'Sin cupo de Gemini por ahora.',
  500: 'Gemini tuvo un problema.',
  502: 'Gemini no respondió bien.',
  503: 'Gemini está muy ocupado.',
  504: 'Gemini tardó demasiado en responder.'
};

function errorPublico(estado) { return ERRORES_PUBLICOS[estado] || 'Error del servicio de IA.'; }

// Nombre opaco de un modelo: la página puede recordar cuál falló sin saber cuál es.
function alias(modelo) {
  var h = 2166136261;
  for (var i = 0; i < modelo.length; i++) h = Math.imul(h ^ modelo.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function lista(texto) {
  return String(texto || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
}

// Un pedido a un modelo, con límite de tiempo: cuando Gemini está saturado
// a veces no responde nunca, y es mejor pasar a otro modelo.
async function pedirModelo(env, modelo, cuerpo, limite) {
  var control = new AbortController();
  var reloj = setTimeout(function () { control.abort(); }, limite);
  try {
    var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(cuerpo),
      signal: control.signal
    });
    var crudo = await r.text();
    var datos;
    try { datos = JSON.parse(crudo); } catch (e) { datos = {}; }
    if (r.ok) return { estado: 200, datos: datos, modelo: modelo };
    // Solo el código: el mensaje de Google puede citar la clave (se ve con wrangler tail).
    console.error('Gemini respondió ' + r.status + ' con ' + modelo);
    return { estado: r.status };
  } catch (e) {
    return { estado: 504 };
  } finally {
    clearTimeout(reloj);
  }
}

// Modelos que rechazaron apagar el "pensamiento" (se recuerda mientras el Worker siga vivo).
var sinApagarPensamiento = {};

function sinPensamiento(cuerpo) {
  var copia = JSON.parse(JSON.stringify(cuerpo));
  delete copia.generationConfig.thinkingConfig;
  return copia;
}

// Modelos que fallaron hace poco (sin cupo o sin respuesta): se saltan un rato para
// no esperar 25 s en cada pedido. Vive mientras el Worker siga encendido.
var PAUSA_MS = 10 * 60 * 1000;
var pausados = {};

function enPausa(modelo) { return pausados[modelo] && Date.now() - pausados[modelo] < PAUSA_MS; }

// Prueba cada modelo en orden. Ante "ocupado" (500/503) reintenta una vez;
// ante límite (429), modelo inexistente (404) o sin respuesta a tiempo, pasa al siguiente.
// Si un modelo no acepta apagar el "pensamiento", se repite el pedido sin esa opción.
// "evitar": modelos que la página vio fallar hace poco (cada copia del Worker
// tiene su propia memoria, así que la página también avisa).
async function llamarGemini(env, modelos, cuerpo, limite, evitar) {
  var ultimo = { estado: 500 };
  var fallidos = [];
  // Si todos están en pausa se prueban igual (quizá ya se recuperaron).
  var disponibles = modelos.filter(function (m) { return !enPausa(m) && (evitar || []).indexOf(alias(m)) === -1; });
  if (disponibles.length) modelos = disponibles;
  for (var i = 0; i < modelos.length; i++) {
    var pedido = sinApagarPensamiento[modelos[i]] ? sinPensamiento(cuerpo) : cuerpo;
    for (var intento = 0; intento < 2; intento++) {
      var r = await pedirModelo(env, modelos[i], pedido, limite);
      if (r.estado === 200) { delete pausados[modelos[i]]; r.fallidos = fallidos; return r; }
      ultimo = r;
      if (r.estado === 429 || r.estado === 504) { pausados[modelos[i]] = Date.now(); fallidos.push(alias(modelos[i])); }
      if (r.estado === 400 && pedido.generationConfig.thinkingConfig) {
        // Gemini no siempre dice que el problema es esa opción ("invalid argument").
        sinApagarPensamiento[modelos[i]] = true;
        pedido = sinPensamiento(cuerpo);
        intento--;
        continue;
      }
      if (r.estado === 400 || r.estado === 403) return r;   // la petición o la clave están mal: no sirve reintentar
      if (r.estado !== 500 && r.estado !== 503) break;      // 429, 404, sin respuesta…: siguiente modelo
      if (intento === 0) await esperar(1500);
    }
  }
  return ultimo;
}

function partesDe(datos) {
  return (datos.candidates && datos.candidates[0] && datos.candidates[0].content && datos.candidates[0].content.parts) || [];
}

export default {
  async fetch(peticion, env) {
    var origen = peticion.headers.get('Origin') || '';
    var permitido = origen === env.ORIGEN_PERMITIDO;
    var cabeceras = {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': env.ORIGEN_PERMITIDO,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    };

    function responder(estado, datos) {
      return new Response(JSON.stringify(datos), { status: estado, headers: cabeceras });
    }

    if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
    if (!permitido) return responder(403, { error: 'Origen no permitido' });
    if (peticion.method !== 'POST') return responder(405, { error: 'Solo se acepta POST' });
    // El origen se puede falsificar fuera del navegador: además se limita cuántos
    // pedidos hace cada IP, para que nadie pueda gastar todo el cupo de Gemini.
    if (env.LIMITE) {
      var ip = peticion.headers.get('CF-Connecting-IP') || 'desconocida';
      var limite = await env.LIMITE.limit({ key: ip });
      if (!limite.success) return responder(429, { error: 'Demasiados pedidos seguidos. Espera un minuto.' });
    }
    if (!env.GEMINI_API_KEY) {
      console.error('Falta el secreto GEMINI_API_KEY');
      return responder(500, { error: errorPublico(401) });
    }

    var crudo = await peticion.text();
    if (crudo.length > MAXIMO_CUERPO) return responder(413, { error: 'El pedido es demasiado largo' });
    var cuerpo;
    try { cuerpo = JSON.parse(crudo); } catch (e) { return responder(400, { error: 'JSON inválido' }); }
    if (!cuerpo || typeof cuerpo !== 'object') return responder(400, { error: 'JSON inválido' });
    var evitar = Array.isArray(cuerpo.evitar) ? cuerpo.evitar.filter(function (m) { return typeof m === 'string'; }).slice(0, 10) : [];

    /* ---------- Voz ---------- */
    if (typeof cuerpo.voz === 'string') {
      var frase = cuerpo.voz.trim();
      if (!frase) return responder(400, { error: 'Falta el texto de la voz' });
      if (frase.length > 1500) return responder(413, { error: 'El texto de la voz es demasiado largo' });
      var locutor = LOCUTORES.indexOf(cuerpo.locutor) !== -1 ? cuerpo.locutor : 'Puck';

      var rv = await llamarGemini(env, lista(env.MODELOS_VOZ || 'gemini-2.5-flash-preview-tts'), {
        contents: [{ role: 'user', parts: [{ text: 'Narra con tono alegre, claro y entusiasta, como un divulgador de curiosidades: ' + frase }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: locutor } } }
        }
      }, 45000, evitar);
      if (rv.estado !== 200) return responder(rv.estado, { error: errorPublico(rv.estado) });

      var audio = partesDe(rv.datos).filter(function (p) { return p.inlineData && p.inlineData.data; })[0];
      if (!audio) return responder(502, { error: 'Gemini no devolvió audio' });
      var frecuencia = +((/rate=(\d+)/.exec(audio.inlineData.mimeType || '') || [])[1]) || 24000;
      return responder(200, { audio: audio.inlineData.data, frecuencia: frecuencia, fallidos: rv.fallidos });
    }

    /* ---------- Texto ---------- */
    var prompt = typeof cuerpo.prompt === 'string' ? cuerpo.prompt.trim() : '';
    if (!prompt) return responder(400, { error: 'Falta el prompt' });
    if (prompt.length > 30000) return responder(413, { error: 'El prompt es demasiado largo' });

    // Sin "pensamiento": para escribir guiones no hace falta y responde mucho más rápido.
    var configuracion = { temperature: 0.9, thinkingConfig: { thinkingBudget: 0 } };
    if (cuerpo.json) configuracion.responseMimeType = 'application/json';

    var modelos = [env.MODELO || 'gemini-flash-latest'].concat(lista(env.MODELOS_RESPALDO));
    var rt = await llamarGemini(env, modelos, { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: configuracion }, 25000, evitar);
    if (rt.estado !== 200) return responder(rt.estado, { error: errorPublico(rt.estado) });

    var texto = partesDe(rt.datos).map(function (p) { return p.text || ''; }).join('');
    return responder(200, { texto: texto, fallidos: rt.fallidos });
  }
};
