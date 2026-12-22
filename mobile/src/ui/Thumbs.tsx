// Thumb controls (decisions 116, 205): a floating joystick under the left thumb (it appears wherever you put your thumb down
// in the lower left) and an empty area under the right thumb that reads swipes (game/swipe.ts): a tap acts, a hold lists
// everything near, up and held sprints, left opens the hacks, right the map, down goes back. Taps elsewhere on the map
// still work as usual. Both zones sit at a fixed place: in the clear row the dock keeps above its tool row, or in the
// screen margins beside the dock on wide screens.
// An action menu (QA notes) takes over the right-thumb area itself: every choice in a grid that fits where the right thumb
// reaches, always the same size, so nothing moves when a menu opens or closes. Swiping down closes it too.
// Both thumbs work at once: one parent reads every raw touch by its id. React Native's responder only ever follows one
// finger, and Android sends a second finger's touches to whatever the first one pressed, so neither zone listens itself.
import { TalkStrip } from './TalkStrip';
import type { TalkStatus } from '../../../src/survival/talkStatus';
import { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Platform, Pressable, Text, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { A, C, DOLL, font, grad, RAW, T, u, uiScale } from './theme';
import { Icon } from './Icon';
import { HR, hudKey, plate, stickBase, stickCap, token, well } from './hudLook';
import { fadeIn, pop } from './anim';
import { CloseBtn } from './kit';
import { feel } from './feel';
import { SwipeReader, SWIPE, type Swipe } from '../game/swipe';
import { CAT } from '../../../src/survival/names';
import { t } from '../../../src/survival/i18n';

const R = 52;
/** The clear row the dock keeps for the stick and the right-thumb area (Act button, or the action menu). */
export const THUMB_ROW = 222;
/** The right-thumb area's width: three columns of choices a thumb reaches without stretching. */
export const THUMB_AREA = 228;
/** Margin beside the dock wide enough to hold the stick zone and right-thumb area instead. */
export const THUMB_SIDE = THUMB_AREA + 16;
/** Choices per page of the thumb menu: a 3×3 grid, the last cell turning the page when there are more. */
const PAGE = 9;

/** `width`: the screen, or the margin beside the dock when `side`. `bottom`: the top of the dock's tool row. */
export function Thumbs({ width, bottom, side }: { width: number; bottom: number; side: boolean }) {
  const g = useGameObj();
  const ui = useGame((x) => {
    const on = x.thumbsOn && x.started && x.screen === 'none' && !x.s.result && !x.s.travel && !x.overview && !x.departFx && !x.arriveFx && !x.flags.deploying && !x.paused();
    if (!on) return null;
    const m = x.curMenu();
    const tm = m ? null : x.actTarget();
    const menu = m ? { title: m.title, talk: m.talk ?? null, sel: Math.min(x.menuSel, m.items.length - 1), items: m.items.map((i) => ({ icon: i.icon, label: i.label, locked: !!i.locked, busy: i.progress != null })) } : null;
    return { menu, t: tm ? { icon: tm.primary?.icon ?? tm.icon, label: tm.primary ? `${tm.primary.text} · ${tm.label.replace(/ [←↑→↓↖↗↘↙].*$/, '')}` : tm.label, more: tm.more, locked: tm.primary?.locked ?? null, any: true } : null, busy: !!(x.s.runner.sleep || x.s.runner.hiding || x.s.runner.idle) };
  });
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const [page, setPage] = useState(0);
  /** What the right thumb is doing, for the picture: down, or the swipe it became. */
  const [thumb, setThumb] = useState<Swipe | 'down' | null>(null);
  const left = useRef<{ id: number; x: number; y: number; px: number; py: number } | null>(null);
  const right = useRef<{ id: number; menu: boolean; y: number } | null>(null);
  const reader = useRef(new SwipeReader()).current;
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Where this layer's top sits on screen, in screen points. */
  const top = useRef(0);
  const dropRight = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null; right.current = null; reader.cancel(); g.thumbSprint(false); setThumb(null);
  };
  const dropLeft = () => { left.current = null; setStick(null); g.steer(0, 0); };
  // Gone mid-push (a menu or cover took the screen): let go, so the hero never walks or sprints on by itself.
  const on = !!ui, menuUp = !!ui?.menu;
  useEffect(() => { if (!on) { dropLeft(); dropRight(); } }, [on, g]);
  useEffect(() => { dropRight(); }, [menuUp]);
  useEffect(() => () => { g.steer(0, 0); g.thumbSprint(false); if (hold.current) clearTimeout(hold.current); }, [g]);
  if (!ui) return null;
  const zoneH = THUMB_ROW, zoneW = side ? width : Math.max(120, Math.min(width - THUMB_AREA - 16, 300));

  const did = (s: Swipe | null) => {
    if (!s) return;
    if (hold.current) { clearTimeout(hold.current); hold.current = null; }
    setThumb(s === 'act' ? null : s);
    if (s === 'act') { if (ui.t || ui.busy) feel.haptic(14); g.act(); return; }
    feel.haptic(10);
    if (s === 'sprint') g.thumbSprint(true);
    else if (s === 'near') g.more();
    else if (s === 'hacks') g.openJokers();
    else if (s === 'map') g.toggleMap();
    else g.stop();
  };
  const touches = (e: GestureResponderEvent) => Array.from(e.nativeEvent.changedTouches as unknown as ArrayLike<{ identifier: number | string; pageX: number; pageY: number }>)
    // Touches come in screen points; the zones work in design points.
    .map((c) => ({ id: Number(c.identifier), x: c.pageX / uiScale(), y: c.pageY / uiScale() }));
  const start = (e: GestureResponderEvent) => {
    for (const c of touches(e)) {
      if (c.x < zoneW) {
        if (left.current) continue;
        const y = c.y - top.current / uiScale();
        left.current = { id: c.id, x: c.x, y, px: c.x, py: c.y };
        setStick({ ox: c.x, oy: y, dx: 0, dy: 0 });
      } else if (!right.current) {
        right.current = { id: c.id, menu: menuUp, y: c.y };
        if (menuUp) continue;
        reader.start(c.x, c.y, Date.now()); setThumb('down');
        // Once more round the event loop before it counts: on a slow frame a swipe may still be waiting to be read.
        hold.current = setTimeout(() => { hold.current = setTimeout(() => did(reader.tick(Infinity)), 24); }, SWIPE.holdMs);
      }
    }
  };
  const move = (e: GestureResponderEvent) => {
    for (const c of touches(e)) {
      const o = left.current, r = right.current;
      if (o && c.id === o.id) {
        let dx = c.x - o.px, dy = c.y - o.py;
        const m = Math.hypot(dx, dy);
        // Past the rim the stick's base follows your thumb (owner, Dec 2026: direct movement), so turning round is instant
        // instead of dragging the thumb all the way back across a fixed base.
        if (m > R) {
          const k = (m - R) / m;
          o.px += dx * k; o.py += dy * k; o.x += dx * k; o.y += dy * k;
          dx -= dx * k; dy -= dy * k;
        }
        setStick({ ox: o.x, oy: o.y, dx, dy });
        g.steer(dx / R, dy / R);
      } else if (r && c.id === r.id) {
        if (!r.menu) did(reader.move(c.x, c.y));
        else if (c.y - r.y > SWIPE.far * 1.5) { right.current = null; setPage(0); g.closeMenu(); }
      }
    }
  };
  const end = (e: GestureResponderEvent, lost = false) => {
    for (const c of touches(e)) {
      if (left.current?.id === c.id) dropLeft();
      else if (right.current?.id === c.id) {
        const s = right.current.menu || lost ? null : reader.end();
        dropRight(); did(s);
      }
    }
  };
  const act = ui.t ?? (ui.busy ? { icon: '✋', label: t('Get up') } : null);
  const area = { position: 'absolute', right: u(side ? Math.max(8, (width - THUMB_AREA) / 2) : 8), bottom: u(4), width: u(THUMB_AREA), height: u(THUMB_ROW - 8) } as const;
  return (
    <View pointerEvents="box-none" onLayout={(e) => { top.current = e.nativeEvent.layout.y; }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: u(bottom), height: u(zoneH) }}
      onTouchStart={start} onTouchMove={move} onTouchEnd={(e) => end(e)} onTouchCancel={(e) => end(e, true)}>
      <View style={[{ position: 'absolute', left: 0, bottom: 0, width: u(zoneW), height: u(zoneH) }, NO_SCROLL]}>
        {stick ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: u(stick.ox - R), top: u(stick.oy - R), width: u(R * 2), height: u(R * 2), borderRadius: u(R), backgroundColor: A.bg(0.35), borderWidth: 2, borderColor: A.white(0.35), ...(DOLL ? stickBase(true) : null) }}>
            <View style={[{ position: 'absolute', left: u(R - 24 + stick.dx - 2), top: u(R - 24 + stick.dy - 2), width: u(48), height: u(48), borderRadius: u(24), boxShadow: `0 4px 14px ${RAW.shadowHalf}` }, DOLL ? stickCap() : grad(`radial-gradient(circle at 40% 35%, ${RAW.xf4f7fa}, ${RAW.x9aa7b8})`)]} />
          </View>
        ) : (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: u(Math.max(8, Math.min(34, zoneW / 2 - R))), bottom: u((Math.min(zoneH, THUMB_ROW) - R * 2) / 2), width: u(R * 2), height: u(R * 2), borderRadius: u(R), borderWidth: 2, borderColor: A.white(0.18), alignItems: 'center', justifyContent: 'center' }, DOLL ? stickBase(false) : null, fadeIn(300)]}>
            <View style={[{ width: u(40), height: u(40), borderRadius: u(20), backgroundColor: A.white(0.16) }, DOLL ? { ...stickCap(), opacity: 0.8 } : null]} />
          </Animated.View>
        )}
      </View>
      {ui.menu ? <ThumbMenu menu={ui.menu} page={page} setPage={setPage} style={area} />
        : <SwipeArea style={area} act={act} locked={!!ui.t?.locked} more={ui.t?.more ?? 0} thumb={thumb} onAct={() => g.act()} />}
    </View>
  );
}
/** The browser must not scroll, zoom or select while a thumb is on a zone. */
const NO_SCROLL = (Platform.OS === 'web' ? { touchAction: 'none', userSelect: 'none', WebkitTouchCallout: 'none' } : {}) as ViewStyle;

