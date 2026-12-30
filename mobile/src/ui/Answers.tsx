// What you could say to somebody who waits for it (talkNow.ts, decisions 335 and 337), under your feet like the pill of a room, or beside you on a low screen. What they say is their speech
// bubble, and the time to answer, if there is any, the ring over their head, so there is nothing here but your words. A keyboard picks with 1, 2, 3; a controller
// moves on with its second button and says it with the first.
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { PAL } from '../../../src/survival/dollhouse/look';
import { t } from '../../../src/survival/i18n';
import { talkNow } from '../../../src/survival/talkNow';
import { pop } from './anim';
import { PadGlyph, usePadPrompts } from './glyphs';
import { PILL_BESIDE } from '../game/pill';
import { A, RAW, T, font, r, u, useViewport } from './theme';
import { useGame, useGameObj } from './useGame';

const KEY = ['one', 'two', 'three'] as const, GAP = 6;
export function Answers({ width }: { width: number }) {
  const m = useGame((x) => {
    const c = talkNow(x.s);
    return c?.answers.length && x.started && x.screen === 'none' && !x.overview && !x.tip && !x.paused() ? { at: c.key, say: c.say, answers: c.answers, sel: x.answerSel } : null;
  });
  return m ? <Open key={m.at} width={width} {...m} /> : null;
}
function Open({ width, say, answers, sel }: { width: number; say: string; answers: string[]; sel: number }) {
  const g = useGameObj(), pad = usePadPrompts(), [at, setAt] = useState<{ x: number; y: number; me: ReturnType<typeof g.talkBox> } | null>(null), low = useViewport().height < PILL_BESIDE, [box, setBox] = useState({ w: 0, h: 0 });
  const was = useRef('');
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const b = g.talkBox(), p = { x: Math.round(b.x + b.w / 2), y: Math.round(b.foot), me: b }, sig = `${p.x},${p.y},${b.left}`;
      if (sig !== was.current) { was.current = sig; setAt(p); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [g]);
  const edge = u(8), v = g.view, fit = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
  const x = !at ? 0 : fit(!low ? at.x - box.w / 2 : at.me.left ? at.me.x + at.me.w + u(12) : at.me.x - u(12) - box.w, edge, width - edge - box.w);
  const y = !at ? 0 : fit(low ? at.me.y + at.me.h / 2 - box.h / 2 : at.y + u(12), v.top + edge, g.answersBottom() - edge - box.h);
  useEffect(() => { if (box.h) g.answersH = low ? 0 : box.h + u(12) + edge; });
  // Their question keeps clear of your answers.
  useEffect(() => { g.view.pill = box.w ? { x, y, w: box.w, h: box.h } : null; });
  useEffect(() => () => { g.view.pill = null; }, [g]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View accessibilityLabel={say} accessibilityLiveRegion="polite" onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Math.abs(w - box.w) > 0.5 || Math.abs(h - box.h) > 0.5) setBox({ w, h }); }}
        style={{ position: 'absolute', left: x, top: y, maxWidth: Math.min(width - 2 * edge, u(330)), gap: u(GAP), opacity: at && box.w ? 1 : 0 }}>
        {answers.map((a, i) => {
          const on = !!pad && pad !== 'keys' && i === sel;
          return (
            <Animated.View key={a} style={pop(i * 40)}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Say: {0}', a)} focusable={false} onPress={() => g.answer(i)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: u(8), minHeight: u(44), paddingHorizontal: u(16), borderRadius: r.pill, borderWidth: u(2.5), borderColor: on ? T.mint : PAL.cream, backgroundColor: pressed ? A.bg(1) : A.bg(0.93), boxShadow: `0 ${u(4)}px ${u(14)}px ${A.black(0.45)}` })}>
                {pad === 'keys' ? <PadGlyph btn={KEY[i]} size={18} /> : on ? <PadGlyph btn="a" size={18} /> : null}
                <Text style={font('lg', '800', { color: RAW.white, flexShrink: 1 })}>{a}</Text>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}
