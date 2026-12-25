// Aviso de versión nueva. Solo cambia los archivos de la app: nunca toca localStorage.
export async function vigilarActualizaciones(boton) {
  if (!('serviceWorker' in navigator)) return;
  let pedido = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pedido) location.reload(); });
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });

  const ofrecer = () => { if (reg.waiting && navigator.serviceWorker.controller) boton.hidden = false; };
  ofrecer();
  reg.addEventListener('updatefound', () => {
    reg.installing?.addEventListener('statechange', ofrecer);
  });
  boton.onclick = () => {
    pedido = true;
    boton.disabled = true;
    if (reg.waiting) reg.waiting.postMessage('activar');
    else location.reload();
  };
  const mirar = () => { if (!document.hidden) reg.update().catch(() => {}); };
  document.addEventListener('visibilitychange', mirar);
  setInterval(mirar, 30 * 60 * 1000);
}
