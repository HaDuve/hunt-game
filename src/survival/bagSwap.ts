// Bag swap (decision 337): a friend asks you to fetch a bag from somebody in a park. You know what they carry, what they always do,
// what to ask and what they have to answer. Two people fit, and one of them works for the corp. Then you sit down beside the right
// one and swap bags while no hunter looks. You walk off in clothes the corp has no file on, and your friend is loyal from then on:
// whoever has asked you for something gets loyal by nothing else. Pure rules: ui/Answers.tsx draws what you can say.
import { t } from './i18n';
import { type District, CITY } from './city';
import { citizenOf } from './cast';
import { NOSY, tied, trade } from './cover';
import { earn } from './rpg';
import { bare, type Habit } from './street';
import { CALL, type Npc, SPEED, type SimState, busyLook, callCorp, hunterWatching, newLook, sees, solidAt } from './sim';
import { DAY, dayOf, goTo, grid, hour, huntersHere, inChase, onRoof, rand, runnerHidden, shuffled, toast, walk } from './simCore';
import { hash } from './props';
import { type Pos, SCALE, cellOf, dist, eq } from './world';

export const SWAP = {
  /** They ask between these hours, and whoever has the bag goes home at this one. */
  hours: [8, 17], leave: 20,
  /** No hunter who looks for somebody is this near (tiles). */
  hush: 40,
  /** How far off the park may be, and how near its middle you count as being there (tiles). */
  far: [40, 170], there: 16,
  /** How many people are in on it, how far apart they stand (tiles), and how long at a time (game minutes). */
  crowd: 7, gap: 4, stands: [40, 90],
  /** Tiles you may stray from somebody you talk to. */
  range: 9,
  /** The swap itself, and how much of it a hunter may see before they know (game minutes). */
  takes: 7, seen: 1.5,
  /** How long your friend waits before they ask again after a chase (game minutes), and how long a stranger stays wary. */
  again: 120, odd: 60,
  /** Where a patrol passes the bench (tiles from it), if none is within `quiet` tiles anyway. */
  pass: [5, 10], quiet: 28,
} as const;

/** What the two who fit have with them, by their part in cast.ts: what you can tell from across a park. */
const GARB: Record<string, () => string> = {
  busker: () => t('Look for a guitar.'), courier: () => t('Look for a delivery box.'), medic: () => t('Look for an orange medic bag.'),
  monk: () => t('Look for a monk’s robe.'), noble: () => t('Look for a very posh hat.'),
};
const HABIT: Partial<Record<Habit, () => string>> = {
  phone: () => t('Always on the phone.'), news: () => t('Always behind a newspaper.'), pigeons: () => t('Always feeding pigeons.'), photo: () => t('Always taking photos.'),
};
type Code = { ask: string; right: string; wrong: string[]; odd: string };
const CODES: (() => Code)[] = [
  () => ({ ask: t('Does the ferry still run?'), right: t('Never on a Sunday.'), wrong: [t('Never on a Monday.'), t('Only on a Sunday.')], odd: t('What ferry?') }),
  () => ({ ask: t('Is the soup good today?'), right: t('Only when it rains.'), wrong: [t('Only when it’s hot.'), t('Never when it rains.')], odd: t('Do I look like a cook?') }),
  () => ({ ask: t('Did you lose a glove?'), right: t('I only wear the left one.'), wrong: [t('I only wear the right one.'), t('I never wear gloves.')], odd: t('No. Why?') }),
  () => ({ ask: t('Is this your umbrella?'), right: t('Mine has a hole in it.'), wrong: [t('Mine is much bigger.'), t('Mine is in the wash.')], odd: t('That isn’t an umbrella.') }),
];
export type Errand = {
  d: number;
  /** Who asked. */
  npc: number;
  /** `brief`: they tell you, `find`: off to the park, `reply`: somebody answered your question, `bench`: the bag is yours to swap, `swap`: hands on it. */
  phase: 'brief' | 'find' | 'reply' | 'bench' | 'swap';
  /** How far they have told it; who you are talking to, and what they said. */
  line: number; with: number; say: string;
  garb: string; habit: Habit; code: number;
  /** The middle of the park, and the bench. */
  park: Pos; bench: Pos;
  cast: { npc: number; habit: Habit; /** One has the bag, one works for the corp, the rest know nothing. */ role?: 'bag' | 'corp'; asked?: true }[];
  /** Strangers you puzzled. */
  odd: number;
  /** The swap: since when, and how much of it a hunter saw. */
  since: number; seen: number;
};

