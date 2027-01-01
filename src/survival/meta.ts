// Meta-progression (decisions 79–84): what carries over between runs.
// Pure data and rules, no DOM: the UI loads and saves the Meta object.
import { CityLayout, DistrictKey, KINDS, MAX_DISTRICTS, MIN_DISTRICTS, Role, STARTER, planCity } from './city';

import { HACKERS } from './cast';
import { hqSlot } from './hq';
import { nextSkill, type CorpSkill } from './ranks';
import { BOSS, Corps, ELITES, ELITE_RANK, KIT_BOSS, KIT_ELITE, Officer, Rank, RankChange, Reads, ROOKIE, kitFor, promote, rankIn, remember } from './ranks';
import { CAT, JOKER_NAME, PERK_NAME } from './names';
import { t, localize } from './i18n';
import { DEFAULT_CUSTOM, STORY_RULES, featFits, parseCustom, perkFits, type Custom } from './custom';

// ---------- looks ----------
/** How a person looks: indices into the renderer's palettes, plus hair length. */
export type Appearance = { skin: number; hair: number; len: 0 | 1 | 2 | 3; beard: boolean; /** Hunters: their kit (cast.ts HUNTER_KITS). */ kit?: number;
  /** A woman, or a man (goes with the name). */ fem?: boolean; /** Where they work, if they run a place: a room (places.ts) or `server`. Their uniform. `guest`: out for the evening, no work gear. */ work?: string };
export const SKIN_N = 6, HAIR_N = 8;
export const HAIR_LEN = ['shaved', 'short', 'shoulder-length', 'long'] as const;
export const HAIR_NAME = ['black', 'brown', 'blond', 'jet-black', 'grey', 'auburn', 'platinum', 'red'] as const;
export const randomLook = (r: () => number): Appearance => ({
  skin: Math.floor(r() * SKIN_N), hair: Math.floor(r() * HAIR_N), len: Math.floor(r() * 4) as Appearance['len'], beard: r() < 0.25,
});
/** Passers-by without a name: a woman or a man, from the look they rolled. */
export const stranger = (r: () => number): Appearance => { const a = randomLook(r); return { ...a, fem: (a.skin + a.hair + a.len) % 2 === 0, beard: a.beard && (a.skin + a.hair + a.len) % 2 === 1 }; };
const FIRST = ['Mara', 'Jonas', 'Ines', 'Kofi', 'Lena', 'Tariq', 'Yuki', 'Bram', 'Noor', 'Emil', 'Zara', 'Otto', 'Priya', 'Lucas', 'Aiko', 'Mateo', 'Sana', 'Felix', 'Rosa', 'Idris', 'Hana', 'Theo', 'Amaru', 'Greta'];
export const HUNTER = ['Vex', 'Kane', 'Moss', 'Rook', 'Slate', 'Dray', 'Holt', 'Crane', 'Voss', 'Pike', 'Mercer', 'Lark', 'Shaw', 'Brandt', 'Quill', 'Ash'];
/** Women's and men's names take turns in `FIRST`, but for the last pair. */
const womansName = (i: number) => (i < 22 ? i % 2 === 0 : i === 23);
/** A person: a name, and a look that goes with it. */
export const newPerson = (r: () => number): { name: string; app: Appearance } => { const i = Math.floor(r() * FIRST.length), fem = womansName(i), a = randomLook(r); return { name: FIRST[i], app: { ...a, fem, beard: a.beard && !fem } }; };
export const hunterName = (r: () => number) => HUNTER[Math.floor(r() * HUNTER.length)];

// ---------- you (decision 131) ----------
/** Your street handle for the next run, and the colour of your hoodie: chosen on the first briefing screen. */
export const ALIASES = ['Vanta', 'Nyx', 'Wren', 'Halo', 'Kestrel', 'Zero', 'Echo', 'Juno', 'Onyx', 'Sable', 'Pixel', 'Drift', 'Jinx', 'Neon', 'Ghost', 'Hex'] as const;
/** Who a new save starts as: Moth, the hacker on the poster. */
export const START_HOOD = 7;
/** The nine hackers to pick from (cast.ts), by their signature colour. `hood` indices point in here. None is coral (the hunters' colour). */
export const HOODS: readonly { name: string; c: string }[] = HACKERS.map((h) => ({ name: h.name, c: h.c }));
/** Indices past the roster (old or broken saves) fold onto the first hacker. */
const foldHood = (i: number) => (typeof i === 'number' && i >= 0 && i < HACKERS.length ? i : 0);
export type You = { alias: string; hood: number };
/** A new handle, never the one you have now. */
export const newAlias = (r: () => number, not = '') => {
  const pool = ALIASES.filter((a) => a !== not);
  return pool[Math.floor(r() * pool.length)];
};

