// Screens outside a run (decisions 66, 76, 79–84, 87): the cold-open title over the live city, the
// two-screen briefing (loadout, then the threat with hold-to-deploy), the debrief and the unlock cards.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { CITY, KINDS, kindOf, DistrictKey } from '../../../src/survival/city';
import { Appearance, HAIR_LEN, HAIR_NAME, HOODS, PERKS, PerkKey, RANKS, TRAITS, Trait, offerTitle, rewardInfo } from '../../../src/survival/meta';
import type { Debrief } from '../../../src/survival/story';
import * as sfx from '../../../src/survival/audio';
import { useGame, useGameObj } from './useGame';
import { Press, RING, useFocusable } from './focus';
import { C, T, TOUCH, font, grad, mono, r, sans, tabular, type } from './theme';
import { Icon, IconG, IconText } from './Icon';
import { Badge, Brackets, Btn, Kicker, MicroGrid, Section } from './kit';
import { artIn, drift, lockOn, bin, binShort, blink, breathe, claim, dealIn, fadeIn, flicker, nemin, popChip, shake, slam, stamp, sweep, tin } from './anim';
import Portrait from './Portrait';
import type { Look } from '../../../src/survival/render';
import { CELL, CityArt, mapCentre, planAt, planSize } from './CityPlan';
import { HoldButton } from './HoldButton';
import { clock } from '../../../src/survival/sim';

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** Title: see-through over the live city, night grade, scanlines, glitching logo, one tap to enter. */
export function Title({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const start = useFocusable({ press: () => g.enter(), autoFocus: true });
  const t = useGame((x) => ({ runs: x.meta.runs, wins: x.meta.wins, unl: x.meta.unlocked.length, nem: x.meta.nemesis?.name ?? null, intro: x.introSeen, tips: x.tipsSeen.size, mus: sfx.musicOn, snd: sfx.soundOn }));
  return (
    <Press noFocus accessibilityRole="button" accessibilityLabel="Tap to start" style={[fill, grad('radial-gradient(120% 75% at 50% 42%, rgba(5,7,10,.05), rgba(5,7,10,.94) 78%), linear-gradient(180deg, rgba(5,7,10,.6), rgba(5,7,10,.1) 40%, rgba(5,7,10,.85))')]} onPress={() => g.enter()}>
      <Scanlines />
      <Animated.View pointerEvents="none" style={[fill, grad('linear-gradient(180deg, transparent 62%, rgba(255,200,71,.06))'), flicker]} />
      <View style={{ flex: 1, width: '100%', maxWidth: 400, alignSelf: 'center', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 22, paddingBottom: 30 + insets.bottom }}>
        <Animated.View style={tin(0)}><Kicker color={T.amber}>Wanted · city-wide trace active</Kicker></Animated.View>
        <GlitchLogo text="SURVIVE" size={64} color={T.ink} glow="rgba(0,0,0,.6)" spacing={-2.5} delay={0} />
        <GlitchLogo text="THE CITY" size={40} color={T.amber} glow="rgba(255,200,71,.28)" spacing={2} delay={150} />
        <Animated.Text style={[type.body(15), { color: T.ink2, lineHeight: 21, maxWidth: 300, marginTop: 4, marginBottom: 6 }, tin(350)]}>You stole the corp's secrets. Now the whole city hunts you.</Animated.Text>
        {t.runs ? (
          <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, tin(500)]}>
            <Stat>Run <B>{t.runs + 1}</B></Stat><Stat><B>{t.wins}</B> escaped</Stat><Stat><B>{t.unl}/{KINDS.length}</B> districts</Stat>
            {t.nem ? <Stat nem><B>{t.nem}</B> is hunting you</Stat> : null}
          </Animated.View>
        ) : null}
        <Animated.View ref={start.ref as never} style={[{ marginTop: 14, borderRadius: r.xs, overflow: 'hidden', borderWidth: 1, borderColor: `${T.amber}66`, backgroundColor: 'rgba(255,200,71,0.07)' }, tin(700), start.focused && RING]}>
          <Brackets color={T.amber} len={10} weight={2} />
          <View style={{ padding: 18, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
            <Icon e="play" size={13} color={T.amber} />
            <Animated.Text style={[font(15, '900', { color: T.amber, letterSpacing: 5.25, textTransform: 'uppercase' }), breathe]}>Tap to start</Animated.Text>
          </View>
          <Animated.View pointerEvents="none" style={[fill, grad('linear-gradient(100deg, transparent 30%, rgba(255,214,110,.16) 50%, transparent 70%)'), sweep]} />
        </Animated.View>
        <Animated.View style={[{ flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }, tin(850)]}>
          {t.intro ? <TBtn icon="play" onPress={() => g.intro()}>Intro</TBtn> : null}
          <TBtn icon="gear" onPress={() => g.openSettings()}>Settings</TBtn>
          <TBtn icon={t.snd ? 'sound' : 'mute'} onPress={() => g.toggleSound()}>{t.snd ? 'Sound on' : 'Sound off'}</TBtn>
        </Animated.View>
      </View>
    </Press>
  );
}
const B = ({ children }: { children: React.ReactNode }) => <Text style={{ color: T.ink, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{children}</Text>;
const Stat = ({ children, nem }: { children: React.ReactNode; nem?: boolean }) => (
  <Badge tone={nem ? 'coral' : 'neutral'} icon={nem ? 'skull' : undefined}>
    <Text style={font(11.5, '600', { color: nem ? '#ffc2c9' : T.ink2 })}>{children}</Text>
  </Badge>
);
const TBtn = ({ children, onPress, icon }: { children: string; onPress: () => void; icon: string }) => (
  <Press accessibilityRole="button" accessibilityLabel={children} onPress={(e) => { e.stopPropagation?.(); onPress(); }}
    style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 10, minHeight: TOUCH, borderRadius: r.sm, backgroundColor: (ps as { hovered?: boolean }).hovered ? T.well : 'transparent' }]}>
    <Icon e={icon} size={14} color={T.muted} />
    <Text style={font(12, '600', { color: T.ink2 })}>{children}</Text>
  </Press>
);
function Scanlines() {
  return (
    <View pointerEvents="none" style={[fill, { opacity: 0.12 }, grad('repeating-linear-gradient(0deg, rgba(0,0,0,1) 0px, rgba(0,0,0,1) 1px, transparent 1px, transparent 3px)')]} />
  );
}
/** The logo with an RGB split that glitches every few seconds (decision 87). */
function GlitchLogo({ text, size, color, glow, spacing, delay }: { text: string; size: number; color: string; glow: string; spacing: number; delay: number }) {
  const [gl, setGl] = useState<{ x: number; top: boolean } | null>(null);
  useEffect(() => {
    let alive = true; const timers: ReturnType<typeof setTimeout>[] = [];
    const loop = () => {
      if (!alive) return;
      timers.push(setTimeout(() => { setGl({ x: -5, top: true }); timers.push(setTimeout(() => setGl({ x: 4, top: false }), 90)); timers.push(setTimeout(() => setGl({ x: -2, top: true }), 170)); timers.push(setTimeout(() => setGl(null), 260)); loop(); }, 2200 + Math.random() * 1600));
    };
    loop();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, []);
  // iOS clips glyphs that rise above a line box shorter than the font (CSS and Android don't): give the
  // text room there and pull the box back in with negative margins, so the layout stays 0.92 × size.
  const pad = Platform.OS === 'ios' ? size * 0.1 : 0;
  const st = font(size, '900', { color, letterSpacing: spacing, lineHeight: size * 0.92 + pad * 2, marginVertical: -pad, textShadowColor: glow, textShadowRadius: 40, textShadowOffset: { width: 0, height: 6 } });
  return (
    <Animated.View style={tin(delay, 900)}>
      <Text style={st}>{text}</Text>
      {gl ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', left: gl.x, top: 0, right: 0, height: gl.top ? size * 0.45 : size, overflow: 'hidden', opacity: 0.8 }}><Text style={[st, { color: T.coral, textShadowRadius: 0 }]}>{text}</Text></View>
          <View pointerEvents="none" style={{ position: 'absolute', left: -gl.x, top: size * 0.5, right: 0, height: size * 0.5, overflow: 'hidden', opacity: 0.8 }}><Text style={[st, { color: T.cyan, textShadowRadius: 0, marginTop: -size * 0.5 - pad }]}>{text}</Text></View>
        </>
      ) : null}
    </Animated.View>
  );
}

