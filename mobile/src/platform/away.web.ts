// Browser: away whenever the tab is hidden or the window lost focus (another window or app in front, devtools,
// the address bar). The game pauses and its sound stops while away (QA round 7).

/** Calls back with true when the page leaves the player's focus, false when it comes back (only on a change). */
export function onAway(cb: (away: boolean) => void) {
  const isAway = () => document.hidden || !document.hasFocus();
  let away = isAway();
  const check = () => { const now = isAway(); if (now !== away) { away = now; cb(now); } };
  window.addEventListener('blur', check);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
  // A reload or a closed tab: the last moment to save the run, whatever the focus was.
  window.addEventListener('pagehide', () => { away = true; cb(true); });
  window.addEventListener('pageshow', check);
}