/** A handle you type yourself follows the shared leaderboard's rules (backend/leaderboard cleanName): letters, digits,
 *  space and `_ . -`, at most ALIAS_MAX characters, trimmed. Null when nothing is left. */
export const ALIAS_MAX = 16;
const ALIAS_BAD = /[^\p{L}\p{N} _.\-]/gu;
export const cleanAlias = (x: unknown): string | null => {
  if (typeof x !== 'string') return null;
  const s = x.normalize('NFKC').replace(ALIAS_BAD, '').replace(/\s+/g, ' ').trim().slice(0, ALIAS_MAX);
  return s.length ? s : null;
};
/** The same rules while typing: what can't go on the board never appears, but a trailing space may (the next word). */
export const typingAlias = (x: string) => x.normalize('NFKC').replace(ALIAS_BAD, '').replace(/\s+/g, ' ').replace(/^ /, '').slice(0, ALIAS_MAX);

// ---------- perks ----------
export type PerkKey = 'bottle' | 'burner' | 'safehouse' | 'gobag' | 'pockets' | 'streetsmarts' | 'lightfeet' | 'jammer' | 'transit' | 'hobo' | 'speedhack' | 'bosstap';
export const PERKS: Record<PerkKey, { icon: string; name: string; text: string }> = localize({
  bottle: { icon: '🧴', name: PERK_NAME.bottle, text: 'You never get hungry. Only water and sleep matter.' },
  burner: { icon: '📱', name: PERK_NAME.burner, text: `Start with one more ${CAT.joker.one}. ${CAT.joker.Many} never run out: each is ready again after 6 h.` },
  safehouse: { icon: '🏠', name: PERK_NAME.safehouse, text: `Start with 🏠 ${JOKER_NAME.safehouse}: one night in a safe flat, hidden, fed and rested.` },
  gobag: { icon: '🎒', name: PERK_NAME.gobag, text: "Start in a local's clothes." },
  pockets: { icon: '🧮', name: PERK_NAME.pockets, text: `Hold 4 ${CAT.joker.many} instead of 3.` },
  streetsmarts: { icon: '🧠', name: PERK_NAME.streetsmarts, text: 'Once a day, a hunter about to chase you believes your story and walks on.' },
  lightfeet: { icon: '👟', name: PERK_NAME.lightfeet, text: 'Sprint twice as long, and never snag on a fence.' },
  jammer: { icon: 'jammer', name: PERK_NAME.jammer, text: 'The first ping each day sends hunters to the wrong street.' },
  transit: { icon: '🎫', name: PERK_NAME.transit, text: 'A valid pass for metro and vans: nobody calls hunters, and no ticket check gets you.' },
  hobo: { icon: '🗑️', name: PERK_NAME.hobo, text: 'Sleep in dumpsters, where hunters can’t see you.' },
  speedhack: { icon: '⚡', name: PERK_NAME.speedhack, text: `Every time a hunter spots you, a random ${CAT.joker.one} lands on your deck, if there is room.` },
  bosstap: { icon: '🎧', name: PERK_NAME.bosstap, text: 'You hear the boss: who a speedhunt is after, before it starts.' },
});
/** Every perk is earned with a feat in a single run (decision 282), easiest first: the stronger the perk, the harder the
 *  feat. `stat`: what the run counts for it (sim.ts countFeat). */
export type FeatStat = 'looks' | 'chases' | 'pings' | 'searches' | 'hacks' | 'meals' | 'friends' | 'rides' | 'jacks' | 'couches' | 'spots' | 'speedhunts';
export const FEATS: Record<PerkKey, { stat: FeatStat; need: number }> = {
  gobag: { stat: 'looks', need: 3 }, lightfeet: { stat: 'chases', need: 4 },
  jammer: { stat: 'pings', need: 8 }, hobo: { stat: 'searches', need: 8 }, pockets: { stat: 'hacks', need: 5 },
  bottle: { stat: 'meals', need: 4 }, streetsmarts: { stat: 'friends', need: 4 }, transit: { stat: 'rides', need: 4 },
  burner: { stat: 'jacks', need: 3 }, safehouse: { stat: 'couches', need: 2 }, speedhack: { stat: 'spots', need: 20 },
  bosstap: { stat: 'speedhunts', need: 1 },
};
const FEAT_TEXT: Record<FeatStat, (n: number) => string> = {
  looks: (n) => t('Change clothes {0} times', n), chases: (n) => t('Shake off {0} chases', n), pings: (n) => t('Get pinged {0} times', n),
  searches: (n) => t('Search bins {0} times', n), hacks: (n) => t('Use {0} hacks', n), meals: (n) => t('Eat {0} meals, not from bins', n),
  friends: (n) => t('Make {0} friends', n), rides: (n) => t('Change districts {0} times by metro or van', n),
  jacks: (n) => t('Finish {0} jack-ins at terminals', n), couches: (n) => t('Sleep {0} nights on a local’s couch', n),
  spots: (n) => t('Get spotted and chased {0} times', n),
  speedhunts: () => t('Get caught in a speedhunt that is after you'),
};
/** The perks you don't own yet, easiest feat first. */
export const lockedPerks = (m: Meta) => (Object.keys(FEATS) as PerkKey[]).filter((k) => !m.perks.includes(k));
/** What earns a perk. */
export const featText = (k: PerkKey) => FEAT_TEXT[FEATS[k].stat](FEATS[k].need);
/** The most you managed of it in one run so far; 0 once that was enough (you kept another perk that time). */
export const featBest = (m: Meta, k: PerkKey) => { const n = m.tries?.[FEATS[k].stat] ?? 0; return n < FEATS[k].need ? n : 0; };
/** The feats you are closest to in this run, at most `most`: what the Today sheet counts for you. */
export const nextFeats = (todo: PerkKey[], stats: Partial<Record<FeatStat, number>>, most = 3) => todo
  .map((k) => ({ k, need: FEATS[k].need, have: Math.min(FEATS[k].need, stats[FEATS[k].stat] ?? 0) }))
  .sort((a, b) => b.have / b.need - a.have / a.need).slice(0, most);

