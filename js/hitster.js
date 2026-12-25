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

const lista = () => leer('hitster-lista', 'temazos');
const delGrupo = () => canciones.filter(c => lista() === 'mezcla' || c.listas.includes(lista()));
const pendientes = () => { const u = new Set(leer('hitster-usadas', [])); return delGrupo().filter(c => !u.has(c.id)); };

export function pintarMenu() {
  for (const b of document.querySelectorAll('[data-lista]')) {
    b.setAttribute('aria-pressed', b.dataset.lista === lista());
    b.disabled = b.dataset.lista !== 'mezcla' && !canciones.some(c => c.listas.includes(b.dataset.lista));
  }
  const total = delGrupo().length;
  $('quedan').textContent = total ? `Quedan ${pendientes().length} de ${total} canciones` : 'Esta lista todavía no tiene canciones';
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
  b.onclick = () => { guardar('hitster-lista', b.dataset.lista); pintarMenu(); };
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