/** Well inside its cell: whoever goes for this tile gets to that cell, not to the one next to it. */
const inner = (p: Pos) => [p.x % SCALE, p.y % SCALE].every((k) => k >= 3 && k <= 5);
type Park = { mid: Pos; ground: Pos[]; bench: Pos };
const parks = new WeakMap<District, Park[]>();
/** The parks of a district with room for a crowd and a bench to sit on. */
export function parksOf(d: District): Park[] {
  const hit = parks.get(d);
  if (hit) return hit;
  const g = d.grid, rows = g.rows, seen = new Set<string>(), out: Park[] = [];
  const green = (x: number, y: number) => rows[y]?.[x] === 'P' || rows[y]?.[x] === 'B';
  rows.forEach((row, y0) => [...row].forEach((_, x0) => {
    if (!green(x0, y0) || seen.has(`${x0},${y0}`)) return;
    const cells = [{ x: x0, y: y0 }];
    seen.add(`${x0},${y0}`);
    for (const c of cells) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = { x: c.x + i, y: c.y + j }, k = `${q.x},${q.y}`;
      if (green(q.x, q.y) && !seen.has(k)) { seen.add(k); cells.push(q); }
    }
    const tiles = (ch: string) => g.FLOOR.filter((p) => g.cellAt(p) === ch && cells.some((c) => eq(c, cellOf(p)))), ground = tiles('P'), seats = tiles('B').filter(inner);
    if (cells.length < 4 || !ground.length || !seats.length) return;
    const mid = g.nearestWalkable({ x: Math.round(ground.reduce((a, p) => a + p.x, 0) / ground.length), y: Math.round(ground.reduce((a, p) => a + p.y, 0) / ground.length) });
    out.push({ mid, ground, bench: seats.reduce((a, p) => (dist(p, mid) < dist(a, mid) ? p : a)) });
  }));
  parks.set(d, out);
  return out;
}

/** Nobody is after you, you lack nothing, and it is the time of day for it. */
export function calm(s: SimState): boolean {
  const r = s.runner, h = hour(s.t);
  return h >= SWAP.hours[0] && h < SWAP.hours[1] && !s.wanted && !s.callWarn && !s.escort && !s.travel && !runnerHidden(s) && !onRoof(s) && !inChase(s)
    && huntersHere(s).every((x) => !x.check && (x.mode === 'patrol' || dist(x.pos, r.pos) > SWAP.hush)) && Math.min(r.needs.hunger, r.needs.thirst, r.needs.energy) >= NOSY.needs;
}
/** Would they ask you for something now? One favour at a time, and once a day. */
export const mayAsk = (s: SimState, n: Npc): boolean => !bare(s) && !s.errand && s.heist?.phase !== 'brief' && !n.loyal && !n.contact && !n.fixer && !n.informant
  && (n.asked === undefined ? (s.errandDay ?? 0) < dayOf(s.t) : s.t >= n.asked) && calm(s) && parksOf(CITY[s.d]).some((p) => farPark(s, p));
