// When the loading screen may go: the city has been drawn, or it never will be and the game has something to say about it.
/** The first frames build shaders and textures while they draw; the picture is whole after a few. */
export const FRAMES = 3;
/** Never keep a player waiting behind the picture for longer than this. */
export const GIVE_UP_MS = 15000;

/** How long the finished city waits behind the picture for the people on its street. */
export const PEOPLE_MS = 2500;

let firstAt = 0, frames = 0, done = false, tip = '', far = 0;
const subs = new Set<() => void>();
const tell = () => { for (const f of [...subs]) f(); };
export const isReady = () => done;
export const loadingTip = () => tip;
/** Something can be seen now: the loading screen fades. */
export function setReady() { if (done) return; done = true; tell(); }
/** The hosts call this after each picture of the city. `late`: people in it who are still on their way; they are waited for, but not for long. */
export function worldDrawn(late = 0, now = Date.now()) { if (done) return; if (++frames === 1) { firstAt = now; setProgress(0.96); } if (frames >= FRAMES && (!late || now - firstAt > PEOPLE_MS)) setReady(); }
/** How far the loading is, 0 to 1. It never goes back. */
export const progress = () => (done ? 1 : far);
export function setProgress(k: number) { if (done || k < far + 0.004) return; far = Math.min(1, k); tell(); }
/** One line to read while the city is built, once the game knows the player's language. */
export function setLoadingTip(s: string) { tip = s; tell(); }
export function onLoading(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
/** For tests. */
export function resetReady() { frames = 0; done = false; tip = ''; far = 0; }
