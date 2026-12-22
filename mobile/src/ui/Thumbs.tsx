// Thumb-stick controls (decision 116): a floating joystick under the left thumb (it appears wherever you put your thumb
// down in the lower left) and an Act button under the right thumb that names what it will act on. Taps elsewhere on the
// map still work as usual. The zone and the button sit at a fixed place (QA notes: they used to ride up and down with the
// dock): in the clear row the dock keeps above its tool row, or in the screen margins beside the dock on wide screens.
// An action menu (QA notes) takes over the right-thumb area itself: every choice in a grid that fits where the right thumb
// reaches, always the same size, so nothing moves when a menu opens or closes.
import { TalkStrip } from './TalkStrip';
import type { TalkStatus } from '../../../src/survival/talkStatus';
import { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useGame, useGameObj } from './useGame';
import { A, C, DOLL, font, grad, RAW, T, u, uiScale } from './theme';
import { Icon } from './Icon';
import { HR, hudKey, plate, stickBase, stickCap, token, well } from './hudLook';
import { fadeIn, pop } from './anim';
import { CloseBtn } from './kit';
import { feel } from './feel';
import { PadGlyph } from './glyphs';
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
  const origin = useRef({ x: 0, y: 0, px: 0, py: 0 });
  // Gone mid-push (a menu or cover took the screen): let go, so the hero never walks on by itself.
  const on = !!ui;
  useEffect(() => { if (!on) { setStick(null); g.steer(0, 0); } }, [on, g]);
  useEffect(() => () => g.steer(0, 0), [g]);
  if (!ui) return null;
  const zoneH = THUMB_ROW, zoneW = side ? width : Math.max(120, Math.min(width - THUMB_AREA - 16, 300));
  const move = (e: GestureResponderEvent) => {
    const o = origin.current;
    const k = uiScale(); // touches come in screen points; the stick works in design points
    let dx = e.nativeEvent.pageX / k - o.px, dy = e.nativeEvent.pageY / k - o.py;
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
  };
  const end = () => { setStick(null); g.steer(0, 0); };
  const act = ui.t ?? (ui.busy ? { icon: '✋', label: t('Get up') } : null);
  const area = { position: 'absolute', right: u(side ? Math.max(8, (width - THUMB_AREA) / 2) : 8), bottom: u(bottom + 4), width: u(THUMB_AREA), height: u(THUMB_ROW - 8) } as const;
  return (
    <>
      <View
        style={{ position: 'absolute', left: 0, bottom: u(bottom), width: u(zoneW), height: u(zoneH) }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { const k = uiScale(); origin.current = { x: e.nativeEvent.locationX / k, y: e.nativeEvent.locationY / k, px: e.nativeEvent.pageX / k, py: e.nativeEvent.pageY / k }; setStick({ ox: origin.current.x, oy: origin.current.y, dx: 0, dy: 0 }); }}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={end}>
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
      {ui.menu ? <ThumbMenu menu={ui.menu} page={page} setPage={setPage} style={area} /> : <View pointerEvents="box-none" style={[area, { alignItems: 'flex-end', justifyContent: 'flex-end', paddingRight: u(14), paddingBottom: u(10) }]}>
      <View pointerEvents="box-none" style={{ width: u(150), alignItems: 'center', gap: u(6) }}>
        <Pressable accessibilityRole="button" accessibilityLabel={act ? act.label : t('Nothing in reach')} onPress={() => { if (act) feel.haptic(14); g.act(); }}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [{ width: u(84), height: u(84), borderRadius: u(42), alignItems: 'center', justifyContent: 'center', boxShadow: act ? `0 8px 22px ${A.black(0.5)}, 0 0 0 1px ${T.cyan}55, inset 0 1px 0 ${A.white(0.12)}${hovered ? `, 0 0 18px ${T.cyan}66` : ''}` : undefined, borderWidth: act ? 1.5 : 2, borderColor: act ? (ui.t?.locked ? T.muted : T.cyan) : A.white(0.2), outlineStyle: 'none', cursor: 'pointer' } as never,
            act ? grad(`linear-gradient(180deg, ${A.raisedTop(0.92)}, ${A.wellDeep(0.94)})`) : { backgroundColor: A.bg(0.4) }, DOLL ? { ...hudKey({ hov: hovered, down: pressed, tone: act && !ui.t?.locked ? T.cyan : undefined }, 42), ...(act ? null : { opacity: 0.75 }) } : pressed && { transform: [{ scale: 0.93 }] }]}>
          <Icon e={act?.icon ?? 'hand'} size="xxl" color={act ? (ui.t?.locked ? T.muted : T.cyan) : A.ink(0.5)} />
          <PadGlyph btn="a" size={20} style={{ position: 'absolute', bottom: u(-4), right: u(-4) }} />
        </Pressable>
        {/* Everything else in reach (Ⓨ): a small button on the big one's shoulder, with how many more there are. */}
        {ui.t ? (
          <Pressable accessibilityRole="button" accessibilityLabel={ui.t.more ? t('{0} more nearby', ui.t.more) : t('More options')} onPress={() => { feel.haptic(8); g.more(); }} hitSlop={8}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [{ position: 'absolute', top: u(-12), right: u(4), minWidth: u(34), height: u(34), borderRadius: u(17), paddingHorizontal: u(6), flexDirection: 'row', gap: u(2), alignItems: 'center', justifyContent: 'center', backgroundColor: hovered ? RAW.xffe08a : T.amber, borderWidth: 2, borderColor: A.wellDeep(0.94), cursor: 'pointer' } as never, DOLL ? hudKey({ tone: T.amber, lit: true, hov: hovered, down: pressed }, 17) : null, pressed && { transform: [{ scale: 0.9 }] }]}>
            {ui.t.more ? <Text style={font('md', '800', { color: RAW.x14181f })}>+{ui.t.more}</Text> : <Icon e="more" size="md" color={RAW.x14181f} />}
            <PadGlyph btn="y" size={16} style={{ position: 'absolute', top: u(-8), right: u(-8) }} />
          </Pressable>
        ) : null}
        <Text numberOfLines={1} style={font('sm', '700', { color: act ? C.ink : C.muted, maxWidth: u(150), textShadowColor: RAW.black, textShadowRadius: u(4) })}>{act?.label ?? t('Act')}</Text>
      </View>
      </View>}
    </>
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
