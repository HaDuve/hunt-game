// The cast (owner moodboards, Dec 2026): nine hackers to pick from and eight corp hunter kits. Pure data shared by the street
// sprite (figure.ts), the 3D heads, the 3D portrait models (castGL.ts) and the pick screen, so every view shows the same person.
import type { Appearance } from './meta';
import { localize } from './i18n';

/** One of the nine hackers. `c` is their signature colour: name plates, map pings, the pick screen. Never the danger red. */
export type Hacker = {
  key: 'cipher' | 'tinker' | 'oracle' | 'riot' | 'relic' | 'glitch' | 'static' | 'moth' | 'relay'; name: string; c: string;
  skin: string; hair: string; top: string; trim: string; legs: string; boots: string; glow: string; glow2: string;
};
/** Saves keep the index, so the order only grows at the end (Cipher took over slot 0 from Prism, Dec 2026). */
export const HACKERS: readonly Hacker[] = localize([
  // Swept brown hair, a wide visor, a purple tech jacket with cyan circuits, a glowing holo-cube spinning over one hand.
  { key: 'cipher', name: 'Cipher', c: '#b77bff', skin: '#e8b894', hair: '#3a2a22', top: '#4a2c7e', trim: '#2ee6ff', legs: '#1b1c26', boots: '#1b1c26', glow: '#4dffc8', glow2: '#ff4fd8' },
  // Yellow jumpsuit with teal panels, orange beanie, goggles, a rig of antennas and a dish on the back, a keyboard on a strap.
  { key: 'tinker', name: 'Tinker', c: '#f2b632', skin: '#f0c49e', hair: '#e0682a', top: '#e6b422', trim: '#2f8f8a', legs: '#e0a91f', boots: '#7a4a2e', glow: '#8dffb0', glow2: '#ffcf5a' },
  // Dreadlocks with cyan beads, a cyber eyepiece, a long dark coat with cyan seams, a chrome arm and an open laptop.
  { key: 'oracle', name: 'Oracle', c: '#2ee6ff', skin: '#6e4630', hair: '#17110d', top: '#1c2b3d', trim: '#2ee6ff', legs: '#141c27', boots: '#232a33', glow: '#2ee6ff', glow2: '#9ff6ff' },
  // Red jacket with acid chevrons, a gas mask over the face and headphones, cargo pants with knee armour, a handheld rig and a spider drone.
  { key: 'riot', name: 'Riot', c: '#8dff3a', skin: '#d9a07a', hair: '#1d1a18', top: '#b8282e', trim: '#b6ff3a', legs: '#4a4436', boots: '#3a2e24', glow: '#8dff3a', glow2: '#d4ff9a' },
  // Grey hair and stubble, green code goggles, cables in the hair, a worn black coat with magenta trim, a chunky old keyboard.
  { key: 'relic', name: 'Relic', c: '#5a8cff', skin: '#d6a486', hair: '#c4c2bc', top: '#2c2a26', trim: '#ff3fb4', legs: '#3c3c2c', boots: '#2a2a2e', glow: '#3dff8a', glow2: '#2ee6ff' },
  // Purple side-cut mohawk, a cyan visor, a cropped yellow jacket over a black top, cyber arm, a tablet throwing a screen.
  { key: 'glitch', name: 'Glitch', c: '#ff4fd8', skin: '#e9b08e', hair: '#b03cff', top: '#f5c21b', trim: '#ff4fd8', legs: '#1e1d2a', boots: '#1e1d2a', glow: '#2ee6ff', glow2: '#ff4fd8' },
  // A helmet with a screen for a face, antennas, a lime jacket with pink glyphs, a dish and a scanner on the hip, a radio in hand.
  { key: 'static', name: 'Static', c: '#e8eef8', skin: '#c89a78', hair: '#1a1b20', top: '#c2e02a', trim: '#ff3fa0', legs: '#1e2024', boots: '#2a2a2e', glow: '#3dff7a', glow2: '#ff3fa0' },
  // Teal bob, steel jaw and one lit eye, a plum bomber lined in teal over ribbed knit, orange toe caps, a moth drone.
  { key: 'moth', name: 'Moth', c: '#ff8a4a', skin: '#c98f6e', hair: '#1f7f88', top: '#54336e', trim: '#1f8f94', legs: '#5a5648', boots: '#4a3024', glow: '#2ee6ff', glow2: '#ffae3a' },
  // Locs tied high under brass goggles, a petrol coat lined in orange, a field radio, aerials and a dish on the pack.
  { key: 'relay', name: 'Relay', c: '#4fe3a0', skin: '#7d4e34', hair: '#2e211d', top: '#1c6470', trim: '#d9762c', legs: '#4a2f30', boots: '#54301f', glow: '#4dffc0', glow2: '#ffc847' },
]);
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
/** Whose head is on this body: a hacker in somebody else's clothes keeps their own, so you always know yourself. Null for everybody whose
 *  head comes with their look (`app`: a person of the city; no `hood`: nobody in particular). Pure. */
