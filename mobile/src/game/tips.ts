// First-time tips (decisions 48, 56): what each tip says, and which one the screen should show next.
// Pure reads of the sim and the camera: the Game owns the timing (calm waits, cooldown clock) and the saved
// "seen" set, and asks here which tip fits right now. No React Native, unit-tested through Game (test/game.test.ts).
import { CAT } from '../../../src/survival/names';
import { Cell, Pos, SCALE, centre, dist, roomAt } from '../../../src/survival/world';
import { placeAt, roomCell, doorLead, SimState, SpotKind, SpotOption, grid, huntersHere, nightK, npcInBed, outfitKnown, torchOn } from '../../../src/survival/sim';
import { bagSpots } from '../../../src/survival/laundry';
import { roadsShut } from '../../../src/survival/simCore';
import { linesOut, washLines } from '../../../src/survival/washline';
import { carIn, spotsOf } from '../../../src/survival/corp';
import { View, tileToCell, toScreen } from '../../../src/survival/render';
import { CITY } from '../../../src/survival/city';
import { localize } from '../../../src/survival/i18n';

export type Tip = { icon: string; title: string; text: string };
/** A tip to show, and where on the map it points. */
export type TipPick = { key: string; at: () => Pos };
/** What the player already knows: tips seen (saved), things used this run, and when the last tip closed (ms). */
export type TipMemory = { seen: Set<string>; used: Set<string>; lastAt: number };

export const TIPS: Record<string, Tip> = localize({
  you: { icon: '🕶️', title: 'This is you', text: "Tap to move. Stand by people and things: the sign says what a tap does." },
  hunter: { icon: '🛡️', title: 'Corp hunter', text: 'The longer one watches, the surer they get. Break line of sight, or dress like a local.' },
  npc: { icon: '🙂', title: 'Locals', text: 'Your only allies. Chat first, then they share water, food or a couch.' },
  park: { icon: '🌳', title: 'Park', text: 'A last-resort bed. Sleeping rough draws looks, and every sound wakes you.' },
  bench: { icon: '🪑', title: 'Bench', text: "A hard bed. Behind a garden fence, the street can't see you." },
  bin: { icon: '🗑️', title: 'Dumpster', text: 'Scraps, or a place to vanish. Both look odd.' },
  fountain: { icon: '⛲', title: 'Fountain', text: 'Free water. Thirst gets you first.' },
  cafe: { icon: '☕', title: 'Café', text: 'Leftovers go out the back, mostly after dark.' },
  cafeIn: { icon: '☕', title: 'Café', text: 'Take a table: just another customer.' },
  laundry: { icon: '🧺', title: 'Laundromat', text: 'Forgotten clothes in the dryers. A corner to nap in, out of sight.' },
  bags: { icon: '🧺', title: 'Laundry bag', text: "A new outfit, unless its owner comes back first." },
  library: { icon: '📚', title: 'Library', text: 'Papers and whispers point to shard signals.' },
  shelter: { icon: '🛏️', title: 'Night shelter', text: "Soup at mealtimes. At night, a bed hunters can't reach." },
  shop: { icon: '🏪', title: 'Corner shop', text: 'Walls keep eyes out. Browse a while and nothing about you looks odd.' },
  boutique: { icon: '👕', title: 'Clothes shop', text: 'Steal an outfit that fits in here. Once it is closed, nobody inside sees you do it.' },
  line: { icon: '👕', title: 'Washing line', text: 'At night somebody’s washing hangs here. A new outfit, if nobody sees you take it.' },
  hq: { icon: '🏢', title: 'The hunters’ HQ', text: 'They come in here to eat and rest. Their camera tapes are on a shelf inside.' },
  corpcar: { icon: '🚘', title: 'The hunters’ car', text: 'It drops them off and picks them up. They can see you from inside it.' },
  door: { icon: '🚪', title: 'Doors and gates', text: 'Nobody sees through a closed door.' },
  fence: { icon: '🚧', title: 'Fence', text: 'Run into it to hop over. Anyone who sees you climb remembers your face.' },
  phone: { icon: '☎️', title: 'Phone booth', text: 'Call in a fake sighting and the nearest hunter heads across town.' },
  board: { icon: '📌', title: 'Notice board', text: 'Your crew hides tags in here: a lead to a shard or the backdoor.' },
  clothes: { icon: '👕', title: 'Clothes bin', text: 'A new outfit, no questions. Rummaging looks odd.' },
  gate: { icon: '🛣️', title: 'Road out', text: 'Walk past the sign to go on. Nobody follows unless a hunter sees you go.' },
  subway: { icon: '🚇', title: 'Metro', text: 'The trains run in a circle. Tap to get off, before a ticket check.' },
  van: { icon: '🚚', title: 'Delivery van', text: 'Hide between the parcels. Get off wherever it stops.' },
  rumour: { icon: '📶', title: 'Shard signal', text: 'A shard is broadcasting from in here. Sweep the area on foot.' },
  ping: { icon: '📡', title: "You've been pinged", text: 'Hunters know where you were. Change direction and stay near people.' },
  pingSleep: { icon: '😴', title: 'Pinged in your sleep', text: "They're on their way. Wake up and move, or only sleep behind a door." },
  speedhunt: { icon: '🚧', title: 'Speedhunt', text: 'Every way out is shut, and one hacker gets ping after ping. Is it you? Keep moving.' },
  known: { icon: '👁', title: 'They know your outfit', text: 'Every hunter now spots those clothes from further off. Change them.' },
  joker: { icon: CAT.joker.emoji, title: CAT.joker.Many, text: CAT.joker.blurb },
  clue: { icon: '💾', title: 'Dead drop', text: 'All shards together are the key to the backdoor.' },
  exit: { icon: '🚪', title: 'The backdoor', text: 'Your way out. The door says when it opens. Bring the whole key.' },
  area: { icon: '🚪', title: 'Backdoor area', text: 'The way out is in here somewhere. Look for a steel door.' },
  dark: { icon: '🌑', title: 'The dark', text: 'Out of the light, a hunter has to get close to make you out.' },
  torch: { icon: '🔦', title: 'Flashlight', text: 'In the beam, the dark hides nothing. They sweep it where they lost you.' },
  lid: { icon: '🗑️', title: 'Under the lid', text: "Listen for footsteps. Nudge a way to peek out, keep going to climb out." },
});
/** The acting tips (decision 207), in the street test and the normal game: three, each at its first time, remembered apart from the ones above. */
export const STREET_TIPS: Record<string, Tip> = localize({
  part: { icon: '🎭', title: 'Act the part', text: 'Do what people dressed like you do here. Press once and hold still.' },
  check: { icon: '👁', title: 'You are being checked', text: 'In part until the ring is full: they walk on. Out of part: they grow sure.' },
  opening: { icon: '💾', title: 'An opening', text: 'This one looks away for a moment. Go now: this place won’t fool them twice.' },
});
/** What a tip on screen says, whichever game it came up in: an open tip stops the clock, so it always has words. */
export const tipFor = (key: string): Tip | undefined => STREET_TIPS[key] ?? TIPS[key];
/** Which street test tip fits right now. A check outranks the rest, and nothing else may come up while one runs.
 *  `offer`: the nearest place in reach where your outfit has a part. */
