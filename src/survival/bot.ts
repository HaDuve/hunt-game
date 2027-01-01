// A bot that plays the survival sim like a decent but imperfect human, for balance runs.
// It only uses what a player can see: tiles in view, its own needs, the clock, and the HUD.
import { askable, besideThem, carrier, errandGoal, errandTalk, reply, swapping } from './bagSwap';
import { HIDES, PLACE, atHand, beam, coming, cover, shaded, sweepReply, tapSweep } from './bugHunt';
import { tailReply, tailTalk } from './tail';
import { heistTalk } from './tapes';
import { sayNow } from './talkNow';
import { COVER, answer, canExplain, comingOver, listener } from './cover';
import { actNow } from './streetBot';
import { pickSkill, runSummary, skillOffer } from './rpg';
import {
  defaultSetup,  Action, shardsNeeded, DISGUISED_RANGE, seesHunter, Joker, Npc, revealing, districtLight, nightK, torchOn, SimState, rumoured, spotsNear, spotWait, fenceHop, SpotVerb, pickJoker, skipDraft, deckFull, queueUpload, runUpload, exitOpen, doorLead, grid, hour, huntersHere, mood, newSim, outOfCharacter, queue, tick, START, DAY, SURVIVE_DAYS, outfitKnown,
  boothDoor, serving, MIN_PER_SEC, FAST_FF, safeAsleep, onRoof, roofOptions, roofHeat, peek, streetSide,
  bagReady, hunterWatching, cupComing, roomOffers, getOff, inChase, boardStage, loopOrder, loopPace, loopRisk, NEED_OK,
  setSprint, blackoutWorks, jokerWait, stationTop,
} from './sim';
import { markOf, takeStep } from './flow';
import { bagSpots } from './laundry';
import { linesOut, washLines } from './washline';
import { roadsShut } from './simCore';
import { CITY, District, GATE_CELL, Side } from './city';
import { RunSetup } from './meta';
import { hqSlot } from './hq';
import { HUNTER_VIEW, Pos, cellOf, centre, dist } from './world';

export type Loop =
  | 'copy' | 'drink' | 'bin' | 'askFood' | 'askWater' | 'chat' | 'loyal' | 'couch' | 'roughSleep'
  | 'clue' | 'escape' | 'spotted' | 'questioned' | 'calledIn' | 'flee' | 'refused' | 'wokenByHunter'
  | 'walkTravel' | 'lift' | 'subway' | 'van' | 'tracked'
  | 'hop' | 'hide' | 'fakeTip' | 'notices' | 'clothes' | 'leftovers' | 'shopTap'
  | 'cup' | 'soup' | 'shelterBed' | 'dryer' | 'browse' | 'nap'
  | 'ping' | 'pingFired' | 'joker' | 'jReveal' | 'jDecoy' | 'jBlackout' | 'jSmoke' | 'jScan' | 'jSafehouse' | 'jRegen';
const LOOPS: Loop[] = ['copy', 'drink', 'bin', 'askFood', 'askWater', 'chat', 'loyal', 'couch', 'roughSleep', 'clue', 'escape', 'spotted', 'questioned',
  'calledIn', 'flee', 'refused', 'wokenByHunter', 'walkTravel', 'lift', 'subway', 'van', 'tracked',
  'hop', 'hide', 'fakeTip', 'notices', 'clothes', 'leftovers', 'shopTap', 'cup', 'soup', 'shelterBed', 'dryer', 'browse', 'nap', 'ping', 'pingFired', 'joker', 'jReveal', 'jDecoy', 'jBlackout', 'jSmoke', 'jScan', 'jSafehouse', 'jRegen'];
export type RunStats = { rpg?: ReturnType<typeof runSummary>;
  seed: number; result: 'win' | 'caught' | 'collapsed' | 'late' | 'timeout'; cause: string; day: number; minutes: number;
  loops: Record<Loop, number>;
  /** Every loop event with its game time, to measure how often you survive the hours after it. */
  events: { loop: Loop; t: number }[];
  /** Game minutes with a hunter chasing you, per day. */
  chaseMin: number[];
  /** Real seconds the run takes at 1× with the app's fast-forward (safely asleep FAST_FF×, trips TRANSIT_MS). */
  realSec: number;
  /** Hunter checks of your part and how many you passed (acting in the normal game, street.ts). */
  checks?: { seen: number; passed: number };
  log: string[];
};

/** Per-district spot lists, cached per layout (the city is rebuilt every run). */
const per = (f: (c: District) => Pos[]): Pos[][] => {
  const m = new Map<object, Pos[]>();
  return new Proxy([] as Pos[][], { get: (_, k) => { const c = CITY[Number(k)]; let v = m.get(c.grid); if (!v) { v = f(c); m.set(c.grid, v); } return v; } });
};
const FOUNTAINS = per((c) => c.grid.spots('F'));
const BINS = per((c) => c.grid.spots('b'));
const BENCHES = per((c) => c.grid.spots('B'));
const BEDS = per((c) => [...c.grid.spots('B'), ...c.grid.spots('P')]);
const PHONES = per((c) => c.grid.spots('T').map((p) => boothDoor(c.grid, p)));
const BOARDS = per((c) => c.grid.spots('N'));
const SHOPS = per((c) => c.grid.spots('i'));
const CAFES_IN = per((c) => c.grid.spots('c'));
const SHELTERS = per((c) => c.grid.spots('z'));
const LAUNDRIES = per((c) => c.grid.spots('l'));
const CAFES = per((c) => c.grid.spots('C'));
const FENCES = per((c) => c.grid.cells('f'));

type Mind = {
  rng: number; nextThink: number; seenClues: Map<number, Pos>; goal: string; explore: Pos | null;
  friends: Map<number, number>; // npc id -> successful chats we think we had
  lastSeen: Map<number, { pos: Pos; t: number; alert: boolean; seen: boolean }>;
  district: number; arrivedAt: number; readBoard: boolean; pingSeen: number;
  force?: Joker | 'none'; granted: number;
  /** The talk under way: with whom, since when, and the district they mean to get to next. */
  talk: number; talkAt: number; want: number;
};

