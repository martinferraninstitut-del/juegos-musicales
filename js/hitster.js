// Hitster Trivial: canción al azar, cuatro pistas del artista y después suena.
import { leer, guardar } from './almacen.js';
import * as rep from './reproductor.js';
import { ponerCancion, reproducir } from './ronda.js';
import { $, escribir, mostrar, pantallaEncendida, registrarSalida } from './pantalla.js';

const PUNTOS = [7, 5, 3, 2];
const NOMBRES = ['Historia', 'Trivia', 'Álbum', 'Canción'];
let canciones = [];
let actual = null;
let paso = 0;

export async function cargarHitster() {
  canciones = await (await fetch('datos/hitster.json')).json();
}

// Se pueden combinar varias. Hasta la 0.6.1 se guardaba un solo nombre, o 'mezcla' para Temazos y Bingo.
const listas = () => {
  const v = leer('hitster-lista', 'temazos');
  return Array.isArray(v) ? v : v === 'mezcla' ? ['temazos', 'bingo'] : [v];
};
const delGrupo = () => { const l = listas(); return canciones.filter(c => c.listas.some(x => l.includes(x))); };
const pendientes = () => { const u = new Set(leer('hitster-usadas', [])); return delGrupo().filter(c => !u.has(c.id)); };

export function pintarMenu() {
  for (const b of document.querySelectorAll('[data-lista]')) {
    b.setAttribute('aria-pressed', listas().includes(b.dataset.lista));
  }
  const total = delGrupo().length;
  $('quedan').textContent = total ? `Quedan ${pendientes().length} de ${total} canciones` : 'Elige al menos una lista';
  $('nueva').disabled = !total;
}

function nuevaCancion() {
  let quedan = pendientes();
  const todas = !quedan.length;
  if (todas) {
    // Se han acabado: vuelven a entrar las de este grupo, sin repetir la última seguida.
    const grupo = delGrupo(), ids = new Set(grupo.map(c => c.id));
    guardar('hitster-usadas', leer('hitster-usadas', []).filter(id => !ids.has(id)));
    quedan = grupo.length > 1 ? grupo.filter(c => c !== actual) : grupo;
  }
  actual = quedan[Math.floor(Math.random() * quedan.length)];
  guardar('hitster-usadas', [...leer('hitster-usadas', []), actual.id]);
  paso = 0;
  rep.activar();
  mostrar('pistas');
  pantallaEncendida(true);
  $('vuelta').hidden = !todas;
  const a = $('pista-artista');
  a.classList.remove('visto');
  escribir(a, 'Ver artista');
  pintarPista();
}

function pintarPista() {
  const p = actual.pistas;
  $('puntos').textContent = PUNTOS[paso];
  $('pistas').dataset.puntos = PUNTOS[paso];
  $('tipo-pista').textContent = NOMBRES[paso];
  $('texto-pista').classList.toggle('corta', paso > 1);
  escribir($('texto-pista'), [p.historia, p.trivia, p.album, actual.tituloPista ?? actual.titulo][paso]);
  $('mas-pistas').hidden = paso === 3;
  $('pista-anterior').disabled = paso === 0;
}

registrarSalida(() => { if (!$('pistas').hidden) pantallaEncendida(false); });

for (const b of document.querySelectorAll('[data-lista]')) {
  b.onclick = () => {
    const l = listas(), n = b.dataset.lista;
    guardar('hitster-lista', l.includes(n) ? l.filter(x => x !== n) : [...l, n]);
    pintarMenu();
  };
}
$('nueva').onclick = $('otra-cancion').onclick = nuevaCancion;
$('mas-pistas').onclick = () => { paso++; pintarPista(); };
$('pista-anterior').onclick = () => { paso--; pintarPista(); };
$('pista-artista').onclick = e => {
  const visto = e.currentTarget.classList.toggle('visto');
  escribir(e.currentTarget, visto ? actual.artista : 'Ver artista');
};
$('que-suene').onclick = () => {
  mostrar('ronda', 'pistas');
  $('siguiente').hidden = $('selector').hidden = true;
  $('otra-cancion').hidden = false;
  ponerCancion(actual);
  reproducir();
};
