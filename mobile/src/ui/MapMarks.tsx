// Every icon on a city map explains itself (QA, Dec 2026): hover it with a mouse, long-press it with a finger, or rest the
// controller ring on it, and a card says what it is. Laid over the map's SVG like MapHotspots, one small spot per icon,
// so the art stays one drawing. Hover answers only in mouse mode (decision on control modes); a tap on a map you can set
// waypoints on still sets one, on the icon's spot, so the icons never get in the way of the GPS.
import { useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import { BARRIERS, CITY, type Barrier } from '../../../src/survival/city';
import { barrierMid, hqOnMap, mapCentre, metroStations, plateAt, tagSpots } from './CityPlan';
import { mapFit, planAt, planBox } from './mapGeom';
import { MAP_INK as K } from './mapInk';
import { feel } from './feel';
import { RING, useFocusable } from './focus';
import { useHint, type HintBody } from './hint';
import { T } from './theme';
import { t, localize } from '../../../src/survival/i18n';

/** One icon on the map: its centre in the map's viewBox, its radius there (or a box), its card and a spoken label.
 *  `d`: the district it sits in, so a press can set a waypoint on it. `pad`: a controller ring stop. */
export type MapMark = { key: string; x: number; y: number; r?: number; w?: number; h?: number; label: string; card: HintBody; d?: number; pad?: boolean; };

/** Smallest spot a finger or cursor gets, in screen points, whatever the icon's size. */
export const MARK_MIN = 18;

/** A mark's rectangle in a boxW×boxH box showing the W×H map. */
export function markRect(m: Pick<MapMark, 'x' | 'y' | 'r' | 'w' | 'h'>, W: number, H: number, boxW: number, boxH: number) {
  const { k, ox, oy } = mapFit(W, H, boxW, boxH);
  const w = Math.max(MARK_MIN, (m.w ?? (m.r ?? 6) * 2) * k), h = Math.max(MARK_MIN, (m.h ?? (m.r ?? 6) * 2) * k);
  return { left: ox + m.x * k - w / 2, top: oy + m.y * k - h / 2, width: w, height: h };
}

/** A mark's spot as 0..1 across its district's plan (for a waypoint on it). */
export function markOnPlan(m: MapMark, W: number, H: number) {
  if (m.d === undefined) return null;
  const o = planAt(m.d, W, H), b = planBox(m.d, W, H);
  return { x: Math.max(0, Math.min(1, (m.x - o.x) / b.w)), y: Math.max(0, Math.min(1, (m.y - o.y) / b.h)) };
}

function Mark({ m, rect, W, H, onPick, onAim, level }: { m: MapMark; rect: ReturnType<typeof markRect>; W: number; H: number; onPick?: (id: number, fx: number, fy: number) => void; onAim?: (id: number) => void; level?: number }) {
  const hint = useHint(m.card);
  const spot = onPick ? markOnPlan(m, W, H) : null;
  const pick = () => { if (!spot || m.d === undefined || !onPick) return false; feel.press('confirm'); onPick(m.d, spot.x, spot.y); return true; };
  const f = useFocusable({ press: () => { if (m.key === 'pin' && m.d !== undefined && onAim) { feel.press('confirm'); onAim(m.d); } else pick(); }, disabled: !m.pad, level, tip: m.card, info: !spot });
  const setRef = (n: unknown) => { hint.ref.current = n; f.ref.current = n; };
  const tone = typeof m.card === 'string' ? T.cyan : m.card.tone ?? T.cyan;
  return (
    <Pressable ref={setRef as never} accessibilityRole={spot ? 'button' : 'text'} accessibilityLabel={m.label} accessibilityHint={spot ? t('Sets a waypoint here') : t('Shows what this means')}
      onHoverIn={hint.hoverIn} onHoverOut={hint.hoverOut}
      onPress={() => { if (!pick()) hint.toggle(); }} onLongPress={() => hint.touch()}
      style={(st) => {
        const on = (st as { hovered?: boolean }).hovered;
        return [{ position: 'absolute', ...rect, borderRadius: 999, borderWidth: 1.5, borderColor: on ? tone : 'transparent', backgroundColor: on ? `${tone}22` : 'transparent' },
          Platform.OS === 'web' ? ({ cursor: spot ? 'crosshair' : 'help', transitionProperty: 'border-color, background-color', transitionDuration: '120ms' } as unknown as ViewStyle) : null, f.focused && RING];
      }} />
  );
}

/** The marks over a W×H map. Put it after MapHotspots so an icon wins over the district under it. */
export function MapMarks({ W, H, marks, onPick, onAim, level }: { W: number; H: number; marks: MapMark[]; onPick?: (id: number, fx: number, fy: number) => void; /** Ⓐ on your waypoint: the cursor to move it with. */ onAim?: (id: number) => void; level?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box ? marks.map((m) => <Mark key={m.key} m={m} rect={markRect(m, W, H, box.w, box.h)} W={W} H={H} onPick={onPick} onAim={onAim} level={level} />) : null}
    </View>
  );
}

