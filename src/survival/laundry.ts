// The city's laundry (decision 216). People with a washday carry a net bag from home to a drop-off: a laundromat, where it
// is washed and they fetch it again, or a clothes container, where it goes through the flap for good. Nothing is left in the
// street: only one bag at a time stands on a laundromat's floor, for its owner or for you. Rules only; render.ts draws the
// bags, flow.ts offers them.
// Everything is picked by hash, never by the run's own dice. Cycles back to sim.ts are `import type` only.
import type { Npc, SimState } from './sim';
import { CITY, type District } from './city';
import { N_, t } from './i18n';
import { hash } from './props';
import { doorOf, toast } from './simCore';
import { type Pos, SCALE, cellOf, dist } from './world';

/** `each`: people with a washday per district. `wash`: minutes a load takes, `rest`: minutes at home before the next one,
 *  `give`: the same for somebody who gives clothes away (all ranges). `reach`: how close (tiles) they put it down. `last`:
 *  no new load leaves home after this hour. `sour`: how long somebody whose laundry you took is wary. `odd`: how long taking a bag looks odd (a quick grab, so less
 *  than rummaging in a bin). `pause`: how long they stand there after putting one down. */
export const LAUNDRY = { each: 16, wash: [60, 150], rest: [20, 90], give: [120, 360], reach: 3, last: 20, sour: 180, odd: 12, pause: 4 } as const;
/** Where a load is: on the way to the drop-off, being washed, being fetched, on the way home, put away, the next one packed. */
export type Leg = 'drop' | 'wash' | 'fetch' | 'home' | 'rest' | 'pack';
/** Somebody's washday: which drop-off of their district they use, and until when a wait lasts. `out`: their bag is the one
 *  standing on the laundromat's floor, not in a machine. */
export type Washday = { site: number; leg: Leg; until: number; out?: boolean };
/** `cell`: the room, or the container. `stand`: where people hand in their load. `bag`: where a laundromat's one bag stands. */
export type DropOff = { kind: 'store' | 'container'; cell: Pos; stand: Pos; bag: Pos };
/** The bag's owner by id, or nobody's: forgotten. */
export const NOBODY = -1;

