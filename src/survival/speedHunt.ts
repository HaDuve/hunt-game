// The speedhunt (owner, Dec 2026): the boss picks one hacker, and for the next hours the hunters may ping that hacker four
// times, whenever it helps them most. Once a day at most, or as often as Custom Mode says (`speedDaily`). The roads stay open, unless Custom Mode shuts them (`speedShuts`).
//
//   Who may:  only the boss. Any other hunter radios who they have found and asks for one; the boss says yes or no.
//   When:     somebody has just been seen or cleanly pinged, and enough hunters are close. Too few: the boss calls more over
//             from the other districts first (a plan), and gives it up if they come too late.
//   Start:    with its first ping. Until then only the boss's radio knows.
//   Pings:    not while a hunter still sees the target. After that as soon as the last search came up empty.
//   You left: it goes on. The next ping finds you wherever you went, and every hunter in the city follows it there.
//   You see:  that one is on, "ping 2/4" and till when. Not who it is after: each ping sweeps
//             every hacker's phone, yours too, and leaves the same circle on you. Only the hunters know whose they wanted.
//
// sim.ts runs it once a tick and lends it what only the sim can do (`SpeedHooks`). Its decisions roll hashed dice, never the
// game's, so a run without a speedhunt plays out as it always did. Cycles back to sim.ts are `import type` only.
import type { Hunter, SimState } from './sim';
import { PING, bossOf, crewHere, dayOf, grid, hhmm, hz, note, onDuty, toast } from './simCore';
import { backupSlots, assignBackup } from './pursuit';
import { rivalsLeft, speedPing, turnBack, type Rival } from './rivals';
import { earn, implant } from './rpg';
import { hash } from './props';
import { closePings } from './comb';
import { fanAhead, heading, joinTrail } from './trail';
import { Pos, dist } from './world';
import { rules } from './custom';
import { t, N_, localize } from './i18n';

export const SPEED_HUNT = {
  pings: 4, lasts: 480,
  /** Up to this many a day the boss is as sure and as patient as ever; more need a boss who is keener (`eager`). */
  keen: 2,
  /** Game minutes: none this soon after the run starts, none this soon after the last one. */
  grace: 480, gap: 240,
  /** What makes the boss sure (minutes old at most): a sighting, a clean ping. */
  fresh: { seen: 20, ping: 60 },
  /** Hunters in the district before the boss calls it (a hacker in sight needs fewer), and how many they like to have. */
  crew: { seen: 3, ping: 4, want: 5 },
  /** How often the boss says yes to a chance like that: on you, on another hacker. */
  yes: { you: 0.35, rival: 0.35 },
  /** The boss answers after `answer` minutes and calls it after `call`; hunters from elsewhere get `wait` minutes. */
  answer: 6, call: 18, wait: 45,
  /** The gap between pings (a range), and how long after losing sight of you the next may come. */
  every: [45, 90] as const, lost: 15,
  /** The search after the last ping, then it is over. */
  last: 60,
  /** Ping circle in tiles, before cover, stars and gear. A regular ping's is PING.radius. */
  radius: 8,
};

/** Who it is after: you, or another hacker by id. */
export type SpeedTarget = 'you' | number;
/** What the hunters know that made somebody ask. */
type Chance = { target: SpeedTarget; d: number; at: Pos; seen: boolean; key: number; by: Hunter | null };
/** `heard`: you know who it is after. */
export type SpeedPlan = { target: SpeedTarget; d: number; at: Pos; since: number; need: number; answered?: boolean; heard?: boolean };
/** `d`: the district the crew is in, `used`: pings so far, `hits`: those that found you, `next`: the next ping at the earliest. */
export type SpeedHunt = { target: SpeedTarget; d: number; since: number; until: number; used: number; hits: number; next: number; heard?: boolean };
export type Speed = {
  /** The day `calls` counts for, and the earliest the boss may call the next one. */
  day: number; calls: number; ready: number;
  plan: SpeedPlan | null; hunt: SpeedHunt | null;
  /** The last chance the boss has judged, per target. */
  judged: Record<string, number>;
  /** You were told why you can't leave: not again before then. */
  saidShut?: number;
};

