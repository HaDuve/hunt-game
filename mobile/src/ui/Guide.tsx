// How to play (decision 301), opened from the title: how a run is won and lost and what to do first, then every rule as one
// sentence that opens for more. The words are in game/guide.ts: short, and without numbers.
import { useMemo, useState } from 'react';
import { ScrollView, Text, View, type TextStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { dialog, FocusLevel, Press } from './focus';
import { A, DOLL, font, panel, r, T, type, u, useViewport } from './theme';
import { token } from './hudLook';
import { Icon } from './Icon';
import { CloseBtn, MicroGrid, SheetHead } from './kit';
import { ControlsLegend } from './Controls';
import { fadeIn, rise } from './anim';
import { guide, type GuideGroup, type GuideRow, type Topic, type TopicId } from '../game/guide';
import { t } from '../../../src/survival/i18n';

/** From this size (design points) the basics stand beside the rules instead of above them. */
const TWO = { w: 820, h: 680 } as const;
const PLATE = 36;

export function GuideSheet({ insets }: { insets: { top: number; bottom: number } }) {
  return useGame((x) => x.guideOpen) ? <Sheet insets={insets} /> : null;
}
function Sheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj(), { width, height } = useViewport();
  const two = width >= TWO.w && height >= TWO.h, room = height - insets.top - insets.bottom - 20;
  const [open, setOpen] = useState<ReadonlySet<TopicId>>(new Set());
  const all = useMemo(guide, []); // a new language mounts this again (GameScreen)
  const flip = (id: TopicId) => setOpen((was) => { const now = new Set(was); if (!now.delete(id)) now.add(id); return now; });
  const basics = (
    <View style={{ gap: u(22) }}>
      <Steps title={t('How you win')} rows={all.win} tone={T.mint} wire />
      <Steps title={t('How you lose')} rows={all.lose} tone={T.danger} />
      <Steps title={t('Do this first')} rows={all.start} tone={T.pick} />
    </View>
  );
  const rules = (
    <View>
      <Text accessibilityRole="header" style={[type.title('lg'), { marginBottom: u(4) }]}>{t('All rules')}</Text>
      {all.topics.map((x, i) => <TopicRow key={x.id} x={x} first={!i} open={open.has(x.id)} onPress={() => flip(x.id)} />)}
    </View>
  );
  const pad = { paddingHorizontal: u(16), paddingTop: u(8), paddingBottom: u(20) };
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel={t('Close the guide')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeGuide()} />
      <FocusLevel.Provider value={3}>
        <Animated.View {...dialog(t('How to play'))} style={[panel, rise(220), { width: u(Math.min(width - 20, two ? 960 : 480)), maxHeight: u(two ? Math.min(room, 760) : room), overflow: 'hidden' }]}>
          {DOLL ? null : <MicroGrid opacity={0.3} />}
          <View style={{ paddingTop: u(16), paddingHorizontal: u(16), paddingBottom: u(6) }}>
            <SheetHead title={t('How to play')} right={<CloseBtn onPress={() => g.closeGuide()} />} />
          </View>
          {two ? (
            <View style={{ flexDirection: 'row', flexShrink: 1, minHeight: 0 }}>
              <ScrollView style={{ width: u(Math.min(400, width * 0.42)), flexGrow: 0 }} contentContainerStyle={pad}>{basics}</ScrollView>
              <ScrollView style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: T.line }} contentContainerStyle={pad}>{rules}</ScrollView>
            </View>
          ) : <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={[pad, { gap: u(28) }]}>{basics}{rules}</ScrollView>}
        </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}

