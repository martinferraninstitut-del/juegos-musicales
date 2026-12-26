export const $ = id => document.getElementById(id);

const alSalir = [];
/** Lo que haya que apagar al cambiar de pantalla (música, cámara). */
export const registrarSalida = fn => alSalir.push(fn);

const ANTERIOR = { remember: 'inicio', hitster: 'inicio', pistas: 'hitster', ocultas: 'hitster', escaner: 'remember', ronda: 'inicio' };
let anterior = 'inicio';

export function mostrar(pantalla, volverA = ANTERIOR[pantalla]) {
  alSalir.forEach(fn => fn());
  anterior = volverA;
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== pantalla;
  $('volver').hidden = pantalla === 'inicio';
  aviso('');
  scrollTo(0, 0);
}
export const volver = () => { const a = anterior; mostrar(a); document.dispatchEvent(new CustomEvent('volver', { detail: a })); };

export function aviso(texto) {
  $('aviso').textContent = texto || '';
  $('aviso').hidden = !texto;
}

/** Escribe un texto y encoge la letra hasta que quepan las palabras enteras, sin partirlas. */
export function escribir(caja, texto) {
  caja.style.fontSize = '';
  caja.textContent = texto;
  if (!texto) return;
  const e = getComputedStyle(caja);
  const ancho = caja.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight);
  caja.style.overflowWrap = 'normal'; // después de medir: sin partir palabras, el botón se ensancha
  const r = document.createRange();
  r.selectNodeContents(caja);
  for (let t = parseFloat(e.fontSize); t > 14 && r.getBoundingClientRect().width > ancho - 1;) caja.style.fontSize = `${--t}px`;
  caja.style.overflowWrap = '';
}

let bloqueo = null;
let quiere = false;
export async function pantallaEncendida(si) {
  quiere = si;
  try {
    if (si && !bloqueo && !document.hidden) {
      const b = bloqueo = await navigator.wakeLock?.request('screen') ?? null;
      b?.addEventListener('release', () => { if (bloqueo === b) bloqueo = null; });
      if (!quiere) await b?.release();
    } else if (!si) await bloqueo?.release();
  } catch { /* no es imprescindible */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && quiere) pantallaEncendida(true); });
