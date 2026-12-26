// Interface effects in the dollhouse look (src/survival/dollhouse/STYLE.md, "Effects"): enamel signs, sticker lettering, clay
// confetti and marquee lamps. Used only while the look is on; Effects, Slam and Rewards ask `DOLL_FX` and keep their classic
// version otherwise. Colours come from the look's palette.
import type { ReactNode } from 'react';
import { View, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { dollhouseUI, PAL } from '../../../src/survival/dollhouse/look';
import { confetti, flashAt, fxPulse, fxRing, lvlNum, lvlRays, lvlRing, neonOn, pulseAlt } from './anim';
import { grad, mix, tint, u } from './theme';
import { Icon } from './Icon';

export const DOLL_FX = dollhouseUI();
const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** Headline letters as a fat sticker: an ink outline round them and a lip underneath. */
export const stickerText = (size: number, colour: string): TextStyle => ({
  color: colour, WebkitTextStroke: `${u(Math.max(5, size * 0.17))}px ${PAL.ink}`, paintOrder: 'stroke',
  textShadowColor: PAL.ink, textShadowOffset: { width: 0, height: u(size * 0.07) }, textShadowRadius: 0,
} as TextStyle);

/** Enamel: a moulded plate in one colour with an ink edge, a lit top and a dark foot. */
export const enamel = (tone: string, radius = 16): ViewStyle => ({
  ...grad(`linear-gradient(180deg, ${mix(tone, PAL.cream, 0.16)}, ${tone} 38%, ${mix(tone, PAL.ink, 0.24)})`), borderWidth: 3, borderColor: PAL.ink, borderRadius: u(radius),
  boxShadow: `inset 0 ${u(2.5)}px 0 ${tint(PAL.cream, 0.42)}, inset 0 ${u(-4)}px 0 ${tint(PAL.ink, 0.32)}, 0 ${u(5)}px 0 ${PAL.ink}, 0 ${u(12)}px ${u(22)}px ${tint(PAL.ink, 0.5)}`,
} as ViewStyle);

/** A round clay badge with an icon in it. */
export function Medal({ icon, tone, size = 44 }: { icon: string; tone: string; size?: number }) {
  return (
    <View style={{ width: u(size), height: u(size), borderRadius: u(size / 2), alignItems: 'center', justifyContent: 'center', backgroundColor: PAL.ink, borderWidth: u(size * 0.075), borderColor: PAL.cream, boxShadow: `0 0 0 ${u(2.5)}px ${PAL.ink}, inset 0 0 ${u(8)}px ${tint(tone, 0.5)}` } as ViewStyle}>
      <Icon e={icon} size={size > 40 ? 'xl' : 'lg'} color={tone} weight={2.2} />
    </View>
  );
}

/** The spotted alarm: a red street sign on two posts' worth of tilt, the alarm badge biting its left edge. */
export function AlarmSign({ children }: { children: ReactNode }) {
  return (
    <View style={{ transform: [{ rotate: '-2.5deg' }], flexDirection: 'row', alignItems: 'center' }}>
      <View style={[enamel(mix(PAL.danger, PAL.ink, 0.18), 18), { paddingVertical: u(9), paddingLeft: u(46), paddingRight: u(22), marginLeft: u(26) }]}>
        <View style={[fill, { margin: u(4), borderRadius: u(12), borderWidth: 1.5, borderColor: tint(PAL.cream, 0.55) }]} />
        {children}
      </View>
      <View style={{ position: 'absolute', left: 0 }}><Medal icon="alert" tone={PAL.amber} size={60} /></View>
    </View>
  );
}

/** Clay confetti: discs, tiles and sticks flung out of the middle, always the same handful. */
const BITS = Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2 + (i % 3) * 0.13, d = 84 + ((i * 37) % 7) * 27;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, w: [18, 13, 8][i % 3], h: [18, 13, 24][i % 3], r: [9, 4, 4][i % 3], late: (i % 4) * 22 };
});
export function Confetti({ tones, delay = 0, k = 1, n = BITS.length }: { tones: readonly string[]; delay?: number; k?: number; n?: number }) {
  return <>{BITS.slice(0, n).map((b, i) => {
    const c = tones[i % tones.length];
    return <Animated.View key={i} style={[{ position: 'absolute', width: u(b.w), height: u(b.h), borderRadius: u(b.r), opacity: 0, backgroundColor: c, borderWidth: 1.5, borderColor: PAL.ink, boxShadow: `inset 0 ${u(2)}px 0 ${tint(PAL.cream, 0.5)}` } as ViewStyle, confetti(b.dx * k, b.dy * k, (i % 2 ? 1 : -1) * (120 + (i % 5) * 50), delay + b.late)]} />;
  })}</>;
}

