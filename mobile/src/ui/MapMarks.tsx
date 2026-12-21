// Every icon on a city map explains itself (QA, Dec 2026): hover it with a mouse, long-press it with a finger, or rest the
// controller ring on it, and a card says what it is. Laid over the map's SVG like MapHotspots, one small spot per icon,
// so the art stays one drawing. Hover answers only in mouse mode (decision on control modes); a tap on a map you can set
// waypoints on still sets one, on the icon's spot, so the icons never get in the way of the GPS.
import { useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import { BARRIERS, CITY, type Barrier } from '../../../src/survival/city';
import { barrierMid, mapCentre, metroStations, plateAt, tagSpots } from './CityPlan';
import { mapFit, planAt, planBox } from './mapGeom';
import { MAP_INK as K } from './mapInk';
import { feel } from './feel';
import { RING, useFocusable } from './focus';
import { HINT, useHint, type HintBody } from './hint';
import { T } from './theme';

/** One icon on the map: its centre in the map's viewBox, its radius there (or a box), its card and a spoken label.
 *  `d`: the district it sits in, so a press can set a waypoint on it. `pad`: a controller ring stop. */
export type MapMark = { key: string; x: number; y: number; r?: number; w?: number; h?: number; label: string; card: HintBody; d?: number; pad?: boolean };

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

function Mark({ m, rect, W, H, onPick, level }: { m: MapMark; rect: ReturnType<typeof markRect>; W: number; H: number; onPick?: (id: number, fx: number, fy: number) => void; level?: number }) {
  const hint = useHint(m.card);
  const spot = onPick ? markOnPlan(m, W, H) : null;
  const pick = () => { if (!spot || m.d === undefined || !onPick) return false; feel.press('confirm'); onPick(m.d, spot.x, spot.y); return true; };
  const f = useFocusable({ press: () => { if (!pick()) hint.toggle(); }, disabled: !m.pad, level, tip: m.card });
  const setRef = (n: unknown) => { hint.ref.current = n; f.ref.current = n; };
  const tone = typeof m.card === 'string' ? T.cyan : m.card.tone ?? T.cyan;
  return (
    <Pressable ref={setRef as never} accessibilityRole={spot ? 'button' : 'text'} accessibilityLabel={m.label} accessibilityHint={spot ? 'Sets a waypoint here' : 'Shows what this means'}
      onHoverIn={() => hint.hoverIn(HINT.infoHoverMs)} onHoverOut={hint.hoverOut}
      onPress={() => { if (!pick()) hint.toggle(); }} onLongPress={() => hint.touch()}
      style={(st) => {
        const on = (st as { hovered?: boolean }).hovered;
        return [{ position: 'absolute', ...rect, borderRadius: 999, borderWidth: 1.5, borderColor: on ? tone : 'transparent', backgroundColor: on ? `${tone}22` : 'transparent' },
          Platform.OS === 'web' ? ({ cursor: spot ? 'crosshair' : 'help', transitionProperty: 'border-color, background-color', transitionDuration: '120ms' } as unknown as ViewStyle) : null, f.focused && RING];
      }} />
  );
}

/** The marks over a W×H map. Put it after MapHotspots so an icon wins over the district under it. */
export function MapMarks({ W, H, marks, onPick, level }: { W: number; H: number; marks: MapMark[]; onPick?: (id: number, fx: number, fy: number) => void; level?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box ? marks.map((m) => <Mark key={m.key} m={m} rect={markRect(m, W, H, box.w, box.h)} W={W} H={H} onPick={onPick} level={level} />) : null}
    </View>
  );
}

// ---------- the cards: what each icon is ----------

