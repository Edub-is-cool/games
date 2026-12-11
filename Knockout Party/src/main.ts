import './style.css';
import { initPhysics } from './physics';
import { Renderer, Quality } from './render';
import { pollInput } from './input';
import { UI } from './ui';

// Installable app (PWA): the service worker lets the game open offline and be added to the Home Screen / installed.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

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
