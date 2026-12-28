// The how-to-play guide (decision 301): what it says, most important first. Pure data, drawn by ui/Guide.tsx.
//
// It must never fall behind the rules, so nothing in here is typed twice:
//   - every number comes from the constant the rules read (a digit in one of these sentences fails guide.test.ts);
//   - names, places and gear come from the tables the game shows (TIPS, CAT, LOOK, PARTS);
//   - lists of needs, ways to travel, outfit parts and item kinds are Records over the rules' own types, so a new one doesn't
//     compile until it is explained;
//   - a new first-time tip (= a new mechanic) needs its topic in TIP_TOPIC, and a new decision its "Guide:" note (guide.test.ts).
import { CALL, CHILL, CLOSED, CLUES, DAY, DISGUISED_RANGE, DRAIN, DRONE, FRIEND, HAND, LEFTOVERS, LETHAL, LOOP, MIN_PER_SEC, PING, RIVALS, SPRINT, SURVIVE_DAYS, TRAVEL_MIN, WANTED_DECAY, exitAt, type Need, type TravelMode } from '../../../src/survival/sim';
import { LEAKS, QUICK_DAYS } from '../../../src/survival/meta';
import { CAT, type ItemCat } from '../../../src/survival/names';
import { NIGHT, VISION } from '../../../src/survival/night';
import { HUNTER_VIEW, VIEW } from '../../../src/survival/world';
import { ODD, ODD_CAP, type Act, type Zones } from '../../../src/survival/odd';
import { SPEED_HUNT } from '../../../src/survival/speedHunt';
import { PARTS, STREET, STREET_LOOKS, type PartAct, type PartPlace } from '../../../src/survival/street';
import type { Role } from '../../../src/survival/city';
import { num, t } from '../../../src/survival/i18n';
import { LOOK } from './game';
import { TIPS } from './tips';

/** An icon, a few words, and what there is to know about them. */
export type GuideRow = { icon: string; name: string; text: string };
export type TopicId = 'controls' | 'blend' | 'chase' | 'sight' | 'pings' | 'needs' | 'people' | 'places' | 'travel' | 'night' | 'roofs' | 'speedhunt' | 'gear' | 'campaign';
/** What each thing brings, near, middle and far. `heads`: the columns, each with how far it goes. A row's `text` is the same
 *  in words, for a screen reader; its `cells` hold what it brings at once and per minute (null: nothing). */
export type GuideTable = { note: string; heads: { name: string; to: string }[]; rows: (GuideRow & { cells: { jump: string | null; rate: string | null }[] })[] };
/** `gist`: the rule in one sentence, always on show. `facts`, `rows`, `more` and `table` open under it, in
 *  that order. The controls draw their own legend. */
export type Topic = { id: TopicId; icon: string; title: string; gist: string; facts?: string[]; rows?: GuideRow[]; more?: string[]; table?: GuideTable };
export type Guide = { win: GuideRow[]; lose: GuideRow[]; start: GuideRow[]; topics: Topic[] };

/** Where the guide explains what a first-time tip is about. */
export const TIP_TOPIC: Record<string, TopicId | 'win' | 'start'> = {
  you: 'start', hunter: 'chase', npc: 'people', park: 'places', bench: 'places', bin: 'places', fountain: 'places', cafe: 'places', cafeIn: 'places', laundry: 'places', bags: 'blend',
  library: 'places', shelter: 'places', shop: 'places', door: 'chase', fence: 'chase', phone: 'places', board: 'places', clothes: 'places', gate: 'travel', subway: 'travel', van: 'travel',
  rumour: 'win', ping: 'pings', pingSleep: 'pings', speedhunt: 'speedhunt', known: 'blend', joker: 'gear', clue: 'win', exit: 'win', area: 'win', dark: 'night', torch: 'night', lid: 'chase',
  part: 'blend', check: 'blend', opening: 'blend',
};
/** The places worth a line of their own; their words are the ones the tips use. */
const PLACE_TIPS = ['fountain', 'cafe', 'shop', 'laundry', 'library', 'shelter', 'board', 'clothes', 'bin', 'phone'] as const;

