// What the player reads for the three item systems (decision 178, the cyberpunk rebrand). The one strings table:
// every screen, toast, tip and card takes its category words and item names from here. Ids never change (save keys,
// code names `joker`, `perk`, `skill`, `jokers`, `perks`, `skills`), so saves from before the rebrand load as they were.
//
//   Hacks     (code: jokers)  one-shot programs on your deck, burned when you run them. Named like programs: `radar.exe`.
//   Mods      (code: perks)   gear, stims and chips you slot before a run and swap between runs. Named like hardware.
//   Implants  (code: skills)  chrome installed at each level-up, yours for the rest of the run. Named like body parts.
import type { Joker } from './sim';
import type { PerkKey } from './meta';
import type { SkillKey } from './rpg';
import { localize } from './i18n';

export type ItemCat = 'joker' | 'perk' | 'skill';
/** Each system's words: singular, plural, and the drawn glyph and lead emoji that mark it (icons.ts). */
export const CAT: Record<ItemCat, { one: string; many: string; One: string; Many: string; emoji: string; glyph: string; blurb: string }> = localize({
  joker: { one: 'hack', many: 'hacks', One: 'Hack', Many: 'Hacks', emoji: '💽', glyph: 'hack', blurb: 'One-shot exploits on your deck. Each takes 5 seconds to upload, runs once and burns. Every shard loads a new one.' },
  perk: { one: 'mod', many: 'mods', One: 'Mod', Many: 'Mods', emoji: '🔩', glyph: 'mod', blurb: 'Gear, stims and chips you slot before a run. Swap them between runs.' },
  skill: { one: 'implant', many: 'implants', One: 'Implant', Many: 'Implants', emoji: '🦾', glyph: 'implant', blurb: 'Chrome installed at each level-up. Yours for the rest of the run.' },
});
/** Where hacks sit while you hold them (was "hand"). */
export const DECK = localize({ one: 'deck', One: 'Deck' });

/** Hack names (was joker names): programs you run. */
export const JOKER_NAME: Record<Joker, string> = {
  reveal: 'radar.exe',
  decoy: 'spoof.exe',
  blackout: 'blackout.exe',
  smoke: 'smoke.exe',
  scan: 'trace.exe',
  regen: 'offgrid.exe',
  safehouse: 'safehouse.exe',
  // The owner's QA-round hacks (jokers.ts, decision 184).
  adrenaline: 'adrenal.exe',
  flashbang: 'flash.exe',
  caltrops: 'snare.exe',
  scanner: 'scanner.exe',
  rations: 'ration.exe',
  pills: 'wake.exe',
  binmap: 'scrapmap.exe',
  stash: 'stash.exe',
  silver: 'charm.exe',
  gift: 'gift.exe',
  badge: 'presspass.exe',
  coffee: 'coffee.exe',
  jacket: 'recolor.exe',
  mask: 'facejam.exe',
  coldtrail: 'coldtrail.exe',
  scout: 'scout.exe',
  ticket: 'ticket.exe',
  gloves: 'grip.exe',
  dronejam: 'dronejam.exe',
  springs: 'stride.exe',
  datatape: 'datadump.exe',
  focus: 'focus.exe',
  coin: 'rng.exe',
  implant: 'proto.exe',
  // Against the speedhunt (speedHunt.ts): in the pool once one has got you.
  gatecrash: 'gatecrash.exe',
  scapegoat: 'scapegoat.exe',
};
/** Mod names (was perk names): hardware and stims. */
export const PERK_NAME: Record<PerkKey, string> = localize({
  bottle: 'Nutri-stims',
  burner: 'Burner deck',
  safehouse: 'Squat keycard',
  gobag: 'Civvies kit',
  pockets: 'Extra RAM',
  streetsmarts: 'Alibi chip',
  lightfeet: 'Spring soles',
  jammer: 'Signal jammer',
  transit: 'Cloned pass',
  hobo: 'Hobo',
  speedhack: 'Speed hacker',
  bosstap: 'Boss channel',
});
/** Implant names (was skill names): chrome in your body. */
export const SKILL_NAME: Record<SkillKey, string> = localize({
  face: 'Face-blur mesh',
  cool: 'Cortex coolant',
  crowd: 'Crowd sync',
  lungs: 'Myomer legs',
  camel: 'Hydro-recycler',
  slip: 'Slick skin',
  wind: 'Adrenal pump',
  charm: 'Pheromone gland',
  gossip: 'Audio tap',
  quick: 'Mood mimic',
  luck: 'Fortune chip',
  noise: 'Static emitter',
  scav: 'Scrap sniffer',
  hands: 'Wired fingers',
  // More stat implants (owner QA, Dec 2026: "much much more different bonuses").
  nap: 'Sleep compressor',
  cache: 'Neural cache',
  grip: 'Gecko pads',
  heat: 'Heat sink',
  smear: 'Signal smear',
  mirror: 'Mirror RAM',
  grit: 'Stem-cell drip',
  warm: 'Oxytocin mist',
  thermal: 'Thermal veil',
  // One-of-a-kind implants, by tier. Rare:
  afterimage: 'Afterimage cloak',
  smokegland: 'Smoke gland',
  forager: 'Scavenger AI',
  shadow: 'Shadow weave',
  cortex: 'Cortex RAM',
  synthgut: 'Synth-gut',
  mirrorn: 'Mirror neurons',
  policeband: 'Police-band ear',
  secondheart: 'Second heart',
  // Epic:
  camo: 'Optic camo',
  reflex: 'Reflex booster',
  breaker: 'Grip breaker',
  compiler: 'Self-compiling deck',
  chameleon: 'Chameleon weave',
  kingpin: 'Street-king aura',
  echo: 'Ghost echo',
  faraday: 'Faraday skin',
  // Legendary:
  nullsig: 'Null signal',
  phantom: 'Phantom skin',
  lazarus: 'Lazarus loop',
  godeye: "God's eye",
  overclock: 'Overclocked heart',
  midas: 'Midas protocol',
  hypno: 'Hypno-voice',
});
