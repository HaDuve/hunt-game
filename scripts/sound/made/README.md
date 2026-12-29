# Generated effects

Each MP3 here is one sheet as [MOSS-SoundEffect v2.0](https://huggingface.co/OpenMOSS-Team/MOSS-SoundEffect-v2.0) made it (Apache 2.0) from its description in [`made.json`](../made.json), or
ACE-Step, or our own orchestra, where `made.json` says so. `sources.ts` says what is cut out of it. They are kept, because making one takes
about four minutes on four CPU cores and a different computer may make a slightly different one.

To make another one with [openmoss](https://github.com/pwilkin/openmoss) (commit `bfb1f46`):

```sh
moss-tts-cli --model moss-soundeffect-2.0.gguf --text "<description>" --seconds 10 --steps 14 --seed 7 --output name.wav
ffmpeg -i name.wav -ac 1 -b:a 128k name.mp3
```

openmoss always makes 30 seconds and cuts them. To make only what is asked for (a third of the time), `src/soundeffect.cpp` has to count
`n_latents` from the asked seconds instead of `d.max_seconds`. Sheets with one sound were made 7 seconds long, the others 10.

# The orchestra

Hits, signals and most of the music are played by [`../orchestra`](../orchestra): `notes.json` lists the recorded notes (CC0, fetched from FSD50K the
first time), `players.py` plays them and the synths, `chase.py`, `calm.py` and `stings.py` are the scores. Nothing in it is distorted and little lies
between 2 and 6 kHz; `npm run sound` stops at a cue that is too sharp.

```sh
python3 scripts/sound/orchestra/play.py               # everything, about two minutes; needs numpy, scipy, soundfile and ffmpeg
python3 scripts/sound/orchestra/play.py chase hack    # only these
npm run sound -- music chase chase1 chase2 chase3     # then cut the loops
npm run sound -- foley                                # and the sheets of short sounds
```

The four `bed-*.mp3` are ACE-Step loops. What is held in them, without what is struck, lies under day, dusk and night, and is most of the title,
of suspicion and of hiding: there is no drum in the music (owner, Dec 2026).

# Music

Sleep (the piece without `by` in `music.json`) and the four beds were made by [ACE-Step 1.5](https://huggingface.co/ACE-Music/Ace-Step1.5) (MIT) with
[acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) (commit `dea01b4`, models `acestep-v15-turbo-Q8_0`, `acestep-5Hz-lm-1.7B-Q8_0`),
from the descriptions in [`music.json`](../music.json): instrumental, 42 seconds, with its key and tempo. The raw pieces are too big to keep
here; `mobile/assets/sound/music` has the finished loops. A new one goes to `node_modules/.cache/sound/music/<piece>.wav`; `bpm` and `from`
in `music.json` are the tempo it came out in and the second its first bar starts, then `npm run sound -- music <piece>`.
