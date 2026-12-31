// The one mark (decision 209): a pill on the thing you face that says what the next tap does. Icon, word, what you gain
// (mint) when the word doesn't say it, what it may cost (red), plain facts (cream), and a dot for each step still to come
// when there are at least two. With a mouse it sits on what you point at, near or far. The edge says how the step looks to somebody who
// sees you: green cover, white neutral, amber odd, red a crime. The ring round the icon fills while a step is under way and breathes on one
// that runs on. Taken, but still walking up to it: a light runs round the pill until it starts. In a chat it stays up, with
// the hearts so far, what staying may bring and how close they are to walking off. Once they like you enough for something
// more, the chat shrinks to a circle that runs on and what you can ask for opens in a pill beside it. Nothing to do here: no mark.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Rect } from 'react-native-svg';
import type { GameMark } from '../game/game';
import { besideCard } from '../game/dayGoal';
import type { Box } from '../../../src/survival/dollhouse/bubbles';
import type { ChatNow, Note, Seen } from '../../../src/survival/flow';
import { UI as PAL } from '../../../src/survival/brand';
import { t } from '../../../src/survival/i18n';
import { breathe, pop, shrinkIn } from './anim';
import { PadGlyph, usePadPrompts } from './glyphs';
import { Icon } from './Icon';
import { DOLL, A, FS, IC, RAW, T, font, r, u, useViewport } from './theme';
import { useGame, useGameObj } from './useGame';
import { PILL_BESIDE, clearOfMe, dodge, meets, running, type Slot } from '../game/pill';

export const SEEN_TONE: Record<Seen, string> = { cover: T.mint, neutral: PAL.cream, odd: T.warn, crime: T.danger };
const SIZE = 44, R = 20, L = 2 * Math.PI * R;

export type MarkView = Pick<GameMark, 'left' | 'progress'> & { id: string; icon: string; word: string; gain: string; loss: string; notes?: Note[]; seen: Seen; /** Nothing to press: why you can't use it now. */ tells?: boolean; runs: boolean; going: boolean; chat: ChatNow | null; stay: { icon: string; word: string; gain: string; left: number | null } | null };
export const viewOf = (m: GameMark): MarkView => ({ id: m.step.id, icon: m.step.icon, word: m.step.word, gain: m.step.gain, loss: m.step.loss, notes: m.step.notes, seen: m.step.seen, tells: m.step.tells, runs: !!m.step.runs, left: m.left, progress: m.progress, going: !!m.going, chat: m.chat ?? null, stay: m.stay ? { icon: m.stay.step.icon, word: m.stay.step.word, gain: m.stay.step.gain, left: m.stay.progress } : null });