function r01(m: Mind) {
  m.rng = (m.rng * 1664525 + 1013904223) >>> 0;
  return m.rng / 4294967296;
}

const visibleNpcs = (s: SimState) => {
  const g = grid(s), v = g.fov(s.runner.pos);
  return s.npcs.filter((n) => v.has(g.key(n.pos)));
};
const nearest = <T extends { pos: Pos }>(from: Pos, xs: T[]) => xs.slice().sort((a, b) => dist(a.pos, from) - dist(b.pos, from))[0];
const nearestPos = (from: Pos, xs: Pos[]) => xs.slice().sort((a, b) => dist(a, from) - dist(b, from))[0];

/** Hunters the player can see on screen, and whether one is closing in. */
function threat(s: SimState, m: Mind) {
  const g = grid(s), v = g.fov(s.runner.pos);
  // Revealed hunters (📡 joker) help pick where to hide, but only ones in sight make you run.
  for (const h of huntersHere(s)) {
    const seen = v.has(g.key(h.pos)) || seesHunter(s, h);
    const prev = m.lastSeen.get(h.id);
    if (seen) m.lastSeen.set(h.id, { pos: { ...h.pos }, t: s.t, alert: h.mode !== 'patrol', seen });
    // Keep the memory of a hunter you actually saw; only add revealed ones you haven't.
    else if (revealing(s) && !(prev?.seen && s.t - prev.t < 8)) m.lastSeen.set(h.id, { pos: { ...h.pos }, t: s.t, alert: h.mode !== 'patrol', seen: false });
  }
  // Players remember where they last saw a hunter for a few minutes.
  const close = [...m.lastSeen.values()].filter((h) => h.seen && s.t - h.t < 8 && (h.alert || dist(h.pos, s.runner.pos) < (outOfCharacter(s) ? HUNTER_VIEW + 5 : DISGUISED_RANGE - 1)));
  return { close };
}

/** Pick a tile far from every hunter and out of their sight. */
function hideSpot(s: SimState, m: Mind): Pos {
  let best = s.runner.pos, score = -1;
  const nk = nightK(s.t), light = districtLight(s.d, s.t).map, W = grid(s).W;
  for (let i = 0; i < 60; i++) {
    const F = grid(s).FLOOR;
    const p = F[Math.floor(r01(m) * F.length)];
    if (dist(p, s.runner.pos) > 50 || grid(s).cellAt(p) === 'G') continue;
    const hs = [...m.lastSeen.values()].map((h) => h.pos);
    if (!hs.length) return best;
    const dh = Math.min(...hs.map((h) => dist(h, p)));
    // Run away from them, not past them.
    const r = s.runner.pos;
    const away = hs.every((h) => (p.x - r.x) * (h.x - r.x) + (p.y - r.y) * (h.y - r.y) < 0);
    // At night, players head for the dark (decision 99).
    const dark = nk > 0 ? 25 * nk * (1 - light[Math.floor(p.y) * W + Math.floor(p.x)]) : 0;
    const sc = dh - (hs.some((h) => grid(s).lineOfSight(h, p)) ? 30 : 0) + (away ? 40 : 0) - dist(p, s.runner.pos) * 0.2 + dark;
    if (sc > score) { score = sc; best = p; }
  }
  return best;
}

const willing = (s: SimState, n: Npc) => ['friendly', 'loyal', 'neutral', 'tired'].includes(mood(s, n));

