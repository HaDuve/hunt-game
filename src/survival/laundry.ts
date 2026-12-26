// The city's laundry (decision 216). People with a washday carry a net bag from home to a drop-off: a laundromat, where it
// is washed and they fetch it again, or a clothes container, where they give it away. The bags they leave stand there in
// the street until they are fetched, emptied or taken by you. Rules only; render.ts draws the bags, flow.ts offers them.
// Everything is picked by hash, never by the run's own dice. Cycles back to sim.ts are `import type` only.
import type { Npc, SimState } from './sim';
import { CITY, type District } from './city';
import { N_, t } from './i18n';
import { hash } from './props';
import { doorOf, toast } from './simCore';
import { type Pos, SCALE, dist, doorFacing } from './world';

/** `each`: people with a washday per district. `wash`: minutes a load takes, `rest`: minutes at home before the next one,
 *  `give`: the same for somebody who gives clothes away (all ranges). `reach`: how close (tiles) they put it down. `last`:
 *  no new load leaves home after this hour. `full`: bags that fit beside a container, the rest go through its flap.
 *  `sour`: how long somebody whose laundry you took is wary. `odd`: how long taking a bag looks odd (a quick grab, so less
 *  than rummaging in a bin). `pause`: how long they stand there after putting one down. */
export const LAUNDRY = { each: 16, wash: [60, 150], rest: [20, 90], give: [120, 360], reach: 3, last: 20, full: 4, sour: 180, odd: 12, pause: 4 } as const;
/** Where a load is: on the way to the drop-off, being washed, being fetched, on the way home, put away, the next one packed. */
export type Leg = 'drop' | 'wash' | 'fetch' | 'home' | 'rest' | 'pack';
/** Somebody's washday: which drop-off of their district they use, and until when a wait lasts. */
export type Washday = { site: number; leg: Leg; until: number };
/** `bags`: the middle of the pile. `stand`: where people put theirs down. */
export type DropOff = { kind: 'store' | 'container'; cell: Pos; bags: Pos; stand: Pos };
/** A bag's owner by id, or nobody's: given away, or forgotten. */
export const NOBODY = -1;

const sites = new WeakMap<District, DropOff[]>();
/** A district's drop-offs: beside every laundromat's door, and in front of every clothes container. */
export function dropOffs(d: District): DropOff[] {
  const hit = sites.get(d);
  if (hit) return hit;
  const out: DropOff[] = [], g = d.grid, rows = g.rows, near = (x: number, y: number) => g.nearestWalkable({ x: Math.round(x), y: Math.round(y) });
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    if (rows[y][x] === 'K') out.push({ kind: 'container', cell: { x, y }, bags: near(x * SCALE + 4, y * SCALE + 6), stand: near(x * SCALE + 6, y * SCALE + 7) });
    if (rows[y][x] !== 'd') continue;
    const f = doorFacing(rows, x, y);
    if (!f || rows[y - f[1]]?.[x - f[0]] !== 'l') continue;
    // Out of the door and one step aside, against the wall, so the way in stays free.
    const at = (off: number, side: number) => near((x + 0.5 + f[0] * off) * SCALE - 0.5 + Math.abs(f[1]) * side, (y + 0.5 + f[1] * off) * SCALE - 0.5 + Math.abs(f[0]) * side);
    out.push({ kind: 'store', cell: { x, y }, bags: at(0.72, 3), stand: at(0.95, 1) });
  }
  sites.set(d, out);
  return out;
}

/** Out in the street with a full bag. */
export const carrying = (n: Npc) => n.laundry?.leg === 'drop' || n.laundry?.leg === 'home';
/** Where their laundry takes them now, or null when it can wait. */
export function laundryGoal(n: Npc): Pos | null {
  const w = n.laundry;
  if (!w || w.leg === 'wash' || w.leg === 'rest') return null;
  return w.leg === 'home' || w.leg === 'pack' ? doorOf(n) : dropOffs(CITY[n.district])[w.site].stand;
}
/** The bags standing at a drop-off, by owner. */
export const bagsAt = (s: SimState, d: number, site: number): number[] => s.laundry?.[d]?.[site] ?? [];

const roll = (s: SimState, n: Npc, salt: number) => hash(s.rng0 % 100003, n.district * 97 + n.id, 700 + salt);
const range = (s: SimState, n: Npc, [a, b]: readonly [number, number]) => a + Math.floor(roll(s, n, Math.floor(s.t)) * (b - a));

/** Deal out the washdays: each drop-off gets people who live nearest to it, in turn. One of them sets off close to where you
 *  start, so a new run can always begin with a change of clothes. */
export function startLaundry(s: SimState) {
  s.laundry = s.people.map((ns, d) => {
    const drops = dropOffs(CITY[d]), free = ns.filter((n) => !n.staff && !n.fixer && !n.contact && !n.informant), piles: number[][] = drops.map(() => []);
    // Twice as many wash as give away.
    const turns = drops.flatMap((q, i) => (q.kind === 'store' ? [i, i] : [i]));
    for (let i = 0; turns.length && free.length && i < LAUNDRY.each; i++) {
      const site = turns[i % turns.length], far = (n: Npc) => dist(doorOf(n), drops[site].stand);
      const n = free.reduce((a, b) => (far(b) < far(a) ? b : a));
      free.splice(free.indexOf(n), 1);
      n.laundry = { site, leg: 'drop', until: 0 };
    }
    return piles;
  });
  for (let d = 0; d < s.people.length; d++) settleLaundry(s, d);
  const S = CITY[s.d].streets, off = (p: Pos) => Math.abs(dist(p, s.runner.pos) - 14), first = s.npcs.find((n) => n.laundry);
  if (!first) return;
  const at = S.reduce((a, b) => (off(b) < off(a) ? b : a)), drops = dropOffs(CITY[s.d]);
  const site = drops.reduce((a, q, i) => (dist(q.stand, at) < dist(drops[a].stand, at) ? i : a), 0), pile = s.laundry[s.d];
  for (const p of pile) { const i = p.indexOf(first.id); if (i >= 0) p.splice(i, 1); }
  first.laundry = { site, leg: 'drop', until: 0 };
  first.pos = CITY[s.d].grid.nearestWalkable(at); first.path = [];
}

