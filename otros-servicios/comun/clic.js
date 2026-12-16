// Un solo sonido por activación, incluso si se pulsa una imagen dentro de un enlace.
(() => {
  'use strict';
  const sample = new Audio(new URL('../../click.mp3', document.currentScript.src).href);
  sample.preload = 'auto';
  const active = new Set();

  function playClick() {
    // Los clics seguidos no deben reiniciar el audio que aún se está reproduciendo.
    const audio = active.size ? sample.cloneNode() : sample;
    const done = new Promise(resolve => {
      function finish() {
        clearTimeout(timeout);
        audio.removeEventListener('ended', finish);
        audio.removeEventListener('error', finish);
        resolve();
      }
      // Si la red o el reproductor se traban, no impedir el acceso al enlace.
      const timeout = setTimeout(finish, 1600);
      audio.addEventListener('ended', finish);
      audio.addEventListener('error', finish);
      try { audio.play()?.catch(finish); } catch { finish(); }
    });
    active.add(done);
    done.then(() => active.delete(done));
  }

  let navigation = 0;
  async function navigate(url) {
    const current = ++navigation;
    while (active.size) await Promise.all(active);
    if (current === navigation) location.assign(url);
  }
  window.DattaClick = {navigate};
  window.addEventListener('pagehide', () => { navigation++; });

  document.addEventListener('click', event => {
    const control = event.target.closest?.('a[href],button,input[type=submit],input[type=button],input[type=image]');
    if (!control || control.matches(':disabled,[aria-disabled=true]')) return;
    playClick();
  }, true);

  window.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target.toLowerCase() !== '_self')) return;
    const url = new URL(link.href, document.baseURI);
    if (!['http:', 'https:'].includes(url.protocol)) return;
    // Conservar el desplazamiento nativo y los controles de la propia página.
    if (url.href.includes('#') && url.href.split('#')[0] === location.href.split('#')[0]) return;
    event.preventDefault();
    navigate(url.href);
  });
})();