// ---------- shared cards ----------
const lookLine = (a: Appearance) => `${HAIR_LEN[a.len] === 'shaved' ? 'Shaved head' : `${HAIR_LEN[a.len][0].toUpperCase()}${HAIR_LEN[a.len].slice(1)} ${HAIR_NAME[a.hair % HAIR_NAME.length]} hair`}${a.beard ? ', beard' : ''}`;
const QUOTE: Record<Trait, string> = { eagle: 'I never forget a face.', nightowl: 'Sleep tight. I won\'t.', bloodhound: 'Every ping is a breadcrumb.', sprinter: 'Run. It\'s more fun for me.' };
type NemRec = { name: string; app: Appearance; rank: number; traits: Trait[]; caught: number };
function NemesisCard({ n, headline, sub, fresh, big, beaten, anim }: { n: NemRec; headline: string; sub: string; fresh?: Trait; big?: boolean; beaten?: boolean; anim?: object }) {
  const last = n.traits[n.traits.length - 1];
  return (
    <Animated.View style={[{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: r.md, borderWidth: 1, borderColor: beaten ? `${T.mint}66` : `${T.coral}55`, borderLeftWidth: 3, borderLeftColor: beaten ? T.mint : T.coral, overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,.45)' }, grad('linear-gradient(135deg, rgba(255,84,104,.14), rgba(14,18,24,.96) 55%)'), beaten ? { filter: 'grayscale(0.85)' } : null, anim]}>
      <View pointerEvents="none" style={{ position: 'absolute', right: -14, bottom: -18, opacity: 0.07 }}><Icon e="skull" size={110} color={T.coral} weight={1.2} /></View>
      <Portrait look="hunter" app={n.app} nemesis w={big ? 96 : 76} h={big ? 118 : 92} radius={14} ring={`0 0 0 1.5px ${T.coral}88`} />
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <Kicker color={T.coral}>{`Nemesis · ${RANKS[n.rank]}`}</Kicker>
        <Text style={type.display(big ? 28 : 22)}>{n.name}</Text>
        <Text style={type.body(12.5)}>{headline}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {n.traits.map((t) => (
            <Animated.View key={t} style={t === fresh ? popChip : null}>
              <Badge tone="coral" solid={t === fresh} icon={TRAITS[t].icon}>{TRAITS[t].name}</Badge>
            </Animated.View>
          ))}
        </View>
        <Text style={font(12.5, '600', { color: '#ffc2c9', fontStyle: 'italic', marginTop: 2 })}>“{QUOTE[last]}”</Text>
        {sub ? <IconText style={type.meta(11.5)} color={T.coral}>{sub}</IconText> : null}
      </View>
      {beaten ? <View style={{ position: 'absolute', top: 18, right: -34, transform: [{ rotate: '24deg' }], backgroundColor: T.mint, paddingVertical: 4, paddingHorizontal: 40 }}><Text style={type.tele(10, T.mintInk)}>OFF THE CASE</Text></View> : null}
    </Animated.View>
  );
}
function ContactTile({ c, away }: { c: { name: string; role: string; app: Appearance; key: string }; away?: boolean }) {
  const k = kindOf(c.key as DistrictKey);
  return (
    <View style={[{ width: 80, alignItems: 'center', gap: 3, paddingTop: 7, paddingBottom: 8, paddingHorizontal: 4, borderRadius: r.md, borderWidth: 1, borderColor: `${T.mint}40`, backgroundColor: `${T.mint}0d` }, away ? { opacity: 0.45, filter: 'grayscale(1)' } : null]}>
      <Portrait look={c.role as never} app={c.app} w={56} h={66} />
      <Text style={type.label(12.5)} numberOfLines={1}>{c.name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>{away ? null : <Icon e={k.icon} size={11} color={T.mint} />}<Text style={font(10, '500', { color: T.muted, textAlign: 'center', lineHeight: 12 })} numberOfLines={1}>{away ? 'Away this run' : k.name}</Text></View>
    </View>
  );
}
const H3 = ({ children, small }: { children: string; small?: string }) => (
  <View style={{ marginBottom: 8 }}><Section right={small ? <Text style={[type.meta(11.5), tabular]}>{small}</Text> : undefined}>{children}</Section></View>
);
const Head = ({ kicker, title }: { kicker: string; title: string }) => (
  <View style={{ gap: 6 }}>
    <Kicker>{kicker}</Kicker>
    <Text style={type.display(28)}>{title}</Text>
  </View>
);
/** A scrolling cover with a sticky call-to-action at the thumb. */
/** A cover card centred on screen with its button right under it, like the browser build's `.cover .card`;
 *  when the card is taller than the screen the button sticks to the bottom (its `.cta.sticky`). */
function CoverScroll({ children, footer, insets, kind, backdrop }: { children: React.ReactNode; footer: React.ReactNode; insets: { top: number; bottom: number }; kind: string; backdrop?: React.ReactNode }) {
  const [box, setBox] = useState(0);
  const [body, setBody] = useState(0);
  // The card alone plus the button row and paddings; measured without the button so it can't flip-flop.
  const sticky = box > 0 && body + 12 + 64 + 36 + insets.top + insets.bottom > box;
  const foot = <View style={{ width: '100%', maxWidth: 400 }}>{footer}</View>;
  return (
    <View style={[fill, grad('radial-gradient(120% 70% at 50% 0%, #1a2230 0%, #0a0d12 62%)')]} onLayout={(e) => setBox(e.nativeEvent.layout.height)}>
      <MicroGrid opacity={0.4} />
      {backdrop}
      <ScrollView key={kind} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: 18 + insets.top, paddingHorizontal: 18, paddingBottom: (sticky ? 90 : 18) + insets.bottom, alignItems: 'center' }}
>
        <View style={{ width: '100%', maxWidth: 400, gap: 12 }}>
          <View style={{ gap: 12 }} onLayout={(e) => setBody(e.nativeEvent.layout.height)}>{children}</View>
          {sticky ? null : foot}
        </View>
      </ScrollView>
      {sticky ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingBottom: 12 + insets.bottom, paddingTop: 10, alignItems: 'center' }}>{foot}</View>
      ) : null}
    </View>
  );
}