/** A scan's answer: the spot it gives the hunters. `fooled`: your decoy or your jammer sent it there. */
export type Fix = { d: number; at: Pos; r: number; fooled?: 'decoy' | 'jammer'; /** Where the decoy stood. */ decoy?: Pos };
/** What sim.ts does for the speedhunt. */
export type SpeedHooks = {
  /** Scan for you with a circle of `radius` tiles. Null: off the grid. */
  locate: (s: SimState, radius: number) => Fix | null;
  /** Call hunters over from other districts, to stay until `until`: `n` calm ones, or everybody. How many come. */
  callOver: (s: SimState, d: number, at: Pos, n: number | 'all', until: number) => number;
  /** These hunters check every hiding place between the last two pings, if those are close together (comb.ts). */
  comb: (s: SimState, hs: Hunter[], lead: string | null) => boolean;
  /** Can you hear the hunters' radio? */
  hears: (s: SimState) => boolean;
  /** A lift you were walking to is off. */
  stopLift: (s: SimState) => void;
};

/** The hunters' radio, by who speaks: `{who}` is the hacker, `{n}` how many hunters come over. The last line of `ask` and
 *  `gather` is for shut roads only (`roadless`). */
const RADIO = localize({
  ask: ['📻 Boss, I have {who} here. Speedhunt?', '📻 Boss, {who} is close. Can we speedhunt?', '📻 Found {who}. Boss, shut the roads?'],
  own: ['📻 Boss here. I have {who}. Speedhunt.', '📻 This is the boss: {who} is mine. Speedhunt.'],
  no: ['📻 Boss: No speedhunt. Get closer first.', '📻 Boss: Not sure enough. Keep looking.'],
  yes: ['📻 Boss: Yes. Shutting the roads now.', '📻 Boss: Do it. Close every road.'],
  // The roads stay open.
  go: ['📻 Boss: Yes. Everybody, after them.', '📻 Boss: Do it. Ping them till we have them.'],
  gather: ['📻 Boss: Yes, but not alone. {n} more are coming.', '📻 Boss: Wait for {n} more, then we shut the roads.'],
  off: ['📻 Boss: Too late. Speedhunt is off.', '📻 Boss: They slipped away. Forget the speedhunt.'],
  follow: ['📻 Boss: They got out! Everybody, follow the ping.', '📻 Boss: New district, same target. All of you, move!'],
  fix: ['📻 Got a fix. Surround them!', '📻 New ping. Close in from all sides!'],
  copy: ['📻 Taking this side.', '📻 I hold the corner.'],
  ahead: ['📻 They keep going one way. We wait ahead.', '📻 Same direction again. Blocking the streets ahead.'],
});

/** A die of its own per minute and question `i`. */
const die = (s: SimState, i: number) => hash(s.rng0 % 100003, Math.floor(s.t), 700 + i);
const line = (s: SimState, h: Hunter, lines: readonly string[]) => lines[(h.id + Math.floor(s.t)) % lines.length];
const rival = (s: SimState, x: SpeedTarget): Rival | undefined => (x === 'you' ? undefined : s.rivals?.[x]);
const crewIn = (s: SimState, d: number) => s.hunters.filter((h) => h.district === d && onDuty(h));
/** A hacker in the hunters' mouths: another hacker's handle, or you, their main target. */
const nameOf = (s: SimState, x: SpeedTarget) => (x === 'you' ? t('the target') : rival(s, x)!.name);
function say(s: SimState, h: Hunter | null, lines: readonly string[], who: SpeedTarget | null = null, n = 0) {
  if (h) toast(s, '', h.pos, { kind: 'hunter', id: h.id }, line(s, h, lines).replace('{who}', who === null ? '' : nameOf(s, who)).replace('{n}', String(n)));
}