// ---------- nemesis ----------
export type Trait = 'eagle' | 'nightowl' | 'bloodhound' | 'sprinter' | 'climber';
export const TRAITS: Record<Trait, { icon: string; name: string; text: string }> = localize({
  eagle: { icon: '🦅', name: 'Eagle eye', text: 'Sees through disguises from a third further away.' },
  nightowl: { icon: '🦉', name: 'Night owl', text: 'Sees 40% further between 22:00 and 06:00.' },
  bloodhound: { icon: '🐕', name: 'Bloodhound', text: 'Always answers pings, and searches 25% faster.' },
  sprinter: { icon: '⚡', name: 'Sprinter', text: 'Runs 12% faster in a chase.' },
  climber: { icon: '🦎', name: 'Climber', text: 'Climbs ladders as fast as you do.' },
});
/** The trait a hunter learns from how they caught you: they get better at exactly that (decision 80). */
export const LEARNS: Record<string, Trait> = {
  hacker: 'eagle', redhanded: 'eagle', dumpster: 'eagle', luck: 'eagle', asleep: 'nightowl',
  ping: 'bloodhound', ratted: 'bloodhound', traced: 'bloodhound', wanted: 'bloodhound',
  speedhunt: 'bloodhound', outrun: 'sprinter', slow: 'sprinter', surrounded: 'sprinter', zapped: 'climber', roof: 'climber',
};
/** The ranks (owner QA, Dec 2026): Rookie, Elite, Boss. A nemesis holds one of them like any hunter (ranks.ts). */
export { RANKS } from './ranks';
/** `rank`: 0 rookie, 1 elite, 2 boss. `reads`: what they remember of how you run (ranks.ts HABITS). */
export type NemesisRec = { name: string; app: Appearance; rank: number; traits: Trait[]; caught: number; since: number; reads?: Reads };

// ---------- the corps (owner QA, Dec 2026) ----------
/** A fresh boss and three elites, named and dressed for their rank. Pure (given `r`). */
export function newCorps(r: () => number): Corps {
  const used = new Set<string>();
  const officer = (rank: Rank): Officer => {
    let name = hunterName(r);
    for (let k = 0; used.has(name) && k < 40; k++) name = hunterName(r);
    used.add(name);
    return { name, app: { ...randomLook(r), kit: kitFor(rank, 0) } };
  };
  return { boss: officer(BOSS), elites: Array.from({ length: ELITES }, () => officer(ELITE_RANK)) };
}
/** One new officer for a slot that opened up, never a name already in the corps. */
function freshOfficer(c: Corps, rank: Rank, r: () => number): Officer {
  const taken = new Set([c.boss.name, ...c.elites.map((e) => e.name)]);
  let name = hunterName(r);
  for (let k = 0; taken.has(name) && k < 40; k++) name = hunterName(r);
  return { name, app: { ...randomLook(r), kit: kitFor(rank, 0) } };
}

// ---------- contacts ----------
/** Someone who became loyal: they remember you in later runs (decision 82). */
export type ContactRec = { name: string; role: Role; app: Appearance; key: DistrictKey; since: number; help?: ContactHelp };
/** What a contact actually did for you, summed over every run they were in (their first run included). Saves from before
 *  this was tracked have none: the card then says so instead of guessing. */