export function streetTip(s: SimState, seen: Set<string>, offer: () => { p: Pos } | { id: number } | undefined): TipPick | null {
  const st = s.street;
  if (!st) return null;
  const h = st.checker === null ? undefined : s.hunters.find((x) => x.id === st.checker);
  if (h) return seen.has('check') ? null : { key: 'check', at: () => h.pos };
  const free = seen.has('opening') ? undefined : s.hunters.find((x) => x.openUntil !== undefined && s.t < x.openUntil);
  if (free) return { key: 'opening', at: () => free.pos };
  const at = seen.has('part') ? undefined : offer();
  return at && 'p' in at ? { key: 'part', at: () => at.p } : null;
}
const CELL_TIP: Partial<Record<Cell, string>> = { P: 'park', B: 'bench', b: 'bin', F: 'fountain', C: 'cafe', i: 'shop', c: 'cafeIn', l: 'laundry', y: 'library', z: 'shelter', f: 'fence', T: 'phone', N: 'board', K: 'clothes', G: 'gate', S: 'subway', V: 'van' };
/** Tip priority: 1 what can end your run, 2 what keeps you alive, 3 tricks and shortcuts. */
const TIP_TIER: Record<string, 1 | 2 | 3> = {
  you: 1, hunter: 1, known: 1, npc: 1, ping: 1, pingSleep: 1, speedhunt: 1, joker: 2, rumour: 1, clue: 1, exit: 1, area: 1, dark: 1, torch: 1, lid: 1,
  fountain: 2, bin: 2, bench: 2, park: 2, shop: 2, cafe: 2, cafeIn: 2, laundry: 2, library: 2, shelter: 2,
  door: 3, fence: 3, gate: 3, subway: 3, van: 3, phone: 3, board: 3, clothes: 3, bags: 3, boutique: 3, line: 3, hq: 1, corpcar: 1,
};
/** Tips that jump the queue, ignoring cooldowns and the calm wait. */
export const URGENT = new Set(['hunter', 'ping', 'pingSleep', 'speedhunt']);
const TIP_COOLDOWN = { 1: 15, 2: 40, 3: 90 } as const;
/** No tips until a chase has been over this long. */
export const TIP_CALM_MS = 4000;
/** The tip each kind of spot explains. */
export const SPOT_TIP: Partial<Record<SpotKind, string>> = {
  fountain: 'fountain', bin: 'bin', bench: 'bench', park: 'park', clue: 'clue', exit: 'exit', gate: 'gate', subway: 'subway', van: 'van', fence: 'fence',
  phone: 'phone', board: 'board', clothes: 'clothes', bags: 'bags', line: 'line', cafe: 'cafe', shop: 'shop', cafeIn: 'cafeIn', laundry: 'laundry', library: 'library', shelter: 'shelter',
};