function think(s: SimState, m: Mind, stats: RunStats) {
  const r = s.runner;
  const N = r.needs;
  const h = hour(s.t);
  const night = h >= 21 || h < 6;
  const set = (goal: string, a: Action) => { m.goal = goal; queue(s, a); };
  // On the metro's loop: off where they were headed, or before the ticket checks get likely.
  if (s.travel) {
    if (s.travel.loop && (s.travel.to === m.want || (loopRisk(s) ?? 0) >= 0.2)) getOff(s);
    return;
  }
  // Asked who they are (cover.ts): a player gets most answers right. And a phone in somebody's hand is worth a word, if they stand close.
  if (s.cover) { if (s.cover.phase === 'ask' && s.t > s.cover.until - COVER.answer + 10) { const right = r01(m) < 0.85, i = s.cover.answers.findIndex((x) => x.fits === right); answer(s, Math.max(0, i)); } return; }
  // A friend with a favour, or somebody in the park (bagSwap.ts): yes to the friend, and most times they notice the wrong answer.
  if (errandTalk(s)) { if (r01(m) < 0.15) reply(s, s.errand!.phase === 'brief' || (s.errand!.cast.find((x) => x.npc === s.errand!.with)!.role === 'bag') !== (r01(m) < 0.1) ? 0 : 1); return; }
  // A friend with a drone after them (tail.ts): they stand still and say yes, and then stay close behind it, on the side it doesn't look at.
  if (s.tail?.phase === 'come' || s.tail?.phase === 'brief') { if (r.queue.length || r.path.length) queue(s, { kind: 'walk', to: { ...r.pos } }); if (tailTalk(s) && r01(m) < 0.15) tailReply(s, 0); return; }
  // A bug in a friend's home (bugHunt.ts): out of the light, else to where the phone beats fastest, with a wrong look now and then.
  if (s.sweep?.phase === 'ask' || s.sweep?.phase === 'found') { if (r01(m) < 0.15) sweepReply(s, s.sweep.phase === 'found' && r01(m) < 0.5 ? 1 : 0); return; }
  if (s.sweep?.phase === 'out') return;
  if (s.sweep?.phase === 'hunt') {
    const e = s.sweep, l = beam(s), hot = coming(s) > 0.3 && !shaded(e.me, e.win);
    if (e.look) { if (hot && l) tapSweep(s, cover(e)); return; }
    if (hot) { if (!e.way.length) tapSweep(s, cover(e)); return; }
    if (coming(s) || e.way.length) return;
    const k = atHand(e), aim = r01(m) < 0.02 ? HIDES[Math.floor(r01(m) * HIDES.length)] : e.bug;
    if (k && (k === e.bug || r01(m) < 0.01)) { sweepReply(s, 0); return; }
    tapSweep(s, aim === 'robot' ? e.robot : PLACE[aim].at);
    return;
  }
  if (s.tail && tailTalk(s)) { if (r01(m) < 0.15) tailReply(s, 0); return; }
  if (s.tail) {
    const { drone, back, blink } = s.tail, f = s.npcs[s.tail.npc].pos, a = Math.atan2(f.y - drone.y, f.x - drone.x) + (back === blink ? Math.PI : 0), own = s.tail.phase === 'free', to = own ? { ...f } : grid(s).nearestWalkable({ x: drone.x + Math.cos(a) * 4, y: drone.y + Math.sin(a) * 4 });
    if (dist(to, r.pos) > (own ? 3 : 1)) { m.goal = 'tail'; queue(s, { kind: 'walk', to }); }
    return;
  }
  if (heistTalk(s)) { if (r01(m) < 0.15) sayNow(s, 0); return; }
  if (swapping(s) !== null) return;
  const hears = listener(s);
  if (hears && dist(hears.pos, r.pos) < 8 && !comingOver(s, hears) && r01(m) < 0.6 && takeStep(s, { kind: 'npc', id: hears.id })) return;
  const talk = (n: Npc) => { m.goal = 'talk'; m.talk = n.id; m.talkAt = s.t; if (takeStep(s, { kind: 'npc', id: n.id })) stats.loops.chat++; };
  const busyWith = (goal: string) => m.goal === goal && (r.queue.length > 0 || r.sleep);

  const g = grid(s), d = s.d;
  if (m.district !== d) { m.district = d; m.seenClues.clear(); m.lastSeen.clear(); m.arrivedAt = s.t; m.readBoard = false; }
  for (const [k, c] of [...m.seenClues]) if (!s.clues.some((x) => x.d === d && x.at.x === c.x && x.at.y === c.y)) m.seenClues.delete(k);
  const v = g.fov(r.pos);
  for (const c of s.clues) if (c.d === d && v.has(g.key(c.at))) m.seenClues.set(g.key(c.at), c.at);

  // Jokers: draft the first offer, and use them when they obviously help.
  // Joker test: keep one of the forced joker in hand, refilled 4h after each use.
  if (m.force && m.force !== 'none' && !s.jokers.length && s.t - m.granted > 240) { s.jokers.push(m.force); m.granted = s.t; }
  // Level-ups: take the first skill on offer, like a player who taps through.
  while (s.rpg && s.rpg.picks > 0 && skillOffer(s)) pickSkill(s, 0);
  if (s.draft) {
    if (m.force === 'none') s.draft = null;
    else if (m.force) s.draft = null;
    // Like a player who reads the cards: chase-breakers first, then whatever comes first.
    else {
      const best = DRAFT_PREF.find((k) => s.draft!.includes(k)) ?? s.draft[0];
      if (!deckFull(s)) pickJoker(s, best);
      else {
        // Full deck: the new one replaces the hack they'd want least, or they skip it if it's no better.
        const drop = s.jokers.reduce((w, j, i) => (prefRank(j) > prefRank(s.jokers[w]) ? i : w), 0);
        if (prefRank(best) < prefRank(s.jokers[drop])) pickJoker(s, best, drop); else skipDraft(s);
      }
    }
  }
  const use = (j: string) => {
    if (s.upload?.queue.includes(j as Joker)) return true;
    if (!s.jokers.includes(j as Joker) || jokerWait(s, j as Joker) > 0) return false;
    // What ends a chase goes first; the rest of the queue waits its turn.
    const rest = s.upload?.queue ?? [];
    queueUpload(s, CHASE_FIRST.includes(j as Joker) ? [j as Joker, ...rest] : [...rest, j as Joker]);
    stats.loops.joker++;
    const k = ('j' + j[0].toUpperCase() + j.slice(1)) as Loop;
    if (k in stats.loops) { stats.loops[k]++; stats.events.push({ loop: k, t: s.t }); }
    return true;
  };
  const chasers = huntersHere(s).filter((h) => h.mode === 'chase');
  // Sprint for as long as anyone is after you, like a player holding the button down.
  setSprint(s, chasers.length > 0);
  // Nobody after them any more: a chase hack that hasn't landed is called off and stays on the deck.
  if (!chasers.length && s.upload?.queue.some((j) => CHASE_FIRST.includes(j))) queueUpload(s, s.upload.queue.filter((j) => !CHASE_FIRST.includes(j)));
  // A hack needs seconds to upload, so they start it as soon as somebody is after them.
  if (chasers.length) { if (!use('smoke') && !use('flashbang') && !use('adrenaline') && !use('caltrops') && blackoutWorks(s)) use('blackout'); }
  // The owner's QA-round jokers (jokers.ts), played the way a player who reads the card would.
  const nd = r.needs;
  if (Math.min(nd.thirst, nd.hunger) < 30) use('rations');
  if (nd.energy < 25 && !r.sleep) use('pills');
  if (s.wanted >= 2) use('coldtrail');
  if (s.wanted >= 1) use('badge');
  if (outfitKnown(s) && r.look !== 'hacker') use('jacket');
  if (huntersHere(s).some((h) => (h.mode === 'investigate' || h.suspicion > 30) && dist(h.pos, r.pos) < 30)) { use('mask'); use('scanner'); }
  if (s.npcs.filter((n) => n && dist(n.pos, r.pos) < 20).length >= 3) use('gift');
  if (onRoof(s)) { use('dronejam'); use('gloves'); }
  for (const j of ['datatape', 'implant', 'focus', 'coin', 'stash', 'binmap', 'silver', 'coffee', 'springs'] as const) use(j);
  // Hunters searching for you nearby: tap their radios to see where they all are.
  if (huntersHere(s).some((h) => h.mode === 'investigate' && dist(h.pos, r.pos) < 40)) use('reveal');
  // The tracer pinpoints a known signal here, or finds one when no rumour has reached us yet.
  const here = s.clues.find((c) => c.d === d && c.known && c.r > 4) ?? (!s.clues.length && s.exit.d === d && doorLead(s) === 'signal' && s.exit.r! > 4);
  if ((here || (r.clues < shardsNeeded(s) && !s.clues.some((c) => c.known) && s.t - m.arrivedAt > 120)) && !night) use('scan');
  // A ping coming and nowhere safe to be: go off the grid.
  if (s.ping.warned && !r.sleep) use('regen');
  // Roofs (decision 174): up there only to break a chase. Come down by the
  // nearest way once it's quiet, or before the drones come.
  if (onRoof(s)) {
    if (r.current || r.stun || busyWith('roof')) return;
    const after = huntersHere(s).filter((h) => h.mode === 'chase' || h.climb || ((h.z ?? 0) === 1 && dist(h.pos, r.pos) < 16));
    if (!after.length && roofHeat(s) < 0.15) return;
    // Away from whoever is after you: the way down that lands furthest from them.
    const ways = roofOptions(s, r.pos, Infinity).filter((o) => !o.wait && o.land && (o.verb === 'descend' || o.verb === 'ride'));
    const cost = (o: (typeof ways)[number]) => dist(o.at, r.pos) * 0.5 - (after.length ? Math.min(...after.map((h) => dist(h.pos, o.land!))) * 1.5 : 0);
    const best = ways.sort((a, b) => cost(a) - cost(b))[0];
    if (best) return set('roof', { kind: 'spot', ...best });
    return;
  }
  // Acting in the normal game (street.ts): play a part while a hunter could check you, before thinking of running.
  if (s.street && !r.hiding && !r.sleep && !huntersHere(s).some((x) => x.mode === 'chase')) {
    const act = actNow(s);
    if (act === 'hold') return;
    if (act) { if (!busyWith('act')) set('act', act); return; }
  }
  // 1. Danger: run and hide (players react to hunters on screen).
  const { close } = threat(s, m);
  if (close.length && !(r.sleep?.quality === 'couch') && !r.hiding) {
    if (busyWith('flee') || busyWith('trick')) return;
    stats.loops.flee++;
    stats.events.push({ loop: 'flee', t: s.t });
    // Sometimes a trick nearby: hop a fence, duck into a dumpster out of sight, or phone in a fake tip.
    const chased = huntersHere(s).some((h) => h.mode === 'chase');
    const fence = FENCES[d].map((c) => ({ c, d: dist(centre(c), r.pos) })).filter((x) => x.d < 14).sort((a, b) => a.d - b.d)[0];
    if (fence && r01(m) < 0.5) {
      const opt = fenceHop(s, fence.c);
      if (opt) return set('trick', { kind: 'spot', ...opt });
    }
    // Up a ladder: most hunters follow slower.
    const up = roofOptions(s, r.pos, 10).filter((o) => o.verb === 'climb').sort((a, b) => dist(a.at, r.pos) - dist(b.at, r.pos))[0];
    if (up && r01(m) < 0.35) return set('trick', { kind: 'spot', ...up });
    const phone = nearestPos(r.pos, PHONES[d]);
    if (!chased && phone && dist(phone, r.pos) < 20 && r01(m) < 0.4) return set('trick', { kind: 'spot', at: phone, spot: 'phone', verb: 'tip' });
    const bin = nearestPos(r.pos, BINS[d]);
    const torches = huntersHere(s).some((h) => torchOn(s, h) && dist(h.pos, r.pos) < 30);
    if (!chased && !torches && bin && dist(bin, r.pos) < 10 && r01(m) < 0.25) return set('trick', { kind: 'spot', at: bin, spot: 'bin', verb: 'hide' });
    set('flee', { kind: 'walk', to: hideSpot(s, m) });
    return;
  }
  // Climb out of the dumpster once the coast is clear.
  // Inside (decision 173): dig for scraps without climbing out when hungry; peek over the street side before leaving.
  if (r.hiding) {
    if (r.current) return;
    const dig = r.bin && r.needs.hunger < 60 ? spotsNear(s, r.bin).find((o) => o.verb === 'search' && !o.wait) : undefined;
    if (dig && !close.length) { set('dig', { kind: 'spot', ...dig }); return; }
    if ((!close.length && r01(m) < 0.3) || (!close.length && huntersHere(s).some((h) => torchOn(s, h) && dist(h.pos, r.pos) < 14))) {
      if (r.peek == null && r.bin) { peek(s, streetSide(s, r.bin)); return; }
      set('out', { kind: 'walk', to: r.pos });
    }
    return;
  }
  // Pings: plant a decoy and move off when warned; steer clear of the circle after.
  // A speedhunt's pings give no warning: they move off after each.
  const sh = s.speed?.hunt, pinged = sh && sh.used ? -sh.since - sh.used / 10 : s.ping.warned ? s.ping.next : null;
  if (sh) use('scapegoat');
  if (pinged !== null && m.pingSeen !== pinged) {
    m.pingSeen = pinged;
    use('decoy');
    // Move off, away from hunters we know about.
    const hs = [...m.lastSeen.values()].map((h) => h.pos);
    let best: Pos | null = null, score = -1e9;
    for (let i = 0; i < 40; i++) {
      const p = g.FLOOR[Math.floor(r01(m) * g.FLOOR.length)];
      const dd = dist(p, r.pos);
      if (dd < 40 || dd > 75 || g.cellAt(p) === 'G') continue;
      const sc = hs.length ? Math.min(...hs.map((h) => dist(h, p))) : r01(m);
      if (sc > score) { score = sc; best = p; }
    }
    if (best) { stats.loops.ping++; set('dodge', { kind: 'walk', to: best }); return; }
  }
  // Walking home with a host, or to the safehouse: keep going.
  if (s.escort) return;
  // Night and tired, nobody on you: spend the safehouse for a full reset.
  if (!r.sleep && night && N.energy < 60 && !huntersHere(s).some((h) => h.mode !== 'patrol') && use('safehouse')) return;
  if (busyWith('dodge') && N.thirst > 25 && N.hunger > 20 && N.energy > 15) return;
  if (r.sleep) return; // let sleep run its course

  const people = visibleNpcs(s);
  // Where to next (travel, below): a friend with a car drives you to the pin on your map.
  const heard = CITY.map((c) => c.id).find((x) => rumoured(s, x) > 0);
  const roam = m.readBoard && s.t - m.arrivedAt > 150 ? Object.values(CITY[d].gates)[Math.floor(r01(m) * Object.values(CITY[d].gates).length)] : undefined;
  const want = r.clues >= shardsNeeded(s) ? s.exit.d : rumoured(s, d) ? d : heard ?? roam ?? d;
  m.want = want; s.pin = want !== d ? want : null;
  // Talking: let it run while they are in the mood, take what they share, and ask a friend for a couch or a lift.
  if (m.goal === 'talk' && s.talk?.npc === m.talk) {
    if (r.queue.length) return;
    const n = s.npcs[m.talk], next = markOf(s, { kind: 'npc', id: n.id })?.step.id, been = s.t - m.talkAt;
    const take = next === 'share' ? been > 8 : next === 'couch' ? N.energy < 65 : next === 'lift' ? want !== d : next === 'on' && s.talk.patience > 1;
    if (take && takeStep(s, { kind: 'npc', id: n.id })) return;
    if (s.talk.on && s.talk.patience > 1 && !n.loyal && been < 90) return;
    m.goal = '';
  }
  /** Nearest place of a kind that lets you do it now (cooldowns, night shut-offs, full shelters). */
  const nearOk = (ps: Pos[], verb: SpotVerb) => nearestPos(r.pos, ps.filter((p) => roomOffers(s, verb, p) && spotWait(s, verb, p).wait === 0));
  // 2. Disguise first, and a fresh one once the hunters know this outfit.
  if (r.look === 'hacker' || (outfitKnown(s) && !huntersHere(s).some((h) => h.mode !== 'patrol'))) {
    const bags = people.filter((p) => bagReady(s, p)).map((n) => ({ at: n.pos, a: { kind: 'npc', npc: n.id, verb: 'bag' } as Action }));
    const dryer = nearOk(LAUNDRIES[d], 'dryer'), bin = nearOk(CITY[d].grid.spots('K'), 'swap');
    if (dryer) bags.push({ at: dryer, a: { kind: 'spot', at: dryer, spot: 'laundry', verb: 'dryer' } });
    if (bin) bags.push({ at: bin, a: { kind: 'spot', at: bin, spot: 'clothes', verb: 'swap' } });
    for (const q of bagSpots(s)) bags.push({ at: q.bag, a: { kind: 'spot', at: q.bag, spot: 'bags', verb: 'take' } });
    const rack = nearOk(SHOPS[d], 'shoplift');
    if (rack) bags.push({ at: rack, a: { kind: 'spot', at: rack, spot: 'shop', verb: 'shoplift' } });
    if (linesOut(s.t)) for (const q of washLines(CITY[d])) if (spotWait(s, 'unpeg', q.at).wait === 0) bags.push({ at: q.at, a: { kind: 'spot', at: q.at, spot: 'line', verb: 'unpeg' } });
    const best = bags.sort((a, b) => dist(a.at, r.pos) - dist(b.at, r.pos))[0];
    if (busyWith('copy')) return;
    if (best) { set('copy', best.a); return; }
    // Go where people are (players can guess: cafés, parks, offices).
    if (!busyWith('findPeople')) set('findPeople', { kind: 'walk', to: nearest(r.pos, s.npcs)!.pos });
    return;
  }
  // Looking odd after a stunt: browse a shop to blend back in.
  if (s.t < r.oocUntil - 5) {
    const shop = nearOk(SHOPS[d], 'browse');
    if (shop && dist(shop, r.pos) < 25) { if (!busyWith('browse')) set('browse', { kind: 'spot', at: shop, spot: 'shop', verb: 'browse' }); return; }
  }
  // 3. Thirst.
  if (N.thirst < 45) {
    if (busyWith('thirst')) return;
    const giver = (k: 'water' | 'food', reach: number) => nearest(r.pos, people.filter((p) => willing(s, p) && p.stock[k] > 0 && (p.favourAt ?? 0) <= s.t && !p.staff && !p.fixer && dist(p.pos, r.pos) < reach));
    const n = giver('water', 25);
    if (n && r01(m) < 0.5) return talk(n);
    const f = nearOk(FOUNTAINS[d], 'drink');
    const shop = nearOk(SHOPS[d], 'tap');
    if (shop && (!f || dist(shop, r.pos) < dist(f, r.pos)) && r01(m) < 0.7) return set('thirst', { kind: 'spot', at: shop, spot: 'shop', verb: 'tap' });
    const cin = nearOk(CAFES_IN[d], 'order');
    if (cin && cupComing(s, 'cafeIn', cin) && (!f || dist(cin, r.pos) < dist(f, r.pos)) && (!f || r01(m) < 0.7)) return set('thirst', { kind: 'spot', at: cin, spot: 'cafeIn', verb: 'order' });
    if (!f) { const p2 = giver('water', 99); if (p2) return talk(p2); return; }
    return set('thirst', { kind: 'spot', at: f, spot: 'fountain', verb: 'drink' });
  }
  // 4. Hunger.
  if (N.hunger < 40) {
    if (busyWith('hunger')) return;
    const n = nearest(r.pos, people.filter((p) => willing(s, p) && p.stock.food > 0 && (p.favourAt ?? 0) <= s.t && !p.staff && !p.fixer && dist(p.pos, r.pos) < 30));
    if (n && (N.hunger > 15 || r01(m) < 0.6)) return talk(n);
    const sh = nearOk(SHELTERS[d], 'soup');
    if (sh && dist(sh, r.pos) < 70) return set('hunger', { kind: 'spot', at: sh, spot: 'shelter', verb: 'soup' });
    const cafe = nearestPos(r.pos, CAFES[d]);
    if (cafe && serving(s, 'leftovers') && s.t >= s.cooldown.leftovers && dist(cafe, r.pos) < 60 && r01(m) < 0.6) return set('hunger', { kind: 'spot', at: cafe, spot: 'cafe', verb: 'leftovers' });
    if (N.hunger < 25 || r01(m) < 0.3) return set('hunger', { kind: 'spot', at: nearestPos(r.pos, BINS[d]), spot: 'bin', verb: 'search' });
  }
  // 5. Sleep: a friend's couch if we can get one, else a bench or park.
  if (N.energy < 25 || (night && N.energy < 65)) {
    if (busyWith('sleep')) return;
    const hosting = h >= 20 || h < 6, host = !hosting ? undefined : nearest(r.pos, people.filter((p) => p.stock.couch > 0 && (p.bigAt ?? 0) <= s.t && !p.staff && !p.fixer && ['loyal', 'friendly', 'tired'].includes(mood(s, p))));
    if (host && dist(host.pos, r.pos) < 30) return talk(host);
    const bed = nearOk(SHELTERS[d], 'bed');
    if (bed && dist(bed, r.pos) < 90) return set('sleep', { kind: 'spot', at: bed, spot: 'shelter', verb: 'bed' });
    const loyal = s.npcs.find((p) => p.loyal && p.stock.couch > 0);
    if (loyal && hosting && (loyal.bigAt ?? 0) <= s.t && r01(m) < 0.5) return talk(loyal);
    const L = districtLight(d, s.t).map, W = g.W;
    const b = night
      ? BEDS[d].filter((x) => dist(x, r.pos) < 60).sort((x, y) => (L[Math.floor(x.y) * W + Math.floor(x.x)] - L[Math.floor(y.y) * W + Math.floor(y.x)]) * 40 + dist(x, r.pos) * 0.1 - dist(y, r.pos) * 0.1)[0] ?? nearestPos(r.pos, BEDS[d])
      : nearestPos(r.pos, BEDS[d]);
    if (!b) return;
    return set('sleep', { kind: 'spot', at: b, spot: BENCHES[d].includes(b) ? 'bench' : 'park', verb: 'sleep' });
  }
  // 5b. A bag to fetch: to the park, ask whoever fits, and swap on the bench while nobody looks.
  if (s.errand && !night) {
    const e = s.errand, to = errandGoal(s), them = carrier(s);
    if (them) {
      if (besideThem(s)) { if (!hunterWatching(s)) takeStep(s, { kind: 'npc', id: them.id }); return; }
      if (!busyWith('bag') && takeStep(s, { kind: 'npc', id: them.id })) m.goal = 'bag';
      return;
    }
    if (busyWith('bag')) return;
    if (to) return set('bag', { kind: 'walk', to });
    const fits = e.cast.filter((x) => askable(s, s.npcs[x.npc]) !== null && (r01(m) < 0.1 || !!x.role)), who = fits[Math.floor(r01(m) * fits.length)];
    if (who && takeStep(s, { kind: 'npc', id: who.npc })) m.goal = 'bag';
    return;
  }
  // 6. Exit once it opens, we have the clues and we have found the door.
  if (r.clues >= shardsNeeded(s) && exitOpen(s) && s.exit.d === d && doorLead(s) === 'found') {
    if (!busyWith('exit')) set('exit', { kind: 'spot', at: s.exit.at, spot: 'exit', verb: 'leave' });
    return;
  }
  // Travel: to the exit district once we have the clues, or to where clues are rumoured.
  // No rumour yet (decision 129): after reading the board and some time here, try a neighbouring district.
  // Not in a speedhunt: every way out is shut.
  if (want !== d && !night && !roadsShut(s) && s.t - m.arrivedAt > 20) {
    if (busyWith('travel')) return;
    const here = CITY[d];
    const lifter = nearest(r.pos, people.filter((p) => p.affinity >= 2 && (p.bigAt ?? 0) <= s.t && p.role !== 'cleaner' && !p.staff && !p.fixer && willing(s, p) && dist(p.pos, r.pos) < 25));
    if (lifter && r01(m) < 0.4) return talk(lifter);
    const side = (Object.keys(here.gates) as Side[]).find((k) => here.gates[k] === want);
    if (here.hasVans && r01(m) < 0.15) return set('travel', { kind: 'spot', at: g.spots('V')[0], spot: 'van', verb: 'go' });
    const stop = loopOrder(s).indexOf(want);
    // Like on board: not while a ticket check is likely.
    if (here.hasSubway && stop >= 0 && stop < 3 && (boardStage(s) ?? 0) < 2 && (!side || r01(m) < 0.5)) { use('ticket'); return set('travel', { kind: 'spot', at: stationTop(cellOf(g.spots('S')[0])), spot: 'subway', verb: 'go' }); }
    // Walk: straight there, or to a neighbour on the way.
    const sides = Object.keys(here.gates) as Side[];
    const s2 = side ?? sides[Math.floor(r01(m) * sides.length)];
    return set('travel', { kind: 'spot', at: centre(GATE_CELL[s2]), spot: 'gate', verb: 'go', dest: here.gates[s2] });
  }
  // Top up while things are calm (a careful player does this).
  const topUp = nearOk(FOUNTAINS[d], 'drink');
  if (N.thirst < 60 && topUp && dist(topUp, r.pos) < 25 && !busyWith('thirst'))
    return set('thirst', { kind: 'spot', at: topUp, spot: 'fountain', verb: 'drink' });
  // A notice board nearby: read it once per visit when looking for clues.
  const board = nearestPos(r.pos, BOARDS[d]);
  if (!m.readBoard && r.clues < shardsNeeded(s) && board && dist(board, r.pos) < 40 && !night) {
    if (busyWith('board')) return;
    m.readBoard = true;
    return set('board', { kind: 'spot', at: board, spot: 'board', verb: 'read' });
  }
  // 7. Clues we've seen.
  if (r.clues < shardsNeeded(s) && m.seenClues.size && !night) {
    if (busyWith('clue')) return;
    const c = nearestPos(r.pos, [...m.seenClues.values()]);
    return set('clue', { kind: 'spot', at: c, spot: 'clue', verb: 'pickup' });
  }
  // 7b. Somebody wary wonders who you are: talk it over.
  const asks = people.filter((p) => dist(p.pos, r.pos) < 10 && canExplain(s, p));
  if (asks.length && r01(m) < 0.5 && takeStep(s, { kind: 'npc', id: nearest(r.pos, asks)!.id })) return;
  // 8. Make friends (needed for couches and so people don't talk).
  // Players go back to people who already smile at them (🙂), and are sometimes careless about moods.
  const near = people.filter((p) => dist(p.pos, r.pos) < 25 && !p.loyal && !p.fixer && !p.staff && p.snubUntil <= s.t);
  const pal = r01(m) < 0.15 ? nearest(r.pos, near)
    : nearest(r.pos, near.filter((p) => mood(s, p) === 'friendly')) ?? nearest(r.pos, near.filter((p) => ['neutral', 'tired'].includes(mood(s, p))));
  if (pal && r01(m) < 0.5) {
    talk(pal);
    return;
  }
  // 9. Explore for clues, or loiter.
  if (busyWith('explore')) return;
  const door = r.clues >= shardsNeeded(s) && s.exit.d === d && doorLead(s) === 'signal';
  if (r.clues < shardsNeeded(s) || door || r01(m) < 0.3) {
    // Search the rumoured area of a clue in this district, or of the backdoor once we have the key, else wander.
    const rumour = door ? { hint: s.exit.hint!, r: s.exit.r! } : s.clues.find((c) => c.d === d && c.known);
    const p0 = rumour
      ? g.nearestWalkable({ x: rumour.hint.x + (r01(m) - 0.5) * rumour.r * 2, y: rumour.hint.y + (r01(m) - 0.5) * rumour.r * 2 })
      : g.FLOOR[Math.floor(r01(m) * g.FLOOR.length)];
    // Not into a road-out pocket: walking in far enough sets off for the next district.
    const p = g.cellAt(p0) === 'G' ? g.nearestWalkable({ x: g.W / 2, y: g.H / 2 }) : p0;
    set('explore', { kind: 'walk', to: p });
  }
}

