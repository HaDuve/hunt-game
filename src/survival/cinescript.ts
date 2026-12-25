// The script designer's machine half: a cinematic is written as data (beats, and the lines spoken in them), and `lintScript`
// reads it back the way a script editor would. The craft behind each rule, with sources: docs/cinematics.md.
// `npm run tableread` prints every script with its timings and what the check says; cinescript.test.ts runs it in both languages.

/** Who a line belongs to: `sub` the narrator's subtitle, `corp` the corp's radio, `tv` the newsreader, a number the crew seat speaking (a bubble). */
export type Voice = 'sub' | 'corp' | 'tv' | number;
/** One line, on screen from `at` to `to` (ms since its beat began). */
export type Line = { who: Voice; at: number; to: number; text: string };
/** One beat. `link`: how it follows from the beat before. "And then" is not a story, so there is no word for it here. */
export type Beat = { id: string; ms: number; link: 'open' | 'but' | 'therefore'; lines: Line[] };
export type Script = { name: string; beats: Beat[] };

export const SCRIPT_RULES = {
  /** Shortest time a line may be up (ms), and the fastest anyone has to read (characters a second). */
  minMs: 1300, cps: 18,
  /** Longest line by voice, in characters: a bubble is one breath, a subtitle two short rows. German runs longer. */
  chars: { bubble: 38, corp: 38, sub: 84 },
  /** The breath between two voices (ms), and the share of the running time with no words at all. */
  gap: 80, silence: 0.12,
  /** The narrator may hold at most this share of the lines: people in the scene carry the rest. */
  narrator: 0.4,
  /** How many of their words two scripts may share, as a share of the smaller one's vocabulary. */
  overlap: 0.35,
};

/** The line up at `ms` into beat `b`, with how solid it is (it fades in and out over `fade`), or null in a silence. */
export function lineAt(b: Pick<Beat, 'lines'>, ms: number, fade = 160): (Line & { op: number }) | null {
  const l = b.lines.find((x) => ms >= x.at && ms < x.to);
  return l ? { ...l, op: Math.max(0, Math.min(1, (ms - l.at) / fade, (l.to - ms) / fade)) } : null;
}

const SMALL = new Set('the a an of to in on is are was you your they their it its and one i we us me my that this for at by who out now so back has have don can say ein eine einen der die das den dem und ist sind ihr ich wir es sie du zu in auf an von aus so nicht also raus wieder hat wer'.split(' '));
/** The words that carry a script: lower case, no small words, no numbers. */
export const vocabulary = (s: Script) => new Set(s.beats.flatMap((b) => b.lines.flatMap((l) => (l.text.toLowerCase().match(/\p{L}{2,}/gu) ?? []).filter((w) => !SMALL.has(w)))));

/** What a script editor would send back. Empty: it reads. */
export function lintScript(s: Script): string[] {
  const R = SCRIPT_RULES, out: string[] = [], total = s.beats.reduce((a, b) => a + b.ms, 0);
  let spoken = 0, subs = 0, all = 0;
  s.beats.forEach((b, i) => {
    const say = (m: string) => out.push(`${s.name}/${b.id}: ${m}`);
    if ((b.link === 'open') !== (i === 0)) say(i ? 'follows by "and then": link it with but or therefore' : 'the first beat opens');
    let end = -Infinity;
    for (const l of b.lines) {
      const ms = l.to - l.at, n = l.text.length, max = l.who === 'sub' ? R.chars.sub : typeof l.who === 'string' ? R.chars.corp : R.chars.bubble;
      if (l.at < 0 || l.to > b.ms) say(`"${l.text}" runs outside its beat`);
      if (ms < R.minMs) say(`"${l.text}" is up for ${ms} ms, under ${R.minMs}`);
      if (n / (ms / 1000) > R.cps) say(`"${l.text}" needs ${(n / (ms / 1000)).toFixed(1)} characters a second, over ${R.cps}`);
      if (n > max) say(`"${l.text}" is ${n} characters, over ${max}`);
      if (l.at < end + R.gap) say(`"${l.text}" talks over the line before it`);
      end = l.to; spoken += ms; all++; if (l.who === 'sub') subs++;
    }
  });
  if (1 - spoken / total < R.silence) out.push(`${s.name}: words for ${Math.round((spoken / total) * 100)}% of it, no room for the picture`);
  if (all && subs / all > R.narrator) out.push(`${s.name}: the narrator has ${subs} of ${all} lines, let the scene say it`);
  return out;
}

/** How much two scripts repeat each other: shared words, whole lines and beats. */
export function redundancy(a: Script, b: Script) {
  const A = vocabulary(a), B = vocabulary(b), words = [...A].filter((w) => B.has(w));
  const la = new Set(a.beats.flatMap((x) => x.lines.map((l) => l.text))), ids = new Set(a.beats.map((x) => x.id));
  return { words, share: words.length / Math.max(1, Math.min(A.size, B.size)), lines: b.beats.flatMap((x) => x.lines.map((l) => l.text)).filter((x) => la.has(x)), beats: b.beats.map((x) => x.id).filter((x) => ids.has(x)) };
}
