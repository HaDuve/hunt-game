// One screen: the city canvas, the HUD and dock in the thumb zone, overlays, the director's effects
// and the cover screens. Phones use the whole screen in portrait; tablets and desktops keep the map
// full-bleed and centre the HUD, dock and sheets in a comfortable column.
import { useEffect, useState } from 'react';
import { BackHandler, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { EASE_SNAP, edgeRamp } from './anim';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import GameCanvas from './GameCanvas';
import { Hud, Needs } from './Hud';
import { Dock, DockFrame } from './Dock';
import { CityMap, Jokers, Log, Overview, Toasts } from './Overlays';
import { Effects } from './Effects';
import { BoardSheet, LevelUp, Pops, RewardStrip } from './Rewards';
import { Brief, Lineup, Result, Spoils, Title } from './Covers';
import { HideoutCaptions, Intro, IntroShots, ServerRoom } from './Intro';
import { has3D } from '../../../src/survival/render';
import { Icon } from './Icon';
import { Press } from './focus';
import { A, r, T } from './theme';
import { Finale, SlotPicker } from './Campaign';
import { SettingsSheet } from './Settings';
import { THUMB_ROW, THUMB_SIDE, Thumbs } from './Thumbs';
import { padFamily, readPad } from '../game/pad';
import { HintLayer } from './hint';
import { RingPrompt } from './glyphs';
import { feelState } from './feel';
import { nav } from './focus';
import { useGame, useGameObj } from './useGame';
import { EDGE_CLOSE_MS } from '../game/game';
import { C } from './theme';

/** Screen stays on during a run. Browsers may refuse a wake lock (no user gesture, hidden tab): that's fine. */
function KeepAwake() {
  useEffect(() => {
    const tag = 'run';
    let on = false, dead = false;
    const off = () => { void deactivateKeepAwake(tag).catch(() => {}); };
    activateKeepAwakeAsync(tag).then(() => { on = true; if (dead) off(); }, () => {});
    return () => { dead = true; if (on) off(); };
  }, []);
  return null;
}

export function GameScreen() {
  const g = useGameObj();
  const reducedMotion = useReducedMotion();
  g.reducedMotion = reducedMotion;
  const { width, height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const col = Math.min(width - 16, width >= 600 ? 520 : 9999);
  const sheetW = Math.min(width - 20, 560);
  const [hudB, setHudB] = useState(90);
  const [dockT, setDockT] = useState(height - 150);
  useEffect(() => { g.setLayout(width, height, hudB, dockT); g.insetTop = ins.top; }, [g, width, height, hudB, dockT, ins.top]);
  useEffect(() => { g.padSource = readPad; g.focusNav = nav; return () => { g.padSource = null; g.focusNav = null; }; }, [g]);
  const padName = useGame((x) => x.padName);
  useEffect(() => { nav.setDevice(padFamily(padName)); feelState.pad = !!padName; }, [padName]);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => g.back()); return () => sub.remove(); }, [g]);
  const ui = useGame((x) => ({ screen: x.screen, started: x.started, street: !!x.breakout, hide: x.flags.deploying || x.flags.ending || !!x.overview || !!x.departFx || !!x.arriveFx, thumbs: x.settings.controls === 'thumbs' }));
  // Thumb sticks (QA notes): a dock of fixed height, so the sticks never move. The stage fits two rows of choices (less on
  // short screens, where they scroll). Wide screens put the sticks in the margins beside the dock; others give them a row.
  const side = (width - col) / 2 >= THUMB_SIDE;
  const frame: DockFrame | null = ui.thumbs ? { stage: 0, row: side ? 0 : THUMB_ROW } : null;
  const [toolsH, setToolsH] = useState(64);
  const thumbsBottom = side ? ins.bottom + 8 : ins.bottom + 8 + toolsH + 6;
  const hudOut = !ui.started || ui.hide;
  const slide = (up: boolean) => ({ transform: [{ translateY: hudOut ? (up ? -200 : 300) : 0 }], opacity: hudOut ? 0 : 1, transitionProperty: ['transform', 'opacity'], transitionDuration: [600, 400], transitionTimingFunction: EASE_SNAP }) as never;
  const ins2 = { top: ins.top, bottom: ins.bottom };
  return (
    <View style={{ flex: 1, backgroundColor: C.board, overflow: 'hidden' }}>
      <GameCanvas width={width} height={height} />
      <Effects h={height} />
      <Pops />
      <Toasts top={hudB} bottom={height - dockT} />
      <Animated.View pointerEvents={hudOut ? 'none' : 'box-none'} style={[{ position: 'absolute', top: ins.top + 8, alignSelf: 'center', width: col, gap: 5 }, slide(true)]}
        onLayout={(e) => setHudB(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
        <Hud /><Needs /><RewardStrip />
      </Animated.View>
      <Animated.View pointerEvents={hudOut ? 'none' : 'box-none'} style={[{ position: 'absolute', bottom: ins.bottom + 8, alignSelf: 'center', width: col }, slide(false)]}
        onLayout={(e) => { setDockT(e.nativeEvent.layout.y); if (frame) setToolsH(e.nativeEvent.layout.height - frame.stage - (frame.row || 7)); }}>
        <Dock frame={frame} />
      </Animated.View>
      <Thumbs width={side ? (width - col) / 2 : width} bottom={thumbsBottom} side={side} />
      <Overview maxWidth={Math.min(sheetW, 460)} bottom={ins.bottom} />
      <Jokers maxWidth={sheetW} />
      <LevelUp maxWidth={sheetW} />
      <CityMap maxWidth={Math.min(sheetW, 460)} />
      <Log maxWidth={sheetW} maxHeight={height} />
      {ui.started && ui.screen === 'none' ? <KeepAwake /> : null}
      {ui.screen === 'title' ? <Title insets={ins2} /> : null}
      {ui.screen === 'slots' ? <SlotPicker insets={ins2} /> : null}
      {ui.screen === 'intro' && !g.intro3d ? <Intro insets={ins2} done={() => g.introDone()} /> : null}
      {ui.screen === 'intro' && g.intro3d ? <IntroShots insets={ins2} now={() => { const n = g.introNow(); return n && { id: n.id, shot: n.shot, ms: n.ms, count: n.count, caption: n.caption, alarm: n.alarm, lock: n.lock, plan: n.plan }; }} next={() => g.introNext()} skip={() => g.introDone()} /> : null}
      {ui.screen === 'brief' ? <Brief insets={ins2} /> : null}
      {ui.screen === 'breakout' && has3D() ? <HideoutCaptions insets={ins2} caption={() => g.hideoutCaption()} next={() => g.breakoutStreet()} skip={() => g.breakoutSkip()} /> : null}
      {ui.screen === 'breakout' && !has3D() ? <ServerRoom insets={ins2} {...g.crewScene()} next={() => g.breakoutStreet()} skip={() => g.breakoutSkip()} /> : null}
      {ui.street ? <SkipOpening top={ins.top} /> : null}
      {ui.screen === 'deploy' ? <Lineup insets={ins2} /> : null}
      {ui.screen === 'result' ? <Result insets={ins2} /> : null}
      {ui.screen === 'finale' ? <Finale insets={ins2} /> : null}
      {ui.screen === 'spoils' ? <Spoils insets={ins2} /> : null}
      <EdgeGlow />
      <BoardSheet maxWidth={Math.min(sheetW, 460)} maxHeight={height} />
      <SettingsSheet insets={ins2} />
      <RingPrompt />
      <HintLayer />
    </View>
  );
}

/** The street part of the opening (decision 154) can be skipped too: straight to GO. */
function SkipOpening({ top }: { top: number }) {
  const g = useGameObj();
  return (
    <Press accessibilityRole="button" accessibilityLabel="Skip" onPress={() => g.breakoutSkip()} autoFocus tip="Skip to GO"
      style={(s) => ({ position: 'absolute', top: 14 + top, right: 14, borderRadius: r.sm, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: (s as { hovered?: boolean }).hovered ? A.white(0.16) : A.white(0.08), borderWidth: 1, borderColor: (s as { hovered?: boolean }).hovered ? T.ink2 : T.lineHi, minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', cursor: 'pointer' }) as never}>
      <Icon e="skip" size={16} color={T.ink} />
    </Press>
  );
}

/** Pushing a controller past a menu's edge: a soft gold glow builds on that side of the screen until the menu closes and
 *  you walk on that way (decision 136). No text: the glow points where you're going. */
const EDGE_SHADOW = { left: 'inset 26px 0 30px -18px', right: 'inset -26px 0 30px -18px', up: 'inset 0 26px 30px -18px', down: 'inset 0 -26px 30px -18px' } as const;
function EdgeGlow() {
  const e = useGame((x) => (x.edgePush ? `${x.edgePush.dir}:${x.edgePush.since}` : ''));
  if (!e) return null;
  const dir = e.split(':')[0] as keyof typeof EDGE_SHADOW;
  return <Animated.View key={e} pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, boxShadow: `${EDGE_SHADOW[dir]} ${A.amber(0.55)}` }, edgeRamp(EDGE_CLOSE_MS)]} />;
}
