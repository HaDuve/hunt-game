// The director's layer (decisions 87, 88): letterbox bars, the location card, beat cards, screen flashes,
// the chase and hunger vignettes, the spotted banner and the white flash.
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame } from './useGame';
import { font, fonts, grad, r, RAW, T, type } from './theme';
import { Icon } from './Icon';
import { beat as beatAnim, beatStay, flash, fxPulse, fxRing, loc, pulseAlt, spotted } from './anim';
import Portrait from './Portrait';
import type { Appearance } from '../../../src/survival/meta';
import type { Beat } from '../game/game';

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

export function Effects({ h }: { h: number }) {
  const e = useGame((g) => ({ ...g.flags, fx: g.fx, loc: g.loccard, beat: g.beat, alertbar: g.alertbar, flash: g.flash }));
  const bars = e.deploying ? 0.11 : e.endKind === 'caught' ? 0.09 : e.cinebars ? 0.08 : 0;
  return (
    <View pointerEvents="none" style={fill}>
      {e.starving && !e.ending ? <Animated.View style={[fill, grad('radial-gradient(110% 80% at 50% 50%, transparent 50%, rgba(10,0,0,.6))'), pulseAlt(1700)]} /> : null}
      {/* A gradient, not a 90 px inset shadow: the shadow re-rendered full screen every pulse frame on iOS (playtest: fps drop in a chase). */}
      {e.chased ? <Animated.View style={[fill, grad('radial-gradient(130% 95% at 50% 50%, transparent 55%, rgba(255,30,40,.42))'), pulseAlt(430)]} /> : null}
      {e.fx ? <Fx key={e.fx.id} kind={e.fx.kind} /> : null}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h * bars, backgroundColor: RAW.black, transitionProperty: 'height', transitionDuration: e.deploying ? 250 : 600 } as never} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h * bars, backgroundColor: RAW.black, transitionProperty: 'height', transitionDuration: e.deploying ? 250 : 600 } as never} />
      {e.loc ? (
        <Animated.View key={e.loc.id} style={[{ position: 'absolute', left: 18, bottom: h * 0.11 + 16, gap: 2 }, loc]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><View style={{ width: 14, height: 2, backgroundColor: T.cyan }} /><Text style={type.tele(11, T.cyan)}>{e.loc.small}</Text></View>
          <Text style={font(30, '900', { letterSpacing: 0.6, textShadowColor: RAW.black, textShadowRadius: 20, textShadowOffset: { width: 0, height: 4 } })}>{e.loc.title}</Text>
          <Text style={font(12, '600', { color: RAW.xc9d0ea, textShadowColor: RAW.black, textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 } })}>{e.loc.sub}</Text>
        </Animated.View>
      ) : null}
      {e.beat ? <BeatCard key={e.beat.id} b={e.beat} h={h} /> : null}
      {e.alertbar ? (
        <Animated.View key={e.alertbar} style={[{ position: 'absolute', top: h * 0.34 - 28, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 22, borderRadius: r.xs, borderWidth: 1, borderColor: RAW.xff8a98, boxShadow: `0 10px 40px ${T.coral}88`, opacity: 0 }, grad(`linear-gradient(180deg, ${T.coral}, ${T.coralDeep})`), spotted]}>
          <Icon e="alert" size={24} color={RAW.white} weight={2.2} />
          <Text style={font(24, '900', { letterSpacing: 2, textTransform: 'uppercase' })}>Spotted! Run!</Text>
        </Animated.View>
      ) : null}
      {e.flash ? <Animated.View key={e.flash} style={[fill, { backgroundColor: RAW.white, opacity: 0 }, flash]} /> : null}
    </View>
  );
}

function Fx({ kind }: { kind: string }) {
  if (kind === 'ping') return <Animated.View style={[fill, { alignItems: 'center', justifyContent: 'center', opacity: 0 }, fxRing]}><View style={{ width: '62%', aspectRatio: 1, borderRadius: 9999, borderWidth: 10, borderColor: 'rgba(255,60,60,.5)' }} /></Animated.View>;
  const bg = {
    spot: 'radial-gradient(120% 90% at 50% 50%, transparent 45%, rgba(255,30,40,.55))',
    gold: 'radial-gradient(80% 60% at 50% 45%, rgba(255,214,70,.45), transparent 70%)',
    data: 'radial-gradient(80% 60% at 50% 45%, rgba(46,230,255,.42), transparent 70%)',
    joker: 'radial-gradient(100% 80% at 50% 50%, transparent 40%, rgba(167,123,255,.5))',
  }[kind];
  const ms = { spot: 900, gold: 1100, data: 1100, joker: 800, white: 1000 }[kind] ?? 900;
  return <Animated.View style={[fill, { opacity: 0 }, kind === 'white' ? { backgroundColor: RAW.white } : grad(bg ?? 'none'), fxPulse(ms)]} />;
}

const BEAT_COLOR: Record<string, { color: string; glow: string; size: number; spacing: number }> = {
  day: { color: RAW.white, glow: RAW.xffffff88, size: 46, spacing: 5.5 },
  clue: { color: T.cyan, glow: T.cyanDeep, size: 46, spacing: 0 },
  wanted: { color: T.coral, glow: T.coralDeep, size: 46, spacing: 0 },
  lost: { color: T.mint, glow: RAW.x2fb07baa, size: 46, spacing: 0 },
  win: { color: T.mint, glow: RAW.x2fb07b, size: 58, spacing: 3.5 },
  collapse: { color: RAW.xb8bcc9, glow: RAW.x00000000, size: 50, spacing: 4 },
  caughtby: { color: T.coral, glow: T.coralDeep, size: 52, spacing: 0 },
  rival: { color: RAW.xd6aaff, glow: RAW.x8a3fd1aa, size: 40, spacing: 0 },
};
/** Progress as marks: done ones solid, the one just earned glowing, the rest hollow. */
function Pips({ n, of, color }: { n: number; of: number; color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={[{ width: 22, height: 6, borderRadius: 3, borderWidth: 1, borderColor: i < n ? color : 'rgba(255,255,255,.6)', backgroundColor: i < n ? color : 'rgba(5,7,10,.65)' }, i === n - 1 ? { boxShadow: `0 0 12px ${color}` } : null]} />
      ))}
    </View>
  );
}
function BeatCard({ b, h }: { b: Beat; h: number }) {
  const st = BEAT_COLOR[b.kind] ?? BEAT_COLOR.day;
  const stay = b.kind === 'win' || b.kind === 'collapse' || b.kind === 'caughtby';
  const title = <Text style={font(st.size, '900', { color: st.color, letterSpacing: st.spacing, lineHeight: st.size * 1.05, textAlign: 'center', textShadowColor: st.glow, textShadowRadius: 30 })}>{b.title}</Text>;
  const kicker = <Text style={font(11, '800', { color: T.ink2, fontFamily: fonts.mono, letterSpacing: 2.75, textTransform: 'uppercase', textShadowColor: RAW.black, textShadowRadius: 8 })}>{b.kicker}</Text>;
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
      {b.pips ? <Pips n={b.pips.n} of={b.pips.of} color={st.color} /> : null}
      {b.sub ? <Text style={font(13, '600', { color: RAW.xe3e8ff, paddingHorizontal: 20, textAlign: 'center', textShadowColor: RAW.black, textShadowRadius: 10 })}>{b.sub}</Text> : null}
    </Animated.View>
  );
}