/** Count events from the toasts the game shows. */
function readToasts(s: SimState, from: number, stats: RunStats) {
  const L = stats.loops;
  for (const t of s.toasts) {
    if (t.t < from) continue;
    const before = { ...L };
    countToast(t.text, L);
    for (const k of Object.keys(L) as Loop[]) if (L[k] > before[k]) stats.events.push({ loop: k, t: t.t });
  }
}
function countToast(text: string, L: Record<Loop, number>) {
  {
    const x = text;
    if (x.includes('out of their laundry bag') || x.includes('walk off with a laundry bag')) L.copy++;
    else if (x.includes('your fill from the fountain')) L.drink++;
    else if (x.includes('Found scraps')) L.bin++;
    else if (x.includes('shared some food')) L.askFood++;
    else if (x.includes('gave you water')) L.askWater++;
    else if (x.includes('really like you')) L.loyal++;
    else if (x.includes('crash on their couch')) L.couch++;
    else if (x.includes('You bed down')) L.roughSleep++;
    else if (x.includes('Key shard') || x.includes('Key decrypted')) L.clue++;
    else if (x.includes('been spotted')) L.spotted++;
    else if (x.includes('questioned someone')) L.questioned++;
    else if (x.includes('called the corp')) L.calledIn++;
    else if (x.includes('said no') || x.includes('no time for you') || x.includes('Get lost')) L.refused++;
    else if (x.includes('hunter woke you')) L.wokenByHunter++;
    else if (x.includes('You lost them')) L.escape++;
    else if (x.includes('head out on foot')) L.walkTravel++;
    else if (x.includes('ride along')) L.lift++;
    else if (x.includes('You ride without a ticket')) L.subway++;
    else if (x.includes('between parcels')) L.van++;
    else if (x.includes('tracked you here')) L.tracked++;
    else if (x.includes('Over the fence')) L.hop++;
    else if (x.includes('climb into the dumpster')) L.hide++;
    else if (x.includes('heads off the other way')) L.fakeTip++;
    else if (x.startsWith('📌')) L.notices++;
    else if (x.includes('new outfit')) L.clothes++;
    else if (x.includes('bag of pastries')) L.leftovers++;
    else if (x.includes('tap in the back')) L.shopTap++;
    else if (x.includes('glass of tap water')) L.cup++;
    else if (x.includes('bowl of soup')) L.soup++;
    else if (x.includes('A bed in the shelter')) L.shelterBed++;
    else if (x.includes('forgotten laundry')) L.dryer++;
    else if (x.includes('browse the shelves')) L.browse++;
    else if (x.includes('doze off indoors')) L.nap++;
    else if (x.startsWith('📡 PING')) L.pingFired++;
  }
}

