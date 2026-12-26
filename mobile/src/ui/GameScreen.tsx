// One screen: the city canvas, the HUD and dock in the thumb zone, overlays, the director's effects
// and the cover screens. Phones use the whole screen in portrait; tablets and desktops keep the map
// full-bleed and centre the HUD, dock and sheets in a comfortable column.
import { ScoutBar } from './Scout';
import { Trade } from './Trade';
import { Fragment, useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { EASE_SNAP, edgeRamp, motion } from './anim';
import { PILL_BESIDE } from '../game/pill';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import GameCanvas from './GameCanvas';
import { Clock, CorpBoard, Hud, Needs } from './Hud';
import { Dock, DockFrame } from './Dock';
import { CityMap, Jokers, LeaveAsk, Log, Overview, ShotPause } from './Overlays';
import { Effects } from './Effects';
import { BoardSheet, LevelUp, Pops, RewardStrip } from './Rewards';
import { Brief, Lineup, Result, Spoils, Title } from './Covers';
import { StreetHud, StreetResult } from './StreetTest';
import { IntroShots, OpeningCaptions } from './Intro';
import { worldText } from '../../../src/survival/render';
import { Icon } from './Icon';
import { Press } from './focus';
import { A, DOLL, fitScale, r, ScaleContext, setUiScale, T, u, ut } from './theme';
import { plate } from './hudLook';
import { useInsets } from './insets';
import { Finale, SlotPicker } from './Campaign';
import { SettingsSheet } from './Settings';
import { ControlsCard } from './Controls';
import { CityMark } from './Mark';
import { THUMB_ROW, THUMB_SIDE, Thumbs } from './Thumbs';
import { padFamily, readPad } from '../game/pad';
import { HintLayer, hints } from './hint';
import { setCursorHidden, watchPointer } from './pointerMode';
import { showsCursor, showsPrompts } from '../game/controlMode';
import { RingPrompt } from './glyphs';
import { feelState } from './feel';
import { nav } from './focus';
import { useGame, useGameObj } from './useGame';
import { EDGE_CLOSE_MS } from '../game/game';
import { C } from './theme';
import { t } from '../../../src/survival/i18n';
import { bare } from '../../../src/survival/street';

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

/** From this many design points of width on, the HUD is two corner plates and the tools stand bottom right. */
const WIDE = 900, PLATE_W = 330, TOOLS_W = 372;
/** The inside of a console plate, and its first row. */
const PLATE = () => ({ paddingTop: u(7), paddingBottom: u(8), paddingHorizontal: u(9), gap: u(6) });
const ROW = () => ({ flexDirection: 'row', alignItems: 'center', gap: u(7), minHeight: u(32) }) as const;

export function GameScreen() {
  const g = useGameObj();
  const reducedMotion = useReducedMotion();
  g.reducedMotion = reducedMotion; motion.still = reducedMotion;
  // Interface size: the scale is set before anything below renders, and capped so the layout always fits the screen.
  const { width: W, height: H } = useWindowDimensions();
  const k = fitScale(useGame((x) => x.settings.ui), W, H);
  setUiScale(k);
  worldText.k = k; // speech bubbles and name plates in the city grow with it
  // From here on lengths are design points (see theme.ts): `u()` makes them screen points in the styles.
  const width = W / k, height = H / k;
  const ins = useInsets();
  // From WIDE points on the HUD stands in the corners: the middle of the top is city (HUD audit, problem 10).
  const isBare = useGame((x) => bare(x.s)), wide = width >= WIDE && !isBare;
  const col = wide ? TOOLS_W : Math.min(width - 16, width >= 600 ? 520 : 9999);
  const sheetW = Math.min(width - 20, 560);
  const [hudB, setHudB] = useState(90);
  const [dockT, setDockT] = useState(H - 150);
  useEffect(() => { g.padSource = readPad; g.focusNav = nav; return () => { g.padSource = null; g.focusNav = null; }; }, [g]);
  // The control mode (controlMode.ts) is the one switch for prompts, the focus ring, the cursor, hover and the thumb sticks.
  useEffect(() => watchPointer((n) => g.noteInput(n), () => g.controlMode), [g]);
  const padName = useGame((x) => x.padName);
  const mode = useGame((x) => x.controlMode);
  useEffect(() => {
    // A controller whose name we don't know yet (the mode was saved, the pad not pressed since) shows Xbox letters.
    nav.setDevice(mode === 'controller' ? padFamily(padName ?? 'controller') : 'keys');
    nav.mode = mode;
    feelState.pad = mode === 'controller';
    if (showsPrompts(mode)) nav.show(); else nav.hide();
    setCursorHidden(!showsCursor(mode));
    if (!showsCursor(mode) && hints.cur && !hints.cur.id.startsWith('ring:')) hints.hide();
  }, [mode, padName]);
  useEffect(() => () => setCursorHidden(false), []);
  useEffect(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => g.back()); return () => sub.remove(); }, [g]);
  // German / English (i18n.ts): a new language re-mounts everything drawn over the city, so every word is rebuilt in it.
  const lang = useGame((x) => x.settings.lang);
  const ui = useGame((x) => ({ screen: x.screen, started: x.started, street: !!x.breakout, hide: x.flags.deploying || x.flags.ending || !!x.overview || !!x.departFx || !!x.arriveFx, thumbs: x.thumbsOn, test: bare(x.s) }));
  // Thumb sticks (QA notes): a dock of fixed height, so the sticks never move. Wide screens put the sticks in the margins beside the dock; others give them a row.
  const side = !wide && (width - col) / 2 >= THUMB_SIDE;
  const frame: DockFrame | null = ui.thumbs ? { stage: 0, row: side || wide ? 0 : THUMB_ROW } : null;
  const [toolsH, setToolsH] = useState(64);
  // The game lays the camera out in screen points (measured HUD bottom and dock top). On a phone held sideways the sticks' row
  // is most of the street and holds nothing in its middle, so there the view reaches down to the tools: else you stand under
  // the console.
  const viewB = wide ? H - u(ins.bottom + 8) : dockT + (height < PILL_BESIDE && frame?.row ? u(frame.row) : 0), viewT = wide ? u(ins.top + 8) : hudB;
  useEffect(() => { g.setLayout(W, H, viewT, viewB); g.insetTop = ins.top * k; g.view.plates = wide ? { w: u(8 + PLATE_W), h: hudB } : null; }, [g, W, H, viewT, viewB, ins.top, k, wide, hudB]);
  const thumbsBottom = side ? ins.bottom + 8 : ins.bottom + 8 + toolsH + 6;
  const hudOut = !ui.started || ui.hide;
  const slide = (up: boolean) => ({ transform: [{ translateY: hudOut ? (up ? -200 : 300) : 0 }], opacity: hudOut ? 0 : 1, transitionProperty: ['transform', 'opacity'], transitionDuration: [600, 400], transitionTimingFunction: EASE_SNAP }) as never;
  // Under a menu the HUD is out of reach for screen readers and the Tab key too, so a menu's own keys come first.
  const covered = hudOut || ui.screen !== 'none';
  const gone = { 'aria-hidden': covered, importantForAccessibility: covered ? 'no-hide-descendants' : 'auto' } as const;
  const away = !ui.started && Platform.OS === 'web' ? ({ visibility: 'hidden' } as never) : null;
  const ins2 = { top: ins.top, bottom: ins.bottom, left: ins.left, right: ins.right };
  return (
    <ScaleContext.Provider value={k}>
    <View style={{ flex: 1, backgroundColor: C.board, overflow: 'hidden' }} onTouchStart={Platform.OS === 'web' ? undefined : () => g.noteInput({ kind: 'touch' })}>
      <GameCanvas width={W} height={H} />
      <Fragment key={lang}>
      <CityMark width={W} hud={hudB} plates={wide ? { w: u(8 + PLATE_W), h: hudB } : null} />
      <Effects h={height} hud={hudB} />
      <Pops />
      <Animated.View {...gone} pointerEvents={hudOut ? 'none' : 'box-none'} style={[{ position: 'absolute', top: u(ins.top + 8), gap: u(5) }, wide ? { left: u(8), right: u(8), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' } : { alignSelf: 'center', width: u(col) }, slide(true), away]}
        onLayout={(e) => setHudB(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
        {wide ? <>
          <Pressable accessible={false} onPress={() => g.openSigns()} style={[plate(), PLATE(), { width: u(PLATE_W) }]}><View style={ROW()}><Clock /></View><Needs /></Pressable>
          <Pressable accessible={false} onPress={() => g.openSigns()} style={[plate(), PLATE(), { width: u(PLATE_W) }]}><View style={[ROW(), { justifyContent: 'flex-end' }]}><CorpBoard /></View><RewardStrip /></Pressable>
        </> : DOLL
          ? <Pressable disabled={ui.test} accessible={false} onPress={() => g.openSigns()} style={[plate(), PLATE()]}>{ui.test ? <StreetHud /> : <><Hud /><Needs /><RewardStrip /></>}</Pressable>
          : ui.test ? <StreetHud /> : <><Hud /><Needs /><RewardStrip /></>}
      </Animated.View>
      <Animated.View {...gone} pointerEvents={hudOut ? 'none' : 'box-none'} style={[{ position: 'absolute', bottom: u(ins.bottom + 8), width: u(col) }, wide ? { right: u(8) } : { alignSelf: 'center' }, slide(false), away]}
        onLayout={(e) => { setDockT(e.nativeEvent.layout.y); if (frame) setToolsH(e.nativeEvent.layout.height / k - frame.stage - (frame.row || 7)); }}>
        <Dock frame={frame} />
      </Animated.View>
      <Thumbs width={side ? (width - col) / 2 : width} bottom={thumbsBottom} side={side} />
      <ScoutBar top={hudB / k} maxWidth={Math.min(col, 340)} />
      <ShotPause bottom={ins.bottom} />
      <Overview maxWidth={Math.min(sheetW, 460)} bottom={ins.bottom} />
      <Jokers maxWidth={sheetW} width={width - 20} height={height - ins.top - ins.bottom - 20} />
      <LevelUp maxWidth={sheetW} maxHeight={height - ins.top - ins.bottom - 24} />
      <Trade maxWidth={sheetW} width={width - 20} height={height - ins.top - ins.bottom - 20} />
      {/* The map is 340:500: on a short screen (or a large interface size) its width follows the height, so its header stays on screen. */}
      <CityMap maxWidth={Math.min(sheetW, 460, Math.round((height - ins.top - ins.bottom - 150) * 340 / 500) + 16)} />
      <Log maxWidth={sheetW} maxHeight={height} />
      <LeaveAsk maxWidth={Math.min(sheetW, 380)} />
      {ui.started && ui.screen === 'none' ? <KeepAwake /> : null}
      {ui.screen === 'title' ? <Title insets={ins2} /> : null}
      {ui.screen === 'slots' ? <SlotPicker insets={ins2} /> : null}
      {ui.screen === 'intro' ? <IntroShots insets={ins2} now={() => { const n = g.introNow(); return n && { id: n.id, shot: n.shot, ms: n.ms, count: n.count, line: n.line, alarm: n.alarm, plan: n.plan }; }} next={() => g.introNext()} skip={() => g.introDone()} /> : null}
      {ui.screen === 'brief' ? <Brief insets={ins2} /> : null}
      {ui.screen === 'breakout' ? <OpeningCaptions insets={ins2} now={() => { const l = g.openingLine(); return l && { ...l, forecast: g.crewScene().news?.channel === 'forecast' }; }} next={() => g.breakoutStreet()} skip={() => g.breakoutSkip()} /> : null}
      {ui.street ? <SkipOpening top={ins.top} /> : null}
      {ui.screen === 'deploy' ? <Lineup insets={ins2} /> : null}
      {ui.screen === 'result' ? ui.test ? <StreetResult insets={ins2} /> : <Result insets={ins2} /> : null}
      {ui.screen === 'finale' ? <Finale insets={ins2} /> : null}
      {ui.screen === 'spoils' ? <Spoils insets={ins2} /> : null}
      <EdgeGlow />
      <BoardSheet maxWidth={Math.min(sheetW, 460)} maxHeight={height} />
      <ControlsCard insets={ins2} />
      <SettingsSheet insets={ins2} />
      <RingPrompt />
      <HintLayer insets={ins2} />
      </Fragment>
    </View>
    </ScaleContext.Provider>
  );
}

/** The street part of the opening (decision 154) can be skipped too: straight to GO. */
function SkipOpening({ top }: { top: number }) {
  const g = useGameObj();
  return (
    <Press accessibilityRole="button" accessibilityLabel={t('Skip')} onPress={() => g.breakoutSkip()} autoFocus tip={t('Skip to GO')}
      style={(s) => ({ position: 'absolute', top: u(14 + top), right: u(14), borderRadius: u(r.sm), paddingVertical: u(8), paddingHorizontal: u(14), backgroundColor: (s as { hovered?: boolean }).hovered ? A.white(0.16) : A.white(0.08), borderWidth: 1, borderColor: (s as { hovered?: boolean }).hovered ? T.ink2 : T.lineHi, minHeight: ut(44), minWidth: ut(44), justifyContent: 'center', alignItems: 'center', cursor: 'pointer' }) as never}>
      <Icon e="skip" size="md" color={T.ink} />
    </Press>
  );
}

/** Pushing a controller past a menu's edge: a soft gold glow builds on that side of the screen until it closes and
 *  you walk on that way (decision 136). No text: the glow points where you're going. */
const EDGE_SHADOW = { left: 'inset 26px 0 30px -18px', right: 'inset -26px 0 30px -18px', up: 'inset 0 26px 30px -18px', down: 'inset 0 -26px 30px -18px' } as const;
function EdgeGlow() {
  const e = useGame((x) => (x.edgePush ? `${x.edgePush.dir}:${x.edgePush.since}` : ''));
  if (!e) return null;
  const dir = e.split(':')[0] as keyof typeof EDGE_SHADOW;
  return <Animated.View key={e} pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, boxShadow: `${EDGE_SHADOW[dir]} ${A.amber(0.55)}` }, edgeRamp(EDGE_CLOSE_MS)]} />;
}
