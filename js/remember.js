// Remember the Music: registrar las cartas una vez y jugar escaneándolas.
import { leer, guardar } from './almacen.js';
import * as rep from './reproductor.js';
import { encender, apagar, claveDe, activarPitidos, pitar } from './escaner.js';
import { ponerCancion, reproducir } from './ronda.js';
import { $, mostrar, aviso, pantallaEncendida, registrarSalida } from './pantalla.js';

const HUECO_MS = 1500;     // una carta que sigue delante no cuenta como repetida
let cartas = {};           // las del proyecto: clave -> canción
let modo = null;           // 'jugar' | 'registrar'
let vistas = new Map();    // clave -> última vez que se vio

const registradas = () => leer('cartas', []);   // [{clave, url}]

export async function cargarCartas() {
  cartas = await (await fetch('datos/cartas.json')).json();
}

function pintarRegistro(texto = 'Pon una carta delante de la cámara', tipo = '') {
  const lista = registradas();
  $('cuantas').textContent = lista.length;
  $('leida').textContent = texto;
  $('leida').className = tipo;
  $('exportar').disabled = $('copiar').disabled = $('quitar').disabled = !lista.length;
}

function leerRegistro(texto) {
  const clave = claveDe(texto) ?? texto;
  const ahora = Date.now(), antes = vistas.get(clave) ?? 0;
  vistas.set(clave, ahora);
  if (ahora - antes < HUECO_MS) return;
  if (!claveDe(texto)) { pitar('mal'); pintarRegistro('Ese QR no es de una carta', 'mal'); return; }
  const lista = registradas();
  const n = lista.findIndex(c => c.clave === clave);
  if (n >= 0) { pitar('repetida'); pintarRegistro(`Repetida: ya era la número ${n + 1}`, 'mal'); return; }
  try { guardar('cartas', [...lista, { clave, url: texto.trim() }]); }
  catch { pitar('mal'); pintarRegistro('No se ha podido guardar: falta espacio en el móvil', 'mal'); return; }
  pitar('bien');
  pintarRegistro('¡Carta guardada!', 'bien');
}

function leerJugada(texto) {
  const clave = claveDe(texto);
  if (!clave) return;
  const c = cartas[clave];
  pitar(c ? 'bien' : 'mal');
  if (c) {
    mostrar('ronda', 'remember');
    $('siguiente').hidden = false;
    $('selector').hidden = $('otra-cancion').hidden = true;
    ponerCancion(c);
    reproducir();
    return;
  }
  const pendiente = registradas().some(r => r.clave === clave);
  mostrar('remember');
  $('sin-registrar').hidden = false;
  $('sin-registrar-texto').textContent = pendiente
    ? 'Esta carta está registrada, pero falta añadir su canción a la app.'
    : 'Esta carta no está registrada.';
  $('abrir-carta').href = texto.trim();
}

async function abrirEscaner(nuevo) {
  activarPitidos();
  mostrar('escaner');
  modo = nuevo;
  vistas = new Map();
  $('caja-registro').hidden = modo !== 'registrar';
  $('ayuda-escaner').hidden = modo === 'registrar';
  if (modo === 'registrar') { navigator.storage?.persist?.(); pintarRegistro(); }
  else rep.activar();
  await encenderCamara();
}

async function encenderCamara() {
  pantallaEncendida(true);
  try { await encender($('camara'), modo === 'registrar' ? leerRegistro : leerJugada); }
  catch (e) { aviso(e.message); }
}

registrarSalida(() => {
  if (modo) pantallaEncendida(false);
  modo = null;
  apagar();
  $('sin-registrar').hidden = true;
});
document.addEventListener('visibilitychange', () => {
  if (!modo) return;
  if (document.hidden) apagar(); else encenderCamara();
});

const comoTexto = () => registradas().map(c => c.url).join('\n') + '\n';

$('jugar-carta').onclick = $('siguiente').onclick = () => abrirEscaner('jugar');
$('registrar-cartas').onclick = () => abrirEscaner('registrar');
$('exportar').onclick = async () => {
  const archivo = new File([comoTexto()], 'cartas.txt', { type: 'text/plain' });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(archivo), download: 'cartas.txt' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('copiar').onclick = async () => {
  try { await navigator.clipboard.writeText(comoTexto()); pintarRegistro('Enlaces copiados', 'bien'); }
  catch { pintarRegistro('No se han podido copiar', 'mal'); }
};
$('quitar').onclick = () => {
  const lista = registradas();
  if (!lista.length || !confirm(`¿Quitar la última carta, la número ${lista.length}?`)) return;
  guardar('cartas', lista.slice(0, -1));
  pintarRegistro('Quitada la última carta');
};