/** Real seconds `minutes` of play take at 1×, the way the app paces them (mobile/src/game/game.ts): asleep somewhere
 *  safe FAST_FF×, a trip a fixed TRANSIT_SEC however long it is, the metro at its own pace. */
export const TRANSIT_SEC = 1.98;
export function realSeconds(s: SimState, minutes: number) {
  if (s.travel?.loop) return minutes / loopPace(s.travel.loop);
  if (s.travel) return (TRANSIT_SEC * minutes) / Math.max(1, s.travel.arrive - s.travel.depart);
  return minutes / (MIN_PER_SEC * (safeAsleep(s) ? FAST_FF : 1));
}
function loop(s: SimState, m: Mind, stats: RunStats, end: number, onTick?: (s: SimState, goal: string) => void) {
  let lastToast = s.t;
  while (!s.result && s.t < end) {
    // A human glances at the screen every few game minutes (about every half second at 1×).
    if (s.t >= m.nextThink || s.runner.queue.length === 0 && !s.runner.sleep) {
      think(s, m, stats);
      m.nextThink = s.t + 3 + r01(m) * 4;
    }
    for (let i = 0; i < 4; i++) {
      tick(s, 0.25);
      if (!s.travel && huntersHere(s).some((h) => h.mode === 'chase')) {
        const di = Math.floor((s.t - START) / DAY);
        stats.chaseMin[di] = (stats.chaseMin[di] ?? 0) + 0.25;
      }
      const sec = realSeconds(s, 0.25);
      stats.realSec += sec;
      runUpload(s, sec);
    }
    onTick?.(s, m.goal);
    readToasts(s, lastToast, stats);
    lastToast = s.t + 1e-9;
  }
}