export function ownHead(look: string, o: { app?: Appearance; hood?: string }): Hacker | null {
  return look !== 'hacker' && look !== 'hunter' && !o.app && o.hood ? hackerFor(o.hood) : null;
}

/** One of the corp hunter kits: eight for the street, and the operator's for the desk (corp.ts). Palette: black, gold, red and amber; eyes and visors glow red or amber. */
export type HunterKit = {
  key: 'rifle' | 'heavy' | 'runner' | 'trench' | 'handler' | 'flamer' | 'sniper' | 'blade' | 'desk'; role: string;
  armor: string; plate: string; accent: string; legs: string; glow: string; helmet: boolean;
};
export const HUNTER_KITS: readonly HunterKit[] = localize([
  { key: 'rifle', role: 'Rifleman', armor: '#2b2e35', plate: '#c49a3c', accent: '#c8203a', legs: '#2c2f36', glow: '#ff2d3d', helmet: true },
  { key: 'heavy', role: 'Heavy', armor: '#2a2c31', plate: '#3a3c42', accent: '#ffa526', legs: '#25272c', glow: '#ffa526', helmet: true },
  { key: 'runner', role: 'Runner', armor: '#e4e6ea', plate: '#1a1b20', accent: '#e0263a', legs: '#1a1b20', glow: '#ff2d3d', helmet: true },
  { key: 'trench', role: 'Cyborg', armor: '#16171b', plate: '#9a1f2c', accent: '#b9c0c8', legs: '#141518', glow: '#ff2d3d', helmet: false },
  { key: 'handler', role: 'Handler', armor: '#262a35', plate: '#8a1f2a', accent: '#c79a3a', legs: '#262a35', glow: '#ff2d3d', helmet: false },
  { key: 'flamer', role: 'Flamer', armor: '#24252a', plate: '#7a1d26', accent: '#e0a028', legs: '#2a2226', glow: '#ffa526', helmet: true },
  { key: 'sniper', role: 'Sniper', armor: '#3a3a2e', plate: '#7e1f28', accent: '#c79a3a', legs: '#3b3a2c', glow: '#ff2d3d', helmet: true },
  { key: 'blade', role: 'Blade', armor: '#17181c', plate: '#c9a03c', accent: '#b01e30', legs: '#17181c', glow: '#ff3b2a', helmet: true },
  { key: 'desk', role: 'Operator', armor: '#23242b', plate: '#34363f', accent: '#ff3b5c', legs: '#1b1c22', glow: '#ff2d3d', helmet: false },
]);
/** A gas mask worn on the face (QA, Dec 2026): Riot's in acid green, every corp hunter's in danger red. One shared piece drawn the
 *  same way by the 3D models (castGL.ts), the street heads and the 2D sprite (figure.ts). `lenses`: a full mask with glowing eye
 *  lenses (else a half mask under the hunter's own visor or eyes); `filters`: twin side canisters, one snout filter, or both;
 *  `trim`: an optional stripe across the faceplate, free for rank marks (boss, elite) to set without touching the models. */
