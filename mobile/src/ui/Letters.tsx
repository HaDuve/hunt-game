// The letters over the city (decision 205): with a controller, each thing in reach shows the button that uses it and what
// that does, drawn the way the player's own controller labels it. Only while a controller plays.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { LETTER_BTNS } from '../game/inputRouter';
import { padFamily } from '../game/pad';
import { PadGlyph } from './glyphs';
import { Icon } from './Icon';
import { A, r, T, u } from './theme';
import { useGame, useGameObj } from './useGame';

/** The button for letter `i`; past the first four the left trigger comes first (and the right one too, past eight). Dim while
 *  another four are on. */
export function Letter({ i, size = 20 }: { i: number; size?: number }) {
  const st = useGame((x) => (x.lettersOn ? { page: x.letterPage, name: x.padName } : null));
  if (!st || i > 11) return null;
  const fam = padFamily(st.name ?? 'controller'), page = Math.floor(i / 4), on = page === st.page;
  return (
    <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'center', gap: u(1), opacity: on ? 1 : 0.55 }}>
      {page > st.page ? <PadGlyph btn="lt" size={size * 0.8} family={fam} /> : null}
      {page > 1 && st.page < 2 ? <PadGlyph btn="run" size={size * 0.8} family={fam} /> : null}
      <PadGlyph btn={LETTER_BTNS[i % 4]} size={size} family={fam} />
    </View>
  );
}

type Mark = ReturnType<ReturnType<typeof useGameObj>['letterMarks']>[number];
/** Keeps labels from covering each other: a later one steps up until it is clear of those before it. */
export function spread(marks: Mark[], w: number, h: number): Mark[] {
  const out: Mark[] = [];
  for (const m of marks) {
    let y = m.y;
    for (let n = 0; n < marks.length; n++) {
      const hit = out.find((o) => Math.abs(o.x - m.x) < w && Math.abs(o.y - y) < h);
      if (!hit) break;
      y = hit.y - h;
    }
    out.push({ ...m, y });
  }
  return out;
}

export function Letters() {
  const on = useGame((x) => x.lettersOn && x.started && x.screen === 'none' && !x.s.result);
  return on ? <Marks /> : null;
}
function Marks() {
  const g = useGameObj();
  const [marks, setMarks] = useState<Mark[]>([]);
  // The city moves under them every frame; nothing re-renders while they stand still.
  useEffect(() => {
    let raf = 0, was = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const m = g.letterMarks(), key = m.map((x) => `${x.i},${Math.round(x.x)},${Math.round(x.y)},${x.icon},${x.locked}`).join('|');
      if (key !== was) { was = key; setMarks(m); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [g]);
  const w = u(62), h = u(28);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {spread(marks, w, h).map((m) => (
        // On the world, so in screen points already.
        <View key={m.i} style={{ position: 'absolute', left: m.x - w, top: m.y - h, width: w * 2, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3), padding: u(2), paddingRight: u(6), borderRadius: u(r.sm), backgroundColor: A.bg(0.82), borderWidth: 1, borderColor: m.i === 0 ? T.amber : T.lineHi }}>
            <Letter i={m.i} />
            <Icon e={m.icon} size="md" color={m.locked ? T.faint : T.ink} />
          </View>
        </View>
      ))}
    </View>
  );
}