/** Hacks for a chase: the bot uploads one of these before anything else. */
const CHASE_FIRST: Joker[] = ['smoke', 'flashbang', 'adrenaline', 'caltrops', 'blackout'];
/** The order the bot takes hacks from a draft (the rest: first offered). */
const DRAFT_PREF: Joker[] = ['smoke', 'flashbang', 'regen', 'coldtrail', 'adrenaline', 'decoy', 'blackout', 'caltrops', 'reveal', 'scan', 'mask', 'rations'];
const prefRank = (j: Joker) => { const i = DRAFT_PREF.indexOf(j); return i < 0 ? DRAFT_PREF.length : i; };
/** Joker-by-day lift (decision 105): play normally to the start of each day and keep a copy of the run there. */
export type Snap = { s: SimState; m: Mind };
export function snapshots(seed: number, days: number[]): Map<number, Snap> {
  const out = new Map<number, Snap>();
  const last = Math.max(...days);
  playRun(seed, last, (s) => {
    for (const d of days) if (!out.has(d) && s.t >= START + (d - 1) * DAY && !s.travel && !s.runner.queue.length) out.set(d, structuredClone({ s, m: MIND.get(s)! }));
  });
  return out;
}
/** From a copy, play one day holding `joker` (or nothing); true if you make it to the next morning. */
export function playDay(snap: Snap, joker: Joker | 'none'): { alive: boolean; used: boolean } {
  const { s, m } = structuredClone(snap);
  s.jokers = joker === 'none' ? [] : [joker];
  s.draft = null;
  m.force = 'none';
  const stats: RunStats = { seed: 0, result: 'timeout', cause: '', day: 1, minutes: 0, loops: Object.fromEntries(LOOPS.map((k) => [k, 0])) as Record<Loop, number>, events: [], chaseMin: [], realSec: 0, log: [] };
  const dayEnd = START + Math.ceil((s.t - START + 1) / DAY) * DAY;
  loop(s, m, stats, dayEnd);
  return { alive: !s.result, used: stats.loops.joker > 0 };
}
const MIND = new WeakMap<SimState, Mind>();

