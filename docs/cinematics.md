# Cinematics: how a script gets into the game

The script designer has three parts: the craft below, the script format in `src/survival/cinescript.ts`, and its check. `npm run tableread` reads every script aloud with timings and prints what the check says (`npm run tableread -- de` for German). The general version of this method is the `cinematic-script` skill in [claude-skills](https://github.com/HaDuve/claude-skills).

## What each opening is for

| | First intro | A run's opening |
|---|---|---|
| Plays | Once per save, 33 s | Every run, 5 to 7 s |
| Question it plants | The forecast says you will be arrested tonight. Is it ever wrong? | Will it go better than last time? |
| Job | Why you are hunted, and why you hide in a crowd | What happened last time, then go |
| Picture | A hack, the crime forecast with your faces, hunters from every side, night into morning | Where your last run left you: the corp's car, a couch, or a street with a news drone over it |
| Camera | Close on whoever matters: the headline, whoever speaks, the way out shutting. The lights go out, then it climbs out over the city | Starts on what happened, ends where the run starts |
| Voices | Crew, newsreader, corp radio, three subtitles | One line that says what happened (corp radio, a friend, the newsreader), one answer from the crew |
| Never shows | Anything about a last run | The arrest, an alarm, the lockdown, the server-room screen |

## The first intro, beat by beat

| Beat | Who wants what | What turns it | Link |
|---|---|---|---|
| `forecast` | The crew wants the evidence out of MegaCorp, and finds it | The crime forecast cuts in: four hackers will be arrested tonight. The faces are theirs | opens |
| `doubt` | They want it to be a mistake | The forecast is never wrong, and midnight is 13 minutes away | but |
| `lockdown` | They want to beat it: the evidence says the corp rigs it, so they book a flight | The screen flashes ALL ACCOUNTS FROZEN and the card is dead; then the whole city is locked, so they stay inside | therefore |
| `hunt` | The corp wants its forecast to come true | Four hunters come in from every side; the crew waits for daylight and a crowd | therefore |
| `plan` | You want out | Three shards, four days | therefore |

Nobody walks in the intro (decision 349). A beat where the four ran out, saw camera 7 and ran back in was cut: it undid itself, and four people turning round in one doorway got in each other's way.

## A run's opening, by how the last run ended

| Last run | Where | What you see | What it says |
|---|---|---|---|
| Caught, or caught by your nemesis | `van` | Night. The corp's car drives you off. One of the crew steps in front of it with both arms out, one opens its back door, you get out, they let it through, and the sun comes up | You were caught, and your friends came for you |
| Collapsed | `couch` | Dark, then you open your eyes on the hideout's couch, the crew around you | You broke down, and they carried you home |
| Escaped, or nothing to report | `street` | The corp's news drone hangs over the four of you on the street with a headline, the crew answers it, it flies off | What the corp makes of it, and why you go again |

The crew's money is gone (decision 224), and nobody explains it: it is a dead card in the intro, an empty fridge in the hideout, a guard who finds no coin on you. In the city nobody tries a card: they know, so they ask. Keep it that way in new lines.

Every opening ends on the same frame: the four of you on the street where the run starts, then 3 2 1 GO. Nobody walks in or out of the hideout to get there (decision 349): after a catch the run starts where the car left you, and after a collapse the picture goes dark in the room and comes back on the street. After a catch the crew used to run out of the door, back in and out again. The first cut played all of them in front of the server-room screen with a headline and a joke ("You're out already?" "The van door was loose."). Nobody could tell why they stood there again, so what happened is now the picture, not a remark about it.

## How every scene is staged

| Rule | Here |
|---|---|
| One set of bars, one height, from a scene's first frame to GO | `BARS` in `story.ts`, drawn only by `Effects.tsx` |
| Fill the frame. On a phone the top and the bottom of a room are empty unless the camera is close | `introCam().room`: 2.05 to 3.05 times the street's zoom |
| A headline is on screen whole while it is news, a speaker is on screen while they speak | The keys of `introCam()` |
| People are 40% bigger inside, where the furniture is big | `ROOM_SIZE` |
| Rooms go in the dark. Nothing sinks, fades or changes place in front of you | `dipAt` |
| Houses stand still. What has to be low for the scene is low from its first frame until GO | `clear` on the stage and the view |
| The scene ends where the run starts. If it can't, move the start, not the people | `vanSpots`, `startOpening` in `game.ts` |

## The craft, and where it comes from

| Rule | Here | Source |
|---|---|---|
| Every beat follows by *but* or *therefore*, never *and then* | `Beat.link` has no third word | Trey Parker and Matt Stone, NYU 2011 ([comicbook.com](https://comicbook.com/tv-shows/news/south-park-matt-stone-trey-parker-series-number-one-rule)) |
| Every scene answers: who wants what, what if they don't get it, why now | The table above; midnight is the why now | David Mamet's memo to *The Unit* ([No Film School](https://nofilmschool.com/2010/10/david-mamet-drama-a-memo-the-unit-writers)) |
| Make them wonder what happens next, don't explain what just did | "Never wrong" hangs for half a second before "It will be tonight." | Same memo |
| Start inside the action and let questions pull | The hack is already running at 23:47 | In medias res ([Film Stories](https://filmstories.co.uk/features/in-media-res-beginning-in-the-middle/)) |
| A clock and a loss make stakes concrete | "00:00" next to your own faces | *Invisible, Inc.* opens on the agency falling and gives you 72 hours ([Wikipedia](https://en.wikipedia.org/wiki/Invisible,_Inc.)) |
| Make it personal before you make it big | Your own arrest, not "everything the corp has buried" | *The Last of Us* prologue ([Den of Geek](https://www.denofgeek.com/games/the-last-of-us-prologue-analysis-retrospective-breakdown-masterpiece/)) |
| A repeated opening must notice the player | `runScene` reads the last run | Greg Kasavin on *Hades*: moments "where you feel the game is paying attention" ([Game Developer](https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)) |
| The most specific line that fits wins, the general one is the fallback | nemesis and leaks before the plain news | Elan Ruskin, Valve, GDC 2012 ([GDC Vault](https://gdcvault.com/play/1015317/AI-driven-Dynamic-Dialog-through)) |
| In a game of many short runs, story serves the next decision | 5 to 6 s, a tap skips it | *Into the Breach* ([Game Developer](https://www.gamedeveloper.com/design/let-s-compare-and-contrast-the-narrative-design-of-tactical-breach-wizards-and-into-the-breach)) |
| Subtitles: about 38 characters a row, two rows, 15 to 20 characters a second | At most 18 a second, 84 characters | [CMF on BBC limits](https://cmf-fmc.ca/now-next/articles/subtitles-in-video-games-the-best-practices/), [Game Developer](https://www.gamedeveloper.com/audio/how-to-do-subtitles-well-basics-and-good-practices) |

The same guides ask for 1.5 to 2 s per line. The check allows 1.3 s, because some lines are three words long.

House rules, ours and not from a source: the picture says it first and words add what it can't; the narrator gets place, time and the goal, people get everything else; the joke comes after the danger; anything the player will use later (the hunters, the way out, the crowd) is planted here. **The stranger test:** somebody who knows nothing gets every line from the picture under it. A line that needs the lore, or a rule explained first, goes. The first cut failed it: nobody understood why there were four sticks, or what "a short trip" was about.

## To change or add a script

1. Fill in the beat table above first: want, turn, link. A beat with no turn goes.
2. Write the lines in `story.ts` (`INTRO_SHOTS`, `RUN_LINES`), then the German in `i18n.de.ts`.
3. `npm run tableread` and `npm run tableread -- de` until there is nothing to fix.
4. Stage it in `introFrame` / `runFrame`: what is on screen when each line lands.
5. Look at it: `node mobile/test/e2e/intros.cjs <web export> <out>` takes a still at every line, on any size and language.
