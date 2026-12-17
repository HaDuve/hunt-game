// Screens outside a run (decisions 66, 76, 79–84, 87): the cold-open title over the live city, the
// two-screen briefing (loadout, then the threat with hold-to-deploy), the debrief and the unlock cards.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { CITY, KINDS, kindOf, DistrictKey } from '../../../src/survival/city';
import { Appearance, HAIR_LEN, HAIR_NAME, PERKS, PerkKey, RANKS, TRAITS, Trait, offerTitle, rewardInfo } from '../../../src/survival/meta';
import type { Debrief } from '../../../src/survival/story';
import * as sfx from '../../../src/survival/audio';
import { useGame, useGameObj } from './useGame';
import { Press, RING, useFocusable } from './focus';
import { C, TOUCH, cta, ctaText, font, grad, mono, sans } from './theme';
import { artIn, drift, lockOn, bin, binShort, blink, breathe, claim, dealIn, fadeIn, flicker, nemin, popChip, shake, slam, stamp, sweep, tin } from './anim';
import Portrait from './Portrait';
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
    <Press noFocus accessibilityRole="button" accessibilityLabel="Tap to start" style={[fill, grad('radial-gradient(120% 75% at 50% 45%, rgba(8,10,30,.15), rgba(3,4,12,.92) 78%), linear-gradient(180deg, rgba(20,10,60,.55), rgba(0,0,0,.35))')]} onPress={() => g.enter()}>
      <Scanlines />
      <Animated.View pointerEvents="none" style={[fill, grad('linear-gradient(180deg, transparent 60%, rgba(255,58,214,.08))'), flicker]} />
      <View style={{ flex: 1, width: '100%', maxWidth: 400, alignSelf: 'center', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 22, paddingBottom: 30 + insets.bottom }}>
        <GlitchLogo text="SURVIVE" size={64} color="#fff" glow="rgba(255,58,214,.45)" spacing={-2} delay={0} />
        <GlitchLogo text="THE CITY" size={40} color="#3ddc84" glow="rgba(61,220,132,.5)" spacing={1} delay={150} />
        <Animated.Text style={[font(15, '600', { color: '#d7dcf5', lineHeight: 20, maxWidth: 300, marginTop: 4, marginBottom: 6 }), tin(350)]}>You stole the corp's secrets. Now the whole city hunts you.</Animated.Text>
        {t.runs ? (
          <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, tin(500)]}>
            <Stat>Run <B>{t.runs + 1}</B></Stat><Stat><B>{t.wins}</B> escaped</Stat><Stat><B>{t.unl}/{KINDS.length}</B> districts</Stat>
            {t.nem ? <Stat nem>☠ <B>{t.nem}</B> is hunting you</Stat> : null}
          </Animated.View>
        ) : null}
        <Animated.View ref={start.ref as never} style={[{ marginTop: 14, borderRadius: 16, overflow: 'hidden', boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,.35)' }, tin(700), start.focused && RING]}>
          <View style={{ padding: 18, alignItems: 'center' }}>
            <Animated.Text style={[font(15, '900', { letterSpacing: 5.25, textTransform: 'uppercase' }), breathe]}>Tap to start</Animated.Text>
          </View>
          <Animated.View pointerEvents="none" style={[fill, grad('linear-gradient(100deg, transparent 30%, rgba(255,255,255,.18) 50%, transparent 70%)'), sweep]} />
        </Animated.View>
        <Animated.View style={[{ flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }, tin(850)]}>
          {t.intro ? <TBtn onPress={() => g.intro()}>▶ Intro</TBtn> : null}
          <TBtn onPress={() => g.openSettings()}>⚙️ Settings</TBtn>
          <TBtn onPress={() => g.toggleSound()}>{t.snd ? '🔊 Sound on' : '🔇 Sound off'}</TBtn>
        </Animated.View>
      </View>
    </Press>
  );
}
const B = ({ children }: { children: React.ReactNode }) => <Text style={{ color: '#fff', fontWeight: '800' }}>{children}</Text>;
const Stat = ({ children, nem }: { children: React.ReactNode; nem?: boolean }) => (
  <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 99, backgroundColor: nem ? 'rgba(200,30,42,.35)' : 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: nem ? '#ff4d5e66' : 'rgba(255,255,255,.1)' }}>
    <Text style={font(11.5, '600', { color: nem ? '#ffd0d4' : '#c9d0ea' })}>{children}</Text>
  </View>
);
const TBtn = ({ children, onPress }: { children: string; onPress: () => void }) => (
  <Press accessibilityRole="button" onPress={(e) => { e.stopPropagation?.(); onPress(); }} style={{ paddingVertical: 8, paddingHorizontal: 6, minHeight: TOUCH, justifyContent: 'center' }}>
    <Text style={font(12, '600', { color: '#9aa4c4' })}>{children}</Text>
  </Press>
);
function Scanlines() {
  return (
    <View pointerEvents="none" style={[fill, { opacity: 0.22 }, grad('repeating-linear-gradient(0deg, rgba(0,0,0,1) 0px, rgba(0,0,0,1) 1px, transparent 1px, transparent 3px)')]} />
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
          <View pointerEvents="none" style={{ position: 'absolute', left: gl.x, top: 0, right: 0, height: gl.top ? size * 0.45 : size, overflow: 'hidden', opacity: 0.8 }}><Text style={[st, { color: '#ff2bd6', textShadowRadius: 0 }]}>{text}</Text></View>
          <View pointerEvents="none" style={{ position: 'absolute', left: -gl.x, top: size * 0.5, right: 0, height: size * 0.5, overflow: 'hidden', opacity: 0.8 }}><Text style={[st, { color: '#22d3ff', textShadowRadius: 0, marginTop: -size * 0.5 - pad }]}>{text}</Text></View>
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
    <Animated.View style={[{ flexDirection: 'row', gap: 12, padding: 11, borderRadius: 18, borderWidth: 1, borderColor: beaten ? '#3ddc8466' : '#ff4d5e40', overflow: 'hidden', boxShadow: '0 10px 30px #c81e2a2a' }, grad('linear-gradient(135deg, #3a0f17, #1a0c14 60%, #120b16)'), beaten ? { filter: 'grayscale(0.85)' } : null, anim]}>
      <Text style={{ position: 'absolute', right: -6, bottom: -22, fontSize: 92, opacity: 0.06 }}>☠</Text>
      <Portrait look="hunter" app={n.app} nemesis w={big ? 96 : 76} h={big ? 118 : 92} radius={14} ring="0 0 0 2px #ff4d5e66" />
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <Text style={font(10.5, '800', { color: '#ff7a85', letterSpacing: 1.3, textTransform: 'uppercase' })}>☠ Nemesis · {RANKS[n.rank]}</Text>
        <Text style={font(big ? 28 : 22, '900', { letterSpacing: 0.4, lineHeight: big ? 30 : 24 })}>{n.name}</Text>
        <Text style={font(12.5, '400', { color: '#e8d6da' })}>{headline}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {n.traits.map((t) => (
            <Animated.View key={t} style={[{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 99, backgroundColor: t === fresh ? '#ff4d5e' : '#ffffff12' }, t === fresh ? popChip : null]}>
              <Text style={font(11, '700')}>{TRAITS[t].icon} {TRAITS[t].name}</Text>
            </Animated.View>
          ))}
        </View>
        <Text style={font(12.5, '600', { color: '#ffd0d4', fontStyle: 'italic', marginTop: 2 })}>“{QUOTE[last]}”</Text>
        {sub ? <Text style={font(11.5, '400', { color: '#c3a7ad' })}>{sub}</Text> : null}
      </View>
      {beaten ? <View style={{ position: 'absolute', top: 18, right: -34, transform: [{ rotate: '24deg' }], backgroundColor: '#3ddc84', paddingVertical: 4, paddingHorizontal: 40 }}><Text style={font(10, '900', { color: '#062314', letterSpacing: 1 })}>OFF THE CASE</Text></View> : null}
    </Animated.View>
  );
}
function ContactTile({ c, away }: { c: { name: string; role: string; app: Appearance; key: string }; away?: boolean }) {
  const k = kindOf(c.key as DistrictKey);
  return (
    <View style={[{ width: 78, alignItems: 'center', gap: 2, paddingTop: 7, paddingBottom: 8, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1, borderColor: '#3ddc8433' }, grad('linear-gradient(180deg, #16302a, #10201f)'), away ? { opacity: 0.45, filter: 'grayscale(1)' } : null]}>
      <Portrait look={c.role as never} app={c.app} w={56} h={66} />
      <Text style={font(12.5, '700')} numberOfLines={1}>{c.name}</Text>
      <Text style={font(10, '400', { color: C.muted, textAlign: 'center', lineHeight: 12 })}>{k.icon} {away ? 'Away this run' : k.name}</Text>
    </View>
  );
}
const H3 = ({ children, small }: { children: React.ReactNode; small?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline', marginBottom: 7 }}>
    <Text style={font(13, '800')}>{children}</Text>{small ? <Text style={font(12, '600', { color: C.muted })}>{small}</Text> : null}
  </View>
);
const Head = ({ kicker, title }: { kicker: string; title: string }) => (
  <View>
    <Text style={font(11, '800', { color: C.violet, letterSpacing: 1.5, textTransform: 'uppercase' })}>{kicker}</Text>
    <Text style={font(26, '900', { marginTop: 2, lineHeight: 29 })}>{title}</Text>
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
    <View style={[fill, grad('radial-gradient(120% 80% at 50% 0%, #26345a 0%, #0b0e15 60%)')]} onLayout={(e) => setBox(e.nativeEvent.layout.height)}>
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
    <View style={[{ borderRadius: 16, overflow: 'hidden' }, fit ? { flex: 1, minHeight: 0 } : null, anim ? fadeIn(500) : null]}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={fit ? '100%' : undefined} preserveAspectRatio="xMidYMid meet" style={fit ? undefined : { aspectRatio: W / H }}>
        <CityArt W={W} H={H} here={b.start} metro={metro} />
        {CITY.map((c) => {
          const p = P(c.id), sz = planSize(c.id), start = c.id === b.start, nem = c.id === b.nem, fresh = b.fresh === c.key, friends = b.contacts.includes(c.key);
          return (
            <G key={c.id} transform={`translate(${p.x},${p.y})`}>
              <G transform={`translate(0,${sz.h / 2 + 11})`}>
                <Rect x={-52} y={-10} width={104} height={22} rx={11} fill="#000" opacity={0.3} />
                <Rect x={-52} y={-12} width={104} height={22} rx={11} fill={start ? '#17402c' : '#2c2350'} stroke={start ? '#3ddc84' : '#a77bff88'} strokeWidth={start ? 2 : 1} />
                <SvgText fontFamily={sans} x={-40} y={4} fontSize={12} textAnchor="middle">{c.icon}</SvgText>
                <SvgText fontFamily={sans} x={6} y={3.5} fontSize={11.5} fontWeight="800" fill={start ? '#3ddc84' : '#f1ecff'} textAnchor="middle">{`${start ? '▶ ' : ''}${c.name}`}</SvgText>
              </G>
              {fresh ? <G transform={`translate(0,${-sz.h / 2 - 4})`}><Rect x={-18} y={-9} width={36} height={16} rx={8} fill="#ffcf33" /><SvgText fontFamily={sans} y={3} textAnchor="middle" fontSize={9.5} fontWeight="900" fill="#08130d">NEW</SvgText></G> : null}
              {nem ? <G transform={`translate(${-sz.w / 2 + 2},${-sz.h / 2 + 2})`}><Circle r={12} fill="#c81e2a" stroke="#ff6b6b" strokeWidth={1.5} /><SvgText fontFamily={sans} y={4.5} textAnchor="middle" fontSize={13}>☠</SvgText></G> : null}
              {friends ? <G transform={`translate(${sz.w / 2 - 2},${-sz.h / 2 + 2})`}><Circle r={11} fill="#1f7a4d" stroke="#3ddc84" strokeWidth={1} /><SvgText fontFamily={sans} y={4} textAnchor="middle" fontSize={11}>⭐</SvgText></G> : null}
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
    };
  });
  const [focus, setFocus] = useState<PerkKey | null>(null);
  const shown = focus ?? b.perks.find((p) => p.on)?.k ?? b.perks[0]?.k ?? null;
  const next = (
    <Press accessibilityRole="button" accessibilityLabel="Next" autoFocus onPress={() => g.deploy()} style={({ pressed }) => [cta, { minHeight: 56 }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <Text style={ctaText}>Next ▶</Text>
    </Press>
  );
  return (
    <CoverScroll kind="brief" insets={insets} footer={next}>
      <Animated.View style={bin(0)}><Head kicker={`Run ${b.run}${b.runs ? ` · ${b.wins} escape${b.wins === 1 ? '' : 's'}` : ''} · 1/2`} title="Loadout" /></Animated.View>
      {b.perks.length ? (
        <Animated.View style={bin(120)}>
          <H3 small={`${b.equipped}/${b.slots}${b.lockedN ? ` · 🔒 ${b.lockedN}` : ''}`}>Perks</H3>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {b.perks.map(({ k, on }, i) => (
              <Animated.View key={k} style={[{ width: '31.6%' }, dealIn(180 + i * 50)]}>
                <Press accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={PERKS[k].name} onPress={() => { setFocus(k); g.togglePerk(k); }} onFocusPad={() => setFocus(k)}
                  style={({ pressed }) => [{ alignItems: 'center', gap: 3, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1.5, borderColor: on ? C.violet : '#ffffff14', backgroundColor: '#ffffff0b' },
                    on ? [grad('linear-gradient(180deg, #2a1f4f, #1d1838)'), { boxShadow: '0 6px 18px #a77bff33' }] : { opacity: 0.7 }, pressed && { transform: [{ scale: 0.95 }] }]}>
                  <Text style={{ fontSize: 28 }}>{PERKS[k].icon}</Text>
                  <Text style={font(11.5, '700', { textAlign: 'center' })} numberOfLines={1}>{PERKS[k].name}</Text>
                  {on ? <View style={{ position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: C.violet, alignItems: 'center', justifyContent: 'center' }}><Text style={font(11, '900', { color: '#160c2e' })}>✓</Text></View> : null}
                </Press>
              </Animated.View>
            ))}
          </View>
          {shown ? (
            <Animated.View key={shown} style={[{ marginTop: 9, flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#ffffff0a' }, fadeIn(180)]}>
              <Text style={{ fontSize: 18 }}>{PERKS[shown].icon}</Text>
              <Text style={font(12.5, '400', { color: '#cfd5ea', flex: 1, lineHeight: 17 })}>{PERKS[shown].text}</Text>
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
    const hr = Math.floor(x.s.t / 60) % 24, time = `${hr >= 20 || hr < 6 ? '🌙' : '☀️'} ${clock(x.s.t).split(' · ')[1]}`;
    return { run: x.setup.run, runs: x.meta.runs, wins: x.meta.wins, start: `${st.icon} ${st.name}`, time, back: x.hasLoadout(), quote: n ? QUOTE[n.traits[n.traits.length - 1]] : null, traits: n ? n.traits : [] };
  });
  const { width } = useWindowDimensions();
  if (!l) return null;
  const pw = Math.min(88, Math.floor((Math.min(width, 400) - 36 - 8 * (l.cast.length - 1)) / Math.max(4, l.cast.length)));
  const nemAt = 700 + l.cast.length * 380;
  return (
    <View style={[fill, grad('radial-gradient(110% 60% at 50% 30%, #1d2440 0%, #0b0e15 55%), linear-gradient(180deg, transparent 55%, #2a0a12)')]}>
      <View style={{ flex: 1, width: '100%', maxWidth: 400, alignSelf: 'center', paddingTop: 14 + insets.top, paddingBottom: 14 + insets.bottom, paddingHorizontal: 18, gap: 10 }}>
        <Animated.View style={bin(0)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 24 }}>
            <Text style={font(11, '800', { flex: 1, color: C.violet, letterSpacing: 1.5, textTransform: 'uppercase' })} numberOfLines={1}>{`Run ${b.run}${b.runs ? ` · ${b.wins} escape${b.wins === 1 ? '' : 's'}` : ''}${b.back ? ' · 2/2' : ''}`}</Text>
            {b.back ? <Press accessibilityRole="button" onPress={() => g.backToLoadout()} hitSlop={10}><Text style={font(12, '600', { color: '#9aa4c4' })}>◀ Loadout</Text></Press> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }}>
            <Text style={font(26, '900', { flexShrink: 1, lineHeight: 30 })} numberOfLines={1} adjustsFontSizeToFit>{`▶ ${b.start}`}</Text>
            <Animated.View style={[{ paddingVertical: 4, paddingHorizontal: 9, borderRadius: 99, backgroundColor: '#ffffff12' }, popChip]}><Text style={font(13, '800')}>{b.time}</Text></Animated.View>
          </View>
        </Animated.View>
        <BriefMap anim fit />
        <Animated.Text style={[font(11, '800', { color: '#ff5a6a', fontFamily: mono, letterSpacing: 2.2, textTransform: 'uppercase', textAlign: 'center' }), tin(500)]}>{l.total} hunters · target: you</Animated.Text>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          {l.cast.map((h, i) => (
            <Animated.View key={i} style={[{ width: pw, alignItems: 'center', gap: 2, opacity: 0 }, slam(700 + i * 380)]}>
              <Portrait look="hunter" app={h.app as Appearance} nemesis={h.nemesis} w={pw} h={Math.round(pw * 1.2)} radius={12} ring={h.nemesis ? '0 0 0 2px #ff4d5e, 0 0 28px #ff2b3d88' : '0 0 0 1.5px #ffffff22, 0 8px 20px #000'} />
              <Text style={font(12, '900', { letterSpacing: 0.5, textTransform: 'uppercase', color: h.nemesis ? '#ff6b78' : '#fff' })} numberOfLines={1}>{h.nemesis ? '☠ ' : ''}{h.name}</Text>
              {h.nemesis ? <Text style={{ fontSize: 11 }}>{b.traits.map((t) => TRAITS[t].icon).join(' ')}</Text> : null}
            </Animated.View>
          ))}
        </View>
        {b.quote ? <Animated.Text style={[font(12.5, '600', { color: '#ffd0d4', fontStyle: 'italic', textAlign: 'center', opacity: 0 }), dealIn(nemAt)]}>“{b.quote}”</Animated.Text> : null}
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
    <CoverScroll kind="result" insets={insets} backdrop={<EndArt />} footer={<Cta onPress={() => g.toSpoils()}>Continue ▶</Cta>}>
      <Animated.View style={[{ alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderWidth: 4, borderColor: red ? C.red : C.green, borderRadius: 8, opacity: 0 }, stamp]}>
        <Text style={font(34, '900', { color: red ? C.red : C.green, letterSpacing: 2, lineHeight: 36 })}>{d.heading}</Text>
      </Animated.View>
      <Animated.Text style={[font(12, '400', { color: C.muted }), binShort(delay())]}>{d.hint}</Animated.Text>
      {d.sections.map((s, i) => (
        <Animated.View key={i} style={[{ gap: 6 }, binShort(delay())]}>
          {s.kind === 'scene' ? (
            <View style={[{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderWidth: 1, borderColor: '#ffffff14', borderRadius: 18, padding: 14, boxShadow: '0 10px 30px #0006' }, grad('linear-gradient(180deg, #2a2148, #1c1630)')]}>
              <View style={[{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, grad('radial-gradient(circle at 35% 30%, #ffffff30, #ffffff08)')]}><Text style={{ fontSize: 30 }}>{s.icon}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={font(19, '900', { lineHeight: 22 })}>{s.title}</Text>
                <Text style={font(13, '400', { color: '#dcd3f7', lineHeight: 18, marginTop: 4, marginBottom: 8 })}>{s.text}</Text>
                {s.verdict ? <View style={{ alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: s.verdict.tone === 'fair' ? '#ffb02e22' : '#3ddc8422', boxShadow: `inset 0 0 0 1px ${s.verdict.tone === 'fair' ? '#ffb02e66' : '#3ddc8466'}` }}><Text style={font(11, '800', { color: s.verdict.tone === 'fair' ? '#ffc864' : '#7ff0b0', letterSpacing: 0.3 })}>{s.verdict.text}</Text></View> : null}
              </View>
            </View>
          ) : (
            <>
              <Text style={font(11, '700', { color: C.muted, letterSpacing: 1.3, textTransform: 'uppercase', marginTop: 6 })}>{s.heading}</Text>
              {s.kind === 'facts' ? s.rows.map((r, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start', backgroundColor: 'rgba(255,255,255,.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 }}>
                  <Text style={{ fontSize: 16 }}>{r.icon}</Text>
                  <View style={{ flex: 1 }}><Text style={font(13)}>{r.title}</Text>{r.sub ? <Text style={font(11.5, '400', { color: C.muted, marginTop: 2 })}>{r.sub}</Text> : null}</View>
                </View>
              )) : s.tips.map((t, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start', backgroundColor: '#3ddc8414', borderWidth: 1, borderColor: '#3ddc8433', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 11 }}>
                  <Text style={{ fontSize: 13 }}>💡</Text><Text style={font(13, '400', { color: '#e6fff1', flex: 1 })}>{t}</Text>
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
            <Text style={font(12.5, '700', { color: C.muted })}>{open.all ? '▾' : '▸'} 📁 Full case file</Text>
          </Press>
          {open.all ? d.days.map((day) => (
            <View key={day.day} style={{ backgroundColor: 'rgba(255,255,255,.04)', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, marginTop: 6 }}>
              <Press onPress={() => setOpen((o) => ({ ...o, [day.day]: !o[day.day] }))} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 32, alignItems: 'center' }}>
                <Text style={font(12.5, '700')}>{open[day.day] ? '▾' : '▸'} Day {day.day}</Text>
                <Text style={font(12.5, '500', { color: C.muted })}>{day.spotted}🚨 · {day.clues}💾</Text>
              </Press>
              {open[day.day] ? day.entries.map((e, k) => (
                <View key={k} style={{ flexDirection: 'row', gap: 4, alignItems: 'baseline', marginTop: 6 }}>
                  <Text style={font(11, '400', { color: C.muted, fontFamily: mono, width: 38 })}>{e.time}</Text>
                  <Text style={{ width: 20, fontSize: 12 }}>{e.icon}</Text>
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
  const { width: W, height: H } = useWindowDimensions();
  if (!a) return null;
  // About 30% of the screen, to the right. Phones: partly off the edge. Wide screens: beside the case file, not lost at the far edge.
  const wide = W >= 640, col = Math.min(W - 36, 400);
  const h = Math.round(wide ? Math.min(H * 0.8, 700) : Math.min(H * 0.58, 520)), w = Math.round(h * 0.6);
  const left = wide ? Math.min((W + col) / 2 - w * 0.32, W - w * 0.9) : W - w * 0.8;
  const top = wide ? (H - h) / 2 - H * 0.03 : H * 0.04;
  const tone = ART_TONE[a.tone], web = Platform.OS === 'web';
  // The head sits in the top third of the full-length portrait: the target box frames it.
  const box = { x: w * 0.2, y: h * 0.035, w: w * 0.56, h: h * 0.33 }, k = Math.round(w * 0.07);
  return (
    <View pointerEvents="none" style={[fill, { overflow: 'hidden' }]}>
      {/* the outcome's light pools behind the figure */}
      <View style={[{ position: 'absolute', left: left - w * 0.6, top: top - h * 0.25, width: w * 2.2, height: h * 1.4 }, grad(`radial-gradient(closest-side at 50% 42%, ${tone}40 0%, ${tone}14 50%, ${tone}00 100%)`)]} />
      <Animated.View style={[{ position: 'absolute', left, top, width: w, height: h }, artIn]}>
        <Animated.View style={drift}>
          <View style={[{ opacity: a.tone === 'collapsed' ? 0.3 : wide ? 0.42 : 0.34 }, web ? ({ filter: `${a.tone === 'collapsed' ? 'grayscale(1) ' : 'saturate(0.7) '}brightness(0.85) drop-shadow(0 0 1px ${tone}) drop-shadow(0 0 16px ${tone}88)` } as never) : null]}>
            <Portrait bare full fade look={a.look} app={a.app} nemesis={a.nemesis} w={w} h={h} radius={0} />
          </View>
          <Animated.View style={[{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, opacity: 0 }, lockOn]}>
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
            <Animated.Text style={[font(10, '700', { color: tone, fontFamily: mono, letterSpacing: 2, position: 'absolute', left: 0, top: -18, opacity: 0.75 }), blink(1600, 0.4)]}>{ART_TAG[a.tone]}</Animated.Text>
          </Animated.View>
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
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,.06)', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center' }}>
      <Text style={font(17, '700')}>{shown}</Text>
      <Text style={font(10, '400', { color: C.muted })}>{label}</Text>
    </View>
  );
}
const Cta = ({ children, onPress, disabled }: { children: string; onPress: () => void; disabled?: boolean }) => (
  <Press accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} autoFocus
    style={({ pressed }) => [cta, disabled ? { backgroundImage: 'none', backgroundColor: '#2a3148', boxShadow: 'none' } : null, pressed && !disabled && { transform: [{ translateY: 1 }] }] as never}>
    <Text style={[ctaText, disabled ? { color: '#8792b0' } : null]}>{children}</Text>
  </Press>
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
    <CoverScroll kind="spoils" insets={insets} footer={<Cta onPress={() => g.nextRun()} disabled={sp.hasOffer}>{sp.hasOffer ? `Choose ${sp.picks > 1 ? 'two' : 'one'} to continue` : 'Next run ▶'}</Cta>}>
      <Animated.View style={fadeIn(250)}><Head kicker={`Run ${sp.runs} · ${{ win: 'Escaped', caught: 'Caught', collapsed: 'Collapsed' }[sp.result] ?? ''}`} title={offerTitle(sp.cards.map((x) => x.c), sp.picks).title} /></Animated.View>
      {sp.slot ? <Animated.View style={[dealIn(0), { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#3ddc8455', backgroundColor: '#3ddc8414' }]}><Text style={{ fontSize: 22 }}>➕</Text><Text style={font(13, '700', { color: '#c9ffe0', flex: 1 })}>Third perk slot unlocked: bring three perks into every run.</Text></Animated.View> : null}
      {nem ? <NemesisCard n={nem.rec} headline={head} sub={sub} fresh={nem.learned} big beaten={nem.kind === 'beaten'} anim={fadeIn(250)} /> : null}
      {sp.contacts.length ? <View><H3 small="they'll remember you next run">New contacts</H3><ScrollView horizontal contentContainerStyle={{ gap: 8 }}>{sp.contacts.map((c, i) => <ContactTile key={i} c={c} />)}</ScrollView></View> : null}
      {sp.cards.length ? (
        <View style={{ gap: 8 }}>
          {sp.picks ? <Text style={font(12.5, '600', { color: C.muted })}>{offerTitle(sp.cards.map((x) => x.c), sp.picks).sub}</Text> : null}
          {sp.cards.map(({ c, info, got, gone }, i) => { return (
            <Animated.View key={i} style={[dealIn(i * 80), got ? claim : null]}>
              <Press accessibilityRole="button" accessibilityState={{ disabled: got || gone, selected: got }} disabled={got || gone} onPress={() => g.claimCard(i)}
                style={({ pressed }) => [{ flexDirection: 'row', gap: 11, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: got ? C.gold : '#a77bff55', boxShadow: got ? '0 0 0 3px #ffcf3333, 0 10px 30px #ffbf2e33' : '0 8px 22px #0006' },
                  grad(got ? 'linear-gradient(135deg, #4a3a10, #2a2210)' : 'linear-gradient(135deg, #2a2150, #171a30)'), gone ? { opacity: 0.3, filter: 'grayscale(1)' } : null, pressed && { transform: [{ scale: 0.98 }] }] as never}>
                <Text style={{ fontSize: 32, width: 44, textAlign: 'center', alignSelf: 'center' }}>{info.icon}</Text>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={font(10, '800', { color: C.gold, letterSpacing: 1.2, textTransform: 'uppercase', paddingRight: 70 })}>{c.why ?? info.tag}</Text>
                  <Text style={font(15, '800')}>{info.name}</Text>
                  <Text style={font(12, '400', { color: '#c7cbe0' })}>{info.text}</Text>
                </View>
                <Text style={font(10, '800', { position: 'absolute', right: 10, top: 10, color: got ? C.gold : C.muted, textTransform: 'uppercase', letterSpacing: 0.8 })}>{got ? '✓ Unlocked' : ''}</Text>
              </Press>
            </Animated.View>
          ); })}
        </View>
      ) : <Text style={font(12, '400', { color: C.muted })}>Everything is unlocked. Go get them.</Text>}
    </CoverScroll>
  );
}
export { shake };
