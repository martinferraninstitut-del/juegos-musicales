// Reproduce trozos con el Web Playback SDK: el sonido sale de esta misma app.
import { DURACION_TROZO_MS } from './config.js';
import { obtenerToken, SinSesion } from './sesion.js';

const espera = ms => new Promise(r => setTimeout(r, ms));
const registro = [];
export const verRegistro = () => registro.join('\n');
export function anotar(texto) {
  registro.push(`${new Date().toLocaleTimeString('es-ES')}  ${texto}`);
  if (registro.length > 80) registro.shift();
}

let player = null;
let dispositivo = null;
let conectando = null;
let turno = 0;            // cada orden nueva invalida a las anteriores
let limite = null;        // posición (ms) en la que hay que parar; null = sin límite
let sonidoBloqueado = false;
let avisar = () => {};    // ({estado, posicion, inicio}) => void
export const alCambiar = fn => { avisar = fn; };

function cargarSDK() {
  if (window.Spotify) return Promise.resolve();
  return new Promise((ok, mal) => {
    window.onSpotifyWebPlaybackSDKReady = ok;
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.onerror = () => { s.remove(); mal(new Error('No se ha podido cargar el reproductor de Spotify.')); };
    document.head.append(s);
  });
}

function conLimite(promesa, ms, mensaje) {
  let t;
  return Promise.race([promesa, new Promise((_, mal) => { t = setTimeout(() => mal(new Error(mensaje)), ms); })]).finally(() => clearTimeout(t));
}

/** Prepara el reproductor. Conviene llamarla al abrir, para que el primer toque suene enseguida. */
export function preparar() {
  if (dispositivo) return Promise.resolve();
  conectando ??= conLimite(conectar(), 20000, 'El reproductor de Spotify no responde.')
    .catch(e => { player?.disconnect(); player = null; dispositivo = null; throw e; })
    .finally(() => { conectando = null; });
  return conectando;
}

async function conectar() {
  await obtenerToken();
  await cargarSDK();
  player?.disconnect();
  const este = player = new window.Spotify.Player({
    name: 'Juegos musicales',
    volume: 1,
    getOAuthToken: cb => obtenerToken().then(cb, e => anotar('token: ' + e.message)),
  });
  await new Promise((ok, mal) => {
    este.addListener('ready', ({ device_id }) => { if (este !== player) return; dispositivo = device_id; anotar('reproductor listo'); ok(); });
    este.addListener('not_ready', () => { if (este !== player) return; dispositivo = null; anotar('reproductor desconectado'); });
    const fallos = {
      initialization_error: 'Este navegador no puede reproducir Spotify.',
      authentication_error: 'Spotify no acepta la sesión. Vuelve a conectar.',
      account_error: 'Hace falta una cuenta Premium.',
    };
    for (const [tipo, texto] of Object.entries(fallos)) {
      este.addListener(tipo, ({ message }) => { anotar(`${tipo}: ${message}`); mal(new Error(texto)); });
    }
    este.addListener('playback_error', ({ message }) => anotar('playback_error: ' + message));
    este.addListener('autoplay_failed', () => { anotar('autoplay_failed'); sonidoBloqueado = true; });
    este.connect().then(bien => { if (!bien) mal(new Error('No se ha podido conectar el reproductor.')); }, mal);
  });
}

async function ordenarPlay(id, ms) {
  let rechazado = null;
  for (let intento = 0; ; intento++) {
    const token = await obtenerToken(rechazado);
    let r;
    try {
      r = await fetch('https://api.spotify.com/v1/me/player/play?device_id=' + encodeURIComponent(dispositivo), {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ uris: ['spotify:track:' + id], position_ms: ms }),
      });
    } catch { throw new Error('No hay conexión con Spotify.'); }
    if (r.ok) return;
    const motivo = (await r.json().catch(() => null))?.error;
    anotar(`play: ${r.status} ${motivo?.reason || ''} ${motivo?.message || ''}`);
    if (intento < 2) {
      if (r.status === 401) { rechazado = token; continue; }
      if (r.status === 404 || r.status >= 500) {  // el dispositivo tarda en aparecer
        await espera(900);
        if (r.status === 404 && intento === 1) { dispositivo = null; await preparar(); }
        continue;
      }
    }
    if (r.status === 403) throw new Error('Spotify no deja reproducir. Comprueba que la cuenta es Premium y está autorizada en tu clave.');
    if (r.status === 429) throw new Error('Demasiadas peticiones a Spotify. Espera un poco.');
    throw new Error(`Spotify ha fallado (${r.status}).`);
  }
}