const hours = (min: number) => num(min / 60, Number.isInteger(min / 60) ? 0 : 1);
const seconds = (min: number) => num(Math.round(min / MIN_PER_SEC));
/** An hour of the day as a clock shows it: 22.75 is 22:45. */
const at = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

/** Keeps a span of hours on one line (word joiner). */
const JOIN = '\u2060';

const needRow = (k: Need): GuideRow => {
  const lasts = t('Lasts {0} h. Once empty, you have {1} h left.', hours(DRAIN[k]), hours(LETHAL[k]));
  const by: Record<Need, Omit<GuideRow, 'text'> & { from: string }> = {
    thirst: { icon: 'water', name: t('Water'), from: t('From fountains, taps and locals.') },
    hunger: { icon: 'food', name: t('Food'), from: t('From locals, the shelter, bins, and cafés from {0} to {1}.', at(LEFTOVERS.from), at(LEFTOVERS.to)) },
    energy: { icon: 'zzz', name: t('Sleep'), from: t('On a friend’s couch, in a shelter bed, or on a bench if you must.') },
  };
  return { icon: by[k].icon, name: by[k].name, text: `${lasts} ${by[k].from}` };
};
const wayRow = (k: TravelMode): GuideRow => ({
  walk: { icon: 'road', name: t('On foot'), text: t('{0} min. Walk past the road sign at the edge of the district.', TRAVEL_MIN.walk) },
  subway: { icon: 'metro', name: t('Metro'), text: t('{0} min a stop. Jump the barrier when nobody looks. The longer you ride, the likelier a ticket check.', LOOP.leg) },
  van: { icon: 'van', name: t('Delivery van'), text: t('{0} min. Hide between the parcels and get off where it stops.', TRAVEL_MIN.van) },
  lift: { icon: 'car', name: t('A ride'), text: t('{0} min. Set a pin on the city map, then ask a friend. Only by day.', TRAVEL_MIN.lift) },
} satisfies Record<TravelMode, GuideRow>)[k];
/** What an outfit is seen doing, where and when, one line each. */
function partRow(look: Role): GuideRow {
  const act: Record<PartAct, string> = { cup: t('Drink something'), phone: t('Stand on the phone'), sweep: t('Sweep'), photo: t('Take photos'), sit: t('Take a seat') };
  const place: Record<PartPlace, string> = { cafe: t('at a café'), work: t('by an office'), sidewalk: t('on a sidewalk'), park: t('in a park'), bench: t('on a bench') };
  const lines = new Map<string, string[]>();
  for (const p of PARTS.filter((x) => x.look === look)) {
    const when = p.hours.map(([a, b]) => `${at(a)}${JOIN}–${JOIN}${at(b)}`).join(', '), key = `${p.act}|${when}`;
    lines.set(key, [...(lines.get(key) ?? []), place[p.place]]);
  }
  return { icon: LOOK[look][0], name: LOOK[look][1], text: [...lines].map(([k, where]) => { const [a, when] = k.split('|'); return `${act[a as PartAct]} ${where.join(' / ')}, ${when}`; }).join('\n') };
}
const gearRow = (k: ItemCat): GuideRow => ({ icon: CAT[k].glyph, name: CAT[k].Many, text: CAT[k].blurb });

