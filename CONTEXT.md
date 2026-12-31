# Hunt Game

A hacker on the run hides in plain sight in a city full of people while a corporation's hunters look for them.

The corp froze the hacker's accounts, so there is no money: whatever they need, they ask for, find or steal. The game shows this (a declined card, a stranger who shares) and never explains it.

## Language

### Hiding in plain sight

**Outfit**:
The clothes you wear, copied from a kind of city person (worker, cleaner, visitor, local). It decides which part you can play.
_Avoid_: Look, skin, costume

**Part**:
What a person in your outfit would be doing at this place and hour, such as a cleaner sweeping a sidewalk.
_Avoid_: Role, routine, disguise

**In part**:
Doing your outfit's part where and when it fits.
_Avoid_: Blending, hidden, in cover (the cover streak is something else)

**Check**:
The few seconds in which a nearby hunter studies you before deciding whether you belong.
_Avoid_: Look, scan, spotting

**Slip**:
The thing you did that a hunter noticed as not belonging.
_Avoid_: Mistake, tell, out of character

**Stale**:
Said of a place where you already passed a check: playing a part there convinces nobody until you move on.
_Avoid_: Burned, used up

**Opening**:
The short time after a passed check in which that hunter does not watch you.
_Avoid_: Reward window, cooldown

### The hunt

**Speedhunt**:
Up to eight hours in which the hunters may ping one hacker four times. It starts with the first ping. Only the boss calls one. The roads stay open; Custom Mode can shut every way out of every district for as long as it lasts. It goes on when the hacker gets out of the district: every hunter follows the next ping. The German game says Speedhunt too.
_Avoid_: Raid, lockdown (that is the night the backdoor opens), manhunt

**Followers**:
Hunters who chased a hacker out of a district and are on their way into the next one, on foot, in their car or on the metro. The chase goes on while there are any.
_Avoid_: Pursuers, tail (that is a calm hunter who walks behind you)

**Ping trail**:
Your last three pings, as the hunters remember them. They expect you to go straight on along it. Nothing on your screen draws it.
_Avoid_: Trace, history

**Block search**:
What one or two hunters are sent to do after two pings on one block: they take it that you are there, look at everyone they meet and check every dumpster, roof, shop and park at or between the two. In the code: comb.
_Avoid_: Sweep (that is the ping itself), raid

### Saves

**Story-Mode**:
A save played with everything the game has: the opening film, hacks, mods, implants and hints, in runs of two days. The default of a new save, every save from before the choice, and the only mode with a leaderboard.
_Avoid_: Arcade, normal, campaign

**Custom Mode**:
A save whose runs have in them what the player switched on: story, hacks, mods, XP, side quests, needs, pings, speedhunts, and how much of each. It starts with one speedhunt a day at most and no hacks, mods or XP. No leaderboard. Saves store it as `hardcore`, its first name; it was Quick play after that. In the code: `custom.ts`, `rules(s)`.
_Avoid_: Quick play, hardcore, normal mode

**Plain run**:
A Custom Mode run without the story: no film, briefing, news card or hint, straight on 3, 2, 1, GO.

### Finding the fun

**Street test**:
The small version of the game, one district and one day, used to find out whether acting the part is fun.
_Avoid_: Demo, tutorial, prototype
