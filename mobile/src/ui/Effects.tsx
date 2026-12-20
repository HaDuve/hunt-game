// The director's layer (decisions 87, 88): letterbox bars, the location card, beat cards, screen flashes,
// the chase and hunger vignettes, the spotted banner and the white flash.
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useGame } from './useGame';
import { A, font, grad, r, RAW, T, monoFace, type } from './theme';
import { Icon } from './Icon';
import { beat as beatAnim, radioBlink, beatStay, flash, fxPulse, fxRing, loc, pulseAlt, spotted } from './anim';
import Portrait from './Portrait';
import { Slam } from './Slam';
import { slideIn } from './anim';
import { beatMeaning, MEANING_TOKEN } from './slam';
import type { Appearance } from '../../../src/survival/meta';
import type { Beat } from '../game/game';

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** The arrival card's neon crest: the district's icon inside a glowing hex-cut frame, in the district's colour (#63). */
function Crest({ icon, color }: { icon: string; color: string }) {
  return (
    <View style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: color, borderRadius: r.sm, boxShadow: `0 0 14px ${color}` } as never}>
      <Icon e={icon} size={24} color={color} weight={2} />
    </View>
  );
}

/** A hunter's radio line flashes in the toast style: the same slate and slide, danger-red edge, a signal flicker (#61). */
function RadioFlash({ h }: { h: number }) {
  const r0 = useGame((g) => g.radio);
  const reduced = useReducedMotion();
  if (!r0) return null;
  return (
    <Animated.View key={r0.id} style={[{ position: 'absolute', left: 0, right: 0, top: h * 0.2, alignItems: 'center' }, slideIn]}>
      <Animated.View accessible accessibilityLabel={`Radio: ${r0.text}`} style={[{ maxWidth: '92%', width: 360, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.base, borderWidth: 1, borderColor: T.line, borderLeftWidth: 2, borderLeftColor: T.danger, paddingVertical: 7, paddingLeft: 11, paddingRight: 13, borderRadius: r.sm, boxShadow: `0 6px 24px ${A.black(0.45)}, 0 0 18px ${A.danger(0.35)}` }, reduced ? null : radioBlink]}>
        <Icon e="📻" size={15} color={T.danger} />
        <Text style={font(12.5, '600', { color: T.ink, flex: 1 })}>{r0.text}</Text>
      </Animated.View>
    </Animated.View>
  );
}

export function Effects({ h }: { h: number }) {
  const e = useGame((g) => ({ ...g.flags, fx: g.fx, loc: g.loccard, beat: g.beat, alertbar: g.alertbar, flash: g.flash }));
  const bars = e.deploying ? 0.11 : e.endKind === 'caught' ? 0.09 : e.cinebars ? 0.08 : 0;
  return (
    <View pointerEvents="none" style={fill}>
      {e.starving && !e.ending ? <Animated.View style={[fill, grad(`radial-gradient(110% 80% at 50% 50%, transparent 50%, ${A.starve(0.6)})`), pulseAlt(1700)]} /> : null}
      {/* A gradient, not a 90 px inset shadow: the shadow re-rendered full screen every pulse frame on iOS (playtest: fps drop in a chase). */}
      {e.chased ? <Animated.View style={[fill, grad(`radial-gradient(130% 95% at 50% 50%, transparent 55%, ${A.danger(0.42)})`), pulseAlt(430)]} /> : null}
      {e.fx ? <Fx key={e.fx.id} kind={e.fx.kind} /> : null}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h * bars, backgroundColor: RAW.black, transitionProperty: 'height', transitionDuration: e.deploying ? 250 : 600 } as never} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h * bars, backgroundColor: RAW.black, transitionProperty: 'height', transitionDuration: e.deploying ? 250 : 600 } as never} />
      {e.loc ? (
        <Animated.View key={e.loc.id} style={[{ position: 'absolute', left: 18, bottom: h * 0.11 + 16, gap: 2 }, loc]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><View style={{ width: 14, height: 2, backgroundColor: e.loc.color }} /><Text style={type.tele(11, e.loc.color)}>{e.loc.small}</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Crest icon={e.loc.crest} color={e.loc.color} />
            <Text style={font(30, '900', { letterSpacing: 0.6, color: e.loc.color, textShadowColor: e.loc.color, textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 } })}>{e.loc.title}</Text>
          </View>
          <Text style={font(12, '600', { color: RAW.xc9d0ea, textShadowColor: RAW.black, textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 } })}>{e.loc.sub}</Text>
        </Animated.View>
      ) : null}
      <RadioFlash h={h} />
      {e.beat && !(e.beat.kind === 'caughtby' && e.catchPhase !== 'headline') ? <BeatCard key={e.beat.id} b={e.beat} h={h} /> : null}
      {e.alertbar ? (
        <Animated.View key={e.alertbar} style={[{ position: 'absolute', top: h * 0.34 - 28, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, opacity: 0 }, spotted]}>
          <Icon e="alert" size={28} color={T.danger} weight={2.2} />
          <Slam text="Spotted! Run!" meaning={beatMeaning('spotted')} size={30} spacing={2} />
        </Animated.View>
      ) : null}
      {e.flash ? <Animated.View key={e.flash} style={[fill, { backgroundColor: RAW.white, opacity: 0 }, flash]} /> : null}
    </View>
  );
}

