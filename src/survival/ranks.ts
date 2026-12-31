// The corp's chain of command (owner QA, Dec 2026): one boss, three elites with rookies under them, and your nemesis, who can
// hold any rank. Pure data and rules, no DOM and no SimState: sim.ts places the ranks in a run, meta.ts keeps them between runs.
import { HUNTER_KITS } from './cast';
import type { Appearance } from './meta';
import { localize } from './i18n';

// ---------- ranks ----------
export type Rank = 0 | 1 | 2;
/** Rookie, Elite, Boss: what a hunter may do on the radio, and what the deploy screen shows. */
export const RANKS = localize(['Rookie', 'Elite', 'Boss'] as const);
export const ROOKIE: Rank = 0, ELITE_RANK: Rank = 1, BOSS: Rank = 2;
/** How many elites the corp keeps. Each leads a squad of rookies. */
export const ELITES = 3;
/** What each rank may do on the radio (owner spec): rookies only pass on what they see, elites give their squad orders
 *  in the district they're in, the boss moves hunters between districts. */
export const ALLOWED: Record<Rank, { orders: boolean; city: boolean }> = { 0: { orders: false, city: false }, 1: { orders: true, city: false }, 2: { orders: true, city: true } };
export const rankName = (r: number) => RANKS[Math.max(0, Math.min(2, Math.round(r))) as Rank];

// ---------- the look of each rank ----------
/** The boss wears the white kit (the only white one); elites the heavy kit, the biggest of the rest; rookies everything else. */
export const KIT_BOSS = HUNTER_KITS.findIndex((k) => k.key === 'runner');
export const KIT_ELITE = HUNTER_KITS.findIndex((k) => k.key === 'heavy');
/** The operator's: nobody on the street wears it. */
export const KIT_DESK = HUNTER_KITS.findIndex((k) => k.key === 'desk');
export const ROOKIE_KITS = HUNTER_KITS.map((_, i) => i).filter((i) => i !== KIT_BOSS && i !== KIT_ELITE && i !== KIT_DESK);
export const kitFor = (rank: Rank, i: number) => (rank === BOSS ? KIT_BOSS : rank === ELITE_RANK ? KIT_ELITE : ROOKIE_KITS[((i % ROOKIE_KITS.length) + ROOKIE_KITS.length) % ROOKIE_KITS.length]);
/** A hunter's rank read off their kit (renderers that only get an Appearance). */
export const rankOfKit = (kit?: number): Rank => (kit === KIT_BOSS ? BOSS : kit === KIT_ELITE ? ELITE_RANK : ROOKIE);

// ---------- the officers, kept between runs ----------
/** A named officer: the boss or one of the elites. */
export type Officer = { name: string; app: Appearance };
/** The corp's officers. Rookies are new faces every run. */
/** The corps' officers, and what they learned between runs (SKILLS). */
export type Corps = { boss: Officer; elites: Officer[]; skills?: CorpSkill[] };

// ---------- what your nemesis remembers ----------
/** Habits hunters can tell from pings and chases. */
export type Habit = 'roofs' | 'hiding' | 'indoors' | 'transit' | 'sprint' | 'crowd';
export const HABITS: Record<Habit, { icon: string; name: string; read: string; plan: string }> = localize({
  roofs: { icon: '🪜', name: 'Roof runner', read: 'They go up the ladders.', plan: 'Watch the ladders.' },
  hiding: { icon: '🗑️', name: 'Dumpster diver', read: 'They hide in dumpsters.', plan: 'Check the dumpsters.' },
  indoors: { icon: '🚪', name: 'Indoor rat', read: 'They hole up indoors.', plan: 'Cover the doors.' },
  transit: { icon: '🚇', name: 'Commuter', read: 'They skip town when it gets hot.', plan: 'Cover the ways out.' },
  sprint: { icon: '🏃', name: 'Sprinter', read: 'They outrun us.', plan: 'Cut them off, don\'t chase.' },
  crowd: { icon: '🛍', name: 'Crowd blender', read: 'They hide in crowds.', plan: 'Check every face in a crowd.' },
});
export type Reads = Partial<Record<Habit, number>>;
/** A habit counts once it showed up this many times (one run's pings and chases, older runs fade). */
export const READ_MIN = 2;
/** Old runs fade: each run keeps this share of what the nemesis remembered. */
export const READ_FADE = 0.6;
/** Merge one run's habits into what the nemesis remembers: older runs fade, rounded to tenths. Pure. */
export function remember(old: Reads | undefined, run: Reads | undefined): Reads {
  const out: Reads = {};
  for (const k of Object.keys(HABITS) as Habit[]) {
    const v = (old?.[k] ?? 0) * READ_FADE + (run?.[k] ?? 0);
    if (v >= 0.1) out[k] = Math.round(v * 10) / 10;
  }
  return out;
}
/** The habit the nemesis is surest of, if any is strong enough to act on. Ties go to the first in HABITS. Pure. */
export function topHabit(reads: Reads | undefined): Habit | null {
  let best: Habit | null = null, n = READ_MIN - 1e-9;
  for (const k of Object.keys(HABITS) as Habit[]) if ((reads?.[k] ?? 0) > n) { best = k; n = reads![k]!; }
  return best;
}