export type ContactHelp = { runs?: number; tips?: number; food?: number; water?: number; couch?: number; lift?: number };
/** Favours one person did for you in one run (sim side). */
export type Favours = Omit<ContactHelp, 'runs'>;
const FAVOURS = ['tips', 'food', 'water', 'couch', 'lift'] as const;
/** Add one run's favours to a contact's record. */
export function addHelp(h: ContactHelp | undefined, f: Favours | undefined): ContactHelp {
  const out: ContactHelp = { ...h, runs: (h?.runs ?? 0) + 1 };
  for (const k of FAVOURS) if (f?.[k]) out[k] = (out[k] ?? 0) + f[k]!;
  return out;
}
export const MAX_CONTACTS = 4;

// ---------- the save ----------
export type Reward =
  | { kind: 'district'; key: DistrictKey }
  | { kind: 'perk'; key: PerkKey }
  | { kind: 'slot' };
export type Meta = {
  v: 1; runs: number; wins: number;
  /** How this save is played, chosen when it starts and fixed from then on. Absent: story (every save from before the
   *  choice). `hardcore` is what Custom Mode was called first (then Quick play): saves keep the word, so the player's mode
   *  survives the new names. */
  mode?: 'hardcore';
  /** Custom Mode: what the next run is made of (custom.ts). Missing: its defaults. */
  custom?: Custom;
  unlocked: DistrictKey[]; perks: PerkKey[]; slots: number; loadout: PerkKey[];
  /** Start districts of the last runs, newest first. */
  starts: DistrictKey[];
  /** A district unlocked last time is guaranteed in the next run. */
  fresh: DistrictKey | null;
  nemesis: NemesisRec | null; contacts: ContactRec[];
  /** The corp's boss and elites, kept between runs (owner QA, Dec 2026). Your nemesis may be one of them. */
  corps?: Corps;
  /** Rewards on offer and how many to pick (survives a reload between runs). */
  offer: { cards: Reward[]; picks: number } | null;
  /** Who you are next run (decision 131): handle and hoodie colour. Empty alias: not picked yet. */
  you: You;
  /** Personal bests, so the debrief can show a beaten record as a number. */
  best: { days: number; shards: number };
  /** The leak (decision 151): who got a copy of the evidence out this playthrough, one per escape. LEAKS of them end it. */
  crew: Escapee[];
  /** The crew that broke the last story: they run as the other hackers in New Game+. */
  lastCrew: Escapee[];
  /** How the last run ended: the next one opens on it (story.ts runScene). Absent in saves from before it was kept. */
  last?: 'win' | 'caught' | 'collapsed';
  /** The most of each feat you managed in one run (FEATS). */
  tries?: Partial<Record<FeatStat, number>>;
  /** A speedhunt has got you once: the hacks and implants against it turn up from now on. */
  speedKit?: boolean;
  /** A pick between perks took the place of new districts: they come after the next run. */
  turfDue?: boolean;
  /** New Game+ cycle: 0 on the first playthrough, +1 each time the story breaks. */
  ng: number;
};
/** A handle that got a copy of the evidence out of the city. */
export type Escapee = { alias: string; hood: number; run: number };
/** Escapes it takes to break the story (decision 151): one leak can be buried, three can't. */
export const LEAKS = 3;
export const newMeta = (mode?: Meta['mode']): Meta => ({
  v: 1, ...(mode ? { mode } : null), runs: 0, wins: 0, unlocked: [...STARTER], perks: [], slots: 2, loadout: [],
  starts: [], fresh: null, nemesis: null, contacts: [], offer: null, you: { alias: '', hood: START_HOOD }, best: { days: 0, shards: 0 },
  crew: [], lastCrew: [], ng: 0,
});
export function parseMeta(raw: string | null): Meta {
  try {
    const m = raw ? (JSON.parse(raw) as Meta) : null;
    if (m && m.v === 1 && Array.isArray(m.unlocked)) {
      const out = { ...newMeta(), ...m };
      if (!m.you || typeof m.you.alias !== 'string') out.you = { alias: '', hood: 0 };
      out.you = { ...out.you, hood: foldHood(out.you.hood) };
      if (!out.best || typeof out.best.days !== 'number') out.best = { days: 0, shards: 0 };
      if (!Array.isArray(out.crew)) out.crew = [];
      if (!Array.isArray(out.lastCrew)) out.lastCrew = [];
      out.crew = out.crew.map((c) => ({ ...c, hood: foldHood(c.hood) })); out.lastCrew = out.lastCrew.map((c) => ({ ...c, hood: foldHood(c.hood) }));
      if (typeof out.ng !== 'number') out.ng = 0;
      if (out.mode || out.custom) out.custom = parseCustom(out.custom);
      // Perks are only earned by ending runs (decision 274): a save that never finished one gives back the old starter perks.
      if (!out.runs) { out.perks = []; out.loadout = []; }
      // Saves from before the chain of command: the old four nemesis ranks fold onto three, and the corps is drawn.
      if (!out.corps) {
        if (out.nemesis) out.nemesis = { ...out.nemesis, rank: [0, 1, 1, 2][Math.max(0, Math.min(3, out.nemesis.rank | 0))] };
        out.corps = corpsWith(newCorps(rngOf(out.runs * 7919 + 17)), out.nemesis);
      }
      // Older saves could owe two picks: it's one now.
      if (out.offer) out.offer.picks = 1;
      return out;
    }
  } catch { /* corrupt save: start over */ }
  return newMeta();
}

