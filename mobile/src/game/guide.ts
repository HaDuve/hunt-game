// The how-to-play guide (decisions 301, 327): what it says, most important first. Pure data, drawn by ui/Guide.tsx.
//
// It is short, and it has no numbers (owner, Dec 2026): what a rule means for you, not what it measures. The HUD, the signs and
// the menus show the numbers where you need them. guide.test.ts fails on a digit and on a line or a rule that grows too long.
//
// It must never fall behind the rules either:
//   - what can be read from the rules is: who counts as odd or as a giveaway (ODD), when an outfit has its part (PARTS);
//   - needs, places, ways to travel, outfit parts, deeds and item kinds are Records over the rules' own types, so a new one
//     doesn't compile until it is explained;
//   - what a word claims about a constant ("slower", "in the evening") is checked in guide.test.ts;
//   - a new first-time tip (= a new mechanic) needs its topic in TIP_TOPIC, and a new decision its "Guide:" note (guide.test.ts).
import type { Need, TravelMode } from '../../../src/survival/sim';
import { CAT, type ItemCat } from '../../../src/survival/names';
import { ODD, type Act } from '../../../src/survival/odd';
import { STREET_LOOKS } from '../../../src/survival/street';
import type { Role } from '../../../src/survival/city';
import { t } from '../../../src/survival/i18n';
import { LOOK } from './game';
import { partLines } from './parts';
import { TIPS } from './tips';

/** An icon, a few words, and what there is to know about them. */
export type GuideRow = { icon: string; name: string; text: string };
export type TopicId = 'controls' | 'blend' | 'chase' | 'hq' | 'sight' | 'pings' | 'needs' | 'people' | 'places' | 'travel' | 'night' | 'roofs' | 'speedhunt' | 'gear' | 'campaign';
/** Things a hunter takes the same way. `tone`: the colour their view has for it in the street (Settings, "Show what hunters see"). */
export type GuideGroup = { tone: 'fine' | 'odd' | 'giveaway'; name: string; text: string; items: { icon: string; name: string }[] };
/** `gist`: the rule in one sentence, always on show. `facts`, `rows`, `more` and `groups` open under it, in
 *  that order. The controls draw their own legend. */
export type Topic = { id: TopicId; icon: string; title: string; gist: string; facts?: string[]; rows?: GuideRow[]; more?: string[]; groups?: GuideGroup[] };
export type Guide = { win: GuideRow[]; lose: GuideRow[]; start: GuideRow[]; topics: Topic[] };