/** Do speedhunts shut the roads in this run? If not, nobody talks about roads. */
const shuts = (s: SimState) => rules(s).speedShuts;
const roadless = (s: SimState, lines: readonly string[]) => (shuts(s) ? lines : lines.slice(0, -1));
/** More than `keen` a day: the boss says yes that much more often, and waits that much less between two. */
const eager = (s: SimState) => Math.max(1, rules(s).speedDaily / SPEED_HUNT.keen);

/** The best chance on the table that the boss has not judged yet, the freshest first. */
function chance(s: SimState, judged: Speed['judged']): Chance | null {
  const out: (Chance & { t: number })[] = [], f = SPEED_HUNT.fresh;
  const nearest = (d: number, at: Pos) => crewIn(s, d).sort((a, b) => dist(a.pos, at) - dist(b.pos, at))[0] ?? null;
  const tk = s.track, p = s.ping.last;
  if (s.spotted && tk && s.t - tk.t <= f.seen) out.push({ target: 'you', d: tk.d, at: tk.at, seen: true, key: s.spotted.t, t: tk.t, by: s.hunters[s.spotted.hunter] ?? null });
  // A ping blurred by walls or a lid is no clean one.
  else if (p && !p.decoy && p.r <= PING.radius && s.t - p.t <= f.ping) out.push({ target: 'you', d: p.d, at: p.at, seen: false, key: p.t, t: p.t, by: nearest(p.d, p.at) });
  for (const x of rivalsLeft(s)) {
    if (!x.last || x.doomAt !== null || s.t - x.last.t > f.ping) continue;
    const seen = !!x.body && x.body.chaser !== null;
    out.push({ target: x.id, d: x.d, at: seen ? x.body!.pos : x.last.at, seen, key: x.last.t, t: x.last.t, by: seen ? s.hunters[x.body!.chaser!] : nearest(x.d, x.last.at) });
  }
  return out.filter((c) => (judged[c.target] ?? -1) < c.key).sort((a, b) => b.t - a.t)[0] ?? null;
}

/** One tick of it: a chance to judge, a crew to wait for, or a hunt under way. */
export function runSpeedHunt(s: SimState, k: SpeedHooks) {
  if (s.speed?.hunt) { runHunt(s, s.speed, s.speed.hunt, k); return; }
  const boss = bossOf(s);
  if (!boss || !s.rivals) return;
  const sp = (s.speed ??= { day: 0, calls: 0, ready: s.t + SPEED_HUNT.grace, plan: null, hunt: null, judged: {} });
  if (sp.day !== dayOf(s.t)) { sp.day = dayOf(s.t); sp.calls = 0; }
  if (sp.plan) { runPlan(s, sp, sp.plan, boss, k); return; }
  // Once the backdoor is open the lockdown takes over (sim.ts runRewards).
  if (sp.calls >= rules(s).speedDaily || s.t < sp.ready || s.rpg?.lockdown) return;
  const c = chance(s, sp.judged);
  if (c) judge(s, sp, c, boss, k);
}

/** Somebody has found a hacker: they ask, the boss decides. */
function judge(s: SimState, sp: Speed, c: Chance, boss: Hunter, k: SpeedHooks) {
  sp.judged[c.target] = c.key;
  const own = c.by === boss, yes = die(s, c.target === 'you' ? 9 : c.target) < SPEED_HUNT.yes[c.target === 'you' ? 'you' : 'rival'] * eager(s);
  if (own && !yes) return;
  say(s, c.by, own ? RADIO.own : roadless(s, RADIO.ask), c.target);
  if (!yes) { say(s, boss, RADIO.no); return; }
  sp.plan = { target: c.target, d: c.d, at: { ...c.at }, since: s.t, need: c.seen ? SPEED_HUNT.crew.seen : SPEED_HUNT.crew.ping, heard: knows(s, k) };
  if (s.perks.includes('bosstap')) toast(s, c.target === 'you' ? t('🎧 Boss channel: a speedhunt is coming, and it is after you. Pick your spot now.') : t('🎧 Boss channel: a speedhunt is coming. It is after {0}.', nameOf(s, c.target)));
}
const knows = (s: SimState, k: SpeedHooks) => s.perks.includes('bosstap') || k.hears(s);