const groundOf = (e: Errand) => parksOf(CITY[e.d]).find((p) => eq(p.mid, e.park))?.ground ?? [];
const farPark = (s: SimState, p: Park) => dist(p.mid, s.runner.pos) >= SWAP.far[0] && dist(p.mid, s.runner.pos) <= SWAP.far[1];
const plain = (n: Npc) => !n.staff && !n.fixer && !n.contact && !n.informant && !n.loyal && n.affinity < 1;
const garbOf = (n: Npc) => citizenOf(n.role, n.app)?.key ?? '';

/** Who is in the park: two who fit, one with the same thing on them who does something else, and others with the same habit. People
 *  you can't see are there already; where a district has too few of a kind, one of another district is here for the day. */
function castFor(s: SimState, asker: Npc, park: Park): Pick<Errand, 'garb' | 'habit' | 'cast'> | null {
  const g = grid(s), vis = sees(s), hidden = (p: Pos) => !vis.has(g.key(p)), here = s.npcs.filter((n) => n !== asker && plain(n) && !tied(s, n) && s.told?.npc !== n.id && hidden(n.pos));
  if (here.length < SWAP.crowd) return null;
  const garb = shuffled(s, Object.keys(GARB)).find((k) => s.people.flat().filter((n) => plain(n) && garbOf(n) === k).length >= 3);
  if (!garb) return null;
  const same = shuffled(s, here.filter((n) => garbOf(n) === garb)).slice(0, 3), rest = shuffled(s, here.filter((n) => garbOf(n) !== garb && garbOf(n) !== 'press'));
  for (const far of s.people.flat()) {
    if (same.length >= 3 || rest.length <= SWAP.crowd - 3) break;
    if (far.district === s.d || !plain(far) || garbOf(far) !== garb) continue;
    const n = rest.pop()!;
    trade(n, far); same.push(n);
  }
  if (same.length < 3 || rest.length < SWAP.crowd - 3) return null;
  const [habit, b, c, e] = shuffled(s, Object.keys(HABIT) as Habit[]);
  const cast: Errand['cast'] = [{ npc: same[0].id, habit, role: 'bag' }, { npc: same[1].id, habit, role: 'corp' }, { npc: same[2].id, habit: b },
    ...rest.slice(0, SWAP.crowd - 3).map((n, i) => ({ npc: n.id, habit: [habit, c, habit, e][i % 4] }))];
  const taken: Pos[] = [], free = shuffled(s, park.ground.filter(hidden));
  for (const x of cast) {
    const n = s.npcs[x.npc], at = free.find((p) => taken.every((q) => dist(p, q) >= SWAP.gap) && !solidAt(s, p, n));
    if (!at) return null;
    taken.push(at);
    Object.assign(n, { pos: { ...at }, path: [], progress: 0, drift: undefined, idleUntil: s.t + stand(s, n), suspiciousUntil: 0, hostileUntil: 0, snubUntil: 0 });
    if (n.laundry) { n.laundry.leg = 'rest'; n.laundry.until = s.t + DAY / 2; }
  }
  return { garb, habit, cast };
}
const stand = (s: SimState, n: Npc) => SWAP.stands[0] + (SWAP.stands[1] - SWAP.stands[0]) * hash(n.id, Math.floor(s.t), 336);

