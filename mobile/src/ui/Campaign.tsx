// The campaign around the runs (decision 151): the save slots with a hard-to-trigger erase, and the ending when the
// third copy of the evidence gets out of the city, which leads into New Game+.
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { HOODS, LEAKS } from '../../../src/survival/meta';
import { KINDS } from '../../../src/survival/city';
import type { SlotInfo } from '../game/game';
import { useGame, useGameObj } from './useGame';
import { Press } from './focus';
import { A, font, grad, r, RAW, T, type, u, useViewport } from './theme';
import { Icon } from './Icon';
import { Badge, Btn, CloseBtn, IconBtn, Pips } from './kit';
import { Slam } from './Slam';
import { beatMeaning } from './slamPlan';
import { bin, blink, dealIn, fadeIn, popChip, slam } from './anim';
import Portrait from './Portrait';
import { HoldButton } from './HoldButton';
import { CountStat, CoverScroll, FigureArt, NemesisCard, STAT_HINT, StepBar, fill } from './Covers';
import { Info, type HintBody } from './hint';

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
      head={<Animated.View style={bin(0)}><StepBar step={0} of={0} left={<IconBtn icon="chevL" label="Title" onPress={() => g.closeSlots()} size={40} />} right={<Icon e="slots" size="lg" color={T.ink2} />} /></Animated.View>}
      footer={<Btn tier="primary" size="lg" autoFocus={erasing === null} icon="play" accessibilityLabel={active && !active.empty ? `Play as ${active.alias}` : 'Start a new game'} onPress={() => g.enter()} />}>
      {slots.map((s, i) => (
        <Animated.View key={s.i} style={[{ gap: u(8) }, dealIn(i * 80)]}>
          <SlotCard s={s} erasing={erasing === s.i} onPick={() => { setErasing(null); g.useSlot(s.i); g.openSlots(); }} onErase={() => setErasing(s.i)} />
          {erasing === s.i ? (
            <Animated.View style={[{ flexDirection: 'row', gap: u(8), alignItems: 'center' }, fadeIn(160)]}>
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
  const num = <Text style={[type.tele('md', s.active ? T.amber : T.muted), { width: u(14) }]}>{s.i + 1}</Text>;
  if (s.empty) {
    return (
      <Press accessibilityRole="button" accessibilityLabel={`Slot ${s.i + 1}, empty: new game`} accessibilityState={{ selected: s.active }} onPress={onPick}
        style={(ps) => [{ flexDirection: 'row', alignItems: 'center', gap: u(12), minHeight: u(84), paddingHorizontal: u(14), borderRadius: u(r.md), borderWidth: 1.5, borderStyle: 'dashed', borderColor: s.active ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}88` : T.lineHi, backgroundColor: s.active ? `${T.amber}0d` : 'transparent' }]}>
        {num}
        <View style={{ width: u(44), height: u(44), borderRadius: u(22), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: s.active ? `${T.amber}88` : T.line }}>
          <Icon e="plus" size="lg" color={s.active ? T.amber : T.ink2} />
        </View>
        {s.active ? <View style={{ marginLeft: 'auto' }}><Badge tone="amber" solid icon="check" /></View> : null}
      </Press>
    );
  }
  const hood = hoodOf(s.hood);
  const label = `Slot ${s.i + 1}: ${s.alias}, ${s.runs} runs, ${s.leaks} of ${LEAKS} copies out${s.ng ? `, New Game+ ${s.ng}` : ''}${s.nemesis ? `, hunted by ${s.nemesis}` : ''}`;
  // A corp dossier (#62): a file tab with the slot's number, the photo, the name, and the leak pips as the file's stamp.
  return (
    <View>
      <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: s.active }} onPress={onPick} disabled={erasing}
        style={(ps) => [{ minHeight: u(104), paddingRight: u(56), borderRadius: u(r.sm), borderWidth: 1, borderLeftWidth: 3, overflow: 'hidden',
          borderColor: erasing ? T.danger : s.active ? T.amber : (ps as { hovered?: boolean }).hovered ? `${T.cyan}77` : T.lineHi, borderLeftColor: erasing ? T.danger : hood,
          boxShadow: s.active && !erasing ? `0 0 0 3px ${T.amber}22, 0 10px 30px ${A.black(0.45)}` : `0 8px 22px ${A.black(0.4)}` },
          grad(`linear-gradient(120deg, ${hood}1f, ${A.sheet(0.96)} 45%)`), erasing ? { opacity: 0.5, filter: 'grayscale(1)' } : null,
          { transform: [{ translateY: u(ps.pressed ? 1.5 : 0) }] }] as never}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), paddingHorizontal: u(12), paddingVertical: u(5), borderBottomWidth: 1, borderBottomColor: T.line, backgroundColor: A.black(0.3) }}>
          <Text style={type.tele('micro', s.active ? T.amber : T.muted)}>{`File 0${s.i + 1}`}</Text>
          <View style={{ flex: 1 }} />
          {s.ng ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}><Icon e="crown" size="xs" color={T.amber} /><Text style={type.num('sm', '800')}>{`+${s.ng}`}</Text></View> : null}
          <Text style={type.tele('micro', s.leaks >= LEAKS ? T.mint : T.magenta)}>{s.leaks >= LEAKS ? 'Leaked' : 'Classified'}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(12), paddingVertical: u(10), paddingLeft: u(12) }}>
          <Portrait look="hacker" hood={hood} w={52} h={64} radius={4} ring={`0 0 0 1.5px ${hood}88`} />
          <View style={{ flex: 1, minWidth: 0, gap: u(7) }}>
            <Text numberOfLines={1} style={[type.title('xl'), erasing ? { textDecorationLine: 'line-through' } : null]}>{s.alias || '—'}</Text>
            {/* Each record explains itself: hover (or tap) for a mini card. */}
            <Info hint={STAT_HINT.leaks(s.leaks, s.wins)} label={`${s.leaks} of ${LEAKS} copies out`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(7), alignSelf: 'flex-start' }}>
              <Icon e="news" size="sm" color={T.mint} />
              <Pips n={s.leaks} of={LEAKS} size={9} gap={4} color={T.mint} />
            </Info>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: u(10) }}>
              <Info hint={STAT_HINT.runs(s.runs, s.wins)} label={`${s.runs} runs`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}><Icon e="play" size="xs" color={T.ink2} /><Text style={[type.num('md', '700'), { color: T.ink2 }]}>{s.runs}</Text></Info>
              <Info hint={STAT_HINT.maps(s.unlocked)} label={`${s.unlocked} of ${KINDS.length} districts`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(5) }}><Icon e="map" size="sm" color={T.ink2} /><Pips n={s.unlocked} of={KINDS.length} size={4} gap={2} square color={T.ink2} /></Info>
              {s.nem ? <Info hint={STAT_HINT.nemesis(s.nem)} label={`Hunted by ${s.nem.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), maxWidth: u(120) }}><Icon e="skull" size="xs" color={T.danger} /><Text numberOfLines={1} style={font('md', '700', { color: T.dangerPale })}>{s.nem.name}</Text></Info> : null}
            </View>
          </View>
        </View>
      </Press>
      <View style={{ position: 'absolute', right: u(10), top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: u(6) }}>
        {s.active && !erasing ? <Badge tone="amber" solid icon="check" /> : null}
        {erasing ? null : <IconBtn icon="trash" label={`Erase slot ${s.i + 1}`} onPress={onErase} size={36} dim />}
      </View>
    </View>
  );
}

// ---------- the ending ----------
/** New Game+'s three changes, one card each (end-screen overlays). */
const NG_HINT: Record<'allies' | 'informers' | 'crew', HintBody> = {
  allies: { title: 'Allies', sub: 'New Game+', icon: 'smile', tone: T.mint, text: 'About a quarter of the locals are fans: they start out friendly.' },
  informers: { title: 'Informers', sub: 'New Game+', icon: 'phone', tone: T.coral, text: 'About one local in five informs for the corp: always wary, they call in anything odd and turn on you once you\'re wanted.' },
  crew: { title: 'Your crew', sub: 'New Game+', icon: 'hacker', tone: T.cyan, text: 'The hackers who carried the leak out run in the city with you.' },
};
/** The story breaks (decision 151): a live broadcast of the leak, the crew who carried it out, the nemesis arrested,
 *  the playthrough in numbers, and what New Game+ changes. Only the headline and that change are words. */
export function Finale({ insets }: Insets) {
  const g = useGameObj();
  const e = useGame((x) => (x.screen === 'finale' ? x.finale : null));
  const you = useGame((x) => hoodOf(x.meta.you.hood));
  const { width } = useViewport();
  if (!e) return null;
  const pw = Math.min(92, Math.floor((Math.min(width, 400) - 36 - 16) / 3));
  return (
    <CoverScroll kind="finale" insets={insets} backdrop={<FigureArt look="hacker" hood={you} tone={T.mint} />}
      footer={<Animated.View style={[{ opacity: 0 }, dealIn(2400)]}><Btn tier="primary" size="lg" autoFocus icon="crown" label={`New Game+${e.ng > 1 ? ` ${e.ng}` : ''}`} onPress={() => g.startNewGamePlus()} /></Animated.View>}>
      {/* city screens (#62): one per copy out, each showing the leak in the crew's colour */}
      <Animated.View style={[{ flexDirection: 'row', gap: u(8), opacity: 0 }, fadeIn(150)]} accessible accessibilityLabel={`${e.crew.length} city screens show the leak`}>
        {e.crew.map((c, i) => (
          <View key={i} style={{ flex: 1, height: u(54), borderRadius: u(4), borderWidth: 1.5, borderColor: `${hoodOf(c.hood)}aa`, backgroundColor: A.black(0.7), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 16px ${hoodOf(c.hood)}44` }}>
            <Icon e="news" size="xl" color={hoodOf(c.hood)} />
            <View pointerEvents="none" style={[fill, grad(`repeating-linear-gradient(0deg, ${A.black(0.35)} 0px, ${A.black(0.35)} 1px, transparent 1px, transparent 3px)`)]} />
            <Animated.View style={[{ position: 'absolute', left: u(4), top: u(4), width: u(5), height: u(5), borderRadius: u(3), backgroundColor: T.danger }, blink(1000, 0.2)]} />
          </View>
        ))}
      </Animated.View>
      {/* the front page: the one headline, the crew who carried it out */}
      <Animated.View style={[{ gap: u(10), padding: u(12), borderRadius: u(4), borderWidth: 1, borderColor: T.lineHi, opacity: 0 }, grad(`linear-gradient(180deg, ${A.ink(0.08)}, ${A.sheet(0.96)} 70%)`), fadeIn(100)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), borderBottomWidth: 1, borderBottomColor: T.lineHi, paddingBottom: u(6) }}>
          <Text style={type.tele('xs', T.muted)}>City Herald</Text>
          <View style={{ flex: 1 }} />
          <Icon e="news" size="sm" color={T.muted} />
        </View>
        <View style={{ alignSelf: 'center', maxWidth: '100%' }}><Slam text="THE STORY BREAKS" meaning={beatMeaning('finale')} size={32} spacing={1} maxWidthFit /></View>
        {/* who carried a copy out, in the hoodie they escaped in */}
        <View style={{ flexDirection: 'row', gap: u(8), justifyContent: 'center' }} accessibilityLabel={`Carried out by ${e.crew.map((c) => c.alias).join(', ')}`}>
          {e.crew.map((c, i) => (
            <Animated.View key={i} style={[{ width: u(pw), opacity: 0 }, slam(500 + i * 350)]}>
             <Info pad hint={{ title: c.alias, sub: `Copy ${i + 1} of ${LEAKS}`, icon: 'news', tone: hoodOf(c.hood), text: 'Escaped the city with a copy of the evidence. Runs beside you in New Game+.' }} label={`${c.alias}, carried copy ${i + 1} out`} style={{ alignItems: 'center', gap: u(4), borderRadius: u(4) }}>
              <View>
                <Portrait look="hacker" hood={hoodOf(c.hood)} w={pw} h={Math.round(pw * 1.2)} radius={4} ring={`0 0 0 2px ${hoodOf(c.hood)}, 0 0 22px ${hoodOf(c.hood)}55`} />
                <View style={{ position: 'absolute', right: u(-5), bottom: u(-5), width: u(22), height: u(22), borderRadius: u(11), backgroundColor: T.mint, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: T.bg }}><Icon e="check" size="xs" color={T.void} weight={3} /></View>
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={font('md', '900', { letterSpacing: u(0.5), textTransform: 'uppercase', maxWidth: '100%' })}>{c.alias}</Text>
             </Info>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
      {/* the red chyron */}
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'stretch', borderRadius: u(3), overflow: 'hidden', opacity: 0 }, fadeIn(300)]} accessible accessibilityLabel="Breaking news: the evidence is out">
        <View style={{ backgroundColor: T.danger, paddingHorizontal: u(10), justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
          <Animated.View style={[{ width: u(8), height: u(8), borderRadius: u(4), backgroundColor: T.ink }, blink(1000, 0.2)]} />
          <Text style={type.tele('sm', T.ink)}>Breaking</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: A.dangerDeep(0.85), paddingHorizontal: u(10), paddingVertical: u(8) }}>
          <Text numberOfLines={1} style={type.tele('sm', T.ink)}>{`${e.crew.length} of ${LEAKS} copies out`}</Text>
        </View>
      </Animated.View>
      {e.nemesis ? <NemesisCard n={e.nemesis} headline={`${e.nemesis.name} is arrested.`} beaten anim={fadeIn(400, 1600)} /> : null}
      <Animated.View style={[{ flexDirection: 'row', gap: u(6), opacity: 0 }, dealIn(1900)]}>
        {/* the playthrough in numbers; each one's card says what it counts */}
        {([[e.runs, 'runs', 'play', STAT_HINT.runs(e.runs, e.wins)], [e.wins, 'escapes', 'door', STAT_HINT.leaks(e.crew.length, e.wins)], [e.districts, 'districts', 'map', STAT_HINT.maps(e.districts)],
          [e.contacts, 'contacts', 'star', { title: 'Contacts', sub: `${e.contacts} made`, icon: 'smile', tone: T.mint, text: 'Locals who turned friendly and remembered you in later runs.' }]] as [number, string, string, HintBody][]).map(([v, label, icon, hint], i) => (
          <Info key={label} pad hint={hint} label={`${v} ${label}`} style={{ flex: 1 }}><CountStat value={String(v)} label={label} icon={icon} i={i} /></Info>
        ))}
      </Animated.View>
      {/* New Game+: the one rule no picture carries, with its two sides and your crew beside you */}
      <Animated.View accessibilityLabel="New Game+: the city has picked sides. Some locals are on your side, some inform for the corp. Your crew runs with you."
        style={[{ gap: u(8), padding: u(12), borderRadius: u(r.md), borderWidth: 1, borderColor: `${T.amber}55`, borderLeftWidth: 2, borderLeftColor: T.amber, opacity: 0 }, grad(`linear-gradient(135deg, ${A.amber(0.10)}, ${A.sheet(0.96)} 60%)`), dealIn(2200)]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(10) }}>
          <Icon e="crown" size="lg" color={T.amber} />
          <Text style={[type.label('base'), { flex: 1 }]}>The city has picked sides.</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(14), paddingLeft: u(28) }}>
          <Info pad hint={NG_HINT.allies} label="Some locals are on your side" style={{ borderRadius: r.pill }}><Badge tone="mint" icon="smile" /></Info>
          <Info pad hint={NG_HINT.informers} label="Some locals inform for the corp" style={{ borderRadius: r.pill }}><Badge tone="coral" icon="phone" /></Info>
          <Info pad hint={NG_HINT.crew} label="Your crew runs with you" style={{ flexDirection: 'row', alignItems: 'center', gap: u(4), paddingVertical: u(4), paddingHorizontal: u(4), borderRadius: r.pill }}>
            <Icon e="hacker" size="sm" color={T.ink2} />
            {e.crew.map((c, i) => <Animated.View key={i} style={[{ width: u(10), height: u(10), borderRadius: u(5), backgroundColor: hoodOf(c.hood) }, popChip]} />)}
          </Info>
        </View>
      </Animated.View>
    </CoverScroll>
  );
}
