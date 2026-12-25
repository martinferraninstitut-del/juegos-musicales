// Uso: node scripts/validar-hitster.mjs — comprueba las normas de las pistas y que todas tienen fuente.
import fs from 'node:fs';
const lee = f => JSON.parse(fs.readFileSync(new URL((process.env.DATOS || '../datos') + '/' + f, import.meta.url)));
const canciones = lee('hitster.json'), fuentes = lee('fuentes-hitster.json');
const norma = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const errores = [], vistas = new Map(), ids = new Set();
const COMUNES = new Set(['the', 'los', 'las', 'and', 'feat', 'del', 'band', 'boys', 'de', 'la', 'el', 'y', 'of', 'king']);
for (const c of canciones) {
  const mal = t => errores.push(`${c.artista} · ${c.titulo}: ${t}`);
  if (ids.has(c.id)) mal('repetida'); ids.add(c.id);
  if (!/^\w{22}$/.test(c.id) || !Number.isInteger(c.anio) || !(c.inicio >= 0) || !c.listas?.length) mal('faltan datos');
  const nombres = norma(c.artista).split(' ').filter(p => p.length > 2 && !COMUNES.has(p));
  for (const [tipo, texto] of Object.entries({ ...c.pistas, titulo: c.tituloPista ?? c.titulo })) {
    const n = ' ' + norma(texto) + ' ';
    if (n.includes(' ' + norma(c.artista) + ' ') || nombres.some(p => n.includes(' ' + p + ' '))) mal(`${tipo} dice el nombre del artista`);
    if (tipo === 'historia' || tipo === 'trivia') {
      if (/\b(1[89]|20)\d\d\b|decada| (anos|los) (\d0|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) |ochentera|noventera|setentera|sesentera|siglo/.test(n)) mal(`${tipo} dice un año o década`);
      if (texto.length > (tipo === 'historia' ? 170 : 230)) mal(`${tipo} es larga (${texto.length})`);
      if (n.includes(' ' + norma(c.titulo) + ' ')) mal(`${tipo} adelanta el título`);
      if ((texto.match(/[.!?](\s|$)/g) || []).length > (tipo === 'historia' ? 1 : 2)) mal(`${tipo} tiene demasiadas frases`);
    }
    if (tipo !== 'titulo') {
      if (vistas.has(n)) mal(`${tipo} repetida en ${vistas.get(n)}`); vistas.set(n, c.titulo);
      if (!fuentes[c.id]?.[tipo]?.startsWith('http')) mal(`${tipo} sin fuente`);
    }
  }
  if (Object.keys(c.pistas).join() !== 'historia,trivia,album') mal('faltan pistas');
}
console.log(`${canciones.length} canciones, ${errores.length} errores`);
errores.forEach(e => console.log('- ' + e));
process.exitCode = errores.length ? 1 : 0;