/** Your friend asks you. False when they have nothing to ask for now. */
export function startErrand(s: SimState, n: Npc): boolean {
  if (!mayAsk(s, n)) return false;
  const park = CITY[s.d] && parksOf(CITY[s.d]).filter((p) => farPark(s, p)).sort((a, b) => dist(a.mid, s.runner.pos) - dist(b.mid, s.runner.pos))[0], cast = castFor(s, n, park);
  if (!cast) return false;
  s.talk = null; s.flow = null; s.errandDay = dayOf(s.t); n.asked = s.t;
  s.errand = { d: s.d, npc: n.id, phase: 'brief', line: 0, with: n.id, say: '', code: Math.floor(rand(s) * CODES.length), park: { ...park.mid }, bench: { ...park.bench }, odd: 0, since: 0, seen: 0, ...cast };
  s.errand.say = brief(s.errand)[0][0];
  return true;
}
/** What to look for: on the card of the zoom-out too. */
export const clue = (e: Errand) => `${GARB[e.garb]()} ${HABIT[e.habit]!()}`;
/** What your friend tells you, line by line, and what you can say to it. */
function brief(e: Errand): [string, string[]][] {
  const c = CODES[e.code]();
  return [
    [t('Can you fetch a bag from the park? Clothes the corp has no file on.'), [t('Who has it?'), t('Not today.')]],
    [clue(e), [t('And if I get the wrong one?')]],
    [t('Ask “{0}” Only our people say “{1}”', c.ask, c.right), [t('Got it.')]],
  ];
}
/** What you could say now, to whom, and what they said last. `key` changes with every turn. */
export function errandTalk(s: SimState): { npc: number; key: string; say: string; answers: string[] } | null {
  const e = s.errand;
  if (!e || (e.phase !== 'brief' && e.phase !== 'reply')) return null;
  return { npc: e.with, key: `${e.phase}${e.line}`, say: e.say, answers: e.phase === 'brief' ? brief(e)[e.line][1] : [t('Then this bag is for you.'), t('Sorry, wrong person.')] };
}
const says = (s: SimState, n: Npc, line: string, text = '') => toast(s, text, n.pos, { kind: 'npc', id: n.id }, line);
/** You say answer `i`. True if it was your turn. */
export function reply(s: SimState, i: number): boolean {
  const e = s.errand, now = errandTalk(s);
  if (!e || !now?.answers[i]) return false;
  const n = s.npcs[e.with];
  if (e.phase === 'brief') {
    if (i) { s.errand = null; n.asked = (dayOf(s.t)) * DAY; says(s, n, t('Fine. I’ll ask again.')); return true; }
    const next = brief(e)[++e.line];
    if (next) { e.say = next[0]; return true; }
    e.phase = 'find'; e.with = -1;
    says(s, n, t('Give them this one for it.'));
    return true;
  }
  const x = e.cast.find((q) => q.npc === e.with)!;
  if (i) { e.phase = 'find'; e.with = -1; says(s, n, t('As you like.')); return true; }
  if (x.role === 'corp') { over(s, dayOf(s.t) * DAY); says(s, n, t('Thanks. The corp will love it.')); callCorp(s, n); return true; }
  e.phase = 'bench'; e.with = -1; n.path = []; says(s, n, t('Not here. On the bench.'));
  passBy(s, e.bench);
  return true;
}
/** Would asking this one about the bag make sense? Anybody in the park whom you haven't asked. */
export function askable(s: SimState, n: Npc): string | null {
  const e = s.errand;
  if (e?.phase !== 'find' || n.staff || n.loyal || n.contact || n.id === e.npc || dist(n.pos, e.park) > SWAP.there + 8 || e.cast.some((x) => x.npc === n.id && x.asked)) return null;
  return CODES[e.code]().ask;
}
/** You asked them. */
export function askCode(s: SimState, n: Npc) {
  const e = s.errand;
  if (!e || askable(s, n) === null) return;
  const c = CODES[e.code](), x = e.cast.find((q) => q.npc === n.id);
  if (x?.role) { e.phase = 'reply'; e.with = n.id; e.line++; e.say = x.role === 'bag' ? c.right : c.wrong[n.id % c.wrong.length]; n.path = []; return; }
  if (x) x.asked = true; else e.cast.push({ npc: n.id, habit: 'phone', asked: true });
  n.suspiciousUntil = s.t + SWAP.odd;
  // A second stranger has heard you ask the first.
  if (e.odd++ && !s.callWarn) { s.callWarn = { npc: n.id, d: s.d, until: s.t + CALL.warn }; says(s, n, t('Do you ask everybody that?')); return; }
  says(s, n, c.odd);
}