/** Put a district in the middle of its washday: at the start, and when you come back after `AWAY` minutes. */
export function settleLaundry(s: SimState, d: number) {
  const g = CITY[d].grid, drops = dropOffs(CITY[d]), h = Math.floor(s.t / 60) % 24;
  if (!s.laundry?.[d]) return;
  const piles: number[][] = (s.laundry[d] = drops.map((q) => (q.kind === 'store' ? [NOBODY] : [NOBODY, NOBODY])));
  for (const n of s.people[d]) {
    const w = n.laundry;
    if (!w) continue;
    const q = drops[w.site], r = roll(s, n, 1 + Math.floor(s.t)), k = roll(s, n, 2 + Math.floor(s.t));
    w.leg = r < 0.5 ? 'drop' : q.kind === 'store' ? (r < 0.75 ? 'wash' : 'home') : 'rest';
    w.until = s.t + Math.floor(k * (w.leg === 'wash' ? LAUNDRY.wash[1] : LAUNDRY.rest[1]));
    if (w.leg === 'wash') piles[w.site].push(n.id);
    // On the way: somewhere along it.
    if (carrying(n) && h >= 7 && h < 22) { const a = doorOf(n), b = q.stand; n.pos = g.nearestWalkable({ x: Math.round(a.x + (b.x - a.x) * k), y: Math.round(a.y + (b.y - a.y) * k) }); n.path = []; }
  }
}
/** Away from a district this long, its laundry has moved on. */
export const AWAY = 60;

/** They have got where their laundry takes them, or a wait is over: on to the next leg. */
export function runLaundry(s: SimState, n: Npc) {
  const w = n.laundry;
  if (!w || !s.laundry) return;
  const next = (leg: Leg, until = 0) => { w.leg = leg; w.until = until; n.path = []; };
  if (w.leg === 'wash') { if (s.t >= w.until) next('fetch'); return; }
  if (w.leg === 'rest') { if (s.t >= w.until && Math.floor(s.t / 60) % 24 < LAUNDRY.last) next('pack'); return; }
  const q = dropOffs(CITY[n.district])[w.site];
  if (dist(n.pos, laundryGoal(n)!) > LAUNDRY.reach) return;
  const pile = s.laundry[n.district][w.site];
  n.idleUntil = s.t + LAUNDRY.pause;
  if (w.leg === 'drop') {
    if (q.kind === 'store') { pile.push(n.id); next('wash', s.t + range(s, n, LAUNDRY.wash)); }
    else { if (pile.length < LAUNDRY.full) pile.push(NOBODY); next('rest', s.t + range(s, n, LAUNDRY.give)); }
  } else if (w.leg === 'fetch') {
    const i = pile.indexOf(n.id);
    if (i >= 0) { pile.splice(i, 1); next('home'); return; }
    // You took it.
    n.suspiciousUntil = Math.max(n.suspiciousUntil, s.t + LAUNDRY.sour);
    toast(s, t('🧺 Somebody came for their laundry, and it is gone. They are wary now.'), n.pos, { kind: 'npc', id: n.id }, t('Hey, where is my laundry?'));
    next('rest', s.t + range(s, n, LAUNDRY.rest));
  } else if (w.leg === 'home') next('rest', s.t + range(s, n, LAUNDRY.rest));
  else next('drop');
}
/** Their bag is empty: no more to carry for `mins`. */
export function emptyBag(s: SimState, n: Npc, mins: number) { if (n.laundry) { n.laundry.leg = 'rest'; n.laundry.until = s.t + mins; n.path = []; } }
/** Every morning the containers are emptied, and somebody has forgotten a bag at each laundromat. */
export function collectLaundry(s: SimState) {
  s.laundry?.forEach((piles, d) => dropOffs(CITY[d]).forEach((q, i) => { piles[i] = q.kind === 'container' ? [NOBODY] : piles[i].includes(NOBODY) ? piles[i] : [NOBODY, ...piles[i]]; }));
}
/** The drop-offs here with a bag to take, as things to use. */
export const bagSpots = (s: SimState) => dropOffs(CITY[s.d]).flatMap((q, i) => (bagsAt(s, s.d, i).length ? [{ ...q, site: i }] : []));
/** Take the bag on top. Nobody's go first at a laundromat, so an owner is only robbed once those are gone. */
export function takeBag(s: SimState, at: Pos): 'store' | 'container' | null {
  const q = bagSpots(s).find((x) => dist(x.bags, at) < 2);
  if (!q) return null;
  const pile = s.laundry![s.d][q.site], i = pile.indexOf(NOBODY);
  pile.splice(i >= 0 ? i : pile.length - 1, 1);
  return q.kind;
}
/** What witnesses say you were doing. */
export const TAKING = N_('taking somebody\'s laundry');