const ARect = Animated.createAnimatedComponent(Rect);
/** The light that runs round the pill while you walk up to what you took: `w` x `h` is the pill, `rad` its corner. */
function EdgeSpin({ w, h, rad, tone, inset }: { w: number; h: number; rad: number; tone: string; /** The pill's border, which it runs on. */ inset: number }) {
  const sw = u(3.5), rx = Math.min(rad, h / 2) - sw / 2, iw = w - sw, ih = h - sw;
  const len = 2 * (iw + ih - 4 * rx) + 2 * Math.PI * rx, off = useSharedValue(0);
  useEffect(() => { off.value = withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1); }, [off]);
  const run = useAnimatedProps(() => ({ strokeDashoffset: -off.value * len }), [len]);
  return (
    <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: u(-inset), top: u(-inset) }}>
      <ARect animatedProps={run} x={sw / 2} y={sw / 2} width={iw} height={ih} rx={rx} fill="none" stroke={tone} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${len * 0.3} ${len * 0.7}`} />
    </Svg>
  );
}
/** Steps that are the talk itself; any other step in a chat is something to ask for. */
const TALKING = new Set(['talking', 'chat', 'again', 'on']);
const asksFor = (m: Pick<MarkView, 'id' | 'chat'>) => !!m.chat && !TALKING.has(m.id);
/** The chat while there is something to ask for: a circle with the hearts, a ring that fills to the next bubble, red once
 *  they are about to walk off. A press on it does nothing, so it never sends you walking. */
function ChatDot({ c }: { c: ChatNow }) {
  const tone = c.last ? T.danger : T.mint;
  return (
    <Pressable accessibilityLabel={[t('Chatting'), c.stage, c.on && c.next, c.on && c.risk].filter(Boolean).join('. ')} focusable={false}
      style={{ borderRadius: r.pill, backgroundColor: A.bg(0.93), padding: u(4), boxShadow: DOLL ? `0 ${u(3)}px 0 ${A.black(0.45)}` : `0 ${u(4)}px ${u(14)}px ${A.black(0.45)}` }}>
      <View style={{ width: u(SIZE), height: u(SIZE), alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={u(SIZE)} height={u(SIZE)} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill={PAL.ink} stroke={tone} strokeOpacity={0.25} strokeWidth={3} />
          {c.on ? <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={tone} strokeWidth={3.5} strokeLinecap="round" strokeDasharray={`${L} ${L}`} strokeDashoffset={L * (1 - c.beat)} transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`} /> : null}
        </Svg>
        <Icon e="chat" size={IC.md} color={T.ink} />
        <View style={{ flexDirection: 'row', gap: u(1), marginTop: u(1) }}>
          {[0, 1, 2].map((i) => <Animated.View key={`${i}${i < c.hearts}`} style={i < c.hearts ? pop() : { opacity: 0.25 }}><Icon e="heart" size={IC.xxs} color={i < c.hearts ? T.mint : T.ink} /></Animated.View>)}
        </View>
      </View>
    </Pressable>
  );
}
/** What you are in the middle of in a room, while the pill offers something more to do there: a tap on it is the way out. */
function StayDot({ m, onPress }: { m: NonNullable<MarkView['stay']>; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${m.word}. + ${m.gain}`} focusable={false} onPress={onPress} hitSlop={6}
      style={{ borderRadius: r.pill, backgroundColor: A.bg(0.93), padding: u(4), boxShadow: DOLL ? `0 ${u(3)}px 0 ${A.black(0.45)}` : `0 ${u(4)}px ${u(14)}px ${A.black(0.45)}` }}>
      <View style={{ width: u(SIZE), height: u(SIZE), alignItems: 'center', justifyContent: 'center' }}>
        <Ring tone={T.mint} p={m.left} />
        <Icon e={m.icon} size={IC.xl} color={T.ink} />
      </View>
    </Pressable>
  );
}
/** The ring round an icon: whole while nothing is timed, else `p` of it. */
function Ring({ tone, p }: { tone: string; p: number | null }) {
  return (
    <Svg width={u(SIZE)} height={u(SIZE)} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill={PAL.ink} stroke={tone} strokeOpacity={p === null ? 1 : 0.25} strokeWidth={3} />
      {p === null ? null : <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={tone} strokeWidth={3.5} strokeLinecap="round" strokeDasharray={`${L} ${L}`} strokeDashoffset={L * (1 - p)} transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`} />}
    </Svg>
  );
}
/** Where the chat stands: the hearts and what they make you, the time to the next bubble, and what staying may win or cost. */
function ChatStage({ c, offer }: { c: ChatNow; /** The pill already says what the next tap brings: only the risk is left to say. */ offer: boolean }) {
  return (
    <View style={{ paddingHorizontal: u(10), paddingBottom: u(5), gap: u(1) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(3) }}>
        {[0, 1, 2].map((i) => <Animated.View key={`${i}${i < c.hearts}`} style={i < c.hearts ? pop() : { opacity: 0.25 }}><Icon e="heart" size="sm" color={i < c.hearts ? T.mint : T.ink} /></Animated.View>)}
        <Text numberOfLines={1} style={font('sm', '800', { color: RAW.white, marginLeft: u(3) })}>{c.stage}</Text>
        {c.on ? <View style={{ flex: 1, minWidth: u(40), height: u(4), marginLeft: u(6), borderRadius: u(2), backgroundColor: A.white(0.18), overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(c.beat * 100)}%`, height: '100%', backgroundColor: T.mint }} />
        </View> : null}
      </View>
      {c.on && !offer ? <Text numberOfLines={2} style={font('sm', '700', { color: c.spent ? A.white(0.7) : T.mint })}>{c.spent ? c.next : `+ ${c.next}`}</Text> : null}
      {c.on && c.risk ? <Text numberOfLines={2} style={font('sm', '700', { color: c.last ? T.danger : T.dangerSoft })}>{`− ${c.risk}`}</Text> : null}
    </View>
  );
}

/** The edge of a pill that only tells. */
const FAINT = A.white(0.4);
const BORDER = 2.5;
/** Notes that tell you that you are covered, in green: nobody sees you, your ticket holds. */
const GOOD: ReadonlySet<string | undefined> = new Set(['hide', 'ticket']);
/** The pill itself; `m.chat` puts where the chat stands in it. `small`: only its circle, with the same tap and the same words for
 *  a screen reader. Without `onPress` it only tells: a flat red plate, read out at once. `onHold`: a finger or the mouse is on it, so it must not change size under them. */
export function MarkPill({ m, onPress, small, onHold }: { m: MarkView; onPress?: () => void; small?: boolean; onHold?: (on: boolean) => void }) {
  const tells = !!m.tells, tone = tells ? FAINT : SEEN_TONE[m.seen], pad = usePadPrompts() && !!onPress && !tells, plate = !!onPress || tells;
  const p = m.progress, c = m.chat, rad = c ? u(26) : r.pill;
  const says = [m.word, m.going && t('On the way'), m.gain && `+ ${m.gain}`, m.loss && `− ${m.loss}`, ...(m.notes ?? []).map((n) => n.text), c?.stage, c?.on && c.next, c?.on && c.risk].filter(Boolean).join('. ');
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    <Pressable accessibilityRole={tells ? 'text' : onPress ? 'button' : 'alert'} accessibilityLiveRegion={tells ? 'polite' : onPress ? 'none' : 'assertive'} accessibilityLabel={says} disabled={!onPress || tells} onPress={onPress} hitSlop={small ? 8 : 6} focusable={false}
      onPressIn={() => onHold?.(true)} onPressOut={() => onHold?.(false)} onHoverIn={() => onHold?.(true)} onHoverOut={() => onHold?.(false)}
      onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Math.abs(w - box.w) > 0.5 || Math.abs(h - box.h) > 0.5) setBox({ w, h }); }}
      style={({ pressed }) => [{ cursor: onPress && !tells ? 'pointer' : 'default' } as never, { borderRadius: rad, borderWidth: small ? 0 : u(BORDER), borderColor: m.going ? `${tone}40` : tone, backgroundColor: plate ? A.bg(0.93) : T.dangerWell, boxShadow: plate ? (DOLL ? `0 ${u(3)}px 0 ${A.black(0.45)}` : `0 ${u(4)}px ${u(14)}px ${A.black(0.45)}`) : 'none', transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: u(8) }, small ? null : { padding: u(4), paddingRight: u(14) }]}>
        <View style={{ width: u(SIZE), height: u(SIZE), alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: u(SIZE), height: u(SIZE) }, m.runs && p === null ? breathe() : null]}>
            <Ring tone={tone} p={p} />
          </Animated.View>
          <View style={{ opacity: tells ? 0.5 : 1 }}><Icon e={m.icon} size={IC.xl} color={T.ink} /></View>
          {pad ? <PadGlyph btn="a" size={18} style={{ position: 'absolute', left: u(-7), top: u(-7) }} /> : null}
        </View>
        {small ? null : <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={font('lg', '800', { color: RAW.white })}>{m.word}</Text>
          {m.gain ? <Text numberOfLines={2} style={font('sm', '700', { color: T.mint })}>{`+ ${m.gain}`}</Text> : null}
          {m.loss ? <Text numberOfLines={2} style={font('sm', '700', { color: T.dangerSoft })}>{`− ${m.loss}`}</Text> : null}
          {m.notes?.map((n) => (
            <View key={n.text} style={{ flexDirection: 'row', alignItems: 'center', gap: u(4) }}>
              {n.icon ? <Icon e={n.icon} size="xs" color={GOOD.has(n.icon) ? T.mint : PAL.cream} /> : null}
              <Text numberOfLines={2} style={font('sm', '700', { color: GOOD.has(n.icon) ? T.mint : PAL.cream, flexShrink: 1 })}>{n.text}</Text>
            </View>
          ))}
          {m.left > 1 ? <View accessibilityLabel={t('{0} more after this', m.left)} style={{ flexDirection: 'row', gap: u(4), marginTop: u(3) }}>{Array.from({ length: Math.min(5, m.left) }, (_, i) => <View key={i} style={{ width: u(5), height: u(5), borderRadius: u(3), backgroundColor: A.white(0.6) }} />)}</View> : null}
        </View>}
      </View>
      {c ? <ChatStage c={c} offer={!!m.gain} /> : null}
      {m.going && box.w ? <EdgeSpin w={box.w} h={box.h} rad={rad} tone={tone} inset={small ? 0 : BORDER} /> : null}
    </Pressable>
  );
}

/** What stands on a thing: its pill, and beside it the running chat as a circle while the pill is something to ask them for. */
export function MarkRow({ m, onUp, ...pill }: Parameters<typeof MarkPill>[0] & { onUp?: () => void }) {
  const asks = asksFor(m);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
      {asks ? <Animated.View key="chat" style={shrinkIn}><ChatDot c={m.chat!} /></Animated.View> : null}
      {m.stay && onUp ? <StayDot m={m.stay} onPress={onUp} /> : null}
      <Animated.View key={m.id} style={[pop(), { flexShrink: 1 }]}><MarkPill m={asks ? { ...m, chat: null } : m} {...pill} /></Animated.View>
    </View>
  );
}

const useShown = () => useGame((x) => x.started && x.screen === 'none' && !x.s.result && !x.s.travel && !x.overview && !x.tip && !x.departFx && !x.arriveFx && !x.paused());
/** A right click on the pill is one on the city: it does what the pill says, with no browser menu. */
const rightClick = (act: () => void) => (Platform.OS === 'web' ? { onContextMenu: (e: Event) => e.preventDefault(), onMouseDown: (e: MouseEvent) => { if (e.button === 2) act(); } } : null) as object | null;
/** Pinned to its thing over the moving city. */
export function CityMark(p: Plates) { return useShown() ? <Pinned {...p} /> : null; }
/** `plates`: the console's two corner plates on a wide screen (screen points): how far each reaches in, and down. */
type Plates = { width: number; /** Where the top bar ends. */ hud: number; plates?: { w: number; h: number } | null };
function Pinned({ width, hud, plates }: Plates) {
  const g = useGameObj();
  const m = useGame((x) => { const k = x.shown(); return k ? { ...viewOf(k), hover: !!k.hover, full: x.pillFull(k), runsNow: running(k) } : null; });
  const [held, setHeld] = useState(false), beside = useViewport().height < PILL_BESIDE;
  const [at, setAt] = useState<{ x: number; y: number; below?: boolean; tail?: number; /** You on screen. */ me: Box; beside: boolean; hunters: Box[]; /** "Spotted! Run!" is up. */ sign: boolean } | null>(null);
  const slot = useRef<Slot>('home');
  const [box, setBox] = useState({ w: 0, h: 0 });
  // A new thing's pill starts let go: the old one left without its "hover out".
  const id = m?.id;
  useEffect(() => { setHeld(false); slot.current = 'home'; }, [id]);
  // The city moves under it every frame; nothing re-renders while it stands still.
  useEffect(() => {
    let raf = 0, was = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const k = g.shown(), p = k && g.markAt(k), c = g.slotBox, me = g.meBox(), by = !!k && !p?.below && (running(k) || (beside && !k.hover && !k.far)), hunters = p ? g.hunterBoxes() : [], sign = g.signUp(), spot = (b: Box) => `${Math.round(b.x / 4)},${Math.round(b.y / 4)}`, key = p ? `${Math.round(p.x)},${Math.round(p.y)},${p.below ? 1 : 0},${Math.round(p.tail ?? p.x)},${c ? `${c.w},${c.bottom}` : ''},${Math.round(me.x)},${Math.round(me.y)},${by ? 1 : 0},${hunters.map(spot).join(';')},${sign ? 1 : 0}` : '';
      if (key !== was) { was = key; setAt(p && { ...p, me, beside: by, hunters, sign }); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [g, beside]);
  // Speech bubbles keep clear of the pill: whoever you talk to must be readable (decision 219).
  const cover = useRef<Box | null>(null);
  useEffect(() => { g.view.pill = cover.current; });
  useEffect(() => () => { g.view.pill = null; }, [g]);
  cover.current = null;
  if (!m || !at) return null;
  // Screen points from here on: always whole on the city, between the top bar and the dock.
  const tail = u(12), edge = u(8), v = g.view;
  // A low screen, or a step under way: beside you, on the side away from the thing, so you and the thing both stay in view.
  const you = at.me, mx = you.x + you.w / 2, me = at.beside ? you : null, side = Math.round(box.w / 2 + you.w / 2 + edge);
  const right = !!me && (at.x < mx ? mx + side + box.w / 2 <= width - edge : mx - side - box.w / 2 < edge);
  const x1 = me ? mx + (right ? side : -side) : Math.max(edge + box.w / 2, Math.min(width - edge - box.w / 2, at.x));
  // `y`: the pill's tip. Below a room the pill hangs from it, elsewhere it stands on its thing.
  const y = at.below ? Math.max(v.top + edge, Math.min(v.bottom - edge - tail - box.h, at.y)) : Math.max(v.top + box.h + tail + edge, Math.min(v.bottom - edge, at.y));
  const top0 = me ? Math.max(v.top + edge, Math.min(v.bottom - edge - box.h, you.y + you.h / 2 - box.h / 2)) : at.below ? y + tail : y - tail - box.h;
  // Anywhere else it steps off you: your head and body are never under it (hacking audit, 3).
  const off = me || at.below || m.hover ? { x: x1 - box.w / 2, y: top0 } : clearOfMe({ x: x1 - box.w / 2, y: top0, w: box.w, h: box.h }, you, width, v.top + edge, v.bottom - edge, edge, at.x >= mx);
  const x0 = off.x + box.w / 2, topAt = off.y, moved = !!me || Math.abs(topAt - top0) > 1;
  // The corner plates lie over the city: a pill up there moves between them, or under them where that is too narrow.
  const under = !!plates && topAt < plates.h + edge, gap = under ? width - 2 * plates.w - 2 * edge : 0;
  const lo = under && gap >= box.w ? plates.w + edge : 0, xk = lo ? Math.max(lo + box.w / 2, Math.min(width - lo - box.w / 2, x0)) : x0;
  const top = under && !lo && (x0 - box.w / 2 < plates.w + edge || x0 + box.w / 2 > width - plates.w - edge) ? plates.h + edge : topAt;
  // What stands in the slot under the bar (a card, a headline, a line) and the pill are both to be read: the pill moves beside it, or waits until it has gone.
  const left = besideCard({ x: xk - box.w / 2, y: top, w: box.w, h: box.h }, g.slotBox, width, edge);
  // A hunter with a sign is never under it: it stands aside, or waits (chase audit, problem 2).
  const unit = g.view.tw / 64, room = { x: edge, y: Math.max(v.top, plates ? plates.h : 0) + edge, w: width - 2 * edge, h: v.bottom - Math.max(v.top, plates ? plates.h : 0) - 2 * edge };
  const spot = left === null || !at.hunters.length ? null : dodge({ x: left, y: top, w: box.w, h: box.h }, at.hunters, you, { x: at.x, under: at.y + 44 * unit }, room, edge, slot.current);
  if (spot) slot.current = spot.slot;
  const alarm = at.sign && meets({ x: spot ? spot.x : left ?? xk, y: spot ? spot.y : top, w: box.w, h: box.h }, { x: width / 2 - u(155), y: hud, w: u(310), h: u(66) }, 0);
  // Under the "Spotted! Run!" sign it waits too, until the sign has gone.
  const aside = !!spot && spot.slot !== 'home', hidden = left === null || alarm || (at.hunters.length > 0 && !spot);
  const x = hidden ? xk : (spot ? spot.x : left) + box.w / 2, py = spot ? spot.y : top, seen = !!box.w && !hidden;
  if (seen) cover.current = { x: x - box.w / 2, y: py, w: box.w, h: box.h };
  const to = at.tail ?? at.x, tx = Math.max(x - box.w / 2 + u(at.tail === undefined ? 24 : 14), Math.min(x + box.w / 2 - u(at.tail === undefined ? 24 : 14), to));
  // Over what the mouse points at it only tells: the mouse goes on to the city under it (or the mark would vanish under it).
  const small = m.runsNow || (!m.full && !held);
  const touch = m.hover || m.tells || hidden ? 'none' : 'box-none', press = () => { if (!g.takeShown()) g.act(); };
  return (
    <View pointerEvents={touch} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: tx - u(1.5), top: at.below ? y : y - tail, width: u(3), height: tail, borderRadius: u(2), backgroundColor: m.tells ? FAINT : SEEN_TONE[m.seen], opacity: seen && !moved && !aside && (at.tail !== undefined || Math.abs(at.x - x) <= box.w / 2) ? 1 : 0 }} />
      <View pointerEvents={touch} {...rightClick(() => g.tap(at.x, at.y, 'interact'))} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Math.abs(w - box.w) > 0.5 || Math.abs(h - box.h) > 0.5) setBox({ w, h }); }}
        style={[{ position: 'absolute', left: x - box.w / 2, top: py, maxWidth: Math.min(width - edge * 2, u(330)), minWidth: at.tail === undefined || small ? undefined : u(245), opacity: seen ? 1 : 0 }, Platform.OS === 'web' ? ({ width: 'max-content' } as never) : null]}>
        <MarkRow m={m} small={small} onHold={setHeld} onPress={press} onUp={() => g.getUp()} />
      </View>
    </View>
  );
}
