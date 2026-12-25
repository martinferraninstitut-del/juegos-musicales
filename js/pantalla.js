export const $ = id => document.getElementById(id);

const alSalir = [];
/** Lo que haya que apagar al cambiar de pantalla (música, cámara). */
export const registrarSalida = fn => alSalir.push(fn);

const ANTERIOR = { remember: 'inicio', hitster: 'inicio', pistas: 'hitster', escaner: 'remember', ronda: 'inicio' };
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