/** Where the guide explains what a first-time tip is about. */
export const TIP_TOPIC: Record<string, TopicId | 'win' | 'start'> = {
  you: 'start', hunter: 'chase', npc: 'people', park: 'places', bench: 'places', bin: 'places', fountain: 'places', cafe: 'places', cafeIn: 'places', laundry: 'places', bags: 'blend',
  library: 'places', shelter: 'places', shop: 'places', boutique: 'places', line: 'places', door: 'chase', fence: 'chase', phone: 'places', board: 'places', clothes: 'places', gate: 'travel', subway: 'travel', van: 'travel',
  rumour: 'win', ping: 'pings', pingSleep: 'pings', speedhunt: 'speedhunt', known: 'blend', joker: 'gear', clue: 'win', exit: 'win', area: 'win', dark: 'night', torch: 'night', lid: 'chase',
  part: 'blend', check: 'blend', opening: 'blend', hq: 'hq', corpcar: 'hq',
};
const needRow = (k: Need): GuideRow => ({
  thirst: { icon: 'water', name: t('Water'), text: t('Fountains, taps, locals.') },
  hunger: { icon: 'food', name: t('Food'), text: t('Locals, the shelter, bins, cafés in the evening.') },
  energy: { icon: 'zzz', name: t('Sleep'), text: t('A friend’s couch, a shelter bed, a bench if you must.') },
} satisfies Record<Need, GuideRow>)[k];
const wayRow = (k: TravelMode): GuideRow => ({
  walk: { icon: 'road', name: t('On foot'), text: t('Past the road sign at the edge of the district.') },
  subway: { icon: 'metro', name: t('Metro'), text: t('Get on unseen. Don’t ride too long: ticket checks.') },
  van: { icon: 'van', name: t('Delivery van'), text: t('Hide between the parcels, get off where it stops.') },
  lift: { icon: 'car', name: t('A ride'), text: t('Set a pin on the city map and ask a friend, by day.') },
} satisfies Record<TravelMode, GuideRow>)[k];
/** The places worth a line of their own, under the names their tips use. */
const PLACE_TIPS = ['fountain', 'cafe', 'shop', 'boutique', 'laundry', 'library', 'shelter', 'board', 'clothes', 'line', 'bin', 'phone'] as const;
const placeRow = (k: (typeof PLACE_TIPS)[number]): GuideRow => ({
  icon: TIPS[k].icon, name: TIPS[k].title,
  text: ({
    fountain: t('Free water.'), cafe: t('Leftovers in the evening.'), shop: t('Browse, and nobody looks twice.'), boutique: t('Steal an outfit that fits in here.'), laundry: t('Clothes in the dryers.'), library: t('Leads to shards.'),
    shelter: t('Soup, and a bed. Hunters check the beds at night.'), board: t('A lead to a shard or the backdoor, marked on your map.'), clothes: t('A new outfit.'), line: t('Somebody’s clothes, at night.'), bin: t('Scraps, or a hiding place.'), phone: t('Send hunters the wrong way.'),
  } satisfies Record<typeof k, string>)[k],
});
/** What an outfit is seen doing, where and when, one line each. */
const partRow = (look: Role): GuideRow => ({ icon: LOOK[look][0], name: LOOK[look][1], text: partLines(look).map((x) => x.text).join('\n') });
const gearRow = (k: ItemCat): GuideRow => ({
  icon: CAT[k].glyph, name: CAT[k].Many,
  text: ({ joker: t('Programs that run once. Shards load new ones.'), perk: t('Gear for the whole run. You earn it with feats.'), skill: t('One at each level-up, until the run ends. They stand beside your needs.') } satisfies Record<ItemCat, string>)[k],
});

/** What you do, sorted by how a hunter takes it. The rules' own table decides which group a deed is in. */
function deeds(): GuideGroup[] {
  const by: Record<Exclude<Act, 'stand'>, [icon: string, name: string]> = {
    walk: ['steps', t('Just walking')], sprint: ['shoe', t('Sprinting')], rummage: ['bin', t('Digging through bins')], rough: ['zzz', t('Sleeping outside')], fence: ['fence', t('Hopping a fence')],
    honk: ['car', t('A driver honks at you')], alarm: ['sound', t('Setting off a car alarm')], change: ['shirt', t('Changing clothes')], climb: ['ladder', t('Climbing and roofs')],
    gear: ['hacker', t('Wearing hacker gear')], steal: ['bag', t('Stealing')], breakIn: ['lock', t('Breaking in')], trespass: ['hq', t('Walking into their HQ')],
  };
  const tone = (k: Act): GuideGroup['tone'] => (ODD[k].proof ? 'giveaway' : ODD[k].jump || ODD[k].rate[1] ? 'odd' : 'fine');
  const items = (x: GuideGroup['tone']) => (Object.keys(by) as (keyof typeof by)[]).filter((k) => tone(k) === x).map((k) => ({ icon: by[k][0], name: by[k][1] }));
  return [
    { tone: 'fine', name: t('Harmless'), text: t('Unless you get close.'), items: items('fine') },
    { tone: 'odd', name: t('Odd'), text: t('They come to look. Close by, they may chase you.'), items: items('odd') },
    { tone: 'giveaway', name: t('Dead giveaway'), text: t('They chase you, even from far away.'), items: items('giveaway') },
  ];
}

