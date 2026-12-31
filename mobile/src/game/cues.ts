// World cues (QA round, Dec 2026): the log toasts are gone from the screen, so what only a toast used to say is now said
// as a short word in the lane under the status bar (lane.ts), with the rewards. Everything still goes in
// the event log. A line not listed here is either visible in the world already (bubbles, the drone, the HONK! plate, the
// spotted banner, beat cards, need and XP pops, the HUD ping pill) or is flavour: it stays in the log only.
import type { Pop } from './game';
import { t, localize } from '../../../src/survival/i18n';

/** `big`: boxed and held longer, for warnings and wins you must not miss. */
export type Cue = { word: string; tone: Pop['tone']; big?: boolean };
type Rule = [RegExp, Cue | ((m: RegExpMatchArray) => Cue)];

const no = (word: string): Cue => ({ word, tone: 'bad' });
const warn = (word: string): Cue => ({ word, tone: 'bad', big: true });
const good = (word: string, big = false): Cue => ({ word, tone: 'good', big });
const lead = (word: string): Cue => ({ word, tone: 'rare', big: true });
const hack = (word: string, big = false): Cue => ({ word, tone: 'gold', big });

/** First match wins, so the narrow lines come before the broad ones. */
const RULES: Rule[] = localize([
  // ---- A perk unlocked by what you did this run. ----
  [/^🔓 .+ earned/u, good('MOD EARNED', true)],

  // ---- You tried, and it didn't happen: the reason, where you stand. ----
  [/^Can’t get there/u, no('CAN’T REACH')],
  [/Beds open at (\d\d:\d\d)/u, (m) => no(t('OPENS {0}', m[1]))],
  [/Sealed until (\d\d:\d\d)/u, (m) => no(t('SEALED TILL {0}', m[1]))],
  [/Not again yet: try in ([\dh]+(?: min)?)/u, (m) => no(t('WAIT {0}', m[1].replace(' min', 'm')))],
  [/line's dead\. Try again in (\d+h)/u, (m) => no(t('WAIT {0}', m[1]))],
  [/is closed|sign: closed|We're closing|Kitchen's closed|We hand out leftovers from/u, no('CLOSED')],
  [/Still full|every bed is taken/u, no('FULL')],
  [/One bowl each|You already asked|pot's empty|nothing left right now/u, no('COME BACK LATER')],
  [/picked clean/u, no('PICKED CLEAN')],
  [/wet cardboard|Just flyers for lost cats|Nothing in the papers|Nothing new: you already know/u, no('NOTHING')],
  [/Bone dry/u, no('DRY')],
  [/Nothing in the dryers fits/u, no('NO FIT')],
  [/Missed it! The van/u, no('MISSED IT')],
  [/^🚗 It drove off/u, no('GONE')],
  [/No opening\. Wait until/u, no('NO OPENING')],
  [/Too winded to jump/u, no('TOO WINDED')],
  [/Start with a chat first/u, no('CHAT FIRST')],
  [/No safehouse in this district/u, no('NO SAFEHOUSE HERE')],
  [/No hunter here is free/u, no('NO TAKERS')],
  [/No shard signals left/u, no('NO SIGNALS LEFT')],
  [/No hack, no deal/u, no('NO HACK')],
  [/still a hacker hoodie|still hacker gear|No wash makes a hacker hoodie/u, no('STILL A HACKER')],
  [/Safe till morning\. You get up on your own/u, no('ASLEEP TILL MORNING')],
  [/No use in hacker gear/u, no('DISGUISE FIRST')],
  [/Nobody nearby to send a song|No hunter is close enough to blind/u, no('NOBODY IN RANGE')],

  // ---- Danger you have to act on. ----
  [/called it in!|called the corp on you/u, warn('CALLED IN')],
  [/You are locked in/u, warn('LOCKED IN')],
  [/alarm panel calls it in/u, warn('ALARM')],
  [/^🎫 Thrown out at/u, warn('THROWN OUT')],
  [/^👣 Followed!/u, warn('FOLLOWED')],
  [/^📡 Speedhunt: ping.*Faraday/u, good('PING BLANKED', true)],
  [/^📡 Speedhunt: ping.*off the grid/u, good('OFF THE GRID', true)],
  [/^📡 Speedhunt: ping.*decoy/u, good('DECOY HIT', true)],
  [/^📡 Speedhunt: ping.*wrong street/u, good('WRONG STREET', true)],
  // The console has the count.
  [/^📡 Speedhunt: ping.*, on /u, good('PING, NOT ON YOU')],
  [/^📡 Speedhunt: ping/u, warn('PING! MOVE')],
  [/^🚧 No way out/u, no('ROADS SHUT')],
  [/^🎧 Boss channel/u, warn('SPEEDHUNT COMING')],
  [/^📡 Ping in|trips an alarm\. The ping|traced the hack\. Ping in/u, warn('PING SOON')],
  [/^🛡️ .*arrives from next door/u, warn('BACKUP')],
  [/^🛡️ The whole crew/u, warn('WHOLE CREW COMING')],
  [/^🛡️ A hunter tracked you/u, warn('TRACKED')],
  [/^👀 .*A hunter comes to (check|look)/u, warn('COMING TO LOOK')],
  [/hunter questioned someone you met/u, warn('WITNESS TALKED')],
  [/^🛸 A drone is up/u, warn('DRONE UP')],
  [/^🛸 The drone has you/u, warn('DRONE LOCK')],
  [/^⚡ Zapped/u, warn('ZAPPED')],
  [/SCREECH!/u, no('SCREECH!')],
  [/jacket snags and the fence rattles/u, warn('LOUD!')],
  [/^⚠️ Parched/u, warn('PARCHED')],
  [/^⚠️ Starving/u, warn('STARVING')],
  [/^⚠️ Exhausted/u, warn('EXHAUSTED')],
  [/scraps were off/u, no('FOOD POISONING')],
  [/^😮‍💨 Out of breath/u, no('OUT OF BREATH')],
  [/safehouse is burned/u, warn('SAFEHOUSE BURNED')],
  [/couch is off|No time for the car|lift is off/u, no('PLAN’S OFF')],

  // ---- Leads: something new to go for. ----
  [/narrows the 📶 signal down/u, lead('SIGNAL NARROWED')],
  [/narrows the 🚪 backdoor down/u, lead('DOOR AREA NARROWED')],
  [/🚪 backdoor is |traced the 🚪 backdoor/u, lead('BACKDOOR LEAD')],
  [/^🚪 The backdoor .*opens in (\d+h)/u, (m) => lead(t('DOOR OPENS IN {0}', m[1].toUpperCase()))],
  [/📶 shard signal|^📶 Signal locked|A dead drop, marked/u, lead('SHARD LEAD')],
  [/^📍 .* on your GPS/u, lead('ON YOUR GPS')],

  // ---- It worked. ----
  [/No longer a match|looking for someone else now|description they have is useless/u, good('OFF THEIR LIST', true)],
  [/you look like a \w+ now/u, good('NEW OUTFIT')],
  [/Wanted level dropped|The heat is off/u, good('HEAT DOWN', true)],
  [/trail goes cold/u, good('TRAIL COLD', true)],
  [/They shrug and put the phone away|Just another customer now/u, good('IN THE CLEAR')],
  [/Lost you\. The drone circles|drone loses its signal/u, good('DRONE LOST YOU')],
  [/They really like you now/u, good('NEW CONTACT', true)],
  [/keycard is yours/u, good('KEYCARD')],
  // Bag swap (decision 337).
  [/^👕 Clothes the corp has no file on|^👁 The corp finds no file/u, good('NOT ON FILE', true)],
  // The drone after a friend (decision 340).
  [/^🛸 The drone filmed you/u, warn('FILMED')],
  [/^🛸 You lost them/u, no('TOO FAR OFF')],
  [/^🛸 The drone follows (.+)\. You see/u, (m) => good(t('YOUR DRONE IS ON {0}', m[1].toUpperCase()), true)],
  [/^🚁 The drone is on your deck/u, good('YOUR DRONE', true)],
  [/^🎒 They saw the swap/u, warn('THEY SAW IT')],
  [/^🎒 (The bag has to wait|Too late)/u, no('THE BAG HAS TO WAIT')],
  // The hunters' HQ and car (decision 338).
  [/^🚘 They take .* to the cells/u, warn('OFF TO THEIR HQ')],
  [/^🚘 Their car has seen you/u, warn('THEIR CAR SEES YOU')],
  [/^🚘 .*pulls up/u, warn('HUNTERS DROPPED OFF')],
  [/^🏢 .*needs a break/u, good('HUNTER ON A BREAK')],
  [/^🚨 They found the empty shelf/u, warn('THEFT NOTICED')],
  [/^📼 You have the tapes/u, good('TAPES! GET OUT', true)],
  [/^📼 Out with the tapes/u, good('CAMERAS FORGET YOU', true)],
  [/grab the back of the van/u, good('HITCHED')],
  [/twist out of the grip/u, hack('BROKE FREE', true)],
  [/Lazarus loop/u, hack('LAZARUS', true)],
  [/ping sweeps the city and finds nothing|Battery out\. Off the grid/u, good('OFF THE GRID', true)],
  [/PING! Same block as the last one/u, warn('THEY SEARCH YOUR BLOCK')],
  [/^⚠️ Two pings in one place/u, warn('GET OUT OF THERE')],
  [/^⚠️ A hunter is about to look in here/u, warn('THEY LOOK IN HERE')],
  [/^🗑️ A hunter opens the lid|^🚪 A hunter forces/u, warn('FOUND! RUN')],
  [/PING! It hits your 🎭 decoy/u, good('DECOY HIT', true)],
  [/PING! Your jammer/u, good('WRONG STREET', true)],
  [/^🧠 Your alibi holds/u, good('ALIBI HOLDS', true)],
  [/hunter heads off the other way/u, good('HUNTER SENT AWAY', true)],
  [/False trail laid/u, hack('FALSE TRAIL SET', true)],
  [/You are in\. The good stuff/u, hack('YOU ARE IN')],
  [/In and out\. No trace/u, good('NO TRACE')],

  [/^🚧 Speedhunt over.*roads are open/u, good('ROADS OPEN', true)],
  [/^🚧 Speedhunt over/u, good('SPEEDHUNT OVER', true)],
  [/^🎯 It was after you/u, hack('BLAMED SOMEONE ELSE', true)],
  [/^🎯 It was never after you/u, good('NOT AFTER YOU', true)],
  [/^🛂 gatecrash/u, hack('ROADS OPEN FOR YOU', true)],

  // ---- Hacks you ran, and what your implants did for you. ----
  [/loaded on your /u, hack('LOADED')],
  [/^⚡ Speed hacker/u, hack('NEW HACK', true)],
  [/Cortex RAM compiled/u, hack('COMPILED OVERNIGHT', true)],
  [/Mirror RAM kept a copy/u, hack('KEPT A COPY', true)],
  [/^💉 adrenal/u, hack('NEVER TIRED')],
  [/^📍 snare/u, hack('CHASERS SLOWED')],
  [/^💊 wake/u, hack('WIDE AWAKE')],
  [/^🗑 scrapmap/u, hack('BINS MARKED')],
  [/^💬 charm/u, hack('SMOOTH TALKER')],
  [/^👁 facejam/u, hack('FACE JAMMED')],
  [/^🧤 grip/u, hack('FAST CLIMBER')],
  [/^👟 stride/u, hack('MORE BREATH')],
  [/^🧠 focus/u, hack('DOUBLE XP')],
  [/^🍀 rng/u, hack('LUCK +3')],
  [/still on its stick/u, hack('NEW HACK', true)],
  [/^🌑 Blackout/u, hack('BLACKOUT')],
  [/^💨/u, hack('SMOKE')],
  [/lamps? .*strobes?\. (\d+) hunters? blinded/u, (m) => hack(t('{0} BLINDED', m[1]))],
  [/Decoy planted/u, hack('DECOY SET')],
  [/Scanner on/u, hack('LISTENING IN')],
  [/ID now reads "press"/u, hack('PRESS PASS')],
  [/coffee on the café's tab/u, hack('COFFEE ROUND')],
  [/A free song lands on the one/u, hack('1 LOCAL WON')],
  [/A free song lands.*: (\d+) locals/u, (m) => hack(t('{0} LOCALS WON', m[1]))],
  [/Drone jammer on/u, hack('SKY CLEAR')],
  [/afterimage lingers/u, hack('AFTERIMAGE')],
  [/prototype /u, hack('PROTOTYPE', true)],
]);

/** The cue for a log line, or null when the world already shows it (or it is only flavour). */
export function toastCue(text: string): Cue | null {
  for (const [re, cue] of RULES) {
    const m = text.match(re);
    if (m) return typeof cue === 'function' ? cue(m) : cue;
  }
  return null;
}