/** Tips that can't wait (playtest feedback): your first ping, your first ping while asleep, your first speedhunt, your first hunter. */
export function urgentTip(s: SimState, view: View, mem: TipMemory): TipPick | null {
const g = grid(s);
  const pinged = s.ping.last && !s.ping.last.decoy && s.ping.last.d === s.d && s.t - s.ping.last.t < 20;
  // Only sleeping rough is risky: behind a door (couch, safehouse) the ping can't touch you, so no 'wake up and move'.
  if (pinged && s.runner.sleep && s.runner.sleep.quality !== 'couch' && !s.runner.hiding && !mem.seen.has('pingSleep')) return { key: 'pingSleep', at: () => s.runner.pos };
  if (pinged && !mem.seen.has('ping')) return { key: 'ping', at: () => s.runner.pos };
  if (roadsShut(s) && !mem.seen.has('speedhunt')) return { key: 'speedhunt', at: () => s.runner.pos };
  if (mem.seen.has('hunter') || mem.used.has('hunter')) return null;
  const vis = g.fov(s.runner.pos);
  const h = huntersHere(s).find((x) => {
    const c = tileToCell(x.pos), q = toScreen(view, c.x, c.y);
    return vis.has(g.key({ x: Math.round(x.pos.x), y: Math.round(x.pos.y) })) && q.x > 30 && q.x < view.w - 30 && q.y > view.top + 30 && q.y < view.bottom - 20;
  });
  return h ? { key: 'hunter', at: () => h.pos } : null;
}
export function findTip(s: SimState, view: View, mem: TipMemory, now: number): TipPick | null {
const r = s.runner, g = grid(s);
  // Your first hunter outranks everything and ignores the cooldowns (playtest feedback); 'you' ignores them too.
  const want = (k: string) => !mem.seen.has(k) && !mem.used.has(k) && (k === 'you' || k === 'hunter' || now - mem.lastAt >= TIP_COOLDOWN[TIP_TIER[k]] * 1000);
  const urgent = urgentTip(s, view, mem);
  if (urgent) return urgent;
  if (want('you')) return { key: 'you', at: () => s.runner.pos };
  if (want('known') && s.runner.look !== 'hacker' && outfitKnown(s)) return { key: 'known', at: () => s.runner.pos };
  const vis = g.fov(r.pos);
  const onScreen = (p: Pos) => { const c = tileToCell(p), q = toScreen(view, c.x, c.y); return q.x > 30 && q.x < view.w - 30 && q.y > view.top + 30 && q.y < view.bottom - 20; };
  const visible = (p: Pos) => vis.has(g.key({ x: Math.round(p.x), y: Math.round(p.y) })) && onScreen(p);
  // Night (decisions 99, 100, 104).
  if (want('lid') && r.hiding && !s.travel) return { key: 'lid', at: () => s.runner.pos };
  if (want('torch')) { const h = huntersHere(s).find((x) => torchOn(s, x) && visible(x.pos)); if (h) return { key: 'torch', at: () => h.pos }; }
  if (want('dark') && nightK(s.t) > 0.6 && !r.hiding && !r.sleep && !s.travel && !s.stay) return { key: 'dark', at: () => s.runner.pos };
  if (want('joker') && s.jokers.length && s.t > s.ping.next - 200) return { key: 'joker', at: () => s.runner.pos };
  if (want('clue')) { const c = s.clues.find((x) => x.d === s.d && visible(x.at)); if (c) return { key: 'clue', at: () => c.at }; }
  if (want('bags')) { const q = bagSpots(s).find((x) => visible(x.bag) && dist(x.bag, r.pos) < 30); if (q) return { key: 'bags', at: () => q.bag }; }
  if (want('line') && linesOut(s.t)) { const q = washLines(CITY[s.d]).find((x) => visible(x.at) && dist(x.at, r.pos) < 24); if (q) return { key: 'line', at: () => q.at }; }
  if (want('corpcar')) { const v = carIn(s); if (v && visible(v.pos)) return { key: 'corpcar', at: () => v.pos }; }
  if (want('hq')) { const at = s.corp?.d === s.d ? spotsOf(s)!.steps.find(visible) : undefined; if (at) return { key: 'hq', at: () => at }; }
  if (want('exit') && s.exit.d === s.d && doorLead(s) === 'found' && visible(s.exit.at)) return { key: 'exit', at: () => s.exit.at };
  if (want('rumour')) { const c = s.clues.find((x) => x.d === s.d && x.known && onScreen(x.hint)); if (c) return { key: 'rumour', at: () => c.hint }; }
  if (want('area') && s.exit.d === s.d && doorLead(s) === 'signal' && onScreen(s.exit.hint!)) return { key: 'area', at: () => s.exit.hint! };
  if (want('npc')) { const n = s.npcs.find((x) => !npcInBed(s, x) && visible(x.pos) && dist(x.pos, r.pos) < 30); if (n) return { key: 'npc', at: () => n.pos }; }
  const rc = { x: Math.floor(r.pos.x / SCALE), y: Math.floor(r.pos.y / SCALE) };
  const isBoutique = (p: Pos) => { const c = roomCell(g, centre(p)); return !!c && placeAt(CITY[s.d], c) === 'boutique'; };
  let best: { key: string; at: Pos; d: number; tier: number } | null = null;
  for (let y = rc.y - 4; y <= rc.y + 4; y++)
    for (let x = rc.x - 4; x <= rc.x + 4; x++) {
      const tm = g.rows[y]?.[x] as Cell | undefined;
      if (!tm) continue;
      let key = CELL_TIP[tm];
      if (tm === 'd') { const rm = roomAt(g.rows, x, y); key = rm ? CELL_TIP[rm] : 'door'; }
      if (key === 'shop' && isBoutique({ x, y })) key = 'boutique';
      if (!key || !want(key)) continue;
      const c = centre({ x, y });
      const pts = [c, { x: x * SCALE + 1, y: c.y }, { x: x * SCALE + SCALE - 2, y: c.y }, { x: c.x, y: y * SCALE + 1 }, { x: c.x, y: y * SCALE + SCALE - 2 }];
      if (!pts.some(visible)) continue;
      const d = dist(c, r.pos), tierN = TIP_TIER[key];
      if (!best || tierN < best.tier || (tierN === best.tier && d < best.d)) best = { key, at: c, d, tier: tierN };
    }
  if (best) { const at = best.at; return { key: best.key, at: () => at }; }
  return null;
}
/** Notes what you're doing, so its tip never shows this run. */
export function noteUsed(s: SimState, u: Set<string>) {
const r = s.runner;
  for (const a of [r.current?.action, ...r.queue]) {
    if (!a) continue;
    if (a.kind === 'npc') u.add('npc');
    if (a.kind === 'spot') {
      const sp = (a as SpotOption).spot as string;
      u.add(TIPS[sp] ? sp : sp === 'cafe' ? 'cafe' : sp);
      if (sp === 'fence') u.add('fence');
    }
  }
  if (s.talk) u.add('npc');
  if (r.sleep) u.add(r.sleep.quality === 'couch' ? 'shelter' : 'bench');
  if (r.hiding) u.add('bin');
  if (huntersHere(s).some((h) => h.mode === 'chase')) u.add('hunter');
  if (s.log.some((e) => e.kind === 'joker')) u.add('joker');
  if (r.clues > 0) { u.add('clue'); u.add('rumour'); }
  if (grid(s).cellAt(r.pos) === 'd') u.add('door');
}
