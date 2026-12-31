// The case file's sentences (endings audit, Dec 2026, problem 11). The sim logs ids: what you were doing (`do.climb`), and what sent the
// hunter (`a ping`). Here each id has its own words, written to stand in the sentence that shows it, so no button label is ever glued
// into one. English phrases follow "saw you …" and "came while …"; the German ones ("beim Hochklettern") fit both frames as they are.
import { localize, N_, t } from './i18n';
import type { NpcVerb, SpotVerb } from './sim';

/** `do.<verb>`: the step you were at. */
const VERBS: Record<NpcVerb | SpotVerb, string> = localize({
  chat: 'talking to a local', explain: 'explaining yourself', code: 'asking about a bag', share: 'asking a local for a favour', couch: 'asking for a couch', bag: 'swapping your look', lift: 'getting into a car',
  drink: 'drinking at a fountain', search: 'digging through a bin', sleep: 'bedding down outside', pickup: 'digging out the shard', leave: 'going through the backdoor', go: 'setting off for another district',
  hop: 'hopping a fence', hide: 'climbing into a dumpster', tip: 'phoning in a fake tip', read: 'reading a notice board', swap: 'rummaging in a clothes bin', leftovers: 'asking for leftovers', tap: 'drinking from a back tap',
  browse: 'browsing in a shop', dryer: 'raiding the dryers', nap: 'dozing in a corner', news: 'reading the papers', soup: 'getting soup', bed: 'taking a bed in the shelter',
  sink: 'drinking at a sink', order: 'asking for water', sit: 'sitting down', relax: 'relaxing in the park',
  jack: 'jacking into a corp box', pick: 'lifting a hunter\'s keycard', climb: 'climbing up', descend: 'climbing down', ride: 'riding a cable',
  take: 'taking a laundry bag', unpeg: 'taking washing off a line', alarm: 'hacking a car alarm', act: 'blending in',
  snack: 'pocketing a snack', watch: 'watching the street', restroom: 'locking yourself in the restroom', ticket: 'taking a lost ticket', play: 'playing at an arcade machine', bread: 'taking a loaf', trays: 'eating off a tray',
  shoplift: 'stealing clothes in a shop', jacket: 'stealing a jacket', crowd: 'slipping into the crowd', records: 'going through the court files', picklock: 'picking a lock',
  trade: 'trading with the fixer', tapes: 'stealing the camera tapes',
});
/** The steps nobody does by accident: seen at one of these, you were caught red-handed. */
const ODD: ReadonlySet<string> = new Set<NpcVerb | SpotVerb>(['search', 'pickup', 'hop', 'hide', 'tip', 'swap', 'dryer', 'jack', 'pick', 'climb', 'descend', 'ride', 'take', 'unpeg', 'alarm', 'snack', 'trays', 'shoplift', 'jacket', 'records', 'picklock', 'tapes']);
/** The odd thing (sim.ts `oocWhat`) each step already is while you do it: no need to say it twice. */
const SELF: Partial<Record<string, string>> = {
  climb: N_('climbing a building'), descend: N_('climbing a building'), ride: N_('riding a cable'), jack: N_('jacked into a corp box'), records: N_('going through the court files'), picklock: N_('picking a lock'), pick: N_('picking a hunter\'s pocket'), tapes: N_('stealing the camera tapes'),
};
/** `after.<oocWhat>`: what you had just done. */
const AFTER: Record<string, string> = localize({
  'doing something odd': 'right after doing something odd',
  'digging through a bin': 'right after digging through a bin',
  'hopping a fence': 'right after hopping a fence',
  'crashing over a fence': 'right after crashing over a fence',
  'climbing into a dumpster': 'right after climbing out of a dumpster',
  'rummaging in a clothes bin': 'right after rummaging in a clothes bin',
  'eating off a tray': 'right after eating off a tray',
  'pocketing a snack': 'right after pocketing a snack',
  'stealing a jacket': 'right after stealing a jacket',
  'stealing clothes in a shop': 'right after stealing clothes in a shop',
  'sneaking into a van': 'right after sneaking into a van',
  'sleeping rough': 'right after you slept outside',
  'picking a lock': 'right after picking a lock',
  'climbing a building': 'right after climbing a building',
  'riding a cable': 'right after riding a cable',
  'jacked into a corp box': 'right after jacking into a corp box',
  'going through the court files': 'right after going through the court files',
  'picking a hunter\'s pocket': 'right after picking a hunter\'s pocket',
  'stealing the camera tapes': 'right after stealing the camera tapes',
  'taking somebody\'s laundry': 'right after taking somebody\'s laundry',
});