/** The boss has said yes: call more hunters over, wait for them, then start with the first ping. */
function runPlan(s: SimState, sp: Speed, p: SpeedPlan, boss: Hunter, k: SpeedHooks) {
  const age = s.t - p.since, x = rival(s, p.target);
  if (!p.answered && age >= SPEED_HUNT.answer) {
    p.answered = true;
    const here = crewIn(s, p.d).length, until = p.since + SPEED_HUNT.wait + SPEED_HUNT.lasts;
    const come = here < p.need ? k.callOver(s, p.d, p.at, SPEED_HUNT.crew.want - here, until) : 0;
    say(s, boss, come ? roadless(s, RADIO.gather) : shuts(s) ? RADIO.yes : RADIO.go, null, come);
  }
  // Seen somewhere else by now, caught, or the crew never came together: nothing is shut and nothing is used up.
  const tk = s.track, gone = p.target === 'you' ? !!tk && tk.t > p.since && tk.d !== p.d : !x || x.caught !== null || x.doomAt !== null || x.d !== p.d;
  const ready = crewIn(s, p.d).length >= p.need;
  if (gone || (!ready && age >= SPEED_HUNT.wait)) { sp.plan = null; sp.ready = s.t + SPEED_HUNT.every[0]; if (s.mob?.d === p.d) s.mob.until = s.t; say(s, boss, RADIO.off); return; }
  // It starts with a ping, so it waits for a moment that is good for one: you have arrived, and nobody has you in sight.
  const heard = p.heard || knows(s, k), notYou = heard && p.target !== 'you';
  if (age < SPEED_HUNT.call || !ready || s.travel || s.onboard || (!notYou && inSight(s))) return;
  sp.plan = null; sp.calls++;
  sp.hunt = { target: p.target, d: p.d, since: s.t, until: s.t + SPEED_HUNT.lasts, used: 0, hits: 0, next: s.t, heard };
  if (s.mob?.d === p.d) s.mob.until = sp.hunt.until;
  if (shuts(s)) {
    turnBack(s);
    k.stopLift(s);
    note(s, 'speed', t('Speedhunt: every way out was shut'));
    toast(s, t('🚧 Speedhunt! Every road, metro and van is shut till {0}.', hhmm(sp.hunt.until)));
  } else {
    note(s, 'speed', t('Speedhunt: the corp went after one hacker'));
    toast(s, t('🚧 Speedhunt! They ping one hacker again and again till {0}.', hhmm(sp.hunt.until)));
  }
  runHunt(s, sp, sp.hunt, k);
}
/** Somebody saw you a moment ago: a ping would tell them nothing new. */
const inSight = (s: SimState) => !!s.track && s.t - s.track.t < SPEED_HUNT.lost;

