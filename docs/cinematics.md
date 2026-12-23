# Cinematics: how a script gets into the game

The script designer has three parts: the craft below, the script format in `src/survival/cinescript.ts`, and its check. `npm run tableread` reads every script aloud with timings and prints what the check says (`npm run tableread -- de` for German). The general version of this method is the `cinematic-script` skill in [claude-skills](https://github.com/HaDuve/claude-skills).

## What each opening is for

| | First intro | A run's opening |
|---|---|---|
| Plays | Once per save, 35 s | Every run, 4.2 s |
| Question it plants | Which one has the file? | Will it go better than last time? |
| Job | Why you are hunted, and why you hide in a crowd | What happened last time, then go |
| Picture | A list of names, an alarm, camera 7, night into morning | A shell game, a loop on camera 7 |
| Camera | Pushes in, then climbs out over the city | Starts on the hands, pulls back |
| Voices | Crew, corp radio, three subtitles | Two lines from the crew or you |
| Never shows | The shuffle, last run's news | The file, an alarm, a trace |

## The first intro, beat by beat

| Beat | Who wants what | What turns it | Link |
|---|---|---|---|
| `file` | The crew wants to know what the corp hides | It is a list of people, all erased | opens |
| `names` | They want to read to the end | The last four names are theirs, due 00:00 | but |
| `copy` | They want it out before midnight, with nobody able to betray it | The copy trips the alarm | therefore |
| `cam7` | They want the street | The camera has them; the corp wants to know who carries it | but |
| `hunt` | The corp wants the file | It can't tell, so all four are hunted; they go to ground until there is a crowd | therefore |
| `plan` | You want out | Three shards, four days | therefore |

## The craft, and where it comes from

| Rule | Here | Source |
|---|---|---|
| Every beat follows by *but* or *therefore*, never *and then* | `Beat.link` has no third word | Trey Parker and Matt Stone, NYU 2011 ([comicbook.com](https://comicbook.com/tv-shows/news/south-park-matt-stone-trey-parker-series-number-one-rule)) |
| Every scene answers: who wants what, what if they don't get it, why now | The table above; midnight is the why now | David Mamet's memo to *The Unit* ([No Film School](https://nofilmschool.com/2010/10/david-mamet-drama-a-memo-the-unit-writers)) |
| Make them wonder what happens next, don't explain what just did | The names stop in silence; the crew says it 1.8 s later | Same memo |
| Start inside the action and let questions pull | The file is already open at 23:47 | In medias res ([Film Stories](https://filmstories.co.uk/features/in-media-res-beginning-in-the-middle/)) |
| A clock and a loss make stakes concrete | "00:00" next to your own handle | *Invisible, Inc.* opens on the agency falling and gives you 72 hours ([Wikipedia](https://en.wikipedia.org/wiki/Invisible,_Inc.)) |
| Make it personal before you make it big | Four names you will play with, not "everything the corp has buried" | *The Last of Us* prologue ([Den of Geek](https://www.denofgeek.com/games/the-last-of-us-prologue-analysis-retrospective-breakdown-masterpiece/)) |
| A repeated opening must notice the player | `runScene` reads the last run | Greg Kasavin on *Hades*: moments "where you feel the game is paying attention" ([Game Developer](https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)) |
| The most specific line that fits wins, the general one is the fallback | nemesis and copies out before the plain shuffle | Elan Ruskin, Valve, GDC 2012 ([GDC Vault](https://gdcvault.com/play/1015317/AI-driven-Dynamic-Dialog-through)) |
| In a game of many short runs, story serves the next decision | 4.2 s, a tap skips it | *Into the Breach* ([Game Developer](https://www.gamedeveloper.com/design/let-s-compare-and-contrast-the-narrative-design-of-tactical-breach-wizards-and-into-the-breach)) |
| Subtitles: about 38 characters a row, two rows, 15 to 20 characters a second | At most 18 a second, 84 characters | [CMF on BBC limits](https://cmf-fmc.ca/now-next/articles/subtitles-in-video-games-the-best-practices/), [Game Developer](https://www.gamedeveloper.com/audio/how-to-do-subtitles-well-basics-and-good-practices) |

The same guides ask for 1.5 to 2 s per line. The check allows 1.3 s, because lines like "That's us." are two words long.

House rules, ours and not from a source: the picture says it first and words add what it can't; the narrator gets place, time and the goal, people get everything else; the joke comes after the danger; anything the player will use later (camera 7, the sticks, the crowd) is planted here.

## To change or add a script

1. Fill in the beat table above first: want, turn, link. A beat with no turn goes.
2. Write the lines in `story.ts` (`INTRO_SHOTS`, `RUN_LINES`), then the German in `i18n.de.ts`.
3. `npm run tableread` and `npm run tableread -- de` until there is nothing to fix.
4. Stage it in `introFrame` / `hideoutFrame`: what is on screen when each line lands.
5. Look at it: `node mobile/test/e2e/intros.cjs <web export> <out>` takes a still at every line, on any size and language.
