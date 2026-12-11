import './style.css';
import { initPhysics } from './physics';
import { Renderer, Quality } from './render';
import { pollInput } from './input';
import { UI } from './ui';

// Installable app (PWA): the service worker lets the game open offline and be added to the Home Screen / installed.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// Title screen: how to add the game as an app (hidden when it's already running as one).
function installTip() {
  const el = document.getElementById('install-tip');
  if (!el) return;
  const asApp = matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (asApp) return;
  const show = (html: string) => { el.innerHTML = html; el.classList.remove('hidden'); };
  const apple = /Apple/.test(navigator.vendor);
  const touch = navigator.maxTouchPoints > 1;
  if (apple && touch) show('📲 <b>Play it like an app:</b> tap Share <span aria-hidden="true">⬆️</span> then <b>Add to Home Screen</b>');
  else if (apple) show('📲 <b>Play it like an app:</b> in Safari choose File → <b>Add to Dock</b>');
  // Chrome and Edge: their own install button.
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    show('📲 <b>Play it like an app</b> (full screen, works offline) <button class="tiny" id="install-btn">Install</button>');
    document.getElementById('install-btn')?.addEventListener('click', async () => { e.prompt(); const r = await e.userChoice; if (r?.outcome === 'accepted') el.classList.add('hidden'); });
  });
  window.addEventListener('appinstalled', () => el.classList.add('hidden'));
}
installTip();

async function boot() {
  const loading = document.getElementById('loading')!;
  await initPhysics();
  const quality = (localStorage.getItem('kp-quality') as Quality) || 'high';
  const renderer = new Renderer(document.getElementById('app')!, quality);
  const ui = new UI(renderer);
  (window as any).kp = ui; // handy for debugging from the console
  loading.remove();

  // If the frame rate stays low on "high", drop to "medium" once.
  let slow = 0, checked = false;
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    pollInput();
    ui.update(dt);
    if (!checked && renderer.quality === 'high' && !localStorage.getItem('kp-quality')) {
      slow = dt > 1 / 40 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 90) { renderer.applyQuality('medium'); checked = true; }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('loading')!.textContent = 'Could not start: ' + (e?.message ?? e);
});
