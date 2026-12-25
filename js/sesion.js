// Inicio de sesión en Spotify (Authorization Code + PKCE).
import { CLIENT_ID } from './config.js';
import { leer, guardar, borrar } from './almacen.js';

const PERMISOS = 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state';
const URL_TOKEN = 'https://accounts.spotify.com/api/token';

export class SinSesion extends Error {}

export const direccionVuelta = () => new URL('./', location.href).origin + new URL('./', location.href).pathname;
export const hayClave = () => Boolean(CLIENT_ID);
export const haySesion = () => Boolean(leer('sesion')?.refresh);
export const cerrarSesion = () => borrar('sesion');

const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const aleatorio = n => base64url(crypto.getRandomValues(new Uint8Array(n)));

export async function iniciarSesion() {
  const verifier = aleatorio(64);
  const state = aleatorio(16);
  const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  // En localStorage: en una app instalada la vuelta puede llegar en otra ventana.
  guardar('login', { verifier, state });
  location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: direccionVuelta(),
    scope: PERMISOS,
    state,
    code_challenge_method: 'S256',
    code_challenge: base64url(new Uint8Array(resumen)),
  }));
}

/** Si volvemos del login de Spotify, lo completa. Devuelve true si se ha iniciado sesión. */
export async function completarLogin() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return false;
  history.replaceState(null, '', direccionVuelta());
  const login = leer('login');
  borrar('login');
  if (p.has('error')) throw new Error(p.get('error') === 'access_denied' ? 'Has cancelado el permiso de Spotify.' : 'Spotify ha rechazado el inicio de sesión.');
  if (!login || login.state !== p.get('state')) throw new Error('El inicio de sesión ha caducado. Prueba otra vez.');
  await pedirToken({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: direccionVuelta(), code_verifier: login.verifier });
  return true;
}

async function pedirToken(datos) {
  let r;
  try {
    r = await fetch(URL_TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, ...datos }) });
  } catch { throw new Error('No hay conexión con Spotify.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    // Solo se descarta la sesión si Spotify dice que ya no vale (caduca a los 6 meses).
    if (j.error === 'invalid_grant') { cerrarSesion(); throw new SinSesion('Tienes que volver a conectar Spotify.'); }
    throw new Error(`Spotify no ha dado permiso (${r.status} ${j.error || ''}).`);
  }
  guardar('sesion', {
    access: j.access_token,
    refresh: j.refresh_token || leer('sesion')?.refresh,
    caduca: Date.now() + j.expires_in * 1000,
  });
}

const vigente = s => s?.access && s.caduca - Date.now() > 60000;

/** Token válido, renovándolo si hace falta. Con `rechazado` fuerza a renovar ese token. */
export async function obtenerToken(rechazado = null) {
  const sirve = s => vigente(s) && s.access !== rechazado;
  if (sirve(leer('sesion'))) return leer('sesion').access;
  // El bloqueo evita que dos ventanas gasten a la vez el mismo token de renovación.
  return navigator.locks.request('jm-token', async () => {
    const s = leer('sesion');
    if (!s?.refresh) throw new SinSesion('Conecta Spotify para empezar.');
    if (!sirve(s)) await pedirToken({ grant_type: 'refresh_token', refresh_token: s.refresh });
    return leer('sesion').access;
  });
}
