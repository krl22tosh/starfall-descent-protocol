/* STARFALL 12.7.3 — document fullscreen for browser-based TV theatre. */
(() => {
  const button = document.getElementById('browserTvFullscreen');
  if (!button) return;
  const root = document.documentElement;
  const active = () => !!(document.fullscreenElement || document.webkitFullscreenElement || root.classList.contains('sf-tv-fullscreen-fallback'));
  const paint = () => {
    const on = active();
    button.innerHTML = on ? '⛶ <span>EXIT FULL SCREEN</span>' : '⛶ <span>FULL SCREEN</span>';
    button.setAttribute('aria-label', on ? 'Exit full screen' : 'Enter full screen');
    button.title = on ? 'Exit full screen' : 'Enter full screen';
    button.setAttribute('aria-pressed', String(on));
  };
  async function enter() {
    try {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
      else root.classList.add('sf-tv-fullscreen-fallback');
    } catch (_) { root.classList.add('sf-tv-fullscreen-fallback'); }
    paint();
  }
  async function exit() {
    try {
      if (document.exitFullscreen && document.fullscreenElement) await document.exitFullscreen();
      else if (document.webkitExitFullscreen && document.webkitFullscreenElement) document.webkitExitFullscreen();
    } catch (_) {}
    root.classList.remove('sf-tv-fullscreen-fallback');
    paint();
  }
  button.addEventListener('click', () => active() ? exit() : enter());
  document.addEventListener('fullscreenchange', paint);
  document.addEventListener('webkitfullscreenchange', paint);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.classList.contains('sf-tv-fullscreen-fallback')) {
      root.classList.remove('sf-tv-fullscreen-fallback'); paint();
    }
  });
  paint();
})();