// ---------- the cards: what each icon is ----------

const BARRIER_CARD: Record<Barrier, { title: string; text: string }> = localize({
  canal: { title: 'Canal', text: 'Deep water between these two districts. No bridge: go round by another road or take the metro.' },
  rail: { title: 'Rail cut', text: 'Fenced tracks between these two districts. No crossing: go round by another road or take the metro.' },
  highway: { title: 'Expressway', text: 'Eight lanes of traffic between these two districts. No crossing on foot: go round by another road or take the metro.' },
});
const TAG_TEXT: Record<string, string> = localize({
  blackout: 'Few street lamps. At night the dark hides you, and hides them.',
  bulb: 'Bright all night. Easy to see, easy to be seen.',
  shield: 'More hunters walk these streets than anywhere else.',
});
export const MARK_CARD = {
  start: (name: string, time?: string): HintBody => ({ title: t('Start point'), sub: t('You drop into {0}', name), icon: 'pin', tone: T.amber, text: t('Where your run begins: the exact street you step out on when you deploy.'), rows: time ? [['sun', t('Drop time {0}', time)]] : undefined }),
  you: (name: string): HintBody => ({ title: t('You'), sub: t('Hacker position · {0}', name), icon: 'hacker', tone: T.amber, text: t('Where you are right now. The pin’s tip is your exact spot.') }),
  riding: (to: string): HintBody => ({ title: t('You, on the move'), sub: t('Heading to {0}', to), icon: 'hacker', tone: T.amber, text: t('Where you are on the trip. You step out at the gold pin.') }),
  station: (name: string): HintBody => ({ title: t('Metro station'), sub: name, icon: 'metro', tone: K.metro, text: t('Ride the pale line to any other district with a station. Quicker than walking the roads.') }),
  barrier: (kind: Barrier, a: string, b: string): HintBody => ({ title: BARRIER_CARD[kind].title, sub: t('{0} ⟷ {1}: no way across', a, b), icon: 'fence', tone: T.ink2, text: BARRIER_CARD[kind].text }),
  shut: (a: string, b: string, till: string): HintBody => ({ title: t('Road shut'), sub: t('{0} ⟷ {1}: opens at {2}', a, b, till), icon: '🚧', tone: T.danger, text: t('A speedhunt is on. Until it ends, no road, metro or van leaves any district.') }),
  tag: (icon: string, label: string, name: string): HintBody => ({ title: label, sub: name, icon, tone: icon === 'shield' ? T.danger : T.ink, text: TAG_TEXT[icon] }),
  nemesis: (name: string, who: string): HintBody => ({ title: who, sub: t('Your nemesis · patrols {0}', name), icon: 'skull', tone: T.coral, text: t('The hunter who caught you before starts the run here. They remember how you play.') }),
  friends: (name: string): HintBody => ({ title: t('Friends live here'), sub: name, icon: 'star', tone: T.mint, text: t('Contacts you made on earlier runs. They can hide you, feed you or point the way.') }),
  fresh: (name: string): HintBody => ({ title: t('New district'), sub: name, icon: 'bulb', tone: T.cyan, text: t('You have never run here before. Unlocked for this run.') }),
  signal: (name: string): HintBody => ({ title: t('Shard signal'), sub: name, icon: 'shard', tone: T.cyan, text: t('A shard is somewhere inside this circle. Sweep it to find it.') }),
  rumour: (name: string): HintBody => ({ title: t('Shard rumour'), sub: name, icon: 'shard', tone: T.cyan, text: t('Word on the street says there’s a shard in this district. Ask around to narrow it down.') }),
  exit: (name: string, when: string, key: boolean): HintBody => ({ title: t('Backdoor'), sub: `${name} · ${when}`, icon: 'door', tone: T.mint, text: key ? t('You have the whole key. Reach this door unseen to escape the city.') : t('Your way out. You still need the whole key to go through.') }),
  area: (name: string, when: string): HintBody => ({ title: t('Backdoor area'), sub: `${name} · ${when}`, icon: 'door', tone: T.mint, text: t('The backdoor is somewhere inside this circle. Walk its streets until you see it.') }),
  /** `coming`: a caught hacker on the way there; `car`: in the car, not on foot. `cells`: who sits in there. */
  hq: (name: string, coming: string | null = null, car = false, cells: readonly string[] = []): HintBody => ({ title: t('Hunters’ HQ'), sub: name, icon: '🏢', tone: T.danger, text: t('They start here, eat and rest here, and lock up every hacker they catch.'),
    rows: [...(coming ? [[car ? '🚘' : 'walk', t('On the way to the cells: {0}', coming)] as [string, string]] : []), ...(cells.length ? [['lock', t('In the cells: {0}', cells.join(', '))] as [string, string]] : [])] }),
  goal: (icon: string): HintBody => ({ title: t('GPS goal'), sub: { '🚗': t('A lift'), '🏠': t('Safehouse'), '🛋️': t('A couch for the night') }[icon] ?? t('Where you’re headed'), icon, tone: T.amber, text: t('Where your GPS is taking you. Follow the gold trail on the street.') }),
  pin: (name: string): HintBody => ({ title: t('Waypoint'), sub: name, icon: 'pin', tone: T.amber, text: t('The spot you marked. Your GPS routes you here. Clear it under the map.') }),
  from: (name: string): HintBody => ({ title: t('Set off from'), sub: name, icon: 'pin', tone: T.mint, text: t('Where this trip began.') }),
  to: (name: string): HintBody => ({ title: t('Arrival'), sub: name, icon: 'compass', tone: T.cyan, text: t('Where you’ll step out when the trip ends.') }),
} as const;