export function playRun(seed: number, maxDays = SURVIVE_DAYS + 1, onTick?: (s: SimState, goal: string) => void, force?: Joker | 'none', setup?: RunSetup): RunStats {
  // The game as it is played: with the hunters' HQ, like every run planRun plans (meta.ts).
  const plan = setup ?? defaultSetup(), s = newSim(seed, plan.hq === undefined && !plan.street ? { ...plan, hq: hqSlot(plan.keys, plan.start) } : plan);
  if (force) s.jokers = force === 'none' ? [] : [force];
  const m: Mind = { rng: seed ^ 0x9e3779b9, nextThink: 0, seenClues: new Map(), goal: '', explore: null, friends: new Map(), lastSeen: new Map(), district: -1, arrivedAt: 0, readBoard: false, pingSeen: 0, force, granted: -1e9, talk: -1, talkAt: 0, want: -1 };
  const loops = Object.fromEntries(LOOPS.map((k) => [k, 0])) as Record<Loop, number>;
  const stats: RunStats = { seed, result: 'timeout', cause: '', day: 1, minutes: 0, loops, events: [], chaseMin: [], realSec: 0, log: [] };
  MIND.set(s, m);
  loop(s, m, stats, START + maxDays * DAY + 12 * 60, onTick);
  stats.log = s.toasts.slice(-8).map((t) => `${Math.round(t.t - START)} ${t.text}`);
  stats.log.push(`end look=${s.runner.look} ooc=${s.t < s.runner.oocUntil} wanted=${s.wanted} hunters=${s.hunters.map((h) => h.mode + ':' + Math.round(h.suspicion)).join(',')} goal=${m.goal}`);
  stats.result = s.result ? s.result.kind : 'timeout';
  stats.cause = s.result?.text ?? '';
  stats.minutes = s.t - START;
  stats.day = Math.floor((s.t - START) / DAY) + 1;
  stats.rpg = runSummary(s);
  if (s.street) stats.checks = { seen: s.street.tally.checks, passed: s.street.tally.passes };
  return stats;
}