const esCancion = (estado, id) => {
  const t = estado?.track_window?.current_track;
  return t?.id === id || t?.linked_from?.id === id; // Spotify puede servir otra edición
};

/** Android exige un toque para dar sonido: llamarla en el toque previo a escanear. */
export function activar() {
  try { Promise.resolve(player?.activateElement()).catch(() => {}); } catch { /* se verá al sonar */ }
}

/** Hace sonar la canción desde `ms`. Para a los 30 s salvo que `sinLimite` sea true. */
export async function sonar(id, ms, { sinLimite = false } = {}) {
  const mio = ++turno;
  limite = null;
  avisar({ estado: 'cargando', posicion: ms, inicio: ms });
  sonidoBloqueado = false;
  try {
    activar();
    await preparar();
    if (mio !== turno) return;
    await ordenarPlay(id, ms);
    if (mio !== turno) return;

    const tope = Date.now() + 8000;
    let estado;
    for (;;) {
      estado = await player?.getCurrentState();
      if (mio !== turno) return;
      if (esCancion(estado, id) && !estado.paused && !estado.loading) break;
      if (sonidoBloqueado) throw new Error('Android ha bloqueado el sonido. Pulsa Reproducir.');
      if (Date.now() > tope) throw new Error('La canción no ha empezado a sonar. Prueba otra vez.');
      await espera(120);
    }
    if (Math.abs(estado.position - ms) > 4000) {
      anotar(`posición ${estado.position}, se esperaba ${ms}: corrigiendo`);
      await player.seek(ms);
      if (mio !== turno) return;
    }
    anotar(`sonando desde ${Math.round(ms / 1000)} s`);
    limite = sinLimite ? null : ms + DURACION_TROZO_MS;
    vigilar(mio, id, ms);
  } catch (e) {
    if (mio !== turno) return;
    turno++;
    player?.pause().catch(() => {});
    anotar('error: ' + e.message);
    avisar({ estado: 'error', mensaje: e.message, sinSesion: e instanceof SinSesion });
  }
}

async function vigilar(mio, id, inicio) {
  let ultima = inicio, vacios = 0, pausas = 0;
  while (mio === turno) {
    const s = await player?.getCurrentState().catch(() => null);
    if (mio !== turno) return;
    if (!s || !esCancion(s, id)) {
      if (++vacios > 12) { terminar(ultima, inicio); return; }
    } else if (s.paused) {
      if (++pausas > 3) { terminar(ultima, inicio); return; } // fin de la canción o pausa externa
    } else {
      vacios = pausas = 0;
      ultima = s.position;
      if (limite !== null && ultima >= limite) {
        anotar(`parado en ${(ultima / 1000).toFixed(1)} s`);
        parar();
        return;
      }
      avisar({ estado: 'sonando', posicion: ultima, inicio, conLimite: limite !== null, duracion: s.duration });
    }
    // Cerca del final se mira más a menudo, para cortar justo a los 30 s.
    await espera(limite !== null && limite - ultima < 600 ? 50 : 250);
  }
}

function terminar(posicion, inicio) {
  turno++;
  avisar({ estado: 'parado', posicion, inicio });
}

export async function parar() {
  turno++;
  avisar({ estado: 'parado' });
  try { await player?.pause(); } catch (e) { anotar('pause: ' + e.message); }
}

/** Quita el corte de los 30 s sin interrumpir lo que suena. */
export function quitarLimite() { limite = null; }
