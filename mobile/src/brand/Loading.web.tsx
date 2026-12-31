// The browser's loading screen is the page itself (public/index.html, #boot): it is there before the game's script is. This puts the
// tip on it, moves its bar, and takes it away once the city is drawn.
import { useEffect } from 'react';
import { GIVE_UP_MS, isReady, loadingTip, onLoading, progress, setReady } from './ready';

const FADE_MS = 500;
export function Loading() {
  useEffect(() => {
    const el = document.getElementById('boot');
    if (!el) return;
    let gone: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const p = document.getElementById('boot-tip');
      if (p && loadingTip()) p.textContent = loadingTip();
      const bar = document.getElementById('boot-bar')?.firstElementChild as HTMLElement | null | undefined, k = progress();
      if (bar && k > 0) {
        // It crept along by itself so far (index.html): go on from there, never back.
        if (!bar.classList.contains('real')) { const at = getComputedStyle(bar).transform; bar.classList.add('real'); bar.style.transform = at === 'none' ? 'translateX(-100%)' : at; void bar.offsetWidth; }
        bar.style.transform = `translateX(${(k - 1) * 100}%)`;
        el.setAttribute('aria-valuenow', String(Math.round(k * 100)));
      }
      if (!isReady() || gone) return;
      el.classList.add('done'); // stops taking clicks at once, then fades
      gone = setTimeout(() => el.remove(), FADE_MS);
    };
    update();
    const off = onLoading(update), late = setTimeout(setReady, GIVE_UP_MS);
    return () => { off(); clearTimeout(late); };
  }, []);
  return null;
}