// ---------- briefing (decisions 84, 87, 108) ----------
/** The city plan with where you start, the nemesis, contacts and a new district. `fit`: fill the space it gets. */
function BriefMap({ anim, fit }: { anim: boolean; fit?: boolean }) {
  const b = useGame((x) => ({ start: x.setup.start, nem: x.setup.nemesis ? x.setup.nemesisAt : -1, fresh: x.meta.fresh ?? null, contacts: x.setup.contacts.map((c) => c.key), keys: CITY.map((c) => c.key) }));
  // The same city plan as the in-game map (decision 94), so the briefing shows the streets you'll walk.
  const W = 340, H = 500, P = (id: number) => mapCentre(id, W, H);
  const station = (id: number) => { const s = CITY[id].grid.cells('S')[0], o = planAt(id, W, H); return s ? { x: o.x + (s.x + 0.5) * CELL, y: o.y + (s.y + 0.5) * CELL } : P(id); };
  const metro = CITY.filter((c) => c.hasSubway).map((c, i) => `${i ? 'L' : 'M'}${station(c.id).x},${station(c.id).y}`).join(' ');
  return (
    <View style={[{ borderRadius: r.sm, overflow: 'hidden', borderWidth: 1, borderColor: T.line, backgroundColor: '#0c1016' }, fit ? { flex: 1, minHeight: 0 } : null, anim ? fadeIn(500) : null]}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={fit ? '100%' : undefined} preserveAspectRatio="xMidYMid meet" style={fit ? undefined : { aspectRatio: W / H }}>
        <CityArt W={W} H={H} here={b.start} metro={metro} />
        {CITY.map((c) => {
          const p = P(c.id), sz = planSize(c.id), start = c.id === b.start, nem = c.id === b.nem, fresh = b.fresh === c.key, friends = b.contacts.includes(c.key);
          return (
            <G key={c.id} transform={`translate(${p.x},${p.y})`}>
              <G transform={`translate(0,${sz.h / 2 + 11})`}>
                <Rect x={-52} y={-10} width={104} height={22} rx={11} fill="#000" opacity={0.3} />
                <Rect x={-52} y={-12} width={104} height={22} rx={4} fill={start ? '#3a2d0c' : '#10151c'} stroke={start ? T.amber : 'rgba(196,216,240,0.3)'} strokeWidth={start ? 1.6 : 1} />
                <IconG e={c.icon} x={-40} y={-1} size={13} color={start ? T.amber : T.cyan} />
                <SvgText fontFamily={sans} x={6} y={3.5} fontSize={11.5} fontWeight="800" fill={start ? T.amber : T.ink} textAnchor="middle">{c.name}</SvgText>
              </G>
              {fresh ? <G transform={`translate(0,${-sz.h / 2 - 4})`}><Rect x={-18} y={-9} width={36} height={16} rx={8} fill={T.cyan} /><SvgText fontFamily={sans} y={3} textAnchor="middle" fontSize={9.5} fontWeight="900" fill="#05070a">NEW</SvgText></G> : null}
              {nem ? <G transform={`translate(${-sz.w / 2 + 2},${-sz.h / 2 + 2})`}><Circle r={12} fill={T.coralDeep} stroke={T.coral} strokeWidth={1.5} /><IconG e="skull" x={0} y={0} size={15} color="#fff" /></G> : null}
              {friends ? <G transform={`translate(${sz.w / 2 - 2},${-sz.h / 2 + 2})`}><Circle r={11} fill="#0f3a28" stroke={T.mint} strokeWidth={1} /><IconG e="star" x={0} y={0} size={13} color={T.mint} /></G> : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
/** Briefing 1 of 2, only once you have perks or contacts: pick what you carry. Icons first, one line of text for the perk in focus. */
export function Brief({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const b = useGame((x) => {
    const m = x.meta;
    return {
      run: x.setup.run, runs: m.runs, wins: m.wins,
      contacts: x.setup.contacts, away: m.contacts.filter((c) => !x.setup.contacts.includes(c)), anyContacts: m.contacts.length,
      perks: (Object.keys(PERKS) as PerkKey[]).filter((k) => m.perks.includes(k)).map((k) => ({ k, on: m.loadout.includes(k) })),
      equipped: m.loadout.filter((p) => m.perks.includes(p)).length, slots: m.slots, lockedN: Object.keys(PERKS).length - m.perks.length,
      alias: m.you.alias, hoodI: HOODS[m.you.hood] ? m.you.hood : 0, hood: (HOODS[m.you.hood] ?? HOODS[0]).c,
    };
  });
  const [focus, setFocus] = useState<PerkKey | null>(null);
  const shown = focus ?? b.perks.find((p) => p.on)?.k ?? b.perks[0]?.k ?? null;
  const next = (
    <Btn tier="primary" size="lg" accessibilityLabel="Next" autoFocus onPress={() => g.deploy()}>Next</Btn>
  );
  return (
    <CoverScroll kind="brief" insets={insets} footer={next} backdrop={<FigureArt look="hacker" hood={b.hood} tone={b.hood} />}>
      <Animated.View style={[{ gap: 4 }, bin(0)]}>
        <Kicker>{`Run ${b.run}${b.runs ? ` · ${b.wins} escape${b.wins === 1 ? '' : 's'}` : ''} · 1/2`}</Kicker>
        <Text style={[type.tele(11, T.muted), { letterSpacing: 2.2, marginTop: 4 }]}>TONIGHT YOU RUN AS</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Animated.Text key={b.alias} style={[type.display(34), { flexShrink: 1, textShadowColor: `${b.hood}aa`, textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } }, fadeIn(220)]} numberOfLines={1} adjustsFontSizeToFit>{b.alias}</Animated.Text>
          <Btn tier="ghost" size="sm" icon="mask" accessibilityLabel="New alias" onPress={() => g.rerollAlias()} hitSlop={10}>New alias</Btn>
        </View>
      </Animated.View>
      <Animated.View style={bin(60)}>
        <H3 small={HOODS[b.hoodI].name}>Your colours</H3>
        <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
          {HOODS.map((h, i) => (
            <Press key={h.name} accessibilityRole="radio" accessibilityState={{ checked: i === b.hoodI }} accessibilityLabel={`${h.name} hoodie`} onPress={() => g.setHood(i)} hitSlop={6}
              style={(ps) => [{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: h.c, borderWidth: 2, borderColor: i === b.hoodI ? T.ink : 'rgba(0,0,0,.35)' },
                i === b.hoodI ? { boxShadow: `0 0 0 2px ${T.bg}, 0 0 16px ${h.c}` } : null, { transform: [{ scale: ps.pressed ? 0.92 : i === b.hoodI ? 1.08 : 1 }] }]}>
              {i === b.hoodI ? <Icon e="check" size={16} color="#05070a" weight={3} /> : null}
            </Press>
          ))}
        </View>
      </Animated.View>
      {b.perks.length ? (
        <Animated.View style={bin(120)}>
          <H3 small={`${b.equipped}/${b.slots} equipped${b.lockedN ? ` · ${b.lockedN} locked` : ''}`}>Perks</H3>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {b.perks.map(({ k, on }, i) => (
              <Animated.View key={k} style={[{ width: '31.6%' }, dealIn(180 + i * 50)]}>
                <Press accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={PERKS[k].name} onPress={() => { setFocus(k); g.togglePerk(k); }} onFocusPad={() => setFocus(k)}
                  style={(ps) => [{ alignItems: 'center', gap: 6, paddingTop: 14, paddingBottom: 10, paddingHorizontal: 4, borderRadius: r.sm, borderWidth: 1 },
                    on ? { backgroundColor: `${T.cyan}12`, borderColor: `${T.cyan}aa`, boxShadow: `inset 0 1px 0 rgba(255,255,255,.06), 0 6px 18px rgba(0,0,0,.35)` } : { backgroundColor: (ps as { hovered?: boolean }).hovered ? T.wellHi : T.well, borderColor: T.line },
                    { transform: [{ translateY: ps.pressed ? 1.5 : (ps as { hovered?: boolean }).hovered ? -1 : 0 }] }]}>
                  <Icon e={PERKS[k].icon} size={28} color={on ? T.cyan : T.muted} />
                  <Text style={font(11.5, '700', { textAlign: 'center', color: on ? T.ink : T.ink2 })} numberOfLines={1}>{PERKS[k].name}</Text>
                  {on ? <View style={{ position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: T.cyan, alignItems: 'center', justifyContent: 'center' }}><Icon e="check" size={12} color="#05070a" weight={3} /></View> : null}
                </Press>
              </Animated.View>
            ))}
          </View>
          {shown ? (
            <Animated.View key={shown} style={[{ marginTop: 9, flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: r.sm, backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderLeftWidth: 2, borderLeftColor: T.cyan }, fadeIn(180)]}>
              <Icon e={PERKS[shown].icon} size={18} color={T.cyan} />
              <IconText style={[type.body(12.5), { flex: 1 }] as never}>{PERKS[shown].text}</IconText>
            </Animated.View>
          ) : null}
        </Animated.View>
      ) : null}
      {b.anyContacts ? (
        <Animated.View style={bin(380)}>
          <H3 small="on your side">Contacts</H3>
          <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>{b.contacts.map((c, i) => <ContactTile key={i} c={c} />)}{b.away.map((c, i) => <ContactTile key={`a${i}`} c={c} away />)}</ScrollView>
        </Animated.View>
      ) : null}
    </CoverScroll>
  );
}

/** Briefing 2 of 2, the threat (decision 87, 108): where you drop on the city plan, who hunts you, then hold to deploy. No scrolling. */
export function Lineup({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const l = useGame((x) => x.lineup);
  const b = useGame((x) => {
    const st = CITY[x.setup.start], n = x.setup.nemesis;
    const hr = Math.floor(x.s.t / 60) % 24, time = clock(x.s.t).split(' · ')[1], night = hr >= 20 || hr < 6;
    return { run: x.setup.run, runs: x.meta.runs, wins: x.meta.wins, alias: x.meta.you.alias || 'you', start: st.name, startIcon: st.icon, time, night, back: x.hasLoadout(), quote: n ? QUOTE[n.traits[n.traits.length - 1]] : null, traits: n ? n.traits : [] };
  });
  const { width } = useWindowDimensions();
  if (!l) return null;
  const pw = Math.min(88, Math.floor((Math.min(width, 400) - 36 - 8 * (l.cast.length - 1)) / Math.max(4, l.cast.length)));
  const nemAt = 700 + l.cast.length * 380;
  return (
    <View style={[fill, grad('radial-gradient(110% 60% at 50% 30%, #18202c 0%, #0a0d12 58%), linear-gradient(180deg, transparent 55%, rgba(200,32,58,.22))')]}>
      <MicroGrid opacity={0.35} />
      <View style={{ flex: 1, width: '100%', maxWidth: 400, alignSelf: 'center', paddingTop: 14 + insets.top, paddingBottom: 14 + insets.bottom, paddingHorizontal: 18, gap: 10 }}>
        <Animated.View style={bin(0)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 24 }}>
            <Kicker style={{ flex: 1 }}>{`Run ${b.run}${b.runs ? ` · ${b.wins} escape${b.wins === 1 ? '' : 's'}` : ''}${b.back ? ' · 2/2' : ''}`}</Kicker>
            {b.back ? <Btn tier="ghost" size="sm" icon="chevL" onPress={() => g.backToLoadout()} hitSlop={10}>{b.alias}</Btn> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <Icon e={b.startIcon} size={24} color={T.amber} />
            <Text style={[type.display(26), { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{b.start}</Text>
            <Animated.View style={popChip}><Badge icon={b.night ? 'moon' : 'sun'}><Text style={type.num(13)}>{b.time}</Text></Badge></Animated.View>
          </View>
        </Animated.View>
        <BriefMap anim fit />
        <Animated.Text style={[type.tele(11, T.coral), { letterSpacing: 2.2, textAlign: 'center' }, tin(500)]}>{l.total} hunters · target: {b.alias}</Animated.Text>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          {l.cast.map((h, i) => (
            <Animated.View key={i} style={[{ width: pw, alignItems: 'center', gap: 2, opacity: 0 }, slam(700 + i * 380)]}>
              <Portrait look="hunter" app={h.app as Appearance} nemesis={h.nemesis} w={pw} h={Math.round(pw * 1.2)} radius={12} ring={h.nemesis ? `0 0 0 2px ${T.coral}, 0 0 24px ${T.coral}66` : '0 0 0 1px rgba(196,216,240,.22), 0 8px 20px #000'} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' }}>
                {h.nemesis ? <Icon e="skull" size={12} color={T.coral} /> : null}
                <Text style={font(12, '900', { letterSpacing: 0.5, textTransform: 'uppercase', color: h.nemesis ? T.coral : T.ink, flexShrink: 1 })} numberOfLines={1}>{h.name}</Text>
              </View>
              {h.nemesis ? <View style={{ flexDirection: 'row', gap: 4 }}>{b.traits.map((t) => <Icon key={t} e={TRAITS[t].icon} size={12} color={T.coral} />)}</View> : null}
            </Animated.View>
          ))}
        </View>
        {b.quote ? <Animated.Text style={[font(12.5, '600', { color: '#ffc2c9', fontStyle: 'italic', textAlign: 'center', opacity: 0 }), dealIn(nemAt)]}>“{b.quote}”</Animated.Text> : null}
        <Animated.View style={[{ opacity: 0 }, dealIn(Math.min(nemAt, 1600))]}>
          <HoldButton onDone={() => g.skipLineup()} label="Hold to deploy" />
        </Animated.View>
      </View>
    </View>
  );
}

// ---------- debrief (decisions 66, 76, 88) ----------
export function Result({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const d = useGame((x) => (x.screen === 'result' ? x.debrief() : null)) as Debrief | null;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!d) return null;
  const red = d.kind !== 'win';
  let n = 0;
  const delay = () => [0, 0, 250, 400, 550, 700, 850][Math.min(6, n++)] ?? 1000;
  return (
    <CoverScroll kind="result" insets={insets} backdrop={<EndArt />} footer={<Cta onPress={() => g.toSpoils()}>Continue</Cta>}>
      <Animated.View style={[{ alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderWidth: 3, borderColor: red ? T.coral : T.mint, borderRadius: r.xs, opacity: 0 }, stamp]}>
        <Text style={font(34, '900', { color: red ? C.red : C.green, letterSpacing: 2, lineHeight: 36 })}>{d.heading}</Text>
      </Animated.View>
      <Animated.Text style={[type.meta(12), binShort(delay())]}>{d.hint}</Animated.Text>
      {d.sections.map((s, i) => (
        <Animated.View key={i} style={[{ gap: 6 }, binShort(delay())]}>
          {s.kind === 'scene' ? (
            <View style={[{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderWidth: 1, borderColor: T.line, borderRadius: r.md, padding: 14, boxShadow: '0 10px 30px rgba(0,0,0,.4)', overflow: 'hidden' }, grad('linear-gradient(180deg, rgba(24,30,40,.96), rgba(14,18,24,.96))')]}>
              <Brackets color={T.lineHi} len={7} />
              <View style={{ width: 54, height: 54, borderRadius: r.md, alignItems: 'center', justifyContent: 'center', backgroundColor: `${T.cyan}14`, borderWidth: 1, borderColor: `${T.cyan}44` }}><Icon e={s.icon} size={28} color={T.cyan} /></View>
              <View style={{ flex: 1 }}>
                <Text style={type.title(19)}>{s.title}</Text>
                <Text style={[type.body(13), { marginTop: 4, marginBottom: 8 }]}>{s.text}</Text>
                {s.verdict ? <Badge tone={s.verdict.tone === 'fair' ? 'amber' : 'mint'}>{s.verdict.text}</Badge> : null}
              </View>
            </View>
          ) : (
            <>
              <Section>{s.heading}</Section>
              {s.kind === 'facts' ? s.rows.map((row, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: r.sm, paddingVertical: 9, paddingHorizontal: 11 }}>
                  <Icon e={row.icon} size={17} color={T.ink2} />
                  <View style={{ flex: 1 }}><Text style={font(13, '500')}>{row.title}</Text>{row.sub ? <Text style={[type.meta(11.5), { marginTop: 2 }]}>{row.sub}</Text> : null}</View>
                </View>
              )) : s.tips.map((t, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: `${T.mint}0f`, borderWidth: 1, borderColor: `${T.mint}33`, borderLeftWidth: 2, borderLeftColor: T.mint, borderRadius: r.sm, paddingVertical: 9, paddingHorizontal: 11 }}>
                  <Icon e="bulb" size={16} color={T.mint} /><Text style={font(13, '400', { color: '#dffbee', flex: 1, lineHeight: 18 })}>{t}</Text>
                </View>
              ))}
            </>
          )}
        </Animated.View>
      ))}
      <Animated.View style={[{ flexDirection: 'row', gap: 6, marginTop: 4 }, binShort(delay())]}>
        {d.stats.map((x, i) => <CountStat key={x.label} value={x.value} label={x.label} i={i} />)}
      </Animated.View>
      {d.days.length ? (
        <Animated.View style={binShort(delay())}>
          <Press accessibilityRole="button" accessibilityState={{ expanded: !!open.all }} onPress={() => setOpen((o) => ({ ...o, all: !o.all }))} style={{ paddingVertical: 4, minHeight: TOUCH, justifyContent: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Icon e={open.all ? 'chevD' : 'chevR'} size={13} color={T.muted} /><Icon e="folder" size={15} color={T.ink2} /><Text style={font(12.5, '700', { color: T.ink2 })}>Full case file</Text></View>
          </Press>
          {open.all ? d.days.map((day) => (
            <View key={day.day} style={{ backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: r.sm, paddingVertical: 6, paddingHorizontal: 10, marginTop: 6 }}>
              <Press onPress={() => setOpen((o) => ({ ...o, [day.day]: !o[day.day] }))} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 32, alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Icon e={open[day.day] ? 'chevD' : 'chevR'} size={12} color={T.muted} /><Text style={type.label(12.5)}>Day {day.day}</Text></View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon e="alert" size={12} color={T.coral} /><Text style={[type.num(12.5, '600'), { color: T.ink2 }]}>{day.spotted}</Text><Text style={{ color: T.faint }}>·</Text><Icon e="shard" size={12} color={T.cyan} /><Text style={[type.num(12.5, '600'), { color: T.ink2 }]}>{day.clues}</Text></View>
              </Press>
              {open[day.day] ? day.entries.map((e, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: 4, alignItems: 'baseline', marginTop: 6 }}>
                  <Text style={[type.tele(10.5, T.cyan), { width: 40, letterSpacing: 0.4 }]}>{e.time}</Text>
                  <Icon e={e.icon} size={13} color={T.ink2} style={{ marginRight: 4, alignSelf: 'center' }} />
                  <Text style={font(12.5, '400', { flex: 1 })}>{e.text} <Text style={{ color: C.muted, fontSize: 11.5 }}>{e.where}</Text></Text>
                </View>
              )) : null}
            </View>
          )) : null}
        </Animated.View>
      ) : null}
    </CoverScroll>
  );
}
/** Behind the case file (decision 92): who caught you, or you, large and faded beside the text, lit in the outcome's colour. */
const ART_TONE = { caught: '#ff3b4f', win: '#3ddc84', collapsed: '#8a93b8' } as const;
const ART_TAG = { caught: 'ID MATCH · 98%', win: 'TARGET LOST', collapsed: 'VITALS FLAT' } as const;
function EndArt() {
  const a = useGame((x) => (x.screen === 'result' ? x.endArt() : null));
  const hood = useGame((x) => HOODS[x.meta.you.hood]?.c);
  if (!a) return null;
  return <FigureArt look={a.look} app={a.app} nemesis={a.nemesis} hood={a.look === 'hacker' ? hood : undefined} tone={ART_TONE[a.tone]} grey={a.tone === 'collapsed'} tag={ART_TAG[a.tone]} />;
}
/** A figure large and faded beside the card (decision 92): the end screen's catcher or you, and you on the first briefing screen (decision 131).
 *  `tag`: lock a target box on the head with that caption. */
function FigureArt({ look, app, nemesis, hood, tone, grey, tag }: { look: Look; app?: Appearance; nemesis?: boolean; hood?: string; tone: string; grey?: boolean; tag?: string }) {
  const { width: W, height: H } = useWindowDimensions();
  const a = { look, app, nemesis, tone: grey ? 'collapsed' : 'lit' };
  // About 30% of the screen, to the right. Phones: partly off the edge. Wide screens: beside the case file, not lost at the far edge.
  const wide = W >= 640, col = Math.min(W - 36, 400);
  const h = Math.round(wide ? Math.min(H * 0.8, 700) : Math.min(H * 0.58, 520)), w = Math.round(h * 0.6);
  const left = wide ? Math.min((W + col) / 2 - w * 0.32, W - w * 0.9) : W - w * 0.8;
  const top = wide ? (H - h) / 2 - H * 0.03 : H * 0.04;
  const web = Platform.OS === 'web';
  // The head sits in the top third of the full-length portrait: the target box frames it.
  const box = { x: w * 0.2, y: h * 0.035, w: w * 0.56, h: h * 0.33 }, k = Math.round(w * 0.07);
  return (
    <View pointerEvents="none" style={[fill, { overflow: 'hidden' }]}>
      {/* the outcome's light pools behind the figure */}
      <View style={[{ position: 'absolute', left: left - w * 0.6, top: top - h * 0.25, width: w * 2.2, height: h * 1.4 }, grad(`radial-gradient(closest-side at 50% 42%, ${tone}40 0%, ${tone}14 50%, ${tone}00 100%)`)]} />
      <Animated.View style={[{ position: 'absolute', left, top, width: w, height: h }, artIn]}>
        <Animated.View style={drift}>
          <View style={[{ opacity: a.tone === 'collapsed' ? 0.3 : wide ? 0.42 : 0.34 }, web ? ({ filter: `${a.tone === 'collapsed' ? 'grayscale(1) ' : 'saturate(0.7) '}brightness(0.85) drop-shadow(0 0 1px ${tone}) drop-shadow(0 0 16px ${tone}88)` } as never) : null]}>
            <Portrait bare full fade look={a.look} app={a.app} nemesis={a.nemesis} hood={hood} w={w} h={h} radius={0} />
          </View>
          {tag ? <Animated.View style={[{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, opacity: 0 }, lockOn]}>
            <Svg width={box.w} height={box.h} style={{ opacity: 0.6 }}>
              {[[0, 0, 1, 1], [box.w, 0, -1, 1], [0, box.h, 1, -1], [box.w, box.h, -1, -1]].map(([x, y, sx, sy], i) => (
                <Line key={i} x1={x} y1={y + sy * k} x2={x} y2={y} stroke={tone} strokeWidth={2.5} />
              ))}
              {[[0, 0, 1], [box.w, 0, -1], [0, box.h, 1], [box.w, box.h, -1]].map(([x, y, sx], i) => (
                <Line key={`h${i}`} x1={x} y1={y} x2={x + sx * k} y2={y} stroke={tone} strokeWidth={2.5} />
              ))}
              <Line x1={box.w / 2} y1={box.h / 2 - k * 0.5} x2={box.w / 2} y2={box.h / 2 + k * 0.5} stroke={tone} strokeWidth={1} strokeOpacity={0.6} />
              <Line x1={box.w / 2 - k * 0.5} y1={box.h / 2} x2={box.w / 2 + k * 0.5} y2={box.h / 2} stroke={tone} strokeWidth={1} strokeOpacity={0.6} />
            </Svg>
            <Animated.Text style={[font(10, '700', { color: tone, fontFamily: mono, letterSpacing: 2, position: 'absolute', left: 0, top: -18, opacity: 0.75 }), blink(1600, 0.4)]}>{tag}</Animated.Text>
          </Animated.View> : null}
        </Animated.View>
      </Animated.View>
      {/* fine scanlines over the whole screen: a surveillance feed, barely there */}
      {web ? <View style={[fill, { opacity: 0.05 }, grad('repeating-linear-gradient(0deg, #ffffff 0px, #ffffff 1px, transparent 1px, transparent 4px)')]} /> : null}
    </View>
  );
}
/** Stats tick up from zero with clicks (decision 88). */
function CountStat({ value, label, i }: { value: string; label: string; i: number }) {
  const m = /^([\d.]+)(.*)$/.exec(value);
  const [shown, setShown] = useState(m ? `${(0).toFixed(m[1].includes('.') ? 1 : 0)}${m[2]}` : value);
  const ref = useRef(0);
  useEffect(() => {
    if (!m) return;
    const to = parseFloat(m[1]), dec = m[1].includes('.') ? 1 : 0, rest = m[2];
    const t0 = Date.now() + 500 + i * 160, dur = 700;
    const step = () => {
      const k = Math.min(1, Math.max(0, (Date.now() - t0) / dur));
      setShown(`${(to * (1 - Math.pow(1 - k, 3))).toFixed(dec)}${rest}`);
      if (k > 0 && k < 1 && Math.random() < 0.3) sfx.tick(1.2);
      if (k < 1) ref.current = requestAnimationFrame(step);
    };
    ref.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(ref.current);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flex: 1, backgroundColor: T.well, borderWidth: 1, borderColor: T.edge, borderRadius: r.sm, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center', gap: 2 }}>
      <Text style={type.num(18, '800')}>{shown}</Text>
      <Text style={type.tele(8.5, T.muted)} numberOfLines={1}>{label}</Text>
    </View>
  );
}
const Cta = ({ children, onPress, disabled }: { children: string; onPress: () => void; disabled?: boolean }) => (
  <Btn tier="primary" size="lg" disabled={disabled} onPress={onPress} autoFocus>{children}</Btn>
);

// ---------- what changed (decision 83) ----------
export function Spoils({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj();
  const sp = useGame((x) => {
    const s = x.spoils, m = x.meta, cards = s ? s.cards : m.offer?.cards ?? [];
    return {
      runs: m.runs, result: s?.result ?? 'caught', slot: !!s?.settled.slot, picks: m.offer?.picks ?? 0, hasOffer: !!m.offer,
      nem: s?.settled.nemesis ?? null, contacts: s?.settled.contacts ?? [],
      cards: cards.map((c) => ({ c, info: rewardInfo(c), got: !!s?.got.includes(c), gone: !s?.got.includes(c) && (!m.offer || !m.offer.cards.includes(c)) })),
    };
  });
  const nem = sp.nem;
  let head = '', sub = '';
  if (nem) {
    const r = nem.rec;
    head = nem.kind === 'new' ? `${r.name} caught you. Now it's personal.` : nem.kind === 'replaced' ? `${r.name} caught you, and takes over from ${nem.old!.name}.` : nem.kind === 'promoted' ? `${r.name} caught you again. Promoted to ${RANKS[r.rank]}.` : `You slipped past ${r.name}. They're off the case.`;
    sub = nem.kind === 'beaten' ? 'Revenge: pick two unlocks.' : nem.learned ? `Learned ${TRAITS[nem.learned].icon} ${TRAITS[nem.learned].name}: ${TRAITS[nem.learned].text}` : '';
  }
  return (
    <CoverScroll kind="spoils" insets={insets} footer={<Cta onPress={() => g.nextRun()} disabled={sp.hasOffer}>{sp.hasOffer ? `Choose ${sp.picks > 1 ? 'two' : 'one'} to continue` : 'Next run'}</Cta>}>
      <Animated.View style={fadeIn(250)}><Head kicker={`Run ${sp.runs} · ${{ win: 'Escaped', caught: 'Caught', collapsed: 'Collapsed' }[sp.result] ?? ''}`} title={offerTitle(sp.cards.map((x) => x.c), sp.picks).title} /></Animated.View>
      {sp.slot ? <Animated.View style={[dealIn(0), { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: r.sm, borderWidth: 1, borderColor: `${T.mint}55`, backgroundColor: `${T.mint}12` }]}><Icon e="plus" size={20} color={T.mint} /><Text style={font(13, '700', { color: T.mint, flex: 1 })}>Third perk slot unlocked: bring three perks into every run.</Text></Animated.View> : null}
      {nem ? <NemesisCard n={nem.rec} headline={head} sub={sub} fresh={nem.learned} big beaten={nem.kind === 'beaten'} anim={fadeIn(250)} /> : null}
      {sp.contacts.length ? <View><H3 small="they'll remember you next run">New contacts</H3><ScrollView horizontal contentContainerStyle={{ gap: 8 }}>{sp.contacts.map((c, i) => <ContactTile key={i} c={c} />)}</ScrollView></View> : null}
      {sp.cards.length ? (
        <View style={{ gap: 8 }}>
          {sp.picks ? <Text style={type.meta(12.5)}>{offerTitle(sp.cards.map((x) => x.c), sp.picks).sub}</Text> : null}
          {sp.cards.map(({ c, info, got, gone }, i) => { return (
            <Animated.View key={i} style={[dealIn(i * 80), got ? claim : null]}>
              <Press accessibilityRole="button" accessibilityState={{ disabled: got || gone, selected: got }} disabled={got || gone} onPress={() => g.claimCard(i)}
                style={(ps) => [{ flexDirection: 'row', gap: 12, paddingVertical: 13, paddingHorizontal: 12, borderRadius: r.sm, borderWidth: 1, borderColor: got ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}77` : T.lineHi, boxShadow: got ? `0 0 0 3px ${T.amber}26, 0 10px 30px rgba(0,0,0,.45)` : '0 8px 22px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.06)' },
                  got ? { backgroundColor: `${T.amber}14` } : grad('linear-gradient(135deg, rgba(28,35,46,.96), rgba(14,18,24,.96))'), gone ? { opacity: 0.3, filter: 'grayscale(1)' } : null, { transform: [{ translateY: ps.pressed ? 1.5 : (ps as { hovered?: boolean }).hovered && !got && !gone ? -1.5 : 0 }] }] as never}>
                <View style={{ width: 48, height: 48, borderRadius: r.md, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: got ? `${T.amber}22` : `${T.cyan}12`, borderWidth: 1, borderColor: got ? `${T.amber}77` : `${T.cyan}44` }}><Icon e={info.icon} size={26} color={got ? T.amber : T.cyan} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.tele(9.5, got ? T.amber : T.cyan), { paddingRight: 80 }]}>{c.why ?? info.tag}</Text>
                  <Text style={type.title(15.5)}>{info.name}</Text>
                  <IconText style={type.body(12)}>{info.text}</IconText>
                </View>
                {got ? <View style={{ position: 'absolute', right: 10, top: 10 }}><Badge tone="amber" solid icon="check">Unlocked</Badge></View> : null}
              </Press>
            </Animated.View>
          ); })}
        </View>
      ) : <Text style={type.meta(12)}>Everything is unlocked. Go get them.</Text>}
    </CoverScroll>
  );
}
export { shake };
