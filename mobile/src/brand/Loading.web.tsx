// The browser's loading screen is the page itself (public/index.html, #boot): it is there before the game's script is. This puts the
// tip on it and takes it away once the city is drawn.
import { useEffect } from 'react';
import { GIVE_UP_MS, isReady, loadingTip, onLoading, setReady } from './ready';

const FADE_MS = 500;
export function Loading() {
  useEffect(() => {
    const el = document.getElementById('boot');
    if (!el) return;
    let gone: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const p = document.getElementById('boot-tip');
      if (p && loadingTip()) p.textContent = loadingTip();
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
