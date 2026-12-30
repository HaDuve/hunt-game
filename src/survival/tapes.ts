// The camera tapes (decision 338): a friend asks you to steal them from the archive in the hunters' HQ (hq.ts). Nobody has to: the
// shelf is there anyway, and whoever takes it gets the same for it. The operator sits two doors on, walks round now and then, and
// hunters come in to eat, so you look before you go in. Once you are out with them, no camera has your face, your clothes or your
// stars any more, and your friend is loyal. The empty shelf is found on the operator's next round (corp.ts).
import { t } from './i18n';
import { CITY } from './city';
import { calm, mayAsk as mayAskBag, startErrand } from './bagSwap';
import { inHq, spotsOf } from './corp';
import { earn } from './rpg';
import { bare } from './street';
import { type Npc, type SimState, whoIs } from './sim';
import { DAY, dayOf, onRoof, runnerHidden, toast } from './simCore';
import { hash } from './props';
import { type Pos, dist } from './world';

export const TAPES = {
  /** How near the shelf you stand to take them, and how far you may stray from whoever tells you about it (tiles). */
  reach: 5, range: 9,
  /** Out of the HQ's own district, one friend in so many asks for the tapes, not for a bag. */
  odds: 0.4,
  /** How long they wait before they ask again after you walked off (game minutes). */
  again: 30,
} as const;
export type Heist = {
  /** Who asked, and the district they live in. */
  npc: number; home: number;
  /** `brief`: they tell you, `go`: up to you. */
  phase: 'brief' | 'go'; line: number; say: string;
};

/** The shelf, while the tapes are on it. */
export function shelfAt(s: SimState): Pos | null {
  const c = s.corp;
  return c && c.tapes === undefined && c.d === s.d && !s.travel ? spotsOf(s)!.tapes : null;
}
/** Would they ask for the tapes? */
const mayAskTapes = (s: SimState, n: Npc) => !!s.corp && s.corp.tapes === undefined && !bare(s) && !s.errand && !s.heist && !n.loyal && !n.contact && !n.fixer && !n.informant
  && (n.asked === undefined ? (s.errandDay ?? 0) < dayOf(s.t) : s.t >= n.asked) && calm(s);
/** Everybody has one thing on their mind: near the HQ it is always the tapes. */
const wantsTapes = (s: SimState, n: Npc) => mayAskTapes(s, n) && (s.corp!.d === s.d || !mayAskBag(s, n) || hash(n.id, s.d, 338) < TAPES.odds);
/** Would this friend ask you for something now? */
export const mayAsk = (s: SimState, n: Npc): boolean => wantsTapes(s, n) || mayAskBag(s, n);
/** Your friend asks you. False when they have nothing to ask for now. */
export function askFavour(s: SimState, n: Npc): boolean {
  if (!wantsTapes(s, n)) return startErrand(s, n);
  s.talk = null; s.flow = null; s.errandDay = dayOf(s.t); n.asked = s.t;
  s.heist = { npc: n.id, home: s.d, phase: 'brief', line: 0, say: brief(s)[0][0] };
  return true;
}
/** What your friend tells you, line by line, and what you can say to it. */
function brief(s: SimState): [string, string[]][] {
  const c = s.corp!;
  return [
    [t('The corp films every street. Can you steal the tapes?'), [t('Where are they?'), t('Not today.')]],
    [c.d === s.d ? t('In their HQ, right here in {0}. On the shelf in the archive.', CITY[c.d].name) : t('In their HQ in {0}. On the shelf in the archive.', CITY[c.d].name), [t('Who is in there?')]],
    [t('One is always at the desk. Others come in to eat. Look before you go in.'), [t('Got it.')]],
  ];
}
/** What you could say now, to whom, and what they said last. `key` changes with every turn. */
export function heistTalk(s: SimState): { npc: number; key: string; say: string; answers: string[] } | null {
  const q = s.heist;
  return q?.phase === 'brief' && q.home === s.d ? { npc: q.npc, key: `tapes${q.line}`, say: q.say, answers: brief(s)[q.line][1] } : null;
}
/** You say answer `i`. True if it was your turn. */
export function heistReply(s: SimState, i: number): boolean {
  const q = s.heist, now = heistTalk(s);
  if (!q || !now?.answers[i]) return false;
  const n = s.npcs[q.npc], says = (line: string) => toast(s, '', n.pos, { kind: 'npc', id: n.id }, line);
  if (i) { s.heist = null; n.asked = dayOf(s.t) * DAY; says(t('Fine. I’ll ask again.')); return true; }
  const next = brief(s)[++q.line];
  if (next) { q.say = next[0]; return true; }
  q.phase = 'go';
  says(t('Then no camera knows your face any more.'));
  return true;
}
/** Still to be stolen for a friend. */
export const heistOn = (s: SimState) => s.heist?.phase === 'go' && s.corp?.tapes === undefined;
/** Where the GPS leads in the HQ's district: to the nearest way in, then to the shelf. */
export function heistGoal(s: SimState): Pos | null {
  if (!heistOn(s) || s.corp!.d !== s.d || s.travel) return null;
  const spots = spotsOf(s)!, me = s.runner.pos;
  return inHq(s, me) && !onRoof(s) ? spots.tapes : spots.steps.reduce((a, b) => (dist(b, me) < dist(a, me) ? b : a));
}
/** You have the tapes and are still in there. */
export const tapesOnYou = (s: SimState) => s.corp?.tapes !== undefined && s.corp.out === undefined;

/** Off the shelf and into your bag. */
export function takeTapes(s: SimState) {
  s.corp!.tapes = s.t;
  toast(s, t('📼 You have the tapes. Now get out of here.'));
}
export function tickHeist(s: SimState) {
  const q = s.heist, c = s.corp;
  if (q?.phase === 'brief') {
    const n = s.people[q.home][q.npc];
    if (q.home !== s.d || s.travel || dist(n.pos, s.runner.pos) > TAPES.range || runnerHidden(s)) { s.heist = null; n.asked = s.t + TAPES.again; }
  }
  if (!c || !tapesOnYou(s) || (s.d === c.d && !s.travel && inHq(s, s.runner.pos) && !onRoof(s))) return;
  // Out with them.
  c.out = s.t;
  s.wanted = 0; s.calmSince = s.t;
  if (s.runner.look !== 'hacker') { if (s.knownLook === s.runner.look) s.knownLook = null; s.unfiled = s.runner.look; }
  earn(s, 'heist', s.runner.pos);
  const friend = q && s.people[q.home][q.npc];
  s.heist = null;
  if (friend) {
    delete friend.asked;
    friend.affinity = Math.max(3, friend.affinity);
    if (!friend.loyal) { friend.loyal = true; earn(s, 'loyal'); }
  }
  toast(s, friend ? t('📼 Out with the tapes. No camera knows you any more, and {0} is loyal now.', whoIs(friend, true)) : t('📼 Out with the tapes. No camera knows you any more.'));
}
