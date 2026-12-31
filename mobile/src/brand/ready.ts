// When the loading screen may go: the city has been drawn, or it never will be and the game has something to say about it.
/** The first frames build shaders and textures while they draw; the picture is whole after a few. */
export const FRAMES = 3;
/** Never keep a player waiting behind the picture for longer than this. */
export const GIVE_UP_MS = 15000;

let frames = 0, done = false, tip = '';
const subs = new Set<() => void>();
const tell = () => { for (const f of [...subs]) f(); };
export const isReady = () => done;
export const loadingTip = () => tip;
/** Something can be seen now: the loading screen fades. */
export function setReady() { if (done) return; done = true; tell(); }
/** The hosts call this after each picture of the city. */
export function worldDrawn() { if (!done && ++frames >= FRAMES) setReady(); }
/** One line to read while the city is built, once the game knows the player's language. */
export function setLoadingTip(s: string) { tip = s; tell(); }
export function onLoading(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
/** For tests. */
export function resetReady() { frames = 0; done = false; tip = ''; }