/** Over: your friend asks again from `again` on (game minutes). */
function over(s: SimState, again: number) { const n = s.people[s.errand!.d][s.errand!.npc]; s.errand = null; n.asked = again; }
/** A hunter on patrol comes by the bench, so you have to wait for your moment. */
function passBy(s: SimState, at: Pos) {
  const g = grid(s), near = huntersHere(s).filter((h) => h.mode === 'patrol' && !h.check && !h.z && !h.climb).sort((a, b) => dist(a.pos, at) - dist(b.pos, at))[0];
  if (!near || dist(near.pos, at) <= SWAP.quiet) return;
  const by = g.FLOOR.filter((p) => { const d = dist(p, at); return d >= SWAP.pass[0] && d <= SWAP.pass[1] && g.cellAt(p) !== 'B' && g.lineOfSight(p, at); });
  if (by.length) near.path = g.path(near.pos, by[Math.floor(rand(s) * by.length)]);
}
/** Whoever has the bag, once you know who it is. */
export const carrier = (s: SimState): Npc | null => { const e = s.errand; return e && (e.phase === 'bench' || e.phase === 'swap') ? s.npcs[e.cast.find((x) => x.role === 'bag')!.npc] : null; };
/** You sit on the bench beside them. */
export const besideThem = (s: SimState): boolean => {
  const n = carrier(s), r = s.runner, c = cellOf(r.pos);
  return !!n && r.idle?.verb === 'sit' && !r.queue.length && eq(c, cellOf(s.errand!.bench)) && eq(c, cellOf(n.pos)) && !n.path.length;
};
/** The other half of the bench: next to whoever sits there already. */
export function seatBeside(s: SimState): Pos {
  const e = s.errand!, them = carrier(s)!.pos;
  return [2, -2].flatMap((k) => [{ x: e.bench.x + k, y: e.bench.y }, { x: e.bench.x, y: e.bench.y + k }]).filter((p) => eq(cellOf(p), cellOf(e.bench)) && grid(s).walkable(p) && !solidAt(s, p, s.runner))
    .sort((a, b) => dist(b, them) - dist(a, them))[0] ?? e.bench;
}
/** Hands on the bag: from here it takes a moment. */
export function startSwap(s: SimState) { const e = s.errand; if (e?.phase === 'bench' && besideThem(s)) { e.phase = 'swap'; e.since = s.t; e.seen = 0; } }
/** How far the swap has got (0..1), or null. */
export const swapping = (s: SimState): number | null => (s.errand?.phase === 'swap' ? Math.min(1, (s.t - s.errand.since) / SWAP.takes) : null);
/** Your friend's bag is on your back until you have swapped it. */
export const bagOnYou = (s: SimState) => !!s.errand && s.errand.phase !== 'brief' && !besideThem(s);
/** Where the GPS leads: to the park until you are there, then to the bench. */
export function errandGoal(s: SimState): Pos | null {
  const e = s.errand;
  if (!e || e.d !== s.d || s.travel || e.phase === 'brief') return null;
  if (e.phase === 'find' || e.phase === 'reply') return dist(s.runner.pos, e.park) > SWAP.there ? e.park : null;
  return eq(cellOf(s.runner.pos), cellOf(e.bench)) ? null : e.bench;
}
/** What somebody in on it is seen doing while they stand (street.ts `npcPart`). */
export function errandPart(s: SimState, n: Npc): { act: Habit } | null {
  const e = s.errand, x = e && e.phase !== 'brief' && e.d === s.d ? e.cast.find((q) => q.npc === n.id) : null;
  if (!e || !x || e.with === n.id || n.path.length || s.callWarn?.npc === n.id) return null;
  if (x.role === 'bag' && carrier(s)) return eq(cellOf(n.pos), cellOf(e.bench)) ? { act: 'sit' } : null;
  return { act: x.habit };
}