/** The whole guide in the current language, from the rules as they are now. */
export function guide(): Guide {
  return {
    win: [
      { icon: 'shard', name: t('Find the shard'), text: t('Notice boards, papers and locals know where. It is the key.') },
      { icon: 'door', name: t('Find the backdoor'), text: t('A steel door on a house wall. The same leads point to it.') },
      { icon: 'dawn', name: t('Survive until it opens'), text: t('The door says when. With the whole key, you just walk through.') },
    ],
    lose: [
      { icon: 'shield', name: t('A hunter grabs you'), text: t('They only have to get close enough.') },
      { icon: 'hourglass', name: t('You collapse'), text: t('Too long without water, food or sleep.') },
    ],
    start: [
      { icon: 'shirt', name: t('Take off the hacker gear'), text: t('Find a clothes bin. Hunters know your gear from far away.') },
      { icon: 'hand', name: t('Walk up to people and things'), text: t('The sign over them says what you can do.') },
      { icon: 'fountain', name: t('Drink at a fountain'), text: t('Thirst ends a run fastest.') },
    ],
    topics: [
      { id: 'controls', icon: 'pad', title: t('Controls'), gist: t('How you move, act and open the map.'),
        facts: [t('Without a mouse: face something further off and act. You walk to it.'), t('A grey sign: nothing to do there for now.'), t('Fast forward runs until something happens.')] },
      {
        id: 'blend', icon: 'mask', title: t('Blend in'), gist: t('Dress and act like the people here, and hunters walk past.'),
        facts: [
          t('Clothes: bins, laundry, shops, and washing lines at night.'),
          t('A hunter checks you? Play your part and hold still.'),
          t('Each kind of place fools them once. Then move on.'),
          t('Change out of sight. Again once they know your outfit.'),
        ],
        rows: STREET_LOOKS.map(partRow),
      },
      {
        id: 'chase', icon: 'shield', title: t('Hunters'), gist: t('Spotted? Run and break their line of sight.'),
        facts: [
          t('Corners, fences and ladders shake them off.'),
          t('Lost you by a door? They look inside. In there, stay calm.'),
          t('Stay out of the corners of the map: often a dead end.'),
          t('Sprint in short bursts, before you run out of breath.'),
          t('A dumpster hides you if nobody sees you climb in. Listen for heavy boots.'),
          t('Spotted means a star, and stars make them faster. Lie low, and they fade.'),
        ],
      },
      {
        id: 'hq', icon: 'hq', title: t('The hunters’ HQ'), gist: t('They start there, rest there and lock up hackers. It’s on your map.'),
        facts: [
          t('Their black car drives them. They see you from inside. Its engine is deep.'),
          t('Another hacker caught? Soon a hunter and the car are at the HQ.'),
          t('Hungry and tired hunters go home for a break. Fewer are outside then.'),
          t('An operator sits at the screens and walks the rooms now and then.'),
          t('Inside, no outfit helps you.'),
          t('Steal the camera tapes in there, and the cameras forget your face.'),
        ],
      },
      {
        id: 'sight', icon: 'eye', title: t('What hunters notice'), gist: t('The closer they are, the less you can get away with.'),
        facts: [
          t('They look ahead. Slip past behind their back.'),
          t('Darkness and crowds hide you.'),
          t('The longer they look, the surer they get. Walk out of view.'),
          t('In clothes they don’t know, you can run or climb for a moment.'),
          t('Settings can paint these colours on the street.'),
        ],
        groups: deeds(),
      },
      {
        id: 'pings', icon: 'ping', title: t('Pings'), gist: t('Every few hours the corp learns roughly where you are.'),
        facts: [
          t('Get under a roof before it lands: they search wider, and look into places.'),
          t('Then move on and change direction.'),
          t('Pinged twice in one place? They check everyone and every hiding spot.'),
          t('Stay near people. Alone, you are the one they check.'),
          t('Each day and each star brings them sooner.'),
        ],
      },
      {
        id: 'needs', icon: 'water', title: t('Water, food, sleep'), gist: t('Run out, and you get slow. Then you collapse.'),
        rows: (['thirst', 'hunger', 'energy'] satisfies Need[]).map(needRow),
        more: [t('There is no money. You ask, find or steal.')],
      },
      {
        id: 'people', icon: 'smile', title: t('People'), gist: t('Locals share water, food, rumours and a couch.'),
        facts: [
          t('Their face shows their mood. Hostile ones call the corp.'),
          t('Win hearts to make friends. Friends share what they have.'),
          t('Seen stealing? Get out of sight before they call.'),
          t('Asked who you are? Say what fits your clothes and the street.'),
          t('Whoever believes you comes to help at a check, once a run.'),
          t('Only a favour makes a friend loyal. You meet loyal friends again.'),
        ],
      },
      {
        id: 'places', icon: 'shop', title: t('Places'), gist: t('A lit door is open.'),
        rows: PLACE_TIPS.map(placeRow),
        more: [t('Closed? Pick the lock, but don’t stay long.')],
      },
      {
        id: 'travel', icon: 'map', title: t('Changing districts'), gist: t('Leave when it gets hot, and don’t let hunters see you go.'),
        rows: (['walk', 'subway', 'van', 'lift'] satisfies TravelMode[]).map(wayRow),
        more: [
          t('Hunters on your heels follow you into the next district.'),
          t('A hunter on your train? Get off at the next station.'),
          t('With several stars, metro cameras know you too.'),
        ],
      },
      {
        id: 'night', icon: 'moon', title: t('Night'), gist: t('The dark hides you. Empty streets don’t.'),
        facts: [
          t('Stay out of lamp light and flashlight beams.'),
          t('Followed? Walk on calmly, or slip out of sight.'),
          t('Sleep behind a door. Outside, hunters can find you.'),
        ],
      },
      {
        id: 'roofs', icon: 'ladder', title: t('Roofs'), gist: t('Good for getting away, bad for staying.'),
        facts: [
          t('The higher the roof, the further you see.'),
          t('Hunters climb ladders too, slower than you. Low on one they pull you down.'),
          t('You can only walk on to a roof of the same height.'),
          t('Cables take you to another roof or down to the street.'),
          t('Mattresses up there hide you from drones and the street.'),
          t('Stay too long and a drone comes.'),
        ],
      },
      {
        id: 'speedhunt', icon: 'fence', title: t('Speedhunt'), gist: t('The boss picks one hacker and pings them again and again.'),
        facts: [
          t('Nobody says who. It may be you.'),
          t('Move after every ping, never in a straight line.'),
          t('Leave the district and every hunter follows the next ping.'),
        ],
      },
      {
        id: 'gear', icon: CAT.joker.glyph, title: t('{0}, {1}, {2}', CAT.joker.Many, CAT.perk.Many, CAT.skill.Many), gist: t('Tricks that bend the rules for you. In Custom Mode you switch them on.'),
        rows: (['joker', 'perk', 'skill'] satisfies ItemCat[]).map(gearRow),
        more: [t('Shards, nights and risky moves level you up.')],
      },
      {
        id: 'campaign', icon: 'news', title: t('The big goal'), gist: t('Each escape smuggles out evidence, until the corp falls.'),
        facts: [
          t('Caught? You keep your mods, districts and contacts.'),
          t('Whoever caught you comes back with a new trick.'),
          t('Story-Mode has it all, and the leaderboard.'),
          t('In Custom Mode you choose what is in your next run.'),
          t('A nasty name on the leaderboard? The flag beside it hides it for everybody.'),
        ],
      },
    ],
  };
}

/** The rules that can be read on their own, without their title: one of them stands on the loading screen (`roll`: 0 to 1). */
const ALONE: readonly TopicId[] = ['blend', 'chase', 'sight', 'pings', 'people', 'travel', 'night', 'campaign'];
export function loadingLine(roll: number): string {
  const lines = guide().topics.filter((x) => ALONE.includes(x.id));
  return lines[Math.min(lines.length - 1, Math.floor(roll * lines.length))].gist;
}
