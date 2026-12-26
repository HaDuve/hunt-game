// Lore cards (interactability pass, Dec 2026): a few lines on each hacker and each kind of district, shown on hover, a long
// press or the controller ring. Pure data: the hackers' looks live in cast.ts, the districts' stats in city.ts.
import type { DistrictKey, Role } from './city';
import type { ContactHelp } from './meta';
import type { Hacker } from './cast';
import { t, N_, localize } from './i18n';

/** Each hacker's card: a one-line hook, then who they are and what they did before the job. */
export const HACKER_LORE: Record<Hacker['key'], { hook: string; lore: string }> = localize({
  cipher: { hook: 'Thinks in three dimensions', lore: 'Builds code you can hold. Cipher wrote the holo-lock on the corp vault, then came back a year later to pick it.' },
  tinker: { hook: 'Never throws anything away', lore: 'Every antenna on that rig was pulled from a skip. Tinker can turn a parking meter into a relay in ten minutes flat.' },
  oracle: { hook: 'Reads the net like weather', lore: 'Oracle saw the leak coming three days early and said nothing. The chrome arm came from the last time someone asked why.' },
  riot: { hook: 'Loud on purpose', lore: 'Riot\'s drones did the shouting while the crew walked out the back. The gas mask is for show. Mostly.' },
  relic: { hook: 'Coded before the corp existed', lore: 'Relic still types on a keyboard older than the hunters chasing them, and still finds holes the new kids miss.' },
  glitch: { hook: 'Takes what isn\'t nailed down', lore: 'Glitch copied the evidence onto the shards in the first place. The tablet still has a backup. Probably.' },
  static: { hook: 'The quiet between signals', lore: 'Static jams a ping with a pocket radio and a bad attitude. Nobody has seen the face behind the screen.' },
  moth: { hook: 'Drawn to anything that transmits', lore: 'Moth\'s drone lands on corp antennas and listens. The steel jaw is from the first one that turned out to be a trap.' },
  relay: { hook: 'Always on some frequency', lore: 'Relay walks the city with a radio mast on their back, so the crew can talk where the corp has cut the lines.' },
});

/** Each kind of district: a line of street lore beside the game's own blurb. */
export const DISTRICT_LORE: Record<DistrictKey, string> = localize({
  oldtown: 'Cobbles, corner cafés and grandmothers who still leave a spare key under the mat. The corp never bought it.',
  downtown: 'Glass towers and a hundred thousand lanyards. Nobody looks twice at one more tired face.',
  harbor: 'Cranes, containers and vans that leave before dawn. The night shift asks no questions.',
  riverside: 'Parks along the water where the joggers outnumber the cameras. Fountains on every path.',
  market: 'Smoke, shouting and noodle stalls. Lose a tail in the crowd, eat on the way out.',
  campus: 'Libraries open all night and lawns full of students who sleep anywhere. You fit right in.',
  station: 'Every metro line meets here. Shelters, night trains, and patrols that never sleep.',
  yards: 'Freight sheds and dead sidings. Pitch black after dark, and the only witnesses are rats.',
  suburbs: 'Hedges, cul-de-sacs and neighbours who report anything. Gardens make a decent bed.',
  strip: 'Neon all night, arcades and bars. Food at any hour, but nowhere is ever dark.',
  civic: 'Ministries and wide squares built to be watched. Fountains, libraries, and one more hunter.',
  underpass: 'Concrete under the overpasses. Shelters, clothes swaps, and alleys too tight for a patrol.',
});

/** Each kind of contact (by the role they had when you met): who they are, and what that means for you in a run. The `use`
 *  line is true to the sim: every contact says yes to food, water and a couch at any hour, always has one rumour, never
 *  talks to hunters; the role decides where and when you find them (sim.ts scheduleTarget) and whether they drive. */
export const CONTACT_LORE: Record<Role, { hook: string; lore: string[]; use: string }> = localize({
  worker: {
    hook: 'Office hours, office gossip',
    lore: ['Hates the corp more than you do: they sign the payslips. Hears every rumour that passes the coffee machine.', 'Badge on a lanyard, head down, owes the corp nothing. Lunch breaks are long and full of talk.'],
    use: 'At their desk 8 to 17, at the café over lunch and until 19. Has a car: lifts until 23:00.',
  },
  cleaner: {
    hook: 'Invisible on every street',
    lore: ['Sweeps the same streets every day and sees everything. Nobody ever asks a cleaner what they saw. Until you did.', 'Knows which doors stay unlocked and which cameras are dead. Keeps it to themself, except for you.'],
    use: 'Out on the streets 7 to 20, home after that. No car, so no lifts.',
  },
  visitor: {
    hook: 'Just passing through',
    lore: ['In town for a week that turned into a month. No one here knows them, which suits you both.', 'Carries a map they never read and a camera full of hunters. Thinks this is the best holiday ever.'],
    use: 'At the café in the morning and evening, in the park 11 to 20. Rental car: lifts until 23:00.',
  },
  local: {
    hook: 'Born on this block',
    lore: ['Has lived here forty years and watched the corp buy every building but theirs. Their door is always open to you.', 'Knows every neighbour by name and every shortcut by heart. Tells the hunters nothing, with a smile.'],
    use: 'Café in the morning, park 10 to 16, café again, home from 19. Has a car: lifts until 23:00.',
  },
});
/** What every contact does for you, whatever their role (sim.ts: mood 'loyal'). */
export const CONTACT_PERK = N_('Never talks to hunters. Food, water and a couch at any hour while they have some, and one shard rumour a run.');
/** A contact's lore line: always the same one for the same person. */
export const contactLore = (c: { name: string; role: Role }) => {
  const l = CONTACT_LORE[c.role] ?? CONTACT_LORE.local;
  let h = 0;
  for (const ch of c.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { hook: l.hook, lore: l.lore[h % l.lore.length], use: l.use };
};
const n = (k: number, one: string, many: string) => (k === 1 ? one : many).replace('{0}', String(k));
/** How a contact helped you so far, from the save: real counts only. No record (older saves): says so. */
export function contactHistory(c: { since: number; help?: ContactHelp }): string {
  const h = c.help;
  if (!h) return t('On your side since run {0}. Favours from before then weren\'t written down.', c.since);
  const did = [
    h.tips ? n(h.tips, t('{0} shard rumour'), t('{0} shard rumours')) : '', h.food ? n(h.food, t('{0} meal'), t('{0} meals')) : '',
    h.water ? n(h.water, t('{0} bottle of water'), t('{0} bottles of water')) : '',
    h.couch ? n(h.couch, t('{0} night on their couch'), t('{0} nights on their couch')) : '', h.lift ? n(h.lift, t('{0} lift'), t('{0} lifts')) : '',
  ].filter(Boolean);
  const runs = h.runs ?? 1;
  const head = t('On your side since run {0}{1}.', c.since, runs > 1 ? t(', in {0} runs', runs) : '');
  return did.length ? `${head} ${did.join(', ').replace(/, ([^,]*)$/, t(' and {0}', '$1'))}.` : t('{0} No favours yet: ask for one.', head);
}
