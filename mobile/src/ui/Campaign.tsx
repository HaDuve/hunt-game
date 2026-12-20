// The campaign around the runs (decision 151): the save slots with a hard-to-trigger erase, and the ending when the
// third copy of the evidence gets out of the city, which leads into New Game+.
import { useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { HOODS, LEAKS } from '../../../src/survival/meta';
import { KINDS } from '../../../src/survival/city';
import type { SlotInfo } from '../game/game';
import { useGame, useGameObj } from './useGame';
import { Press } from './focus';
import { font, grad, r, RAW, T, type } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, IconBtn, Pips } from './kit';
import { bin, blink, dealIn, fadeIn, popChip, slam, stamp } from './anim';
import Portrait from './Portrait';
import { HoldButton } from './HoldButton';
import { CountStat, CoverScroll, FigureArt, NemesisCard, StepBar } from './Covers';

type Insets = { insets: { top: number; bottom: number } };
const hoodOf = (i: number) => (HOODS[i] ?? HOODS[0]).c;

// ---------- save slots ----------
/** Three saves. Tap one to play it; the slot in use wears the amber edge. Erasing takes the trash can, then a 2 s hold. */
export function SlotPicker({ insets }: Insets) {
  const g = useGameObj();
  const slots = useGame((x) => (x.screen === 'slots' ? x.slotList() : []));
  const [erasing, setErasing] = useState<number | null>(null);
  const active = slots.find((s) => s.active);
  return (
    <CoverScroll kind="slots" insets={insets}
      head={<Animated.View style={bin(0)}><StepBar step={0} of={0} left={<IconBtn icon="chevL" label="Title" onPress={() => g.closeSlots()} size={40} />} right={<Icon e="slots" size={20} color={T.ink2} />} /></Animated.View>}
      footer={<Btn tier="primary" size="lg" autoFocus={erasing === null} icon="play" accessibilityLabel={active && !active.empty ? `Play as ${active.alias}` : 'Start a new game'} onPress={() => g.enter()} />}>
      {slots.map((s, i) => (
        <Animated.View key={s.i} style={[{ gap: 8 }, dealIn(i * 80)]}>
          <SlotCard s={s} erasing={erasing === s.i} onPick={() => { setErasing(null); g.useSlot(s.i); g.openSlots(); }} onErase={() => setErasing(s.i)} />
          {erasing === s.i ? (
            <Animated.View style={[{ flexDirection: 'row', gap: 8, alignItems: 'center' }, fadeIn(160)]}>
              <View style={{ flex: 1 }}><HoldButton danger label="Hold to erase" onDone={() => { g.eraseSlot(s.i); setErasing(null); }} /></View>
              <CloseBtn onPress={() => setErasing(null)} label="Keep this save" size={44} />
            </Animated.View>
          ) : null}
        </Animated.View>
      ))}
    </CoverScroll>
  );
}

function SlotCard({ s, erasing, onPick, onErase }: { s: SlotInfo; erasing: boolean; onPick: () => void; onErase: () => void }) {
  const num = <Text style={[type.tele(12, s.active ? T.amber : T.muted), { width: 14 }]}>{s.i + 1}</Text>;
  if (s.empty) {
    return (
      <Press accessibilityRole="button" accessibilityLabel={`Slot ${s.i + 1}, empty: new game`} accessibilityState={{ selected: s.active }} onPress={onPick}
        style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 84, paddingHorizontal: 14, borderRadius: r.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: s.active ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}88` : T.lineHi, backgroundColor: s.active ? `${T.amber}0d` : 'transparent' }]}>
        {num}
        <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: s.active ? `${T.amber}88` : T.line }}>
          <Icon e="plus" size={20} color={s.active ? T.amber : T.ink2} />
        </View>
        {s.active ? <View style={{ marginLeft: 'auto' }}><Badge tone="amber" solid icon="check" /></View> : null}
      </Press>
    );
  }
  const hood = hoodOf(s.hood);
  const label = `Slot ${s.i + 1}: ${s.alias}, ${s.runs} runs, ${s.leaks} of ${LEAKS} copies out${s.ng ? `, New Game+ ${s.ng}` : ''}${s.nemesis ? `, hunted by ${s.nemesis}` : ''}`;
  return (
    <View>
      <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: s.active }} onPress={onPick} disabled={erasing}
        style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 84, paddingVertical: 10, paddingLeft: 14, paddingRight: 56, borderRadius: r.md, borderWidth: 1,
          borderColor: erasing ? T.coral : s.active ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}77` : T.lineHi,
          boxShadow: s.active && !erasing ? `0 0 0 3px ${T.amber}22, 0 10px 30px rgba(0,0,0,.45)` : '0 8px 22px rgba(0,0,0,.4)' },
          grad(`linear-gradient(120deg, ${hood}1f, rgba(14,18,24,.96) 45%)`), erasing ? { opacity: 0.5, filter: 'grayscale(1)' } : null,
          { transform: [{ translateY: ps.pressed ? 1.5 : 0 }] }] as never}>
        {num}
        <Portrait look="hacker" hood={hood} w={52} h={64} radius={10} ring={`0 0 0 1.5px ${hood}88`} />
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <Text numberOfLines={1} style={[type.title(19), erasing ? { textDecorationLine: 'line-through' } : null]}>{s.alias || '—'}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {s.ng ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon e="crown" size={13} color={T.amber} /><Text style={type.num(12, '800')}>{`+${s.ng}`}</Text></View> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon e="news" size={13} color={T.mint} /><Pips n={s.leaks} of={LEAKS} size={6} gap={3} color={T.mint} /></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon e="play" size={11} color={T.ink2} /><Text style={[type.num(12, '700'), { color: T.ink2 }]}>{s.runs}</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon e="map" size={13} color={T.ink2} /><Pips n={s.unlocked} of={KINDS.length} size={4} gap={2} square color={T.ink2} /></View>
            {s.nemesis ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 120 }}><Icon e="skull" size={12} color={T.coral} /><Text numberOfLines={1} style={font(12, '700', { color: RAW.xffc2c9 })}>{s.nemesis}</Text></View> : null}
          </View>
        </View>
      </Press>
      <View style={{ position: 'absolute', right: 10, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: 6 }}>
        {s.active && !erasing ? <Badge tone="amber" solid icon="check" /> : null}
        {erasing ? null : <IconBtn icon="trash" label={`Erase slot ${s.i + 1}`} onPress={onErase} size={36} dim />}
      </View>
    </View>
  );
}

