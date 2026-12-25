// Lee códigos QR con la cámara usando el detector que trae Chrome en Android.
const espera = ms => new Promise(r => setTimeout(r, ms));
let sesion = 0;
let flujo = null;

/** Clave estable de un enlace: sin protocolo, parámetros ni barra final. Null si no es un enlace web. */
export function claveDe(texto) {
  let u;
  try { u = new URL(texto.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  return u.host.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '');
}

export function apagar() {
  sesion++;
  flujo?.getTracks().forEach(t => t.stop());
  flujo = null;
}

/** Enciende la cámara y llama a `alLeer(texto)` con cada QR visible, varias veces por segundo. */
export async function encender(video, alLeer) {
  apagar();
  const mia = sesion;
  if (!('BarcodeDetector' in window) || !(await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
    throw new Error('Este navegador no puede leer códigos QR. Usa Chrome en Android.');
  }
  const detector = new BarcodeDetector({ formats: ['qr_code'] });
  let nuevo;
  try {
    nuevo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch (e) {
    throw new Error(e.name === 'NotAllowedError'
      ? 'La cámara no tiene permiso. Actívalo en los ajustes de la app en Android.'
      : 'No se ha podido abrir la cámara.');
  }
  if (mia !== sesion) { nuevo.getTracks().forEach(t => t.stop()); return; }
  flujo = nuevo;
  video.srcObject = nuevo;
  video.play().catch(() => {}); // sin esperar: si tarda, detect() simplemente falla hasta que haya imagen
  (async () => {
    while (mia === sesion) {
      const codigos = await detector.detect(video).catch(() => []); // falla mientras no hay imagen
      if (mia !== sesion) return;
      for (const c of codigos) { alLeer(c.rawValue); if (mia !== sesion) return; }
      await espera(100);
    }
  })();
}

let audio = null;
/** Hay que llamarla desde un toque para que luego los pitidos suenen solos. */
export function activarPitidos() {
  audio ??= new AudioContext();
  audio.resume();
}
export function pitar(tipo) {
  navigator.vibrate?.(tipo === 'bien' ? 80 : [80, 60, 80]);
  if (!audio) return;
  const notas = { bien: [[1320, 0, .12]], repetida: [[330, 0, .15], [330, .22, .15]], mal: [[180, 0, .4]] }[tipo];
  for (const [hz, cuando, dura] of notas) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + cuando;
    o.type = 'square'; o.frequency.value = hz;
    g.gain.setValueAtTime(.25, t); g.gain.setTargetAtTime(0, t + dura * .7, .02);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dura + .1);
  }
}
