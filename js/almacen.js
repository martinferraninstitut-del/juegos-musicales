import { PREFIJO } from './config.js';

export function leer(clave, porDefecto = null) {
  try {
    const v = localStorage.getItem(PREFIJO + clave);
    return v === null ? porDefecto : JSON.parse(v);
  } catch { return porDefecto; }
}
export function guardar(clave, valor) {
  localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
}
export function borrar(clave) {
  localStorage.removeItem(PREFIJO + clave);
}