export type GasMask = { shell: string; glow: string; lenses: boolean; filters: 'twin' | 'snout' | 'both'; trim?: string };
/** The red of every hunter's mask lights: the same family as their eyes, never a hacker's colour. */
export const HUNTER_MASK_GLOW = '#ff2d3d';
const HUNTER_MASKS: Record<HunterKit['key'], Omit<GasMask, 'glow'>> = {
  rifle: { shell: '#2e3138', lenses: false, filters: 'twin' },
  heavy: { shell: '#3a3c42', lenses: false, filters: 'both' },
  runner: { shell: '#d4d7dc', lenses: false, filters: 'twin' },
  trench: { shell: '#2a2c31', lenses: false, filters: 'both' },
  handler: { shell: '#2e3138', lenses: false, filters: 'twin' },
  flamer: { shell: '#3a3d44', lenses: false, filters: 'both' },
  sniper: { shell: '#1f2025', lenses: false, filters: 'twin' },
  blade: { shell: '#8a929c', lenses: false, filters: 'both' },
  desk: { shell: '#2e3138', lenses: false, filters: 'twin' },
};
/** A hunter kit's mask: always two or three filters (owner: "2-3 nozzles, never just 1"), never the lone snout. `trim` marks a rank (left to the hunter hierarchy), the rest is the kit's. Pure. */
export function hunterMask(k: HunterKit, trim?: string): GasMask {
  return { ...HUNTER_MASKS[k.key], glow: HUNTER_MASK_GLOW, ...(trim ? { trim } : {}) };
}
/** A hacker's mask, if they wear one: only Riot, a full mask with acid lenses and filters. Pure. */
export function hackerMask(h: Hacker): GasMask | null {
  return h.key === 'riot' ? { shell: '#3a3f44', glow: h.glow, lenses: true, filters: 'twin' } : null;
}
/** A hunter's kit: the one set when the hunter was made, else (older saves) one picked from how they look. Pure. */
export function hunterKitOf(app?: Appearance): number {
  if (!app) return 0;
  if (typeof app.kit === 'number' && app.kit >= 0) return app.kit % HUNTER_KITS.length;
  return (app.skin * 5 + app.hair * 3 + app.len * 7 + (app.beard ? 1 : 0)) % HUNTER_KITS.length;
}

/** The twelve citizens (owner moodboard): three per street role, so a role still reads by its colour family, each with its own
 *  silhouette and props. Skin and hair still come from the person's appearance wherever they show. */
export type CitizenKey = 'office' | 'courier' | 'medic' | 'cook' | 'ripper' | 'welder' | 'press' | 'fixer' | 'noble' | 'busker' | 'monk' | 'brawler';
export type Citizen = { key: CitizenKey; role: string; top: string; trim: string; legs: string; boots: string; glow: string };
export const CITIZENS: Record<'worker' | 'cleaner' | 'visitor' | 'local', readonly Citizen[]> = localize({
  worker: [
    { key: 'office', role: 'Office worker', top: '#2b3550', trim: '#f2efe8', legs: '#262f47', boots: '#4a2e22', glow: '#2ee6ff' },
    { key: 'courier', role: 'Courier', top: '#d8f23a', trim: '#ff3fb4', legs: '#4a5a6e', boots: '#5a4a6a', glow: '#7ff5ff' },
    { key: 'medic', role: 'Medic', top: '#e8ecf0', trim: '#f07a2a', legs: '#2f5fa8', boots: '#25282e', glow: '#4ff0ff' },
  ],
  cleaner: [
    { key: 'cook', role: 'Noodle cook', top: '#e07a3a', trim: '#c9b99a', legs: '#2f4a5a', boots: '#4a5a48', glow: '#2ee6ff' },
    { key: 'ripper', role: 'Ripperdoc', top: '#6a8a8a', trim: '#e8dcb0', legs: '#3a3a32', boots: '#4a3020', glow: '#ff3a4a' },
    { key: 'welder', role: 'Welder', top: '#9a8a5a', trim: '#7a5030', legs: '#3a4a5a', boots: '#6a4a30', glow: '#ff9a2a' },
  ],
  visitor: [
    { key: 'press', role: 'Press', top: '#2a3a5a', trim: '#e8c030', legs: '#2a3448', boots: '#4a3a2a', glow: '#4ff0ff' },
    { key: 'fixer', role: 'Fixer', top: '#1f5a5a', trim: '#7a3aa8', legs: '#16181e', boots: '#121316', glow: '#2ee6ff' },
    { key: 'noble', role: 'Noble', top: '#ece6d6', trim: '#d4a83a', legs: '#1c2440', boots: '#14161c', glow: '#4ff0ff' },
  ],
  local: [
    { key: 'busker', role: 'Busker', top: '#4a6a8a', trim: '#3a3a3a', legs: '#5a5e40', boots: '#6a4030', glow: '#ff5a3a' },
    { key: 'monk', role: 'Cyber monk', top: '#e0a030', trim: '#9a2a2a', legs: '#5a4030', boots: '#a0a6ae', glow: '#4ff0ff' },
    { key: 'brawler', role: 'Brawler', top: '#8acc3a', trim: '#d4a83a', legs: '#3a4030', boots: '#2a2c30', glow: '#4ff0ff' },
  ],
});
/** Which citizen a person is: their role, and one of its three by how they look (stable for a person). Pure. */
export function citizenOf(look: string, app?: Appearance): Citizen | null {
  const set = (CITIZENS as Record<string, readonly Citizen[]>)[look];
  if (!set) return null;
  const n = app ? app.skin * 7 + app.hair * 5 + app.len * 2 + (app.beard ? 1 : 0) : 0;
  return set[n % set.length];
}
