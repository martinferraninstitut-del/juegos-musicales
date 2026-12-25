import * as sesion from './sesion.js';
import * as rep from './reproductor.js';
import { $, mostrar, volver, aviso } from './pantalla.js';
import { ponerCancion, alPerderSesion } from './ronda.js';
import { cargarCartas } from './remember.js';
import { cargarHitster, pintarMenu } from './hitster.js';
import { vigilarActualizaciones } from './actualizar.js';

let prueba = [];

function pintarSesion() {
  $('conectar').hidden = !sesion.hayClave() || sesion.haySesion();
  $('conectado').hidden = !sesion.haySesion();
  $('falta-clave').hidden = sesion.hayClave();
}
alPerderSesion(pintarSesion);

function entrar(pantalla) {
  if (!sesion.haySesion()) { aviso(sesion.hayClave() ? 'Primero conecta Spotify.' : 'Falta la clave de Spotify.'); return false; }
  mostrar(pantalla);
  rep.preparar().catch(e => rep.anotar('preparar: ' + e.message)); // si falla, se reintenta al pulsar
  return true;
}

function elegirPrueba(i) {
  ponerCancion(prueba[i]);
  [...$('selector').children].forEach((b, n) => b.setAttribute('aria-pressed', n === i));
}

$('conectar').onclick = () => sesion.iniciarSesion();
$('desconectar').onclick = () => { rep.parar(); sesion.cerrarSesion(); location.reload(); };
$('volver').onclick = volver;
$('ir-remember').onclick = () => entrar('remember');
$('ir-hitster').onclick = () => { if (entrar('hitster')) pintarMenu(); };
document.addEventListener('volver', e => { if (e.detail === 'hitster') pintarMenu(); });
$('ir-prueba').onclick = () => {
  if (!entrar('ronda')) return;
  $('siguiente').hidden = $('otra-cancion').hidden = true;
  $('selector').hidden = false;
  elegirPrueba(0);
};

async function arrancar() {
  $('version').textContent = 'v' + self.APP_VERSION;
  vigilarActualizaciones($('actualizar')).catch(e => rep.anotar('actualizaciones: ' + e.message));
  try { await sesion.completarLogin(); } catch (e) { aviso(e.message); }
  pintarSesion();
  await cargarCartas();
  await cargarHitster();
  prueba = await (await fetch('datos/prueba.json')).json();
  $('selector').replaceChildren(...prueba.map((_, i) => {
    const b = document.createElement('button');
    b.textContent = i + 1;
    b.setAttribute('aria-label', 'Canción ' + (i + 1));
    b.onclick = () => elegirPrueba(i);
    return b;
  }));
}
arrancar().catch(e => aviso('No se ha podido arrancar: ' + e.message));
