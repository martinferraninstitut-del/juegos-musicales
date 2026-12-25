// Pantalla común a los juegos: sonar, parar y destapar respuestas.
import { leer, guardar } from './almacen.js';
import * as rep from './reproductor.js';
import { DURACION_TROZO_MS } from './config.js';
import { $, escribir, pantallaEncendida, registrarSalida } from './pantalla.js';

let cancion = null;
let inicioTrozo = null;   // ms del trozo que ha sonado por última vez
let posicion = null;      // ms por donde iba
let duracion = null;
let estado = 'parado';
let sinCorte = false;
let sinSesion = () => {};
export const alPerderSesion = fn => { sinSesion = fn; };

const inicioDe = c => leer('inicios', {})[c.id] ?? c.inicio;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function ponerCancion(c) {
  if (estado !== 'parado') rep.parar();
  cancion = c;
  inicioTrozo = posicion = duracion = null;
  sinCorte = false;
  for (const b of document.querySelectorAll('[data-ver]')) {
    b.classList.remove('visto');
    escribir(b, b.dataset.ver);
  }
  $('fallo').hidden = true;
  $('abrir').href = 'https://open.spotify.com/track/' + c.id;
  pintar();
}

export const reproducir = () => sonarDesde(inicioDe(cancion) * 1000);

function revelar(boton, texto) {
  const visto = boton.classList.toggle('visto');
  escribir(boton, visto ? texto : boton.dataset.ver);
}

function pintar() {
  if (!cancion) return;
  const activo = estado !== 'parado';
  $('play').textContent = estado === 'cargando' ? 'Cargando…' : activo ? 'Parar' : 'Reproducir';
  $('play').classList.toggle('activo', activo);
  $('disco').classList.toggle('gira', estado === 'sonando');
  $('otro').disabled = estado === 'cargando' || inicioTrozo === null;
  $('seguir').disabled = estado === 'cargando' || posicion === null || (activo && sinCorte);
  $('segundo').textContent = mmss(inicioDe(cancion));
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
  rep.sonar(cancion.id, ms, { sinLimite });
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
  const maximo = duracion ? Math.max(0, Math.floor(duracion / 1000) - 5) : 1200;
  const s = Math.min(maximo, Math.max(0, inicioDe(cancion) + segundos));
  guardar('inicios', { ...leer('inicios', {}), [cancion.id]: s });
  pintar();
}

rep.alCambiar(e => {
  if (e.estado === 'error') {
    estado = 'parado';
    $('fallo-texto').textContent = e.mensaje;
    $('fallo').hidden = false;
    if (e.sinSesion) sinSesion();
  } else {
    estado = e.estado;
    if (e.posicion !== undefined) posicion = e.posicion;
    if (e.duracion) duracion = e.duracion;
  }
  pantallaEncendida(estado === 'sonando');
  pintar();
});
registrarSalida(() => { if (estado !== 'parado') rep.parar(); });

$('play').onclick = () => estado === 'parado' ? reproducir() : rep.parar();
$('otro').onclick = otroTrozo;
$('seguir').onclick = () => {
  if (estado === 'sonando') { sinCorte = true; rep.quitarLimite(); pintar(); }
  else sonarDesde(posicion, true);
};
$('ver-artista').onclick = e => revelar(e.currentTarget, cancion.artista);
$('ver-anio').onclick = e => revelar(e.currentTarget, String(cancion.anio));
$('ver-respuesta').onclick = e => revelar(e.currentTarget, `${cancion.artista} · ${cancion.titulo} · ${cancion.anio}`);
for (const b of document.querySelectorAll('[data-mover]')) b.onclick = () => moverInicio(Number(b.dataset.mover));
$('detalles').ontoggle = () => { $('registro').textContent = rep.verRegistro() || 'Todavía no hay nada.'; };