function runHunt(s: SimState, sp: Speed, h: SpeedHunt, k: SpeedHooks) {
  const x = rival(s, h.target), left = SPEED_HUNT.pings - h.used;
  if (k.hears(s)) h.heard = true;
  if (h.target !== 'you' && (!x || x.caught !== null)) { over(s, sp, h); return; }
  if (s.t >= h.until) { over(s, sp, h); return; }
  if (!left || x?.doomAt != null) return;
  // You know it is after somebody else: from here on its pings are theirs alone.
  const notYou = !!h.heard && h.target !== 'you';
  if (notYou) dropSweep(s);
  // Somebody has you in sight: a ping would tell them nothing new. The same when it is after somebody else, or one that
  // comes right then would give it away.
  if (!notYou && inSight(s) && s.track!.t > h.since) h.next = Math.max(h.next, s.track!.t + SPEED_HUNT.lost);
  if (s.t < h.next) return;
  // On your way to another district: they wait till you are there, no ping is wasted on the road.
  if (!notYou && (s.travel || s.onboard)) return;
  h.used++;
  const [a, b] = SPEED_HUNT.every;
  if (left > 1) h.next = s.t + Math.min(a + die(s, 1) * (b - a), (h.until - s.t) / left);
  else h.until = Math.min(h.until, s.t + SPEED_HUNT.last);
  const count = t('📡 Speedhunt: ping {0}/{1}.', h.used, SPEED_HUNT.pings);
  if (notYou) toast(s, t('📡 Speedhunt: ping {0}/{1}, on {2}.', h.used, SPEED_HUNT.pings, x!.name));
  const f = notYou ? null : sweep(s, h, count, k);
  if (x) speedPing(s, x, SPEED_HUNT.crew.want - 2, notYou); else pingYou(s, h, f, k);
}

/** A ping as you see it, whoever it is after: everything that fools a regular ping fools this one (and is used up by it), and
 *  you hear about it. It must read the same either way, so nothing in here may say whom they want. */
function sweep(s: SimState, h: SpeedHunt, count: string, k: SpeedHooks): Fix | null {
  const skin = implant(s, 'faraday') && h.used % 2 === 0, f = skin ? null : k.locate(s, SPEED_HUNT.radius);
  toast(s, skin ? t('{0} Your Faraday skin blanks it.', count) : !f ? t('{0} It finds nothing: you’re off the grid.', count)
    : f.fooled === 'decoy' ? t('{0} It hits your 🎭 decoy.', count) : f.fooled ? t('{0} Your jammer sends it to the wrong street.', count) : count);
  if (!f) return null;
  s.ping.speed = { d: f.d, at: f.at, r: f.r, t: s.t, decoy: f.decoy, sweep: h.target !== 'you' };
  return f;
}
/** You learn that it is not after you, or it ends: its ping goes from your street. */
function dropSweep(s: SimState) { if (s.ping.speed?.sweep) s.ping.speed = undefined; }

/** What the hunters do with a ping on you. */
function pingYou(s: SimState, h: SpeedHunt, f: Fix | null, k: SpeedHooks) {
  note(s, 'ping', f && !f.fooled ? t('Speedhunt ping {0} found you', h.used) : t('Speedhunt ping {0} missed you', h.used));
  if (!f) return;
  s.ping.trail = joinTrail(s.ping.trail, { ...f, t: s.t });
  if (!f.fooled) h.hits++;
  surround(s, f, h.until, k);
  // You got out of the district: all of them come after you.
  if (f.d !== h.d) { h.d = f.d; if (k.callOver(s, f.d, f.at, 'all', h.until)) say(s, bossOf(s) ?? null, RADIO.follow); return; }
  const n = crewIn(s, f.d).length;
  if (n < SPEED_HUNT.crew.want) k.callOver(s, f.d, f.at, SPEED_HUNT.crew.want - n, h.until);
}

/** Everyone in the district closes in on the spot: the nearest walks straight in, the others hold a ring round it, or the
 *  streets ahead if your pings point one way (trail.ts). Then all of them search (sim.ts runRole). */