const within = (m: number) => `< ${num(m)}\u00a0m`;
/** How odd something you do looks to a calm hunter, zone by zone. */
function oddRow(k: Exclude<Act, 'stand'>): GuideTable['rows'][number] {
  const by: Record<typeof k, [icon: string, name: string]> = {
    walk: ['steps', t('Just walking')], sprint: ['shoe', t('Sprinting')], rummage: ['bin', t('Digging through bins')], rough: ['zzz', t('Sleeping outside')], fence: ['fence', t('Hopping a fence')],
    honk: ['car', t('A driver honks at you')], alarm: ['sound', t('Setting off a car alarm')], change: ['shirt', t('Changing clothes')], climb: ['ladder', t('Climbing and roofs')],
    gear: ['hacker', t('Wearing hacker gear')], steal: ['bag', t('Stealing')], breakIn: ['lock', t('Breaking in')],
  };
  const { rate, jump } = ODD[k], z = (x: Zones) => x.map((n) => num(n));
  const lines = [jump && t('At once: near {0}, middle {1}, far {2}', ...z(jump)), rate.some((x) => x > 0) && t('Per minute: near {0}, middle {1}, far {2}', ...z(rate))];
  return { icon: by[k][0], name: by[k][1], text: lines.filter(Boolean).join('\n'),
    cells: rate.map((r, i) => ({ jump: jump?.[i] ? num(jump[i]) : null, rate: r ? `+${num(r)}` : null })) };
}
const ODD_ROWS = ['walk', 'sprint', 'change', 'rummage', 'rough', 'fence', 'honk', 'alarm', 'climb', 'gear', 'steal', 'breakIn'] as const;