/** The marks every city map shares: metro stations, barriers, each district's "how it plays" glyphs and, with a card for it, its name plate. */
export function baseMarks(W: number, H: number, plate: ((id: number) => HintBody) | null, pad = false, hq?: HintBody): MapMark[] {
  const out: MapMark[] = [];
  for (const c of CITY) { const p = hqOnMap(c.id, W, H); if (p) out.push({ key: 'hq', ...p, label: t('Hunters’ HQ in {0}', c.name), card: hq ?? MARK_CARD.hq(c.name), d: c.id, pad: true }); }
  for (const p of metroStations(W, H)) out.push({ key: `st${p.id}`, x: p.x, y: p.y, r: 6.2, label: t('Metro station, {0}', CITY[p.id].name), card: MARK_CARD.station(CITY[p.id].name), d: p.id, pad });
  for (const b of BARRIERS) { const p = barrierMid(b.a, b.b, W, H); out.push({ key: `ba${b.a}-${b.b}`, x: p.x, y: p.y, r: 5.2, label: t('{0} between {1} and {2}', BARRIER_CARD[b.kind].title, CITY[b.a].name, CITY[b.b].name), card: MARK_CARD.barrier(b.kind, CITY[b.a].name, CITY[b.b].name), pad }); }
  for (const c of CITY) {
    const o = mapCentre(c.id, W, H);
    for (const tm of tagSpots(c.id, W, H)) out.push({ key: `tg${c.id}${tm.icon}`, x: o.x + tm.x, y: o.y + tm.y, r: tm.r, label: `${c.name}: ${tm.label}`, card: MARK_CARD.tag(tm.icon, tm.label, c.name), d: c.id });
    if (!plate) continue;
    const pl = plateAt(c.id, W, H);
    out.push({ key: `pl${c.id}`, x: o.x + pl.x, y: o.y + pl.y, w: pl.w, h: pl.h, label: t('District: {0}', c.name), card: plate(c.id) });
  }
  return out;
}
