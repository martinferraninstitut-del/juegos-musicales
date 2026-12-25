// Uso: node scripts/leer-playlists.mjs
// Guarda en .cache/ las canciones de las playlists oficiales de Hitster.
import fs from 'node:fs';
import { api } from './spotify.mjs';
const LISTAS = { temazos: '0i8fEuY6ffN6Ou53BeIcxY', bingo: '46b3PrSVhVEQLnUQVyUPpw' };
fs.mkdirSync(new URL('../.cache/', import.meta.url), { recursive: true });
for (const [nombre, id] of Object.entries(LISTAS)) {
  const temas = [];
  let total = 1, vistos = 0;
  while (vistos < total) {
    const p = await api(`/playlists/${id}/items?limit=50&offset=${vistos}`);
    total = p.total;
    if (!p.items.length) break;
    vistos += p.items.length;
    for (const i of p.items) {
      const t = i.item ?? i.track;
      if (t?.type === 'track' && t.id) temas.push({ id: t.id, artistas: t.artists.map(a => a.name), titulo: t.name, album: t.album.name, fecha: t.album.release_date, ms: t.duration_ms });
    }
  }
  fs.writeFileSync(new URL(`../.cache/${nombre}.json`, import.meta.url), JSON.stringify(temas, null, 1));
  console.log(`${nombre}: ${temas.length} canciones de ${total}`);
}