// ---------- planning a run ----------
/** How many districts a run plays (decision 130): 3 to 9, more as you play on. Early runs centre on 3–4, run 6 on
 *  about 6, run 11 on, 8; a spread of about ±1 either way; never more than you have unlocked. */
export function districtCount(runs: number, unlocked: number, r: () => number): number {
  const mean = Math.min(8, 3.4 + runs * 0.45), spread = (r() + r() + r() - 1.5) * 2;
  return Math.max(MIN_DISTRICTS, Math.min(MAX_DISTRICTS, unlocked, Math.round(mean + spread)));
}
export type RunSetup = {
  run: number; keys: DistrictKey[]; mirror: boolean;
  /** The street map: where each district sits and which roads join them (decision 130). None: the classic four. */
  layout?: CityLayout;
  /** Slot (index into keys) you start in. */
  start: number;
  /** Slot of the district with the hunters' HQ (hq.ts): where they all start, with their car. None: they stand at their posts
   *  from the first minute (runs saved before the HQ, tests of one hunter's rules, the street test). */
  hq?: number;
  perks: PerkKey[]; nemesis: NemesisRec | null;
  /** The boss and elites this run (owner QA, Dec 2026). None: drawn from the run's seed. */
  corps?: Corps;
  /** Slot the nemesis patrols. */
  nemesisAt: number;
  contacts: ContactRec[];
  /** Minute of day 1 the run starts at: 08:00 on your first run, any time of day after that. */
  startAt?: number;
  /** New Game+ cycle (decision 151): from 1 the city has picked sides. */
  ng?: number;
  /** New Game+: your old crew, who run as the other hackers. */
  crew?: { alias: string; hood: number }[];
  /** The street test (street.ts, decision 207). */
  street?: boolean;
  /** Per-run settings, the usual ones when absent: days to survive, shards needed, and the game minutes the exit opens and the run
   *  ends at. */
  days?: number; shards?: number; exitFrom?: number; endsAt?: number;
  /** The hacks and implants against a speedhunt can turn up. */
  speedKit?: boolean;
  /** Perks whose feat is still to do: the run tells you the moment you have done it. */
  feats?: PerkKey[];
  /** A Custom Mode run, and what is in it (custom.ts `rules`). */
  custom?: Custom;
  /** A run from when Custom Mode was Quick play: its rules are Custom Mode's defaults. */
  hard?: boolean;
};
/** What a save's next run is made of, or null in Story-Mode. */
export const customOf = (m: Meta): Custom | null => (m.mode ? m.custom ?? { ...DEFAULT_CUSTOM } : null);
/** The mods a save takes into a run: worn, still owned, and of some use under its rules. */
export const wornPerks = (m: Meta): PerkKey[] => {
  const c = customOf(m);
  return c && !c.mods ? [] : m.loadout.filter((p) => m.perks.includes(p) && (!c || perkFits(c, p))).slice(0, m.slots);
};
export const rngOf = (seed: number) => {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let tm = s; tm = Math.imul(tm ^ (tm >>> 15), tm | 1); tm ^= tm + Math.imul(tm ^ (tm >>> 7), tm | 61); return ((tm ^ (tm >>> 14)) >>> 0) / 4294967296; };
};
const shuffle = <T>(xs: T[], r: () => number) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Pick this run's districts, how many, their places on the map, where you start, and where your nemesis waits. */
export function planRun(m: Meta, seed: number): RunSetup {
  const r = rngOf(seed);
  // Start: never one of the last three starts (decision 79), and preferably the new district.
  const recent = m.starts.slice(0, 3);
  const open = m.unlocked.filter((k) => !recent.includes(k));
  const startKey = shuffle(open.length ? open : m.unlocked, r)[0];
  const rest = shuffle(m.unlocked.filter((k) => k !== startKey), r);
  if (m.fresh && m.fresh !== startKey) { rest.splice(rest.indexOf(m.fresh), 1); rest.unshift(m.fresh); }
  const n = districtCount(m.runs, m.unlocked.length, r);
  const keys = shuffle([startKey, ...rest.slice(0, n - 1)], r);
  const start = keys.indexOf(startKey);
  const others = keys.map((_, i) => i).filter((i) => i !== start);
  const layout = planCity(keys.length, r), c = customOf(m);
  return {
    run: m.runs + 1, keys, mirror: r() < 0.5, layout, start, hq: hqSlot(keys, start),
    perks: wornPerks(m),
    nemesis: m.nemesis, nemesisAt: others[Math.floor(r() * others.length)], corps: m.corps ? structuredCorps(m.corps) : undefined,
    contacts: m.contacts.filter((c) => keys.includes(c.key)),
    // Playtest feedback: after the first run, you drop in at a random time of day (in quarter hours).
    startAt: m.runs >= 1 ? Math.floor(r() * 96) * 15 : 8 * 60,
    ng: m.ng, crew: m.ng ? rivalCrew(m) : undefined,
    // In Custom Mode the hacks and implants against a speedhunt need no catch first: you asked for the speedhunts.
    ...(c ? { custom: { ...c }, days: c.days, shards: c.keyShards, speedKit: c.speed, ...(c.mods ? { feats: lockedPerks(m).filter((k) => featFits(c, k)) } : null) } : { days: STORY_RULES.days, shards: STORY_RULES.keyShards, feats: lockedPerks(m), speedKit: m.speedKit }),
  };
}
/** New Game+ (decision 151): the old crew as the other hackers, one per handle, never the handle you run as now. */
export function rivalCrew(m: Meta): { alias: string; hood: number }[] {
  const out: { alias: string; hood: number }[] = [];
  for (const c of m.lastCrew) if (c.alias && c.alias !== m.you.alias && !out.some((o) => o.alias === c.alias)) out.push({ alias: c.alias, hood: c.hood });
  return out;
}