// ---------- promotion ----------
export type RankChange = { from: Rank; to: Rank; demoted?: Officer & { from: Rank; to: Rank } };
/** The catcher is (or becomes) your nemesis and goes up a rank for the next run; whoever held that rank goes down one
 *  (owner spec). A rookie takes the place of an elite (picked with `r`), an elite takes the boss's place and the boss
 *  steps down into the elite slot. The boss is as high as it goes. Mutates `corps`. */
export function promote(corps: Corps, who: Officer, rank: Rank, r: () => number): RankChange {
  if (rank >= BOSS) {
    if (corps.boss.name !== who.name) corps.boss = { name: who.name, app: who.app };
    return { from: BOSS, to: BOSS };
  }
  if (rank === ELITE_RANK) {
    const old = corps.boss, i = corps.elites.findIndex((e) => e.name === who.name);
    corps.boss = { name: who.name, app: { ...who.app, kit: KIT_BOSS } };
    const down = { name: old.name, app: { ...old.app, kit: KIT_ELITE } };
    if (i >= 0) corps.elites[i] = down; else corps.elites.push(down);
    return { from: ELITE_RANK, to: BOSS, demoted: { ...down, from: BOSS, to: ELITE_RANK } };
  }
  // A rookie: one of the elites (never one who shares the name) loses their place.
  const pool = corps.elites.map((e, i) => i).filter((i) => corps.elites[i].name !== who.name);
  const up = { name: who.name, app: { ...who.app, kit: KIT_ELITE } };
  if (!pool.length || corps.elites.length < ELITES) { corps.elites.push(up); return { from: ROOKIE, to: ELITE_RANK }; }
  const i = pool[Math.floor(r() * pool.length)], old = corps.elites[i];
  corps.elites[i] = up;
  return { from: ROOKIE, to: ELITE_RANK, demoted: { ...old, from: ELITE_RANK, to: ROOKIE } };
}
/** Where a name sits in the corps (rookie if not an officer). */
export const rankIn = (corps: Corps | undefined, name: string): Rank => (corps?.boss.name === name ? BOSS : corps?.elites.some((e) => e.name === name) ? ELITE_RANK : ROOKIE);

// ---------- the radio, by rank ----------
/** What each rank says when they spot you, by who they are. Rookies report; elites and the boss give orders. `{to}` is a
 *  name on their squad, `{lead}` their elite, `{d}` a district. Picked by the caller without the game's dice. */
export const LINES = localize({
  spot: {
    0: ['📻 {lead}, eyes on the target!', '📻 Target spotted. Reporting in.', '📻 It\'s them! Telling {lead}.'],
    1: ['📻 Got them! {to}, cut them off!', '📻 Target in sight. Squad, on me!', '📻 Eyes on! {to}, head them off!'],
    2: ['📻 Boss here. I see them. Everyone, close in!', '📻 Mine. All units, box them in!'],
  },
  answer: {
    0: ['📻 Copy, {lead}.', '📻 On it, {lead}.', '📻 Copy that, moving.'],
    1: ['📻 Copy, boss.', '📻 Squad moving.'],
    2: ['📻 I\'m coming.'],
  },
  /** A rookie with no officer in the district: they pass it on, and each comes on their own. */
  info: ['📻 Seen them here. Anyone near?', '📻 Sighting! Passing it on.', '📻 They were just here. Your call, {lead}.'],
  infoAnswer: ['📻 Heard. Coming over.', '📻 Noted. Heading that way.'],
  /** The boss moving a rookie between districts. */
  order: ['📻 Boss: {to}, move to {d}. The target\'s soft there.', '📻 Boss: {to}, you\'re on {d} now.', '📻 Boss: {to}, {d}. Go.'],
  /** A rookie leaving on the boss's orders. */
  orderAnswer: ['📻 Copy, boss. Heading to {d}.', '📻 On my way to {d}.'],
} as const);
export const fill = (s: string, v: { to?: string; lead?: string; d?: string }) => s.replace('{to}', v.to ?? 'you').replace('{lead}', v.lead ?? 'boss').replace('{d}', v.d ?? 'there');