/** A moment's flash: the edges colour for a beat, and good news throws confetti. Running a hack only colours them: its own toy says the rest. */
export function DollFlash({ kind, ms }: { kind: string; ms: number }) {
  const reduced = useReducedMotion();
  const tone = { spot: PAL.danger, gold: PAL.amber, good: PAL.mint, data: PAL.cyan, joker: PAL.magenta, hack: PAL.magenta, ping: PAL.danger }[kind] ?? PAL.cream;
  const wash = kind === 'white' ? { backgroundColor: PAL.cream } : grad(`radial-gradient(115% 88% at 50% 50%, transparent 52%, ${tint(tone, kind === 'spot' || kind === 'ping' ? 0.6 : 0.42)})`);
  return (
    <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Animated.View style={[fill, { opacity: 0 }, wash, fxPulse(ms)]} />
      {kind === 'ping' && !reduced ? <View style={{ position: 'absolute', width: u(330), height: u(330), top: '50%', marginTop: u(-143), transform: [{ scaleY: 0.5 }] }}>{[0, 1].map((d) => <Animated.View key={d} style={[{ position: 'absolute', width: u(330), height: u(330), borderRadius: u(165), borderWidth: u(17), borderColor: tone, opacity: 0, boxShadow: `0 0 0 ${u(2)}px ${PAL.ink}, inset 0 0 0 ${u(2)}px ${PAL.ink}` } as ViewStyle, d ? lvlRing(260, 1000) : fxRing]} />)}</View> : null}
      {(kind === 'gold' || kind === 'data' || kind === 'joker') && !reduced ? <Confetti tones={[tone, PAL.cream, mix(tone, PAL.ink, 0.25)]} /> : null}
    </View>
  );
}

/** The letterbox: plum with a cream trim, sliding in like a theatre's proscenium. */
export const barStyle = (h: number, top: boolean): ViewStyle => ({
  backgroundColor: PAL.ink, ...(h > 0 ? { [top ? 'borderBottomWidth' : 'borderTopWidth']: u(3), borderColor: PAL.wood } : null),
});

/** The level-up burst's scenery: a turning paper sunburst, two clay rings, confetti, and the gold coin the number stands on. */
export function LevelBurst({ big, hit }: { big: boolean; hit: number }) {
  const S = 640, mask = 'radial-gradient(circle, black 30%, transparent 69%)';
  return (
    <>
      <Animated.View style={[{ position: 'absolute', width: u(S), height: u(S), borderRadius: u(S / 2), maskImage: mask, WebkitMaskImage: mask } as ViewStyle, grad(`repeating-conic-gradient(from 0deg, ${mix(PAL.magenta, PAL.plum, 0.42)} 0deg 15deg, ${PAL.plumMid} 15deg 30deg)`), lvlRays(big ? 2400 : 1200)]} />
      {(big ? [[0, PAL.amber], [140, PAL.mint]] as const : [[0, PAL.amber]] as const).map(([d, c]) => <Animated.View key={d} style={[{ position: 'absolute', width: u(160), height: u(160), borderRadius: u(80), borderWidth: u(6), borderColor: c, boxShadow: `0 0 0 ${u(2)}px ${PAL.ink}, inset 0 0 0 ${u(2)}px ${PAL.ink}` } as ViewStyle, lvlRing(hit + d, 1000)]} />)}
      <Confetti tones={[PAL.amber, PAL.mint, PAL.cream, PAL.magenta, PAL.cyan]} delay={hit} k={big ? 1.15 : 0.8} />
    </>
  );
}
/** The coin itself, dropped in with the number. */
export function LevelCoin({ hit, wide, children }: { hit: number; wide?: boolean; children: ReactNode }) {
  const d = 178;
  return (
    <Animated.View style={[{ minWidth: u(d), height: u(d), paddingHorizontal: wide ? u(30) : 0, borderRadius: u(d / 2), alignItems: 'center', justifyContent: 'center', borderWidth: u(4), borderColor: PAL.ink,
      boxShadow: `inset 0 0 0 ${u(9)}px ${PAL.amber}, inset 0 0 0 ${u(11)}px ${PAL.ink}, inset 0 ${u(16)}px ${u(10)}px ${tint(PAL.bulb, 0.55)}, 0 ${u(7)}px 0 ${PAL.woodDark}, 0 ${u(10)}px 0 ${PAL.ink}, 0 ${u(26)}px ${u(44)}px ${tint(PAL.ink, 0.65)}` } as ViewStyle, grad(`linear-gradient(180deg, ${mix(PAL.clay, PAL.amber, 0.45)}, ${PAL.clay})`), lvlNum(Math.max(0, hit - 160))]}>
      {children}
    </Animated.View>
  );
}