/** The right thumb's area: what a tap does in the middle, and faintly, what lies each way. The way you swiped lights up. */
function SwipeArea({ style, act, locked, more, thumb, onAct }: { style: object; act: { icon: string; label: string } | null; locked: boolean; more: number; thumb: Swipe | 'down' | null; onAct: () => void }) {
  const way = (s: Swipe, icon: string, arrow: string, at: ViewStyle, row: boolean) => {
    const lit = thumb === s;
    return (
      <View key={s} style={[{ position: 'absolute', flexDirection: row ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: u(3), opacity: lit ? 1 : 0.6 }, at]}>
        <View style={arrow === 'up' ? { transform: [{ rotate: '180deg' }] } : null}><Icon e={arrow === 'up' ? 'chevD' : arrow} size="sm" color={lit ? T.amber : T.ink} /></View>
        <Icon e={icon} size="lg" color={lit ? T.amber : T.ink} />
      </View>
    );
  };
  const mid = (THUMB_ROW - 8) / 2;
  return (
    <View accessible accessibilityRole="button" accessibilityLabel={act ? act.label : t('Nothing in reach')} accessibilityHint={t('Swipe up and hold to sprint, left for hacks, right for the map, down to go back. Hold for everything nearby.')} onAccessibilityTap={onAct}
      style={[style, { borderRadius: u(24), borderWidth: 1.5, borderStyle: 'dashed', borderColor: thumb ? T.lineHi : A.white(0.2), backgroundColor: A.bg(thumb ? 0.42 : 0.26) }, NO_SCROLL]}>
      <View pointerEvents="none" style={{ flex: 1 }}>
        {way('sprint', 'shoe', 'up', { left: 0, right: 0, top: u(8) }, false)}
        {way('hacks', CAT.joker.glyph, 'chevL', { left: u(10), top: u(mid - 32), height: u(40) }, true)}
        <View style={{ position: 'absolute', right: u(10), top: u(mid - 32), height: u(40), flexDirection: 'row-reverse' }}>{way('map', 'map', 'chevR', { position: 'relative', flexDirection: 'row-reverse' }, true)}</View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: u(5), alignItems: 'center' }}>{way('back', 'close', 'chevD', { position: 'relative' }, true)}</View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: u(mid - 44), alignItems: 'center', gap: u(5) }}>
          <View style={[{ width: u(64), height: u(64), borderRadius: u(32), alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: act ? (locked ? T.muted : T.cyan) : A.white(0.2), backgroundColor: A.bg(0.5) }, DOLL ? { ...hudKey({ down: thumb === 'down', tone: act && !locked ? T.cyan : undefined }, 32), ...(act ? null : { opacity: 0.75 }) } : null]}>
            <Icon e={act?.icon ?? 'hand'} size="xl" color={act ? (locked ? T.muted : T.cyan) : A.ink(0.5)} />
            {/* How many more things are near: hold to see them. */}
            {more ? <View style={{ position: 'absolute', top: u(-7), right: u(-9), minWidth: u(24), height: u(22), borderRadius: u(11), paddingHorizontal: u(5), alignItems: 'center', justifyContent: 'center', backgroundColor: T.amber, borderWidth: 1.5, borderColor: T.bg }}><Text style={font('sm', '800', { color: RAW.x14181f })}>+{more}</Text></View> : null}
          </View>
          <Text numberOfLines={1} style={font('sm', '700', { color: act ? C.ink : C.muted, maxWidth: u(THUMB_AREA - 24), textShadowColor: RAW.black, textShadowRadius: u(4) })}>{act?.label ?? t('Act')}</Text>
        </View>
      </View>
    </View>
  );
}