const BARRIER_CARD: Record<Barrier, { title: string; text: string }> = {
  canal: { title: 'Canal', text: 'Deep water between these two districts. No bridge: go round by another road or take the metro.' },
  rail: { title: 'Rail cut', text: 'Fenced tracks between these two districts. No crossing: go round by another road or take the metro.' },
  highway: { title: 'Expressway', text: 'Eight lanes of traffic between these two districts. No crossing on foot: go round by another road or take the metro.' },
};
const TAG_TEXT: Record<string, string> = {
  blackout: 'Few street lamps. At night the dark hides you, and hides them.',
  bulb: 'Bright all night. Easy to see, easy to be seen.',
  shield: 'More hunters walk these streets than anywhere else.',
  hide: 'Few people about. Nobody to blend in with, and nobody to rat you out.',
};
export const MARK_CARD = {
  start: (name: string, time?: string): HintBody => ({ title: 'Start point', sub: `You drop into ${name}`, icon: 'pin', tone: T.amber, text: 'Where your run begins: the exact street you step out on when you deploy.', rows: time ? [['sun', `Drop time ${time}`]] : undefined }),
  you: (name: string): HintBody => ({ title: 'You', sub: `Hacker position · ${name}`, icon: 'hacker', tone: T.amber, text: 'Where you are right now. The pin’s tip is your exact spot.' }),
  riding: (to: string): HintBody => ({ title: 'You, on the move', sub: `Heading to ${to}`, icon: 'hacker', tone: T.amber, text: 'Where you are on the trip. You step out at the reticle.' }),
  station: (name: string): HintBody => ({ title: 'Metro station', sub: name, icon: 'metro', tone: K.metro, text: 'Ride the cyan line to any other district with a station. Quicker than walking the roads.' }),
  barrier: (kind: Barrier, a: string, b: string): HintBody => ({ title: BARRIER_CARD[kind].title, sub: `${a} ⟷ ${b}: no way across`, icon: 'fence', tone: T.ink2, text: BARRIER_CARD[kind].text }),
  tag: (icon: string, label: string, name: string): HintBody => ({ title: label, sub: name, icon, tone: icon === 'shield' ? T.danger : T.ink, text: TAG_TEXT[icon] }),
  nemesis: (name: string): HintBody => ({ title: 'Your nemesis', sub: `Patrols ${name}`, icon: 'skull', tone: T.coral, text: 'The hunter who caught you before starts the run here. They remember how you play.' }),
  friends: (name: string): HintBody => ({ title: 'Friends live here', sub: name, icon: 'star', tone: T.mint, text: 'Contacts you made on earlier runs. They can hide you, feed you or point the way.' }),
  fresh: (name: string): HintBody => ({ title: 'New district', sub: name, icon: 'bulb', tone: T.cyan, text: 'You have never run here before. Unlocked for this run.' }),
  signal: (name: string): HintBody => ({ title: 'Shard signal', sub: name, icon: 'signal', tone: T.cyan, text: 'A shard is somewhere inside this circle. Sweep it to find it.' }),
  rumour: (name: string): HintBody => ({ title: 'Shard rumour', sub: name, icon: 'signal', tone: T.cyan, text: 'Word on the street says there’s a shard in this district. Ask around to narrow it down.' }),
  exit: (name: string): HintBody => ({ title: 'Backdoor', sub: `The way out · ${name}`, icon: 'door', tone: T.mint, text: 'You have every shard. Reach this door unseen to escape the city.' }),
  rival: (who: string, c: string): HintBody => ({ title: who, sub: 'Other hacker · last ping', icon: 'ping', tone: c, text: 'Where the corp last pinged them. The mark fades as the ping gets old.' }),
  goal: (icon: string): HintBody => ({ title: 'GPS goal', sub: { '🚗': 'A lift', '🏠': 'Safehouse', '🛋️': 'A couch for the night' }[icon] ?? 'Where you’re headed', icon, tone: T.amber, text: 'Where your GPS is taking you. Follow the gold trail on the street.' }),
  pin: (name: string): HintBody => ({ title: 'Waypoint', sub: name, icon: 'pin', tone: T.amber, text: 'The spot you marked. Your GPS routes you here. Clear it under the map.' }),
  from: (name: string): HintBody => ({ title: 'Set off from', sub: name, icon: 'pin', tone: T.mint, text: 'Where this trip began.' }),
  to: (name: string): HintBody => ({ title: 'Arrival', sub: name, icon: 'compass', tone: T.cyan, text: 'Where you’ll step out when the trip ends.' }),
} as const;

/** The marks every city map shares: metro stations, barriers, each district's "how it plays" glyphs and its name plate. */
export function baseMarks(W: number, H: number, plate: (id: number) => HintBody, pad = false): MapMark[] {
  const out: MapMark[] = [];
  const stations = CITY.filter((c) => c.hasSubway);
  metroStations(W, H).forEach((p, i) => out.push({ key: `st${i}`, x: p.x, y: p.y, r: 6.2, label: `Metro station, ${stations[i].name}`, card: MARK_CARD.station(stations[i].name), d: stations[i].id, pad }));
  for (const b of BARRIERS) { const p = barrierMid(b.a, b.b, W, H); out.push({ key: `ba${b.a}-${b.b}`, x: p.x, y: p.y, r: 5.2, label: `${BARRIER_CARD[b.kind].title} between ${CITY[b.a].name} and ${CITY[b.b].name}`, card: MARK_CARD.barrier(b.kind, CITY[b.a].name, CITY[b.b].name), pad }); }
  for (const c of CITY) {
    const o = mapCentre(c.id, W, H);
    for (const t of tagSpots(c.id, W, H)) out.push({ key: `tg${c.id}${t.icon}`, x: o.x + t.x, y: o.y + t.y, r: t.r, label: `${c.name}: ${t.label}`, card: MARK_CARD.tag(t.icon, t.label, c.name), d: c.id });
    const pl = plateAt(c.id, W, H);
    out.push({ key: `pl${c.id}`, x: o.x + pl.x, y: o.y + pl.y, w: pl.w, h: pl.h, label: `District: ${c.name}`, card: plate(c.id) });
  }
  return out;
}