/** Epic and legendary implants: the porthole's rim lights up in the rarity's colour and a ring of marquee lamps chases round
 *  it. `at`: when the reel lands (ms); none once the picks are on the table. */
export function MarqueeRim({ tone, size, legendary, at }: { tone: string; size: number; legendary: boolean; at?: number }) {
  const reduced = useReducedMotion(), pad = legendary ? 8.5 : 7.5, d = size + pad * 2, n = legendary ? 14 : 12, lamp = legendary ? 7 : 6;
  const box = { position: 'absolute', left: u(-pad), top: u(-pad), width: u(d), height: u(d), borderRadius: u(d / 2) } as const;
  return (
    <>
      <Animated.View pointerEvents="none" style={[box, at === undefined || reduced ? null : neonOn(at)]}>
        <View style={[fill, { borderRadius: u(d / 2), borderWidth: u(pad), borderColor: mix(tone, PAL.ink, 0.45), boxShadow: `0 0 0 ${u(2)}px ${PAL.ink}, 0 0 ${u(legendary ? 30 : 20)}px ${tint(tone, legendary ? 0.75 : 0.55)}` } as ViewStyle]} />
        {[0, 1].map((odd) => (
          <Animated.View key={odd} style={[fill, reduced ? null : pulseAlt(odd ? 520 : 519, odd ? 0.25 : 1), !reduced && !odd ? { animationDirection: 'alternate-reverse' } as never : null]}>
            {Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === odd).map((i) => {
              const a = (i / n) * Math.PI * 2 - Math.PI / 2, R = d / 2 - pad / 2 + 0.5;
              return <View key={i} style={{ position: 'absolute', left: u(d / 2 + Math.cos(a) * R - lamp / 2), top: u(d / 2 + Math.sin(a) * R - lamp / 2), width: u(lamp), height: u(lamp), borderRadius: u(lamp / 2), backgroundColor: mix(tone, PAL.cream, 0.7), boxShadow: `0 0 ${u(6)}px ${u(1)}px ${tone}` } as ViewStyle} />;
            })}
          </Animated.View>
        ))}
      </Animated.View>
      {at !== undefined && !reduced ? <Animated.View pointerEvents="none" style={[box, { borderWidth: u(5), borderColor: tone, opacity: 0 }, lvlRing(at, 800)]} /> : null}
      {at !== undefined && !reduced ? <Animated.View pointerEvents="none" style={[box, { backgroundColor: tint(PAL.cream, 0.6), opacity: 0 }, flashAt(at - 40, 420)]} /> : null}
    </>
  );
}
/** The slot's window: a cream clay porthole. */
export const porthole = (tone: string): ViewStyle => ({
  borderWidth: u(3), borderColor: PAL.ink, backgroundColor: mix(PAL.ink, tone, 0.16),
  boxShadow: `0 0 0 ${u(3.5)}px ${mix(PAL.cream, tone, 0.35)}, 0 0 0 ${u(5.5)}px ${PAL.ink}, 0 ${u(9)}px ${u(12)}px ${tint(PAL.ink, 0.5)}, inset 0 ${u(5)}px ${u(8)}px ${tint(PAL.ink, 0.7)}`,
} as ViewStyle);
/** A card of the director's layer (arrival, today's goals): a plum plate with a coloured trim. */
export const director = (tone: string): ViewStyle => ({ ...enamel(PAL.plum, 18), borderWidth: 3, borderLeftWidth: 3, borderColor: PAL.ink, borderLeftColor: PAL.ink, outlineWidth: 2, outlineStyle: 'solid', outlineColor: mix(tone, PAL.ink, 0.15), outlineOffset: 0 } as ViewStyle);
/** One day survived, or still to go: a clay stud. */
export const stud = (on: boolean, now: boolean, tone: string): ViewStyle => ({
  width: u(26), height: u(12), borderRadius: u(6), borderWidth: 2, borderColor: PAL.ink, ...(on ? grad(`linear-gradient(180deg, ${mix(tone, PAL.cream, 0.35)}, ${tone})`) : { backgroundColor: PAL.plumMid }),
  boxShadow: `inset 0 ${u(1.5)}px 0 ${tint(PAL.cream, on ? 0.6 : 0.15)}${now ? `, 0 0 ${u(12)}px ${tone}` : ''}`,
} as ViewStyle);
/** A headline's plate: today's number, a shard found. */
export const board = (tone: string): ViewStyle => ({ ...director(tone), paddingHorizontal: u(26), paddingTop: u(12), paddingBottom: u(14), alignItems: 'center', gap: u(2), maxWidth: '94%' });
