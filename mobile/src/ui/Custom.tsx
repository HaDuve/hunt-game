// Custom Mode's settings (owner, Dec 2026): what is in the next run, and how much of it. A switch for each part of the game, and
// under it, while it is on, how strong it is. The rules behind them are in src/survival/custom.ts.
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { FocusLevel, Press } from './focus';
import { A, DOLL, panel, T, type, u, useViewport } from './theme';
import { Btn, CloseBtn, MicroGrid, SheetHead } from './kit';
import { SizeStep, Toggle, Track } from './Settings';
import { fadeIn, rise } from './anim';
import { CUSTOM_RANGE, DEFAULT_CUSTOM, onRange, sameCustom, type Custom } from '../../../src/survival/custom';
import { CAT } from '../../../src/survival/names';
import { t } from '../../../src/survival/i18n';

export function CustomSheet({ insets }: { insets: { top: number; bottom: number } }) {
  return useGame((x) => x.customOpen) ? <Sheet insets={insets} /> : null;
}
const percent = (v: number) => `${v}%`;
function Sheet({ insets }: { insets: { top: number; bottom: number } }) {
  const g = useGameObj(), { width, height } = useViewport();
  const c = useGame((x) => x.customNow), run = useGame((x) => ({ left: x.savedRun !== null, n: x.meta.runs + 1 }));
  const set = (p: Partial<Custom>) => g.setCustom(p);
  const slide = (k: keyof typeof CUSTOM_RANGE, label: string, say: (v: number) => string) => <Slide key={k} k={k} label={label} v={c[k]} say={say} onSet={(v) => set({ [k]: v })} />;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: A.void(0.8), alignItems: 'center', justifyContent: 'center', paddingTop: u(insets.top + 10), paddingBottom: u(insets.bottom + 10), paddingHorizontal: u(10) }, fadeIn(180)]}>
      <Press noFocus accessibilityLabel={t('Close')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={() => g.closeCustom()} />
      <FocusLevel.Provider value={3}>
        <Animated.View style={[panel, rise(220), { width: u(Math.min(width - 20, 460)), maxHeight: u(height - insets.top - insets.bottom - 20), overflow: 'hidden' }]}>
          {DOLL ? null : <MicroGrid opacity={0.3} />}
          <View style={{ paddingTop: u(16), paddingHorizontal: u(16), paddingBottom: u(6) }}>
            <SheetHead title={t('Custom Mode')} icon="sliders" note={run.left ? t('Next run') : null} right={<CloseBtn onPress={() => g.closeCustom()} />} />
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: u(16), paddingTop: u(8), gap: u(10) }}>
            {slide('days', t('Days'), String)}
            {slide('shards', t('Shards'), String)}
            <Toggle icon="news" label={t('Story')} sub={t('Intro, briefing, news and hints')} on={c.story} onPress={() => set({ story: !c.story })} />
            <Toggle icon={CAT.joker.glyph} label={CAT.joker.Many} sub={t('One-shot tricks, and traders for them')} on={c.hacks} onPress={() => set({ hacks: !c.hacks })} />
            <Toggle icon={CAT.perk.glyph} label={CAT.perk.Many} sub={t('Gear you earn and keep between runs')} on={c.mods} onPress={() => set({ mods: !c.mods })} />
            <Toggle icon="star" label={t('XP and level-ups')} sub={t('A new implant at every level')} on={c.xp} onPress={() => set({ xp: !c.xp })} />
            {c.xp ? slide('xpRate', t('XP you get'), percent) : null}
            <Toggle icon="smile" label={t('Side quests')} sub={c.xp ? t('Favours for locals and crew jobs') : t('Favours for locals')} on={c.quests} onPress={() => set({ quests: !c.quests })} />
            <Toggle icon="food" label={t('Needs')} sub={t('Thirst, hunger and sleep')} on={c.needs} onPress={() => set({ needs: !c.needs })} />
            {c.needs ? slide('needsRate', t('How fast they run down'), percent) : null}
            <Toggle icon="ping" label={t('Pings')} sub={t('Show hunters where you are')} on={c.pings} onPress={() => set({ pings: !c.pings })} />
            {c.pings ? slide('pingHours', t('Time between pings'), (v) => t('about {0} h', v)) : null}
            <Toggle icon="fence" label={t('Speedhunts')} sub={t('One hacker, ping after ping')} on={c.speed} onPress={() => set({ speed: !c.speed })} />
            {c.speed ? <>
              {slide('speedPerDay', t('Per day'), (v) => t('up to {0}', v))}
              <Toggle icon="road" label={t('Shut the districts')} sub={t('No way out while one is on')} on={c.speedBlocks} onPress={() => set({ speedBlocks: !c.speedBlocks })} />
            </> : null}
            {slide('sight', t('How far hunters notice you'), percent)}
            {slide('pace', t('How fast hunters chase'), percent)}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(8), padding: u(16), paddingTop: u(10), borderTopWidth: 1, borderTopColor: T.line }}>
            <Btn tier="ghost" size="lg" disabled={sameCustom(c, DEFAULT_CUSTOM)} onPress={() => g.resetCustom()}>{t('Reset')}</Btn>
            <View style={{ flex: 1 }}>
              {run.left ? <Btn tier="primary" size="lg" autoFocus icon="check" label={t('Done')} onPress={() => g.closeCustom()} />
                : <Btn tier="primary" size="lg" autoFocus icon="play" sound="big" label={t('Start run {0}', run.n)} onPress={() => g.startCustom()} />}
            </View>
          </View>
        </Animated.View>
      </FocusLevel.Provider>
    </Animated.View>
  );
}
/** How much of something: its name and value, and under them the rail with a step to either side. It is set once you let go. */
function Slide({ k, label, v, say, onSet }: { k: keyof typeof CUSTOM_RANGE; label: string; v: number; say: (v: number) => string; onSet: (v: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null), [min, max, by] = CUSTOM_RANGE[k], now = drag ?? v;
  const step = (dir: 1 | -1) => onSet(onRange(k, v + dir * by));
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: u(8), paddingHorizontal: u(4) }}>
        <Text style={[type.label('base'), { flexShrink: 1 }]}>{label}</Text>
        <Text style={[type.num('base', '800'), { color: now === DEFAULT_CUSTOM[k] ? T.ink2 : T.amber }]}>{say(now)}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
        <SizeStep e="minus" label={t('{0}: less', label)} disabled={v <= min} onPress={() => step(-1)} />
        <Track label={label} text={say(now)} v={now} min={min} max={max} snap={(x) => onRange(k, x)} onDrag={setDrag} onSet={onSet} onStep={step} />
        <SizeStep e="plus" label={t('{0}: more', label)} disabled={v >= max} onPress={() => step(1)} />
      </View>
    </View>
  );
}