type ThumbItem = { icon: string; label: string; locked: boolean; busy: boolean };
/** The action menu in the right-thumb area: a title line, then up to nine choices in a 3×3 grid inside a box that never
 *  changes size, first choice nearest the thumb (bottom right). More than nine: eight a page and a "more" cell. */
function ThumbMenu({ menu, page, setPage, style }: { menu: { title: string; talk: { npc: number; status: TalkStatus } | null; sel: number; items: ThumbItem[] }; page: number; setPage: (n: number) => void; style: object }) {
  const g = useGameObj();
  const n = menu.items.length, paged = n > PAGE, per = paged ? PAGE - 1 : PAGE, pages = Math.ceil(n / per);
  // A controller's highlight turns the page with it.
  const pg = Math.min(pages - 1, menu.sel >= 0 && Math.floor(menu.sel / per) !== page && g.padUsed ? Math.floor(menu.sel / per) : page);
  const shown = menu.items.slice(pg * per, pg * per + per).map((it, k) => ({ it, i: pg * per + k }));
  const rows = DOLL && n <= 4 ? 2 : 3;
  const head = 30, gap = 5, cellH = (THUMB_ROW - 8 - 16 - head - gap * (rows - 1)) / rows;
  const shape = `${menu.title}|${pg}`;
  // Dollhouse: up to six choices share two wide columns (up to four, tall ones too), so their words fit; the box's own border counts too.
  const cols = DOLL && n <= 6 ? 2 : 3;
  const cellW = DOLL ? Math.floor((THUMB_AREA - 20 - gap * (cols - 1)) / cols) : (THUMB_AREA - 16 - gap * 2) / 3;
  return (
    <Animated.View key={menu.title} style={[style, { borderRadius: u(18), padding: u(8), backgroundColor: A.bg(0.9), borderWidth: 1, borderColor: T.lineHi, boxShadow: `0 10px 30px ${A.black(0.5)}` }, DOLL ? plate() : null, fadeIn(160)]}>
      <View style={{ height: u(head), flexDirection: 'row', alignItems: 'center', gap: u(6), paddingLeft: u(4) }}>
        <Text numberOfLines={1} style={font('md', '800', { flex: 1, color: T.ink })}>{menu.title}</Text>
        {menu.talk ? <TalkStrip compact npc={menu.talk.npc} st={menu.talk.status} /> : null}
        {pages > 1 ? <Text style={font('xs', '700', { color: T.muted })}>{pg + 1}/{pages}</Text> : null}
        <CloseBtn onPress={() => { setPage(0); g.closeMenu(); }} size={26} />
      </View>
      {/* The first choice sits bottom right, under the thumb; the rest fill leftwards, then upwards. */}
      <View key={shape} style={{ flex: 1, flexDirection: 'row-reverse', flexWrap: 'wrap-reverse', gap: u(gap), alignContent: 'flex-start' }}>
        {shown.map(({ it, i }, k) => (
          <Animated.View key={i} style={[{ width: u(cellW), height: u(cellH) }, pop(k * 25)]}>
            <Pressable accessibilityRole="button" accessibilityLabel={it.label} accessibilityState={{ disabled: it.locked }}
              onHoverIn={() => feel.hover()}
              onPress={() => { const c = g.curMenu(), item = c?.items[i]; if (item) { if (item.locked) feel.locked(); else feel.haptic(8); setPage(0); g.pickItem(item); } }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [{ cursor: it.locked ? 'not-allowed' : 'pointer' } as never, { flex: 1, alignItems: 'center', justifyContent: 'center', gap: u(3), borderRadius: u(12), paddingHorizontal: u(3), borderWidth: 1 },
                it.busy ? { backgroundColor: `${T.cyan}18`, borderColor: `${T.cyan}99` }
                  : it.locked ? { backgroundColor: A.white(0.03), borderColor: T.edge, borderStyle: 'dashed' }
                    : { backgroundColor: pressed ? A.white(0.05) : hovered ? A.white(0.12) : T.wellHi, borderColor: hovered ? `${T.cyan}88` : T.lineHi },
                DOLL ? (it.locked ? { ...well(HR.key), borderColor: 'transparent' } : { ...hudKey({ hov: hovered, down: pressed, tone: it.busy ? T.cyan : undefined }), marginBottom: u(3) }) : null,
                menu.sel === i && g.padUsed && { outlineWidth: 2, outlineColor: T.amber, outlineStyle: 'solid', outlineOffset: u(1) } as never,
                !DOLL && pressed && !it.locked && { transform: [{ scale: 0.95 }] }]}>
              <Icon e={it.icon} size={cellH > 60 && !DOLL ? 'xl' : 'lg'} color={it.locked ? T.faint : T.cyan} />
              <Text numberOfLines={rows === 2 ? 4 : 2} style={font(DOLL ? 'micro' : 'xs', DOLL ? '700' : '600', { textAlign: 'center', lineHeight: u(11.5), color: it.locked ? T.muted : T.ink })}>{it.label}</Text>
            </Pressable>
          </Animated.View>
        ))}
        {/* Dollhouse: the box keeps its size, so free places show as empty sockets instead of a blank panel. */}
        {DOLL && !paged ? Array.from({ length: cols * rows - shown.length }, (_, i) => <View key={`e${i}`} pointerEvents="none" style={[well(HR.key), { width: u(cellW), height: u(cellH - 3), marginBottom: u(3), opacity: 0.35 }]} />) : null}
        {paged ? (
          <View style={{ width: u(cellW), height: u(cellH) }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('More choices')} onPress={() => setPage((pg + 1) % pages)}
              style={({ pressed }) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: u(12), borderWidth: 1, borderColor: `${T.amber}88`, backgroundColor: `${T.amber}14` }, DOLL ? { ...hudKey({ tone: T.amber, down: pressed }), marginBottom: u(3) } : pressed && { transform: [{ scale: 0.95 }] }]}>
              <Text style={font('xl', '800', { color: T.amber })}>›</Text>
              <Text style={font('xs', '700', { color: T.amber })}>{t('More')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}