// ---------- the ending ----------
/** The story breaks (decision 151): a live broadcast of the leak, the crew who carried it out, the nemesis arrested,
 *  the playthrough in numbers, and what New Game+ changes. Only the headline and that change are words. */
export function Finale({ insets }: Insets) {
  const g = useGameObj();
  const e = useGame((x) => (x.screen === 'finale' ? x.finale : null));
  const you = useGame((x) => hoodOf(x.meta.you.hood));
  const { width } = useWindowDimensions();
  if (!e) return null;
  const pw = Math.min(92, Math.floor((Math.min(width, 400) - 36 - 16) / 3));
  return (
    <CoverScroll kind="finale" insets={insets} backdrop={<FigureArt look="hacker" hood={you} tone={T.mint} />}
      footer={<Animated.View style={[{ opacity: 0 }, dealIn(2400)]}><Btn tier="primary" size="lg" autoFocus icon="crown" label={`New Game+${e.ng > 1 ? ` ${e.ng}` : ''}`} onPress={() => g.startNewGamePlus()} /></Animated.View>}>
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, fadeIn(300)]}>
        <Animated.View style={[{ width: 9, height: 9, borderRadius: 5, backgroundColor: T.coral }, blink(1000, 0.2)]} />
        <Text style={type.tele(11.5, T.coral)}>Breaking</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: `${T.coral}44` }} />
      </Animated.View>
      <Animated.View style={[{ alignSelf: 'flex-start', maxWidth: '100%', marginBottom: 6, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 3, borderColor: T.mint, borderRadius: r.xs, opacity: 0 }, stamp]}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={font(28, '900', { color: T.mint, letterSpacing: 1, lineHeight: 32 })}>THE STORY BREAKS</Text>
      </Animated.View>
      {/* who carried a copy out, in the hoodie they escaped in */}
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }} accessible accessibilityLabel={`Carried out by ${e.crew.map((c) => c.alias).join(', ')}`}>
        {e.crew.map((c, i) => (
          <Animated.View key={i} style={[{ width: pw, alignItems: 'center', gap: 4, opacity: 0 }, slam(500 + i * 350)]}>
            <View>
              <Portrait look="hacker" hood={hoodOf(c.hood)} w={pw} h={Math.round(pw * 1.2)} radius={12} ring={`0 0 0 2px ${hoodOf(c.hood)}, 0 0 22px ${hoodOf(c.hood)}55`} />
              <View style={{ position: 'absolute', right: -5, bottom: -5, width: 22, height: 22, borderRadius: 11, backgroundColor: T.mint, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: T.bg }}><Icon e="check" size={12} color={T.void} weight={3} /></View>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={font(12, '900', { letterSpacing: 0.5, textTransform: 'uppercase', maxWidth: '100%' })}>{c.alias}</Text>
          </Animated.View>
        ))}
      </View>
      {e.nemesis ? <NemesisCard n={e.nemesis} headline={`${e.nemesis.name} is arrested.`} beaten anim={fadeIn(400, 1600)} /> : null}
      <Animated.View style={[{ flexDirection: 'row', gap: 6, opacity: 0 }, dealIn(1900)]}>
        <CountStat value={String(e.runs)} label="runs" icon="play" i={0} />
        <CountStat value={String(e.wins)} label="escapes" icon="door" i={1} />
        <CountStat value={String(e.districts)} label="districts" icon="map" i={2} />
        <CountStat value={String(e.contacts)} label="contacts" icon="star" i={3} />
      </Animated.View>
      {/* New Game+: the one rule no picture carries, with its two sides and your crew beside you */}
      <Animated.View accessible accessibilityLabel="New Game+: the city has picked sides. Some locals are on your side, some inform for the corp. Your crew runs with you."
        style={[{ gap: 8, padding: 12, borderRadius: r.md, borderWidth: 1, borderColor: `${T.amber}55`, borderLeftWidth: 2, borderLeftColor: T.amber, opacity: 0 }, grad('linear-gradient(135deg, rgba(255,200,71,.10), rgba(14,18,24,.96) 60%)'), dealIn(2200)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon e="crown" size={18} color={T.amber} />
          <Text style={[type.label(13.5), { flex: 1 }]}>The city has picked sides.</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 28 }}>
          <Badge tone="mint" icon="smile" />
          <Badge tone="coral" icon="phone" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon e="hacker" size={15} color={T.ink2} />
            {e.crew.map((c, i) => <Animated.View key={i} style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: hoodOf(c.hood) }, popChip]} />)}
          </View>
        </View>
      </Animated.View>
    </CoverScroll>
  );
}