/** The whole guide in the current language, from the rules as they are now. */
export function guide(): Guide {
  return {
    win: [
      { icon: 'shard', name: t('Find {0} shards', CLUES), text: t('Together they are the key. Notice boards, papers and locals tell you where to look.') },
      { icon: 'door', name: t('Find the backdoor'), text: t('A steel door on a house wall. The same leads point to it. Once you see it, it tells you when it opens.') },
      { icon: 'dawn', name: t('Be there from {0}', exitAt(QUICK_DAYS)), text: t('In Story-Mode from {0}. With the whole key you just walk through. A day takes about {1} minutes.', exitAt(), num(Math.round(DAY / MIN_PER_SEC / 60))) },
    ],
    lose: [
      { icon: 'shield', name: t('A hunter grabs you'), text: t('Whoever chases you only has to get close enough.') },
      { icon: 'hourglass', name: t('You collapse'), text: t('Too long without water, food or sleep.') },
    ],
    start: [
      { icon: 'shirt', name: t('Take off the hacker gear'), text: t('Hunters know it from far away. A clothes bin has something else to wear.') },
      { icon: 'hand', name: t('Walk up to people and things'), text: t('Stand close and face them. The sign over them says what you can do there.') },
      { icon: 'fountain', name: t('Drink at a fountain'), text: t('It is free, and thirst ends a run fastest.') },
    ],
    topics: [
      { id: 'controls', icon: 'pad', title: t('Controls'), gist: t('How you move, act and open the map.'),
        facts: [
          t('With keys, controller or touch, the sign is on what stands right in front of you.'),
          t('With a mouse, the sign is on what is closest to the pointer.'),
          t('Choose an action while you sprint, and you sprint all the way to it.'),
          t('A grey sign means there is nothing to do there for now. It says why, and when it works again.'),
        ] },
      {
        id: 'blend', icon: 'mask', title: t('Blend in'), gist: t('Dress like the people here and do what they do. Then hunters walk past you.'),
        facts: [
          t('New clothes: a clothes bin, the dryers in a laundromat, or somebody with a laundry bag.'),
          t('A hunter comes close by day? Do what your outfit does and hold still. They check you, walk on and look away for {0} seconds.', seconds(STREET.opening)),
          t('One slip makes them suspicious. A second one starts a chase.'),
          t('Change where no hunter sees you. Whoever does is very suspicious and comes after you.'),
          t('The same kind of place fools them only once, until you have moved on.'),
          t('Once a hunter has spotted you, they all know your clothes. Change them again.'),
        ],
        rows: STREET_LOOKS.map(partRow),
      },
      {
        id: 'chase', icon: 'shield', title: t('Hunters'), gist: t('Spotted? Run and break their line of sight.'),
        facts: [
          t('Street corners, closed doors, fences and ladders help you lose them.'),
          t('Stay out of the four corners of the map. There is often only one way out, and hunters know it.'),
          t('Sprinting is {0}% faster and lasts {1} seconds. Then you need to catch your breath.', num(Math.round((SPRINT.speed - 1) * 100)), seconds(SPRINT.lasts)),
          t('Stop before you are out of breath: once you have run out, it comes back {0}% slower.', num(Math.round((1 - SPRINT.dry) * 100))),
          t('Hunters sprint when they are fairly sure it is you, and every chase opens with a sprint. After that, some run until they are out of breath, some in bursts, some only when they are about to lose you.'),
          t('A dumpster hides you, but only if nobody sees you climb in.'),
          t('Each time they spot you, you get a wanted star. With stars, hunters see further, run faster and ping more often.'),
          t('A star goes after {0} calm hours, or after {1} if you sit somewhere quietly.', hours(WANTED_DECAY), hours(WANTED_DECAY / CHILL.layLow)),
        ],
      },
      {
        id: 'sight', icon: 'eye', title: t('What hunters notice'), gist: t('The closer they are, the less you can get away with.'),
        facts: [
          t('Hunters see {0} m far, as long as nothing is in the way. The dark and a crowd round you shrink that.', num(HUNTER_VIEW)),
          t('Hunters see what is before them, {0} degrees wide. Behind their back you slip past, as long as you stay {1} m away.', num(Math.round((VISION.half * 360) / Math.PI)), num(VISION.round)),
          t('The longer a hunter looks at you, the surer they get. Walk out of view in time and they calm down.'),
          t('A hunter who sees you sprint gets suspicious and comes to look, even from far away. Close by they may chase you at once.'),
          t('The more suspicious a hunter is, the more everything counts, above all from far away.'),
          t('Settings can show the zones: green where they don’t mind what you do right now, amber where they get suspicious, red where it goes fast.'),
        ],
        table: {
          note: t('How much suspicion each thing brings at once, and with a + for every minute you keep doing it. At {0} they chase you.', num(ODD_CAP[0])),
          heads: [{ name: t('Near'), to: within(DISGUISED_RANGE) }, { name: t('Middle'), to: within(VIEW) }, { name: t('Far'), to: within(HUNTER_VIEW) }],
          rows: ODD_ROWS.map(oddRow),
        },
      },
      {
        id: 'pings', icon: 'ping', title: t('Pings'), gist: t('Every {0} hours the corp learns roughly where you are and sends hunters.', hours(PING.every)),
        facts: [
          t('You get a warning {0} minutes before.', PING.warn),
          t('Be under a roof when it lands: the circle they search is {0} times as wide.', num(PING.coveredMul)),
          t('Then move on and change direction. Hunters wait where your last pings point.'),
          t('Two pings on the same block tell them you are hiding there. They check every dumpster, roof, shop and park in between, and pull you out.'),
          t('Stay near other people. Alone in the circle, you are the one they check.'),
          t('Pings come {0} minutes sooner each day, and {1} minutes sooner for each wanted star.', PING.perDay, PING.perStar),
          t('The corp is after {0} more hackers, so not every ping is yours.', num(RIVALS.count)),
        ],
      },
      {
        id: 'needs', icon: 'water', title: t('Water, food, sleep'), gist: t('An empty need makes you slow and easier to notice. In the end you collapse.'),
        rows: (['thirst', 'hunger', 'energy'] satisfies Need[]).map(needRow),
        more: [t('There is no money. You ask, find or steal.'), t('A whole night on a friend’s couch fills up everything.')],
      },
      {
        id: 'people', icon: 'smile', title: t('People'), gist: t('Talk to locals. They share water, food, rumours and a couch.'),
        facts: [
          t('Their face shows their mood. Friendly ones help, busy ones have no time, hostile ones call the corp.'),
          t('Win {0} hearts and they are a friend. Friends always share while they have something.', num(FRIEND)),
          t('Somebody sees you steal or do something odd? Get out of their sight within {0} seconds and they won’t call the corp.', seconds(CALL.warn)),
          t('Whoever trusts you completely can turn up again in later runs.'),
        ],
      },
      {
        id: 'places', icon: 'shop', title: t('Places'), gist: t('A lit door is open. Every place is good for something.'),
        rows: PLACE_TIPS.map((k) => ({ icon: TIPS[k].icon, name: TIPS[k].title, text: TIPS[k].text })),
        more: [t('You can pick the lock of a closed place. After {0} minutes inside, a hunter comes to look.', CLOSED.alarm)],
      },
      {
        id: 'travel', icon: 'map', title: t('Changing districts'), gist: t('Leave when it gets hot. Hunters only follow if someone saw you go.'),
        rows: (['walk', 'subway', 'van', 'lift'] satisfies TravelMode[]).map(wayRow),
        more: [t('With a few wanted stars, the cameras in the metro give you away too.')],
      },
      {
        id: 'night', icon: 'moon', title: t('Night'), gist: t('The dark hides you. Empty streets don’t.'),
        facts: [
          t('Stay out of lamp light, lit doorways and flashlight beams.'),
          t('About {0}% of the hunters carry a flashlight.', num(Math.round(NIGHT.torchShare * 100))),
          t('Out alone, a hunter may start to follow you. Keep walking calmly or slip out of sight.'),
          t('Sleep behind a door. Outside, hunters can find you.'),
          t('Time only flies while you sleep somewhere safe. Anywhere else, use fast forward.'),
        ],
      },
      {
        id: 'roofs', icon: 'ladder', title: t('Roofs'), gist: t('Good for getting away, bad for staying.'),
        facts: [
          t('Ladders lead up. The taller the house, the longer the climb. Hunters climb too, but slower than you.'),
          t('Cables take you down to another roof or to the street.'),
          t('You look odd up there in any outfit.'),
          t('After about {0} hours a drone may come. Get off the roof before it locks on to you.', hours(DRONE.warn)),
        ],
      },
      {
        id: 'speedhunt', icon: 'fence', title: t('Speedhunt'), gist: t('The boss shuts every way out and pings one hacker up to {0} times.', num(SPEED_HUNT.pings)),
        facts: [
          t('Nobody tells you who it is after. It may be you.'),
          t('Move after every ping, and not in a straight line.'),
          t('It lasts up to {0} hours. There are {1} a day at most.', hours(SPEED_HUNT.lasts), num(SPEED_HUNT.perDay)),
        ],
      },
      {
        id: 'gear', icon: CAT.joker.glyph, title: t('{0}, {1}, {2}', CAT.joker.Many, CAT.perk.Many, CAT.skill.Many), gist: t('Tricks that bend the rules for you. Only in Story-Mode.'),
        rows: (['joker', 'perk', 'skill'] satisfies ItemCat[]).map(gearRow),
        more: [
          t('Your deck holds {0} hacks.', num(HAND)),
          t('You earn each mod with a feat in a single run.'),
          t('You level up with shards, nights survived and risky moves.'),
        ],
      },
      {
        id: 'campaign', icon: 'news', title: t('The big goal'), gist: t('Escape {0} times to bring down the corp.', num(LEAKS)),
        facts: [
          t('Each escape gets one copy of the evidence out of the city.'),
          t('Caught? The run is over, but you keep your mods, districts and contacts.'),
          t('The hunter who caught you comes back in the next runs, with a new trick.'),
          t('Quick play starts at once, lasts {0} days and leaves out hacks, mods, implants and hints. Story-Mode lasts {1} days and has them all. You choose with a new save.', num(QUICK_DAYS), num(SURVIVE_DAYS)),
        ],
      },
    ],
  };
}