function surround(s: SimState, f: Fix, until: number, k: SpeedHooks) {
  if (f.d !== s.d) return;
  const g = grid(s), at = g.nearestWalkable(f.at), u = closePings(s.ping.trail) ? null : heading(s.ping.trail);
  const crew = crewHere(s).filter((h) => h.mode !== 'chase' && h.prey === undefined && !hz(h) && !h.climb).sort((a, b) => dist(a.pos, at) - dist(b.pos, at));
  s.hunt = { seen: at, at, eta: s.t, ux: u?.x ?? 0, uy: u?.y ?? 0, v: u ? 1 : 0, d: f.d, since: s.t, phase: 'search', searchSince: s.t, until, cut: null };
  const [first, ...rest] = crew, slots = assignBackup(u ? fanAhead(f.d, at, u) : backupSlots(g, s.hunt, []), rest);
  const lead = f.fooled ? null : N_('a speedhunt ping');
  for (const h of crew) {
    h.mode = 'investigate'; h.role = slots.has(h.id) ? 'block' : 'search'; h.target = slots.get(h.id)?.at ?? at;
    h.tz = 0; h.tail = undefined; h.repathAt = 0; h.path = []; h.giveUpAt = until; h.lead = lead;
  }
  // Pinged close to the last time: the nearest check every hiding place there while the others hold the ring.
  if (k.comb(s, crew.slice(0, PING.hunters), lead)) return;
  if (first) say(s, first, RADIO.fix);
  if (rest[0]) say(s, rest[0], u ? RADIO.ahead : RADIO.copy);
}

/** The target is caught or the time is up: the crew goes home, and now you hear who it was after. */
function over(s: SimState, sp: Speed, h: SpeedHunt) {
  const x = rival(s, h.target);
  sp.hunt = null; sp.ready = s.t + SPEED_HUNT.gap / eager(s);
  dropSweep(s);
  if (s.mob) s.mob.until = Math.min(s.mob.until, s.t);
  if (h.target === 'you') { if (s.hunt) s.hunt.until = Math.min(s.hunt.until, s.t); earn(s, 'speedhunt'); }
  note(s, 'speed', h.target === 'you' ? t('You outlasted a speedhunt') : t('The speedhunt ended'));
  const you = h.target === 'you', got = !!x && x.caught !== null, name = x?.name ?? '';
  toast(s, shuts(s) ? you ? t('🚧 Speedhunt over. It was after you, and you got through. The roads are open.')
      : got ? t('🚧 Speedhunt over. They got {0}. The roads are open.', name) : t('🚧 Speedhunt over. It was after {0}. The roads are open.', name)
    : you ? t('🚧 Speedhunt over. It was after you, and you got through.')
      : got ? t('🚧 Speedhunt over. They got {0}.', name) : t('🚧 Speedhunt over. It was after {0}.', name));
}

/** The hackers scapegoat.exe can point it at. */
export const blameable = (s: SimState) => rivalsLeft(s).filter((x) => x.doomAt === null);
/** Point the hunt at another hacker (scapegoat.exe). Who it hunts now, and whether it was after you before. */
export function blameSomeone(s: SimState): { name: string; wasYou: boolean } | null {
  const h = s.speed?.hunt, left = blameable(s);
  if (!h) return null;
  h.heard = true;
  if (h.target !== 'you') return { name: nameOf(s, h.target), wasYou: false };
  const x = left[Math.floor(die(s, 5) * left.length)];
  if (!x) return null;
  h.target = x.id;
  if (s.hunt) s.hunt.until = Math.min(s.hunt.until, s.t);
  return { name: x.name, wasYou: true };
}

/** The speedhunt as you see it: the ping it is on, when it ends, and who it is after if you know. */
export type SpeedSeen = { ping: number; of: number; until: number; target: SpeedTarget | null; name: string | null };
export function speedSeen(s: SimState): SpeedSeen | null {
  const h = s.speed?.hunt;
  return h ? { ping: h.used, of: SPEED_HUNT.pings, until: h.until, target: h.heard ? h.target : null, name: h.heard && h.target !== 'you' ? nameOf(s, h.target) : null } : null;
}
/** Caught by it: it was after you, and one of its pings had found you. */
export const speedCaught = (s: SimState): { ping: number; of: number } | undefined => {
  const h = s.speed?.hunt;
  return h?.target === 'you' && h.hits ? { ping: h.used, of: SPEED_HUNT.pings } : undefined;
};