// ---------- after a run ----------
export type RunSummary = {
  kind: 'win' | 'caught' | 'collapsed';
  /** Main reason for the catch (story.ts factor key). */
  cause: string | null;
  start: DistrictKey;
  /** The hunter who caught you, if any. */
  catcher: { name: string; app: Appearance; nemesis: boolean; rank?: number } | null;
  /** What the hunters could tell about how you run this run (pings and chases): your nemesis remembers it. */
  habits?: Reads;
  /** Your nemesis was in the city this run. */
  nemesisInPlay: boolean;
  /** Days survived and shards found, for personal bests. */
  days: number; shards: number;
  /** What the feats count (FEATS). */
  feats?: Partial<Record<FeatStat, number>>;
  /** Custom Mode: whether the run was played for mods. Missing: as the save is set. */
  mods?: boolean;
  /** People who became loyal this run (with what they did for you this run in `help`). */
  loyal: ContactRec[];
  /** Contacts from earlier runs who were in this city, and what they did for you this time. */
  met?: { name: string; key: DistrictKey; favours?: Favours }[];
};
export type Settled = {
  /** What happened to your nemesis. */
  nemesis: { kind: 'new' | 'promoted' | 'replaced' | 'beaten'; rec: NemesisRec; old?: NemesisRec; learned?: Trait; change?: RankChange; successor?: Officer } | null;
  contacts: ContactRec[];
  /** Yours without a pick: the one perk you earned, or the last district. */
  got: Reward[];
  /** The third perk slot opened this run. */
  slot?: boolean;
  /** The hacks and implants against a speedhunt just joined your runs. */
  speedKit?: boolean;
  /** Records beaten this run, by how much (none on the first run: nothing to beat yet). */
  best: { days?: number; shards?: number };
  /** An escape: how many copies of the evidence are out now (decision 151). */
  leak?: number;
  /** This escape broke the story: the ending plays next. */
  finale?: boolean;
  /** What the corps learned from this catch (owner QA, Dec 2026): an officer skill they keep between runs. */
  corpSkill?: CorpSkill;
};