function Fx({ kind }: { kind: string }) {
  if (kind === 'ping') return <Animated.View style={[fill, { alignItems: 'center', justifyContent: 'center', opacity: 0 }, fxRing]}><View style={{ width: '62%', aspectRatio: 1, borderRadius: 9999, borderWidth: 10, borderColor: A.danger(0.5) }} /></Animated.View>;
  const bg = {
    spot: `radial-gradient(120% 90% at 50% 50%, transparent 45%, ${A.danger(0.55)})`,
    gold: `radial-gradient(80% 60% at 50% 45%, ${A.amber(0.45)}, transparent 70%)`,
    data: `radial-gradient(80% 60% at 50% 45%, ${A.cyan(0.42)}, transparent 70%)`,
    joker: `radial-gradient(100% 80% at 50% 50%, transparent 40%, ${A.joker(0.5)})`,
  }[kind];
  const ms = { spot: 900, gold: 1100, data: 1100, joker: 800, white: 1000 }[kind] ?? 900;
  return <Animated.View style={[fill, { opacity: 0 }, kind === 'white' ? { backgroundColor: RAW.white } : grad(bg ?? 'none'), fxPulse(ms)]} />;
}

const BEAT_SIZE: Record<string, { size: number; spacing: number }> = { day: { size: 46, spacing: 5.5 }, win: { size: 58, spacing: 3.5 }, collapse: { size: 50, spacing: 4 }, caughtby: { size: 52, spacing: 1 }, rival: { size: 40, spacing: 1 } };
/** Progress as marks: done ones solid, the one just earned glowing, the rest hollow. */
function Pips({ n, of, color }: { n: number; of: number; color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={[{ width: 22, height: 6, borderRadius: 3, borderWidth: 1, borderColor: i < n ? color : A.white(0.6), backgroundColor: i < n ? color : A.void(0.65) }, i === n - 1 ? { boxShadow: `0 0 12px ${color}` } : null]} />
      ))}
    </View>
  );
}
function BeatCard({ b, h }: { b: Beat; h: number }) {
  const st = BEAT_SIZE[b.kind] ?? { size: 46, spacing: 1 };
  const color = T[MEANING_TOKEN[b.meaning]];
  const stay = b.kind === 'win' || b.kind === 'collapse' || b.kind === 'caughtby';
  const title = <Slam text={b.title} meaning={b.meaning} size={st.size} spacing={st.spacing} />;
  const kicker = <Text style={font(11, '800', { color: T.ink2, ...monoFace('800'), letterSpacing: 2.75, textTransform: 'uppercase', textShadowColor: RAW.black, textShadowRadius: 8 })}>{b.kicker}</Text>;
  if (b.kind === 'caughtby') {
    return (
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: h * 0.2, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14, opacity: 0 }, beatStay]}>
        {b.hunter ? <Portrait look="hunter" app={b.hunter.app as Appearance} nemesis={b.hunter.nemesis} w={96} h={118} radius={14} ring={`0 0 0 2px ${T.coral}, 0 0 40px ${T.coral}88`} /> : null}
        <View>{kicker}{title}<Text style={font(18, '800')}>{b.sub}</Text></View>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: h * 0.24, alignItems: 'center', gap: 2, opacity: 0 }, stay ? beatStay : beatAnim]}>
      {kicker}{title}
      {b.pips ? <Pips n={b.pips.n} of={b.pips.of} color={color} /> : null}
      {b.sub ? <Text style={font(13, '600', { color: RAW.xe3e8ff, paddingHorizontal: 20, textAlign: 'center', textShadowColor: RAW.black, textShadowRadius: 10 })}>{b.sub}</Text> : null}
    </Animated.View>
  );
}
