// The cast (owner moodboards, Dec 2026): four hackers to pick from and eight corp hunter kits. Pure data shared by the street
// sprite (figure.ts), the 3D heads, the 3D portrait models (castGL.ts) and the pick screen, so every view shows the same person.
import type { Appearance } from './meta';

/** One of the four hackers. `c` is their signature colour: name plates, map pings, the pick screen. Never the danger red. */
export type Hacker = {
  key: 'prism' | 'tinker' | 'oracle' | 'riot'; name: string; role: string; c: string;
  skin: string; hair: string; top: string; trim: string; legs: string; boots: string; glow: string; glow2: string;
};
export const HACKERS: readonly Hacker[] = [
  // Purple spikes, a holo poncho in shifting polygons, a visor and a tablet throwing a hologram.
  { key: 'prism', name: 'Prism', role: 'Holo-weaver', c: '#b77bff', skin: '#efc3a0', hair: '#9b5cff', top: '#c9c4f2', trim: '#5ef2ff', legs: '#2a2c38', boots: '#b9a8ff', glow: '#5ef2ff', glow2: '#ff5cf0' },
  // Yellow jumpsuit with teal panels, orange beanie, goggles, a rig of antennas and a dish on the back, a keyboard on a strap.
  { key: 'tinker', name: 'Tinker', role: 'Rig tinkerer', c: '#f2b632', skin: '#f0c49e', hair: '#e0682a', top: '#e6b422', trim: '#2f8f8a', legs: '#e0a91f', boots: '#7a4a2e', glow: '#8dffb0', glow2: '#ffcf5a' },
  // Dreadlocks with cyan beads, a cyber eyepiece, a long dark coat with cyan seams, a chrome arm and an open laptop.
  { key: 'oracle', name: 'Oracle', role: 'Netrunner', c: '#2ee6ff', skin: '#6e4630', hair: '#17110d', top: '#1c2b3d', trim: '#2ee6ff', legs: '#141c27', boots: '#232a33', glow: '#2ee6ff', glow2: '#9ff6ff' },
  // Red jacket with acid chevrons, gas mask and headphones, cargo pants with knee armour, a handheld rig and a spider drone.
  { key: 'riot', name: 'Riot', role: 'Drone runner', c: '#8dff3a', skin: '#d9a07a', hair: '#1d1a18', top: '#b8282e', trim: '#b6ff3a', legs: '#4a4436', boots: '#3a2e24', glow: '#8dff3a', glow2: '#d4ff9a' },
];
/** The hoodie colours the six-colour picker used before (saves and old crews still carry them): each maps to the nearest hacker. */
const LEGACY: Record<string, number> = { '#d42bb8': 0, '#7a4be0': 0, '#d4a12b': 1, '#2bb3d4': 2, '#7fcf2b': 3, '#8a93a6': 3 };
/** Which hacker a colour stands for (the game passes hackers around by their signature colour). Unknown colours still land on one. Pure. */
export function hackerOf(c?: string): number {
  if (!c) return 0;
  const lc = c.toLowerCase();
  const i = HACKERS.findIndex((h) => h.c === lc);
  if (i >= 0) return i;
  if (lc in LEGACY) return LEGACY[lc];
  let h = 0;
  for (let k = 0; k < lc.length; k++) h = (h * 31 + lc.charCodeAt(k)) >>> 0;
  return h % HACKERS.length;
}
export const hackerFor = (c?: string): Hacker => HACKERS[hackerOf(c)];

/** One of the eight corp hunter kits. Palette: black, gold, red and amber; eyes and visors glow red or amber. */
export type HunterKit = {
  key: 'rifle' | 'heavy' | 'runner' | 'trench' | 'handler' | 'flamer' | 'sniper' | 'blade'; role: string;
  armor: string; plate: string; accent: string; legs: string; glow: string; helmet: boolean;
};
export const HUNTER_KITS: readonly HunterKit[] = [
  { key: 'rifle', role: 'Rifleman', armor: '#1d1f24', plate: '#b8933a', accent: '#c8203a', legs: '#202227', glow: '#ff2d3d', helmet: true },
  { key: 'heavy', role: 'Heavy', armor: '#2a2c31', plate: '#3a3c42', accent: '#ffa526', legs: '#25272c', glow: '#ffa526', helmet: true },
  { key: 'runner', role: 'Runner', armor: '#e4e6ea', plate: '#1a1b20', accent: '#e0263a', legs: '#1a1b20', glow: '#ff2d3d', helmet: true },
  { key: 'trench', role: 'Cyborg', armor: '#16171b', plate: '#9a1f2c', accent: '#b9c0c8', legs: '#141518', glow: '#ff2d3d', helmet: false },
  { key: 'handler', role: 'Handler', armor: '#262a35', plate: '#8a1f2a', accent: '#c79a3a', legs: '#262a35', glow: '#ff2d3d', helmet: false },
  { key: 'flamer', role: 'Flamer', armor: '#24252a', plate: '#7a1d26', accent: '#e0a028', legs: '#2a2226', glow: '#ffa526', helmet: true },
  { key: 'sniper', role: 'Sniper', armor: '#3a3a2e', plate: '#7e1f28', accent: '#c79a3a', legs: '#3b3a2c', glow: '#ff2d3d', helmet: true },
  { key: 'blade', role: 'Blade', armor: '#17181c', plate: '#c9a03c', accent: '#b01e30', legs: '#17181c', glow: '#ff3b2a', helmet: true },
];
/** A hunter's kit: the one set when the hunter was made, else (older saves) one picked from how they look. Pure. */
export function hunterKitOf(app?: Appearance): number {
  if (!app) return 0;
  if (typeof app.kit === 'number' && app.kit >= 0) return app.kit % HUNTER_KITS.length;
  return (app.skin * 5 + app.hair * 3 + app.len * 7 + (app.beard ? 1 : 0)) % HUNTER_KITS.length;
}
