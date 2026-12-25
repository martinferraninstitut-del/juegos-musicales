import { leer, guardar } from './almacen.js';
import * as sesion from './sesion.js';
import * as rep from './reproductor.js';
import { DURACION_TROZO_MS } from './config.js';
import { vigilarActualizaciones } from './actualizar.js';

const $ = id => document.getElementById(id);
let canciones = [];
let indice = 0;
let inicioTrozo = null;   // ms del trozo que ha sonado por última vez
let posicion = null;      // ms por donde iba
let duracion = null;
let estado = 'parado';
let sinCorte = false;
let bloqueoPantalla = null;

const cancion = () => canciones[indice];
const inicioDe = c => leer('inicios', {})[c.id] ?? c.inicio;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function mostrar(pantalla) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== pantalla;
  $('volver').hidden = pantalla === 'inicio';
  scrollTo(0, 0);
}

function pintarSesion() {
  $('conectar').hidden = !sesion.hayClave() || sesion.haySesion();
  $('conectado').hidden = !sesion.haySesion();
  $('falta-clave').hidden = sesion.hayClave();
}

function aviso(texto) {
  $('aviso').textContent = texto || '';
  $('aviso').hidden = !texto;
}

function elegir(i) {
  if (estado !== 'parado') rep.parar();
  indice = i;
  inicioTrozo = posicion = duracion = null;
  ocultarRespuestas();
  $('fallo').hidden = true;
  $('abrir').href = 'https://open.spotify.com/track/' + cancion().id;
  [...$('selector').children].forEach((b, n) => b.setAttribute('aria-pressed', n === i));
  pintar();
}

function ocultarRespuestas() {
  for (const b of document.querySelectorAll('[data-ver]')) {
    b.classList.remove('visto');
    b.replaceChildren(b.dataset.ver);
  }
}

function revelar(boton, texto) {
  if (boton.classList.contains('visto')) {
    boton.classList.remove('visto');
    boton.replaceChildren(boton.dataset.ver);
  } else {
    boton.classList.add('visto');
    boton.replaceChildren(texto);
  }
}

function pintar() {
  const c = cancion();
  const activo = estado !== 'parado';
  $('play').textContent = estado === 'cargando' ? 'Cargando…' : activo ? 'Parar' : 'Reproducir';
  $('play').classList.toggle('activo', activo);
  $('disco').classList.toggle('gira', estado === 'sonando');
  $('otro').disabled = estado === 'cargando' || inicioTrozo === null;
  $('seguir').disabled = estado === 'cargando' || posicion === null || (activo && sinCorte);
  $('segundo').textContent = mmss(inicioDe(c));
  const pasado = posicion === null || inicioTrozo === null ? 0 : Math.max(0, posicion - inicioTrozo);
  $('contador').textContent = sinCorte && activo ? mmss(pasado / 1000)
    : Math.ceil(Math.max(0, DURACION_TROZO_MS - pasado) / 1000);
  $('barra').style.transform = `scaleX(${sinCorte ? 1 : Math.min(1, pasado / DURACION_TROZO_MS)})`;
}

function sonarDesde(ms, sinLimite = false) {
  $('fallo').hidden = true;
  sinCorte = sinLimite;
  if (!sinLimite || inicioTrozo === null) inicioTrozo = ms;
  posicion = ms;
  rep.sonar(cancion().id, ms, { sinLimite });
}

function otroTrozo() {
  // Al azar, evitando el arranque, el final y lo que se acaba de oír.
  const total = duracion ?? 200000;
  const min = Math.min(10000, total * 0.1);
  const max = Math.max(min, total - DURACION_TROZO_MS - 10000);
  let ms = min;
  for (let i = 0; i < 30; i++) {
    ms = min + Math.random() * (max - min);
    if (Math.abs(ms - inicioTrozo) >= DURACION_TROZO_MS) break;
  }
  sonarDesde(Math.round(ms));
}

function moverInicio(segundos) {
  const c = cancion();
  const maximo = duracion ? Math.max(0, Math.floor(duracion / 1000) - 5) : 1200;
  const s = Math.min(maximo, Math.max(0, inicioDe(c) + segundos));
  guardar('inicios', { ...leer('inicios', {}), [c.id]: s });
  pintar();
}

async function pantallaEncendida(si) {
  try {
    if (si && !bloqueoPantalla && !document.hidden) {
      bloqueoPantalla = await navigator.wakeLock?.request('screen') ?? null;
      bloqueoPantalla?.addEventListener('release', () => { bloqueoPantalla = null; });
    } else if (!si) await bloqueoPantalla?.release();
  } catch { /* no es imprescindible */ }
}

rep.alCambiar(e => {
  if (e.estado === 'error') {
    estado = 'parado';
    $('fallo-texto').textContent = e.mensaje;
    $('fallo').hidden = false;
    if (e.sinSesion) pintarSesion();
  } else {
    estado = e.estado;
    if (e.posicion !== undefined) posicion = e.posicion;
    if (e.duracion) duracion = e.duracion;
  }
  pantallaEncendida(estado === 'sonando');
  pintar();
});

$('play').onclick = () => estado === 'parado' ? sonarDesde(inicioDe(cancion()) * 1000) : rep.parar();
$('otro').onclick = otroTrozo;
$('seguir').onclick = () => {
  if (estado === 'sonando') { sinCorte = true; rep.quitarLimite(); pintar(); }
  else sonarDesde(posicion, true);
};
$('ver-artista').onclick = e => revelar(e.currentTarget, cancion().artista);
$('ver-anio').onclick = e => revelar(e.currentTarget, String(cancion().anio));
$('ver-respuesta').onclick = e => {
  const c = cancion();
  revelar(e.currentTarget, `${c.artista} · ${c.titulo} · ${c.anio}`);
};
for (const b of document.querySelectorAll('[data-mover]')) b.onclick = () => moverInicio(Number(b.dataset.mover));
$('conectar').onclick = () => sesion.iniciarSesion();
$('desconectar').onclick = () => { rep.parar(); sesion.cerrarSesion(); location.reload(); };
$('volver').onclick = () => { if (estado !== 'parado') rep.parar(); mostrar('inicio'); };
$('ir-prueba').onclick = () => {
  if (!sesion.haySesion()) { aviso(sesion.hayClave() ? 'Primero conecta Spotify.' : 'Falta la clave de Spotify.'); return; }
  aviso('');
  elegir(0);
  mostrar('prueba');
  rep.preparar().catch(e => rep.anotar('preparar: ' + e.message)); // si falla, se reintenta al pulsar
};
$('detalles').ontoggle = () => { $('registro').textContent = rep.verRegistro() || 'Todavía no hay nada.'; };

async function arrancar() {
  $('version').textContent = 'v' + self.APP_VERSION;
  vigilarActualizaciones($('actualizar'));
  try { await sesion.completarLogin(); } catch (e) { aviso(e.message); }
  pintarSesion();
  canciones = await (await fetch('datos/prueba.json')).json();
  $('selector').replaceChildren(...canciones.map((_, i) => {
    const b = document.createElement('button');
    b.textContent = i + 1;
    b.setAttribute('aria-label', 'Canción ' + (i + 1));
    b.onclick = () => elegir(i);
    return b;
  }));
}
arrancar().catch(e => aviso('No se ha podido arrancar: ' + e.message));