const Rule = ({ children, style }: { children: string; style?: TextStyle }) => <Text style={[type.body('md'), style]}>{children}</Text>;
/** A few things under a heading, each with its icon on a round plate. `wire`: they follow on each other, like the copies on the title. */
function Steps({ title, rows, tone, wire }: { title: string; rows: GuideRow[]; tone: string; wire?: boolean }) {
  return (
    <View style={{ gap: u(10) }}>
      <Text accessibilityRole="header" style={type.title('lg')}>{title}</Text>
      <View>
        {rows.map((x, i) => {
          const last = i === rows.length - 1;
          return (
            <View key={x.name} style={{ flexDirection: 'row', gap: u(12), paddingBottom: last ? 0 : u(12) }}>
              {wire && !last ? <View style={{ position: 'absolute', left: u(PLATE / 2 - 1), top: u(PLATE), bottom: 0, width: u(2), backgroundColor: tone }} /> : null}
              <View style={token(PLATE, tone)}><Icon e={x.icon} size="lg" color={tone} /></View>
              <View style={{ flex: 1, minWidth: 0, gap: u(2) }}>
                <Text style={type.label('base')}>{x.name}</Text>
                <Rule>{x.text}</Rule>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
const fact = (f: string) => (
  <View key={f} style={{ flexDirection: 'row', gap: u(9) }}>
    <View style={{ width: u(5), height: u(5), borderRadius: u(3), marginTop: u(6.5), backgroundColor: T.pick }} />
    <Rule style={{ flex: 1 }}>{f}</Rule>
  </View>
);
/** The three colours a hunter's view has on the street, green to red, each with what earns it. */
const TONE: Record<GuideGroup['tone'], string> = { fine: T.mint, odd: T.amber, giveaway: T.danger };
const Group = ({ x }: { x: GuideGroup }) => (
  <View style={{ flexDirection: 'row', gap: u(12), marginTop: u(4) }}>
    <View style={{ width: u(4), borderRadius: u(2), backgroundColor: TONE[x.tone] }} />
    <View style={{ flex: 1, minWidth: 0, gap: u(8) }}>
      <View style={{ gap: u(1) }}>
        <Text style={type.label('base')}>{x.name}</Text>
        <Rule>{x.text}</Rule>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: u(16), rowGap: u(8) }}>
        {x.items.map((d) => (
          <View key={d.name} style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
            <Icon e={d.icon} size="lg" color={T.ink} />
            <Text style={type.label('md')}>{d.name}</Text>
          </View>
        ))}
      </View>
    </View>
  </View>
);
/** One rule: its gist always, the rest once pressed. */
function TopicRow({ x, open, first, onPress }: { x: Topic; open: boolean; first: boolean; onPress: () => void }) {
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: T.line }}>
      <Press accessibilityRole="button" accessibilityLabel={`${x.title}. ${x.gist}`} accessibilityState={{ expanded: open }} aria-expanded={open} noScale onPress={onPress}
        style={(ps) => ({ flexDirection: 'row', alignItems: 'center', gap: u(12), paddingVertical: u(10), paddingHorizontal: u(6), marginHorizontal: u(-6), borderRadius: u(r.sm), cursor: 'pointer', backgroundColor: ps.pressed || (ps as { hovered?: boolean }).hovered ? A.white(0.06) : 'transparent' }) as never}>
        <View style={{ width: u(28), alignItems: 'center' }}><Icon e={x.icon} size="xl" color={T.ink} /></View>
        <View style={{ flex: 1, minWidth: 0, gap: u(2) }}>
          <Text style={type.label('base')}>{x.title}</Text>
          <Rule>{x.gist}</Rule>
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon e="chevD" size="md" color={T.ink2} /></View>
      </Press>
      {open ? (
        <Animated.View style={[{ paddingLeft: u(40), paddingTop: u(2), paddingBottom: u(16), gap: u(12) }, fadeIn(160)]}>
          {x.id === 'controls' ? <ControlsLegend /> : null}
          {x.facts?.map(fact)}
          {x.rows?.map((w) => (
            <View key={w.name} style={{ flexDirection: 'row', gap: u(10) }}>
              <Icon e={w.icon} size="lg" color={T.ink} />
              <View style={{ flex: 1, minWidth: 0, gap: u(1) }}>
                <Text style={type.label('md')}>{w.name}</Text>
                <Rule>{w.text}</Rule>
              </View>
            </View>
          ))}
          {x.more?.map(fact)}
          {x.groups?.map((d) => <Group key={d.tone} x={d} />)}
        </Animated.View>
      ) : null}
    </View>
  );
}