/** People in on it: they stand about the park, each at what they always do. True while `n` is busy with that. */
export function runErrand(s: SimState, n: Npc, dt: number): boolean {
  const e = s.errand;
  if (!e || e.d !== s.d) return false;
  if (e.with === n.id) { n.path = []; return true; }
  const x = e.cast.find((q) => q.npc === n.id), g = grid(s), r = s.runner, a = r.queue[0];
  if (!x || e.phase === 'brief') return false;
  if (x.role === 'bag' && carrier(s)) {
    if (!eq(cellOf(n.pos), cellOf(e.bench)) && !n.path.length) goTo(g, n, e.bench);
    walk(s, n, SPEED.npc, dt);
    return true;
  }
  // You come up to them: they let you.
  if (a?.kind === 'npc' && a.npc === n.id && dist(n.pos, r.pos) < 5) { n.path = []; return true; }
  if (!n.path.length && s.t >= n.idleUntil) {
    const others = e.cast.filter((q) => q !== x).map((q) => { const m = s.npcs[q.npc]; return m.path[m.path.length - 1] ?? m.pos; });
    const free = groundOf(e).filter((p) => dist(p, n.pos) > 6 && others.every((q) => dist(p, q) >= SWAP.gap) && !solidAt(s, p, n));
    if (free.length) goTo(g, n, free[Math.floor(hash(n.id, Math.floor(s.t), 337) * free.length)]);
    n.idleUntil = s.t + stand(s, n) + 20;
  }
  walk(s, n, SPEED.npc, dt);
  return true;
}
export function tickErrand(s: SimState, dt: number) {
  const e = s.errand;
  if (!e) return;
  const r = s.runner, n = s.people[e.d][e.with >= 0 ? e.with : e.npc];
  if (inChase(s)) { over(s, s.t + SWAP.again); if (e.phase !== 'brief') toast(s, t('🚨 Spotted! The bag has to wait.')); return; }
  if (e.d !== s.d || s.travel) { over(s, s.t + SWAP.again); if (e.phase !== 'brief') toast(s, t('🎒 The bag has to wait.')); return; }
  if (e.phase === 'brief' || e.phase === 'reply') {
    if (dist(n.pos, r.pos) <= SWAP.range && !runnerHidden(s)) return;
    // You walked off in the middle of it.
    if (e.phase === 'brief') over(s, s.t + 30); else { e.phase = 'find'; e.with = -1; }
    return;
  }
  if (hour(s.t) >= SWAP.leave) { over(s, dayOf(s.t) * DAY); toast(s, t('🎒 Too late. Whoever had the bag went home.')); return; }
  if (e.phase !== 'swap') return;
  if (!besideThem(s)) { e.phase = 'bench'; return; }
  const h = hunterWatching(s);
  if (h && (e.seen += dt) >= SWAP.seen) {
    over(s, dayOf(s.t) * DAY);
    h.suspicion = 100; h.mode = 'investigate'; h.target = { ...r.pos }; h.repathAt = 0; h.giveUpAt = s.t + 60; h.path = [];
    toast(s, t('🎒 They saw the swap.'), h.pos, { kind: 'hunter', id: h.id }, t('What’s in those bags?'));
    return;
  }
  if (s.t - e.since < SWAP.takes) return;
  const them = carrier(s)!, friend = s.npcs[e.npc];
  s.errand = null; delete friend.asked;
  r.idle = null;
  newLook(s, busyLook(s)); s.unfiled = r.look;
  friend.affinity = Math.max(3, friend.affinity);
  if (!friend.loyal) { friend.loyal = true; earn(s, 'loyal', r.pos); }
  them.idleUntil = s.t;
  says(s, them, t('Looks better on you.'), t('👕 Clothes the corp has no file on. Your friend is loyal now.'));
}
/** Somebody asked them for a favour and still waits for it: small talk makes no loyal friend of them. */
export const waits = (s: SimState, n: Npc) => n.asked !== undefined && !n.loyal;
