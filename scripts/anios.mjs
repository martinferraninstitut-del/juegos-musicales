// Año de la primera publicación según MusicBrainz, contrastado con Spotify.
import fs from 'node:fs';
const RUTA = new URL('../.cache/musicbrainz.json', import.meta.url);
const cache = fs.existsSync(RUTA) ? JSON.parse(fs.readFileSync(RUTA)) : {};
const espera = ms => new Promise(r => setTimeout(r, ms));
let ultima = 0;

async function mb(entidad, query) {
  const k = entidad + '|' + query;
  if (cache[k]) return cache[k];
  for (let i = 0; i < 8; i++) {
    await espera(Math.max(0, ultima + 1100 - Date.now())); // máximo 1 petición por segundo
    ultima = Date.now();
    const r = await fetch(`https://musicbrainz.org/ws/2/${entidad}?` + new URLSearchParams({ query, fmt: 'json', limit: 100 }),
      { headers: { 'User-Agent': 'home-music-app/0.2' }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j && !j.error) {
      cache[k] = (j.recordings || j['release-groups']).map(x => ({ t: x.title, f: x['first-release-date'] || '', s: x.score, a: (x['artist-credit'] || []).map(c => c.name) }));
      fs.mkdirSync(new URL('.', RUTA), { recursive: true });
      fs.writeFileSync(RUTA, JSON.stringify(cache));
      return cache[k];
    }
    await espera(1500 * (i + 1));
  }
  return null;
}

export const tituloLimpio = t => t
  .replace(/\s+-\s+[^-]*\b(remaster(ed|izado)?|version|versión|edit|mix|mono|stereo|live|single|feat|from|bonus|en vivo|directo)\b.*$/i, '')
  .replace(/\s*[([][^)\]]*\b(remaster(ed|izado)?|feat|with|con|from|version|versión|edit|bonus)\b[^)\]]*[)\]]/gi, '').trim();
const norma = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
const lucene = s => s.replace(/["\\]/g, '\\$&');

/** Devuelve {anio, mb, motivo}. `motivo` no vacío = dudoso, hay que revisarlo a mano. */
export async function anioDe({ artista, titulo, anioSpotify }) {
  const t = tituloLimpio(titulo);
  const q = campo => `${campo}:"${lucene(t)}" AND artist:"${lucene(artista)}"`;
  const listas = [await mb('recording', q('recording')), await mb('release-group', q('releasegroup'))];
  if (listas.some(l => l === null)) return { anio: anioSpotify, mb: null, motivo: 'MusicBrainz no ha respondido' };
  const anios = listas.flat()
    .filter(x => x.f && norma(tituloLimpio(x.t)) === norma(t) && x.a.some(a => norma(a) === norma(artista)))
    .map(x => Number(x.f.slice(0, 4))).sort((a, b) => a - b);
  if (!anios.length) return { anio: anioSpotify, mb: null, motivo: 'No está en MusicBrainz' };
  const min = anios[0];
  if (min > anioSpotify) return { anio: anioSpotify, mb: min, motivo: `MusicBrainz dice ${min}, más tarde que Spotify (${anioSpotify})` };
  if (min < anioSpotify && anios.filter(a => a === min).length < 2) return { anio: min, mb: min, motivo: `Solo una ficha dice ${min}; Spotify dice ${anioSpotify}` };
  return { anio: min, mb: min, motivo: '' };
}
