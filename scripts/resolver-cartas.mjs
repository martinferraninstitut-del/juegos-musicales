// Uso: node scripts/resolver-cartas.mjs cartas.txt
// Lee los enlaces exportados, averigua la canción de cada carta y actualiza datos/cartas.json.
import fs from 'node:fs';
import { api } from './spotify.mjs';
import { anioDe, tituloLimpio } from './anios.mjs';
import { claveDe } from '../js/escaner.js';

const SALIDA = new URL('../datos/cartas.json', import.meta.url);
const DUDOSOS = new URL('../datos/dudosos-remember.md', import.meta.url);

export async function idDeCarta(url) {
  const directo = url.match(/open\.spotify\.com\/(?:intl-[\w-]+\/)?track\/(\w{22})/);
  if (directo) return directo[1];
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (r?.ok) {
      const ids = new Set([...((r.url + ' ' + await r.text()).replace(/\\\//g, '/')).matchAll(/open\.spotify\.com\/(?:intl-[\w-]+\/)?track\/(\w{22})/g)].map(m => m[1]));
      if (ids.size === 1) return [...ids][0];
      throw new Error(ids.size ? 'la página tiene varias canciones' : 'la página no tiene enlace a una canción');
    }
    await new Promise(z => setTimeout(z, 1500));
  }
  throw new Error('la página no responde');
}

async function main() {
  const archivo = process.argv[2];
  if (!archivo) { console.error('Falta el archivo de enlaces'); process.exit(1); }
  const cartas = JSON.parse(fs.readFileSync(SALIDA));
  const enlaces = new Map(fs.readFileSync(archivo, 'utf8').split(/\s+/).filter(Boolean).map(u => [claveDe(u), u]).filter(([k]) => k));
  const fallos = [], dudosos = [], ids = new Map();
  for (const [clave, url] of enlaces) {
    if (cartas[clave]) continue;
    try { ids.set(clave, await idDeCarta(url)); } catch (e) { fallos.push(`${url}: ${e.message}`); }
  }
  const claves = [...ids.keys()], temas = new Map();
  for (let i = 0; i < claves.length; i += 50) {
    const lote = [...new Set(claves.slice(i, i + 50).map(k => ids.get(k)))];
    (await api('/tracks?ids=' + lote.join(','))).tracks.forEach((t, n) => { if (t) temas.set(lote[n], t); });
  }
  for (const clave of claves) {
    const id = ids.get(clave), t = temas.get(id);
    if (!t) { fallos.push(`${clave}: Spotify no encuentra la canción ${id}`); continue; }
    const artista = t.artists[0].name;
    const a = await anioDe({ artista, titulo: t.name, anioSpotify: Number(t.album.release_date.slice(0, 4)) });
    cartas[clave] = { id, artista: t.artists.map(x => x.name).join(', '), titulo: tituloLimpio(t.name), anio: a.anio, inicio: Math.round(t.duration_ms / 1000 * 0.3) };
    if (a.motivo) dudosos.push(`- ${cartas[clave].artista} · ${cartas[clave].titulo} · puesto ${a.anio} · ${a.motivo} · ${clave}`);
    fs.writeFileSync(SALIDA, JSON.stringify(cartas, null, 1).replace(/\n {2}/g, ' ').replace(/\n }/g, '}') + '\n');
    console.log(`${cartas[clave].artista} · ${cartas[clave].titulo} · ${a.anio}${a.motivo ? ' (DUDOSO)' : ''}`);
  }
  if (dudosos.length) fs.appendFileSync(DUDOSOS, dudosos.join('\n') + '\n');
  console.log(`\n${Object.keys(cartas).length} cartas en total, ${dudosos.length} dudosas, ${fallos.length} fallos`);
  fallos.forEach(f => console.log('FALLO ' + f));
}
if (process.argv[1]?.endsWith('resolver-cartas.mjs')) await main();