/** Close a run: update nemesis and contacts, and put the unlock cards on the table. */
export function settle(m: Meta, sum: RunSummary, seed: number): Settled {
  const r = rngOf(seed ^ 0x5bd1e995);
  const best: Settled['best'] = {};
  if (m.runs > 0) {
    if (sum.days > m.best.days) best.days = sum.days - m.best.days;
    if (sum.shards > m.best.shards) best.shards = sum.shards - m.best.shards;
  }
  m.best = { days: Math.max(m.best.days, sum.days), shards: Math.max(m.best.shards, sum.shards) };
  m.runs += 1;
  m.last = sum.kind;
  let leak: number | undefined;
  if (sum.kind === 'win') {
    m.wins += 1;
    if (m.crew.length < LEAKS) m.crew.push({ alias: m.you.alias, hood: m.you.hood, run: m.runs });
    leak = m.crew.length;
  }
  m.starts = [sum.start, ...m.starts].slice(0, 3);
  m.fresh = null;
  let nem: Settled['nemesis'] = null;
  const learned = sum.cause ? LEARNS[sum.cause] : undefined;
  const corps = m.corps ??= newCorps(rngOf(seed ^ 0x2c1b3c6d));
  if (sum.kind === 'caught' && sum.catcher) {
    if (sum.catcher.nemesis && m.nemesis) {
      const n = m.nemesis;
      n.caught += 1;
      const tm = learned && !n.traits.includes(learned) ? learned : (Object.keys(TRAITS) as Trait[]).find((k) => !n.traits.includes(k));
      if (tm) n.traits.push(tm);
      // A nemesis who catches you again goes up a rank; whoever held it steps down (owner QA, Dec 2026).
      const change = promote(corps, n, clampRank(n.rank), r);
      n.rank = change.to; n.app = { ...n.app, kit: change.to === ROOKIE ? n.app.kit : kitFor(change.to, 0) };
      n.reads = remember(n.reads, sum.habits);
      nem = { kind: 'promoted', rec: n, learned: tm, change };
    } else {
      // A new nemesis: catching you is their ticket up a rank too.
      const was = clampRank(sum.catcher.rank ?? ROOKIE);
      const rec: NemesisRec = { name: sum.catcher.name, app: sum.catcher.app, rank: was, traits: [learned ?? 'eagle'], caught: 1, since: m.runs, reads: remember(undefined, sum.habits) };
      const change = promote(corps, rec, was, r);
      rec.rank = change.to; rec.app = { ...rec.app, kit: change.to === ROOKIE ? rec.app.kit : kitFor(change.to, 0) };
      nem = { kind: m.nemesis ? 'replaced' : 'new', rec, old: m.nemesis ?? undefined, learned: rec.traits[0], change };
      m.nemesis = rec;
    }
  } else if (sum.kind === 'win' && sum.nemesisInPlay && m.nemesis) {
    // Off the case: an officer's seat goes to someone new.
    const n = m.nemesis, rank = rankIn(corps, n.name);
    let successor: Officer | undefined;
    if (rank === BOSS) corps.boss = successor = freshOfficer(corps, BOSS, r);
    else if (rank === ELITE_RANK) { const i = corps.elites.findIndex((e) => e.name === n.name); corps.elites[i] = successor = freshOfficer(corps, ELITE_RANK, r); }
    nem = { kind: 'beaten', rec: n, successor };
    m.nemesis = null;
  } else if (m.nemesis) m.nemesis.reads = remember(m.nemesis.reads, sum.habits);
  // Every catch teaches the corps one officer skill, by who made it (ranks.ts SKILLS).
  let corpSkill: CorpSkill | undefined;
  if (sum.kind === 'caught' && sum.catcher) {
    const k = nextSkill(corps.skills ?? [], clampRank(sum.catcher.rank ?? ROOKIE));
    if (k) { corps.skills = [...(corps.skills ?? []), k]; corpSkill = k; }
  }
  // Contacts who were in the city this run add what they did to their record.
  for (const x of sum.met ?? []) {
    const c = m.contacts.find((o) => o.name === x.name && o.key === x.key);
    if (c) c.help = addHelp(c.help, x.favours);
  }
  // Contacts: newest first, one per name and district.
  const fresh = sum.loyal.filter((c) => !m.contacts.some((o) => o.name === c.name && o.key === c.key));
  m.contacts = [...fresh, ...m.contacts].slice(0, MAX_CONTACTS);
  const { got, cards } = rewards(m, sum, r);
  for (const c of got) claim(m, c);
  m.offer = cards.length ? { cards, picks: 1 } : null;
  // From run 3 the third perk slot is yours, free (it used to take a pick).
  const slot = modsIn(m, sum) && m.slots < 3 && m.runs >= 3;
  if (slot) m.slots = 3;
  const speedKit = !m.mode && !m.speedKit && !!sum.feats?.speedhunts;
  if (speedKit) m.speedKit = true;
  return { nemesis: nem, contacts: fresh, got, slot, best, ...(speedKit ? { speedKit } : {}), ...(leak ? { leak, finale: leak >= LEAKS } : {}), ...(corpSkill ? { corpSkill } : {}) };
}

// ---------- the end (decision 151) ----------
/** The story is out and the ending hasn't played yet (kept across a reload). */
export const finalePending = (m: Meta) => m.crew.length >= LEAKS;
/** After the ending: the corp's case collapses and your nemesis is arrested (returned, for the screen). Everything you
 *  earned stays; the leak starts over; the crew that broke the story runs beside you in the next playthrough. */
export function newGamePlus(m: Meta): NemesisRec | null {
  const arrested = m.nemesis;
  m.ng += 1;
  m.lastCrew = m.crew;
  m.crew = [];
  m.nemesis = null;
  // A new playthrough, a new chain of command.
  m.corps = newCorps(rngOf(m.runs * 104729 + m.ng));
  return arrested;
}