// ---------- the boss's picture of the city ----------
/** Where the boss thinks the easiest target is, from what the corp knows (pings, sightings, other hackers' pings), and
 *  which district can spare a hunter. Null when nothing should move. `count` is hunters per district. Pure. */
export function bossOrder(count: number[], intel: { d: number; heat: number }[], cap: number): { from: number; to: number } | null {
  const hot = [...intel].filter((x) => x.heat > 0 && x.d >= 0 && x.d < count.length).sort((a, b) => b.heat - a.heat)[0];
  if (!hot || count[hot.d] >= cap) return null;
  // From the district with the most hunters that the boss cares least about, never leaving one empty.
  const heat = (d: number) => intel.filter((x) => x.d === d).reduce((a, x) => a + x.heat, 0);
  const from = count.map((n, d) => ({ n, d })).filter((x) => x.d !== hot.d && x.n >= 2).sort((a, b) => heat(a.d) - heat(b.d) || b.n - a.n)[0];
  return from ? { from: from.d, to: hot.d } : null;
}

// ---------- officer skills (owner QA, Dec 2026) ----------
/** What the boss and the elites can learn. `when`: 'between' skills the corps keeps between runs (learned from a catch,
 *  like your perks); 'run' skills unlock during a run when something happens, and last until it ends. */
export type CorpSkill = 'uplink' | 'reinforce' | 'dragnet' | 'pincer' | 'climber' | 'sweep' | 'marked';
export const SKILLS: Record<CorpSkill, { icon: string; name: string; who: 'boss' | 'elite'; when: 'between' | 'run'; text: string; unlock: string }> = localize({
  uplink: { icon: '📡', name: 'Satellite uplink', who: 'boss', when: 'between', text: 'Pings land 15% tighter.', unlock: 'Learned from a catch.' },
  reinforce: { icon: '📻', name: 'Reinforcements', who: 'boss', when: 'between', text: '"All units" brings hunters from next door more often (+5 points).', unlock: 'Learned from a catch.' },
  dragnet: { icon: '🚨', name: 'Dragnet', who: 'boss', when: 'run', text: 'The boss may send one more hunter where you were pinged (3 instead of 2).', unlock: 'Unlocks on day 2 of a run.' },
  pincer: { icon: 'jaws', name: 'Pincer', who: 'elite', when: 'between', text: 'An elite\'s squad holds its cut-off 40% longer after a sighting.', unlock: 'Learned from a catch.' },
  climber: { icon: '🦎', name: 'Roof drills', who: 'elite', when: 'between', text: 'Elites climb ladders as fast as you do.', unlock: 'Learned from a catch.' },
  sweep: { icon: '🔦', name: 'Grid sweep', who: 'elite', when: 'run', text: 'Searches in this elite\'s district widen 15% faster.', unlock: 'Unlocks for an elite whose district loses you in a chase.' },
  marked: { icon: '🎯', name: 'Marked', who: 'elite', when: 'run', text: 'This elite notices you 10% further away.', unlock: 'Unlocks for an elite who spots you twice in a run.' },
});
/** How strong each skill is (tests and balance read them here). */
export const SKILL_K = { uplink: 0.85, reinforce: 0.05, dragnetDay: 2, pincer: 1.4, sweep: 1.15, marked: 1.1, markedAfter: 2 };
/** The skills the corps can still learn between runs, in the order a catch teaches them: a boss catch teaches a boss skill
 *  first, any other catch an elite skill first, then whatever is left. Pure. */
export function nextSkill(known: readonly CorpSkill[], catcherRank: Rank): CorpSkill | null {
  const open = (Object.keys(SKILLS) as CorpSkill[]).filter((k) => SKILLS[k].when === 'between' && !known.includes(k));
  const want = catcherRank === BOSS ? 'boss' : 'elite';
  return open.find((k) => SKILLS[k].who === want) ?? open[0] ?? null;
}