const sites = new WeakMap<District, DropOff[]>();
/** A district's drop-offs: inside every laundromat, and in front of every clothes container. */
export function dropOffs(d: District): DropOff[] {
  const hit = sites.get(d);
  if (hit) return hit;
  const out: DropOff[] = [], g = d.grid, rows = g.rows, near = (x: number, y: number) => g.nearestWalkable({ x: Math.round(x), y: Math.round(y) });
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const at = (u: number, v: number) => near(x * SCALE + u, y * SCALE + v);
    if (rows[y][x] === 'K') out.push({ kind: 'container', cell: { x, y }, stand: at(6, 7), bag: at(6, 7) });
    // On the free strip before the folding bench (props.ts INTERIOR), where the camera sees it over the low front wall.
    if (rows[y][x] === 'l') out.push({ kind: 'store', cell: { x, y }, stand: at(2, 6), bag: at(3, 6) });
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
/** Whose bag stands on the floor of a laundromat, or null when there is none. */
export const bagAt = (s: SimState, d: number, site: number): number | null => s.laundry?.[d]?.[site] ?? null;

const roll = (s: SimState, n: Npc, salt: number) => hash(s.rng0 % 100003, n.district * 97 + n.id, 700 + salt);
const range = (s: SimState, n: Npc, [a, b]: readonly [number, number]) => a + Math.floor(roll(s, n, Math.floor(s.t)) * (b - a));

/** Deal out the washdays: each drop-off gets people who live nearest to it, in turn. One of them sets off close to where you
 *  start, so a new run can always begin with a change of clothes. */
export function startLaundry(s: SimState) {
  s.laundry = s.people.map((ns, d) => {
    const drops = dropOffs(CITY[d]), free = ns.filter((n) => !n.staff && !n.fixer && !n.contact && !n.informant);
    // Twice as many wash as give away.
    const turns = drops.flatMap((q, i) => (q.kind === 'store' ? [i, i] : [i]));
    for (let i = 0; turns.length && free.length && i < LAUNDRY.each; i++) {
      const site = turns[i % turns.length], far = (n: Npc) => dist(doorOf(n), drops[site].stand);
      const n = free.reduce((a, b) => (far(b) < far(a) ? b : a));
      free.splice(free.indexOf(n), 1);
      n.laundry = { site, leg: 'drop', until: 0 };
    }
    return drops.map(() => null);
  });
  for (let d = 0; d < s.people.length; d++) settleLaundry(s, d);
  const S = CITY[s.d].streets, off = (p: Pos) => Math.abs(dist(p, s.runner.pos) - 14), first = s.npcs.find((n) => n.laundry);
  if (!first) return;
  const at = S.reduce((a, b) => (off(b) < off(a) ? b : a)), drops = dropOffs(CITY[s.d]);
  const site = drops.reduce((a, q, i) => (dist(q.stand, at) < dist(drops[a].stand, at) ? i : a), 0), floor = s.laundry[s.d];
  if (first.laundry!.out) floor[first.laundry!.site] = NOBODY;
  first.laundry = { site, leg: 'drop', until: 0 };
  first.pos = CITY[s.d].grid.nearestWalkable(at); first.path = [];
}

/** Put a district in the middle of its washday: at the start, and when you come back after `AWAY` minutes. */
export function settleLaundry(s: SimState, d: number) {
  const g = CITY[d].grid, drops = dropOffs(CITY[d]), h = Math.floor(s.t / 60) % 24;
  if (!s.laundry?.[d]) return;
  const floor: (number | null)[] = (s.laundry[d] = drops.map((q) => (q.kind === 'store' ? NOBODY : null)));
  for (const n of s.people[d]) {
    const w = n.laundry;
    if (!w) continue;
    const q = drops[w.site], r = roll(s, n, 1 + Math.floor(s.t)), k = roll(s, n, 2 + Math.floor(s.t));
    w.leg = r < 0.5 ? 'drop' : q.kind === 'store' ? (r < 0.75 ? 'wash' : 'home') : 'rest';
    w.until = s.t + Math.floor(k * (w.leg === 'wash' ? LAUNDRY.wash[1] : LAUNDRY.rest[1]));
    w.out = w.leg === 'wash' && floor[w.site] === NOBODY;
    if (w.out) floor[w.site] = n.id;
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
  const floor = s.laundry[n.district];
  n.idleUntil = s.t + LAUNDRY.pause;
  if (w.leg === 'drop') {
    // The first one leaves their bag on the floor; while it stands there, the next loads go straight into a machine.
    w.out = q.kind === 'store' && floor[w.site] === null;
    if (w.out) floor[w.site] = n.id;
    if (q.kind === 'store') next('wash', s.t + range(s, n, LAUNDRY.wash)); else next('rest', s.t + range(s, n, LAUNDRY.give));
  } else if (w.leg === 'fetch') {
    const mine = floor[w.site] === n.id;
    if (mine) floor[w.site] = null;
    if (mine || !w.out) { w.out = false; next('home'); return; }
    w.out = false;
    // You took it.
    n.suspiciousUntil = Math.max(n.suspiciousUntil, s.t + LAUNDRY.sour);
    toast(s, t('🧺 Somebody came for their laundry, and it is gone. They are wary now.'), n.pos, { kind: 'npc', id: n.id }, t('Hey, where is my laundry?'));
    next('rest', s.t + range(s, n, LAUNDRY.rest));
  } else if (w.leg === 'home') next('rest', s.t + range(s, n, LAUNDRY.rest));
  else next('drop');
}
/** Their bag is empty: no more to carry for `mins`. */
export function emptyBag(s: SimState, n: Npc, mins: number) { if (n.laundry) { n.laundry.leg = 'rest'; n.laundry.until = s.t + mins; n.path = []; } }
/** Every morning somebody has forgotten a bag at each laundromat, if none stands there already. */
export function collectLaundry(s: SimState) {
  s.laundry?.forEach((floor, d) => dropOffs(CITY[d]).forEach((q, i) => { if (q.kind === 'store') floor[i] ??= NOBODY; }));
}
/** The laundromats here with a bag to take, as things to use. */
export const bagSpots = (s: SimState) => dropOffs(CITY[s.d]).flatMap((q, i) => { const owner = bagAt(s, s.d, i); return owner === null ? [] : [{ ...q, site: i, owner }]; });
/** The bag you could take from here: you have to be in the room with it. */
export const bagHere = (s: SimState, p: Pos) => bagSpots(s).find((q) => { const c = cellOf(p); return c.x === q.cell.x && c.y === q.cell.y; }) ?? null;
/** Take it; false when it is already gone. */
export function takeBag(s: SimState, at: Pos): boolean {
  const q = bagHere(s, at);
  if (q) s.laundry![s.d][q.site] = null;
  return !!q;
}
/** What witnesses say you were doing. */
export const TAKING = N_('taking somebody\'s laundry');
