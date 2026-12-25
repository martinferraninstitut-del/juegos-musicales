// Acceso a la API de Spotify desde el PC (PKCE, sin clave secreta).
import http from 'node:http';
import fs from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';

const RAIZ = new URL('../', import.meta.url);
const ARCHIVO = new URL('.spotify-token.json', RAIZ);
const VUELTA = 'http://127.0.0.1:8123/callback';
const CLIENT_ID = fs.readFileSync(new URL('js/config.js', RAIZ), 'utf8').match(/CLIENT_ID = '(\w+)'/)[1];
let access = null;

async function token(datos) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, ...datos }) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(`Spotify: ${j.error} ${j.error_description || ''}`), { codigo: j.error });
  if (j.refresh_token) fs.writeFileSync(ARCHIVO, JSON.stringify({ refresh: j.refresh_token }));
  access = j.access_token;
}

async function login() {
  const verifier = randomBytes(48).toString('base64url'), state = randomBytes(12).toString('hex');
  const url = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: CLIENT_ID, response_type: 'code', redirect_uri: VUELTA, state, scope: 'playlist-read-private',
    code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  const code = await new Promise((ok, mal) => {
    const s = http.createServer((q, r) => {
      const p = new URL(q.url, VUELTA);
      if (p.pathname !== '/callback' || p.searchParams.get('state') !== state) { r.writeHead(404).end(); return; }
      r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<h1>Listo, ya puedes cerrar esta pestaña.</h1>');
      s.close(); clearTimeout(t);
      p.searchParams.has('code') ? ok(p.searchParams.get('code')) : mal(new Error('Permiso cancelado'));
    }).listen(8123, '127.0.0.1').on('error', mal);
    const t = setTimeout(() => { s.close(); mal(new Error('Nadie ha iniciado sesión en 5 minutos')); }, 300000);
    console.log('Abre esta dirección para dar permiso:\n' + url);
    if (process.platform === 'win32') spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref();
  });
  await token({ grant_type: 'authorization_code', code, redirect_uri: VUELTA, code_verifier: verifier });
}

async function entrar() {
  if (fs.existsSync(ARCHIVO)) {
    try { return await token({ grant_type: 'refresh_token', refresh_token: JSON.parse(fs.readFileSync(ARCHIVO)).refresh }); }
    catch (e) { if (e.codigo !== 'invalid_grant') throw e; }
  }
  await login();
}

export async function api(ruta) {
  if (!access) await entrar();
  for (let i = 0; i < 5; i++) {
    const r = await fetch('https://api.spotify.com/v1' + ruta, { headers: { Authorization: 'Bearer ' + access } });
    if (r.status === 401) { await entrar(); continue; }
    if (r.status === 429) {
      const s = Number(r.headers.get('retry-after') || 5);
      if (s > 60) throw new Error(`Spotify pide esperar ${s} s`);
      await new Promise(z => setTimeout(z, s * 1000)); continue;
    }
    if (!r.ok) throw new Error(`Spotify ${r.status} en ${ruta}: ${await r.text()}`);
    return r.json();
  }
  throw new Error('Spotify no responde');
}
