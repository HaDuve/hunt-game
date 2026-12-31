// Who made this (decision 345), opened by the face in the title's corner: Hannes at a window over the city, a few words from
// him, and the tip jar where there is one. What it says is in game/about.ts.
import { Image, Platform, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import photo from '../../assets/about/hannes.webp';
import { useGame, useGameObj } from './useGame';
import { dialog, FocusLevel, Press } from './focus';
import { A, DOLL, DP, grad, keycap, panel, r, shadow, T, type, u, ut, useViewport, word } from './theme';
import { NeedRing } from './hudLook';
import { Icon } from './Icon';
import { Badge, CloseBtn, MicroGrid, SheetHead } from './kit';
import { StreetWindow, WindowSill } from './DollScene';
import { fadeIn, pop, rise, tin } from './anim';
import { IMPRINT, jarOpen, price, story, tips, type Tip } from '../game/about';
import { openLink } from '../platform/openLink';
import { t } from '../../../src/survival/i18n';

/** The photo's shape, and where the face is in it (shares of its width): the key on the title shows only that. */
const PHOTO = { ratio: 1069 / 890, face: { x: 0.497, y: 0.268, r: 0.275 } } as const;
/** From this size (design points) he stands beside his words instead of above them. */
const TWO = { w: 700, h: 360 } as const;

/** The title's top right corner: his face on a button, and whose game this is. */
export function AboutKey({ insets, onPress }: { insets: { top: number; right?: number }; onPress: () => void }) {
  const D = 40, w = D / (PHOTO.face.r * 2);
  return (
    <Animated.View style={[{ position: 'absolute', top: u(insets.top + 14), right: u((insets.right ?? 0) + 14) }, tin(1000)]}>
      <Press accessibilityRole="button" accessibilityLabel={t('Made by Hannes')} onPress={(e) => { e?.stopPropagation?.(); onPress(); }}
        style={(s) => [{ minHeight: ut(48), flexDirection: 'row', alignItems: 'center', gap: u(8), paddingLeft: u(4), paddingRight: u(14), cursor: 'pointer' } as never, keycap({ hovered: (s as { hovered?: boolean }).hovered, pressed: s.pressed }), { borderRadius: r.pill }]}>
        <View style={{ width: u(D), height: u(D), borderRadius: u(D / 2), overflow: 'hidden', borderWidth: 2, borderColor: DP.cream, ...grad(`linear-gradient(180deg, ${DP.bulb}, ${DP.room})`) }}>
          <Image source={photo} accessible={false} alt="" style={{ position: 'absolute', width: u(w), height: u(w * PHOTO.ratio), left: u(D / 2 - 2 - w * PHOTO.face.x), top: u(D / 2 - 2 - w * PHOTO.face.y) }} />
        </View>
        <Text aria-hidden numberOfLines={1} style={word('sm', '800')}>{t('Made by Hannes')}</Text>
      </Press>
    </Animated.View>
  );
}

export function AboutSheet({ insets }: { insets: { top: number; bottom: number } }) {
  return useGame((x) => x.aboutOpen) ? <Sheet insets={insets} /> : null;
}
function Sheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj(), { width, height } = useViewport();
  const two = width >= TWO.w && height >= TWO.h, room = height - insets.top - insets.bottom - 20, sheet = Math.min(width - 20, two ? 820 : 440);
  const links = g.tipLinks, jar = jarOpen(links, Platform.OS), at = two ? Math.min(344, sheet * 0.42) : sheet - 36;
  const words = (
    <View style={{ gap: u(12) }}>
      {story().map((x, i) => <Text key={x} style={i ? type.body('base') : type.title('lg')}>{x}</Text>)}
      <Text style={type.label('base')}>{t('Thanks for playing!')}</Text>
    </View>
  );
  const rest = <View style={{ gap: u(22) }}>{words}{jar ? <Jar links={links} /> : null}</View>;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel={t('Close')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeAbout()} />
      <FocusLevel.Provider value={3}>
        <Animated.View {...dialog(t('Hi, I’m Hannes'))} style={[panel, rise(220), { width: u(sheet), maxHeight: u(room), overflow: 'hidden' }]}>
          {DOLL ? null : <MicroGrid opacity={0.3} />}
          <View style={{ paddingTop: u(14), paddingHorizontal: u(18), paddingBottom: u(4) }}>
            <SheetHead title={t('Hi, I’m Hannes')} right={<CloseBtn onPress={() => g.closeAbout()} />} />
          </View>
          {two ? (
            <View style={{ flexDirection: 'row', flexShrink: 1, minHeight: 0, gap: u(24), paddingLeft: u(18) }}>
              <View style={{ justifyContent: 'center', paddingBottom: u(20) }}><AtTheWindow w={at} h={Math.min(at * 1.12, room - 100)} /></View>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingRight: u(22), paddingTop: u(6), paddingBottom: u(22) }}>{rest}</ScrollView>
            </View>
          ) : (
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: u(18), paddingBottom: u(22), gap: u(16) }}>
              <AtTheWindow w={at} h={Math.min(at * 0.7, 250, room * 0.42)} />{rest}
            </ScrollView>
          )}
        </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