/** Does this run earn mods? Always in Story-Mode. */
const modsIn = (m: Meta, sum: RunSummary) => !m.mode || (sum.mods ?? !!customOf(m)!.mods);
/** What a run brings (decision 282). Perks: exactly the ones whose feat you did in it. One is simply yours (`got`), from
 *  several you keep one (`cards`), none brings none. New districts come every other run, three to choose from; a pick
 *  between perks pushes them back a run, so there is never more than one pick. Custom Mode without mods: no perks and no
 *  picks, only a district every other run. */
export function rewards(m: Meta, sum: RunSummary, r: () => number = Math.random): { got: Reward[]; cards: Reward[] } {
  if (!modsIn(m, sum)) {
    const shut = KINDS.map((k) => k.key).filter((k) => !m.unlocked.includes(k));
    return { got: m.runs % 2 === 0 && shut.length ? [{ kind: 'district', key: shuffle(shut, r)[0] }] : [], cards: [] };
  }
  const done = (k: PerkKey) => sum.feats?.[FEATS[k].stat] ?? 0;
  const perks = lockedPerks(m).filter((k) => done(k) >= FEATS[k].need).map((key): Reward => ({ kind: 'perk', key }));
  for (const k of lockedPerks(m)) if (done(k)) m.tries = { ...m.tries, [FEATS[k].stat]: Math.max(m.tries?.[FEATS[k].stat] ?? 0, done(k)) };
  const turf = m.runs % 2 === 0 || m.turfDue ? shuffle(KINDS.map((k) => k.key).filter((k) => !m.unlocked.includes(k)), r).slice(0, 3).map((key): Reward => ({ kind: 'district', key })) : [];
  m.turfDue = perks.length > 1 && turf.length > 0;
  if (perks.length > 1) return { got: [], cards: perks };
  return turf.length > 1 ? { got: perks, cards: turf } : { got: [...perks, ...turf], cards: [] };
}
export function claim(m: Meta, c: Reward) {
  if (c.kind === 'district' && !m.unlocked.includes(c.key)) { m.unlocked.push(c.key); m.fresh = c.key; }
  if (c.kind === 'perk' && !m.perks.includes(c.key)) { m.perks.push(c.key); if (m.loadout.length < m.slots) m.loadout.push(c.key); }
  if (c.kind === 'slot') m.slots = 3;
  if (!m.offer) return;
  m.offer.cards = m.offer.cards.filter((x) => x !== c);
  m.offer.picks -= 1;
  if (m.offer.picks <= 0 || !m.offer.cards.length) m.offer = null;
}
export const rewardInfo = (c: Reward): { icon: string; name: string; text: string; tag: string } =>
  c.kind === 'district' ? { icon: KINDS.find((k) => k.key === c.key)!.icon, name: KINDS.find((k) => k.key === c.key)!.name, text: KINDS.find((k) => k.key === c.key)!.edge, tag: t('District') }
    : c.kind === 'perk' ? { ...PERKS[c.key], tag: CAT.perk.One }
      : { icon: '➕', name: t('Third {0} slot', CAT.perk.one), text: t('Bring three {0} into every run.', CAT.perk.many), tag: t('Upgrade') };
/** The pick screen's hook, by what's on the table (decision 92), and what becomes of the cards you leave. */
export function offerTitle(cards: Reward[]): { title: string; sub?: string } {
  return cards[0]?.kind === 'perk'
    ? { title: t('Keep one {0}', CAT.perk.one), sub: t('You can earn the others again in a later run.') }
    : { title: t('Claim new turf') };
}
/** Where the end screens' button leads: the pick while one is open, otherwise the next run (its icon, not a sentence). */
export function nextStep(cards: Reward[], picks: number): 'pick' | 'run' {
  return cards.length && picks ? 'pick' : 'run';
}

// ---------- corps helpers ----------
const clampRank = (n: number): Rank => (n >= 2 ? BOSS : n >= 1 ? ELITE_RANK : ROOKIE);
const structuredCorps = (c: Corps): Corps => ({ boss: { ...c.boss, app: { ...c.boss.app } }, elites: c.elites.map((e) => ({ ...e, app: { ...e.app } })), skills: [...(c.skills ?? [])] });
/** Put a nemesis who holds an officer's rank into the corps (old saves): in the boss's seat or an elite's. */
function corpsWith(c: Corps, n: NemesisRec | null): Corps {
  if (!n || n.rank < 1 || rankIn(c, n.name) === n.rank) return c;
  if (n.rank >= 2) c.boss = { name: n.name, app: { ...n.app, kit: KIT_BOSS } };
  else c.elites[c.elites.length - 1] = { name: n.name, app: { ...n.app, kit: KIT_ELITE } };
  return c;
}