/** The rest: getting about, asleep, hidden, or sat down (`idle.<spot>`). */
const STATE: Record<string, string> = localize({
  walking: 'walking', standing: 'standing around', toCar: 'walking to a car', toCouch: 'walking to a couch',
  indoors: 'asleep indoors', rough: 'asleep out in the open', dumpster: 'hiding in a dumpster', roof: 'up on a roof',
  'idle.cafe': 'sitting at a café table', 'idle.cafeIn': 'sitting in a café', 'idle.bench': 'sitting on a bench', 'idle.park': 'relaxing in the park', 'idle.shop': 'browsing in a shop', 'idle.library': 'reading in the library', idle: 'sitting around',
});
/** The words for an id; a run saved by an older version has the words themselves. */
export const doingText = (id: string): string =>
  (id.startsWith('do.') ? VERBS[id.slice(3) as SpotVerb] : id.startsWith('after.') ? AFTER[id.slice(6)] : id.startsWith('idle') ? STATE[id] ?? STATE.idle : STATE[id]) ?? id;
/** Was it something that gives you away? */
export const isOdd = (id: string) => id === 'dumpster' || id.startsWith('after.') || (id.startsWith('do.') && ODD.has(id.slice(3)));
/** The odd thing you did before, unless what you are doing now says it already. */
export const oddBefore = (what: string, doing: string) => (doing === `after.${what}` || SELF[doing.slice(3)] === what ? null : AFTER[what] ?? null);

/** What sent a hunter, by its id (`Hunter.lead`): who they were, for "… saw you climbing up.", and how they found you, as a sentence. */
export const LEADS: Record<string, { who: string; how: string }> = localize({
  'a ping': { who: 'A hunter sent by a ping', how: 'A ping led them to you' },
  'a speedhunt ping': { who: 'A hunter sent by a speedhunt ping', how: 'A speedhunt ping led them to you' },
  'two pings close together': { who: 'A hunter searching the block of your last two pings', how: 'Two pings on the same block told them you were hiding there' },
  'another hacker\'s ping': { who: 'A hunter sent by another hacker\'s ping', how: 'Another hacker\'s ping led them to you' },
  'a chase that went cold': { who: 'A hunter you had just shaken off', how: 'They had just lost you and still looked round' },
  'a hacker on the run': { who: 'A hunter after another hacker', how: 'They were after another hacker and ran into you' },
  'a radio call': { who: 'A hunter called in by radio', how: 'A radio call sent them to you' },
  'the hunters\' car': { who: 'A hunter sent by their car', how: 'Somebody in their car saw you' },
  'the stolen tapes': { who: 'A hunter looking for the stolen tapes', how: 'They were searching round their HQ for the stolen tapes' },
  'a sighting': { who: 'A hunter following up a sighting', how: 'They followed up a sighting' },
  'a search': { who: 'A hunter searching the area', how: 'They searched the area and found you' },
  'a drone': { who: 'A hunter sent by a drone', how: 'A drone led them to you' },
  'somebody sprinting': { who: 'A hunter who saw you sprint', how: 'They saw you sprint' },
  'somebody changing clothes': { who: 'A hunter who saw you change clothes', how: 'They saw you change clothes' },
  'somebody acting oddly': { who: 'A hunter who saw you act oddly', how: 'They saw you act oddly' },
  'a slip': { who: 'A hunter back after a check that went wrong', how: 'They came back after a check that went wrong' },
  'a ticket check': { who: 'A hunter on a ticket check', how: 'A ticket check led them to you' },
  'a car alarm': { who: 'A hunter looking into a car alarm', how: 'A car alarm led them to you' },
  'an alarm in a closed place': { who: 'A hunter answering an alarm', how: 'You set off an alarm in a closed place' },
  'a round of the shelter beds': { who: 'A hunter checking the shelter beds', how: 'They were checking the beds in the shelter' },
  'a door left ajar': { who: 'A hunter looking into an open door', how: 'A door you left open led them to you' },
  'the racket at a fence': { who: 'A hunter who heard you at a fence', how: 'They heard you at a fence' },
  'sparks on a cable': { who: 'A hunter drawn by sparks on a cable', how: 'They saw the sparks of your cable ride' },
  'somebody who saw your crime': { who: 'A hunter called by a witness', how: 'Somebody saw your crime and called them' },
  'a local who called you in': { who: 'A hunter called by a local', how: 'A local called them' },
  'someone you talked to': { who: 'A hunter tipped off by someone you talked to', how: 'Someone you talked to tipped them off' },
  'a lone figure out at night': { who: 'A hunter who noticed you alone in the street at night', how: 'They noticed you alone in the street at night' },
  'a lone figure in the pinged area': { who: 'A hunter who noticed you alone in the pinged area', how: 'They noticed you alone in the pinged area' },
});
/** A trail's own reason, already a clause in the player's language: "a trace (a hunter saw you leave)". */
const traceOf = (lead: string) => (lead.startsWith('a trace (') ? lead.slice('a trace ('.length, -1) : null);
/** "A hunter sent by a ping saw you climbing up." */
export const sawYou = (lead: string | undefined | null, doing: string) =>
  t('{0} saw you {1}.', lead && traceOf(lead) !== null ? t('A hunter on your trail') : LEADS[lead ?? '']?.who ?? t('A hunter on patrol'), doingText(doing));
/** How they found you, as a sentence without its full stop. */
export function foundYou(lead: string): string {
  const why = traceOf(lead);
  return why !== null ? t('They tracked you here: {0}', why) : LEADS[lead]?.how ?? t('A patrol found you');
}
