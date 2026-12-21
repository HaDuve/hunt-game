// Lore cards (interactability pass, Dec 2026): a few lines on each hacker and each kind of district, shown on hover, a long
// press or the controller ring. Pure data: the hackers' looks live in cast.ts, the districts' stats in city.ts.
import type { DistrictKey } from './city';
import type { Hacker } from './cast';

/** Each hacker's card: a one-line hook, then who they are and what they did before the job. */
export const HACKER_LORE: Record<Hacker['key'], { tag: string; lore: string }> = {
  cipher: { tag: 'Thinks in three dimensions', lore: 'Builds code you can hold. Cipher wrote the holo-lock on the corp vault, then came back a year later to pick it.' },
  tinker: { tag: 'Never throws anything away', lore: 'Every antenna on that rig was pulled from a skip. Tinker can turn a parking meter into a relay in ten minutes flat.' },
  oracle: { tag: 'Reads the net like weather', lore: 'Oracle saw the leak coming three days early and said nothing. The chrome arm came from the last time someone asked why.' },
  riot: { tag: 'Loud on purpose', lore: 'Riot\'s drones did the shouting while the crew walked out the back. The gas mask is for show. Mostly.' },
  relic: { tag: 'Coded before the corp existed', lore: 'Relic still types on a keyboard older than the hunters chasing them, and still finds holes the new kids miss.' },
  glitch: { tag: 'Takes what isn\'t nailed down', lore: 'Glitch copied the evidence onto the shards in the first place. The tablet still has a backup. Probably.' },
  static: { tag: 'The quiet between signals', lore: 'Static jams a ping with a pocket radio and a bad attitude. Nobody has seen the face behind the screen.' },
};

/** Each kind of district: a line of street lore beside the game's own blurb. */
export const DISTRICT_LORE: Record<DistrictKey, string> = {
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
};