/** Hannes at a window, `w` × `h`: the street behind him, the sill in front, and his head over the edge of the frame. */
function AtTheWindow({ w, h }: { w: number; h: number }) {
  const over = Math.round(h * 0.08), iw = Math.max(Math.min(w * 0.82, h * 0.98), h / PHOTO.ratio), sill = 70, k = w / 300;
  const box = { position: 'absolute', left: 0, right: 0, bottom: 0 } as const;
  return (
    <View style={{ width: u(w), height: u(h) }}>
      <View style={[box, { top: u(over), borderRadius: u(r.md), borderWidth: 5, borderColor: DP.creamShade, borderTopColor: DP.cream, overflow: 'hidden', backgroundColor: DP.plumMid, boxShadow: shadow.card }]}>
        <StreetWindow w={w} h={h - over} />
      </View>
      <Animated.View style={[box, { top: 0, bottom: u(10), overflow: 'hidden' }, rise(420)]}>
        <Image source={photo} accessibilityLabel={t('Hannes smiling, in a window over the city')} style={{ position: 'absolute', top: 0, left: u((w - iw) / 2), width: u(iw), height: u(iw * PHOTO.ratio) }} />
      </Animated.View>
      <View pointerEvents="none" style={[box, { height: u(sill * k), left: u(-4), right: u(-4) }]}><WindowSill w={300} /></View>
      {/* What the hunters' view would say about him: the green of "harmless" in the guide. */}
      <Animated.View style={[{ position: 'absolute', right: u(14), top: u(over + 16) }, pop(700)]}><Badge tone="mint" icon="eye">{t('Harmless')}</Badge></Animated.View>
    </View>
  );
}

/** The tip jar: the three things you ask strangers for, asked back. No amount stands out. */
function Jar({ links }: { links: readonly string[] }) {
  return (
    <View style={{ gap: u(12), padding: u(14), borderRadius: u(r.md), backgroundColor: T.well, borderWidth: 1, borderColor: T.line }}>
      <View style={{ gap: u(3) }}>
        <Text accessibilityRole="header" style={type.title('lg')}>{t('Leave me a tip?')}</Text>
        <Text style={type.body('md')}>{t('In the game you ask strangers for water, food and a bed. Here I’m the one asking.')}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: u(8) }}>{tips().map((x, i) => <TipKey key={x.icon} x={x} onPress={() => openLink(links[i])} />)}</View>
      <Text style={type.meta('sm')}>{t('Only if you feel like it. A tip unlocks nothing, the whole game is already yours. Opens a payment page.')}</Text>
      <Press accessibilityRole="link" accessibilityLabel={t('Imprint')} hitSlop={10} onPress={() => openLink(IMPRINT)} style={{ alignSelf: 'flex-start', cursor: 'pointer' } as never}>
        <Text style={[type.meta('sm'), { textDecorationLine: 'underline' }]}>{t('Imprint')}</Text>
      </Press>
    </View>
  );
}
const TipKey = ({ x, onPress }: { x: Tip; onPress: () => void }) => (
  <Press accessibilityRole="link" accessibilityLabel={t('Tip {0}: {1}', price(x.cents), x.name)} onPress={onPress}
    style={(s) => [{ flex: 1, minWidth: 0, alignItems: 'center', gap: u(4), paddingTop: u(11), paddingBottom: u(12), paddingHorizontal: u(4), cursor: 'pointer' } as never, keycap({ hovered: (s as { hovered?: boolean }).hovered, pressed: s.pressed })]}>
    <View style={{ width: u(44), height: u(44), alignItems: 'center', justifyContent: 'center' }}><NeedRing k={x.fill} tone={T.mint} size={44} /><Icon e={x.icon} size="xl" color={T.mint} /></View>
    <Text aria-hidden numberOfLines={1} style={[word('lg', '800'), { fontVariant: ['tabular-nums'] }]}>{price(x.cents)}</Text>
    <Text aria-hidden numberOfLines={1} style={type.label('sm')}>{x.name}</Text>
  </Press>
);
