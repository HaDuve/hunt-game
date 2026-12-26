// Browser: the Back button and the back swipe close what lies on top, like Ⓑ and Esc, and only leave the page from the title
// (menu audit, 1). Back can't be refused, so a few entries of the same page lie on top of the real one, and each Back uses one up.
// Browsers skip entries a page made without being touched, so they are laid at a press, several at once: two Backs in a row
// (pause, then "Leave this run?") have no press between them.
const SPARE = 5;
const depth = () => (history.state as { stc?: number } | null)?.stc ?? 0;

/** `back` closes one layer and says whether there was one. */
export function onBrowserBack(back: () => boolean) {
  let leaving = false;
  const lay = () => { for (let n = depth() + 1; n <= SPARE; n++) history.pushState({ stc: n }, ''); };
  window.addEventListener('pointerdown', lay, true);
  window.addEventListener('keydown', lay, true);
  window.addEventListener('popstate', () => {
    if (leaving) return;
    if (back()) return;
    leaving = true;
    history.go(-(depth() + 1));
    // The game was the first page of this tab: there is nowhere to go, so it stays.
    setTimeout(() => { leaving = false; }, 500);
  });
}
