// The districts on a city map, as things you can point at (interactability pass, Dec 2026): hover (or a long press, or
// the controller ring) shows the district's card, lore and what's there for you right now; a press can set a waypoint at
// the exact spot pressed. Laid over the map's SVG, box for box, so the art stays one drawing.
import { useState } from 'react';
import { GestureResponderEvent, Platform, View, ViewStyle } from 'react-native';
import { CITY, districtTags, kindOf } from '../../../src/survival/city';
import { DISTRICT_LORE } from '../../../src/survival/lore';
import { planRect, pressFraction } from './mapGeom';
import { Press } from './focus';
import type { HintBody } from './hint';
import { u } from './theme';
import { t } from '../../../src/survival/i18n';

/** What the card says about one district right now. */
export type DistrictNow = { here?: boolean; hunters?: number; nemesis?: boolean; signal?: boolean; rumour?: boolean; exit?: boolean; friends?: boolean; fresh?: boolean; pin?: boolean };
export function districtCard(id: number, now: DistrictNow, pick?: string): HintBody {
  const c = CITY[id], k = kindOf(c.key);
  const rows: [string, string][] = [['star', c.edge], ...districtTags(c).map((tm) => [tm.icon, tm.label] as [string, string])];
  if (now.here) rows.push(['pin', t('You are here')]);
  if (now.hunters !== undefined) rows.push(['eye', now.hunters ? t('{0} hunter{1} seen here', now.hunters, now.hunters > 1 ? 's' : '') : t('No hunters seen here')]);
  if (now.nemesis) rows.push(['skull', t('Your nemesis patrols here')]);
  if (now.signal) rows.push(['signal', t('A shard signal: sweep the circle')]);
  else if (now.rumour) rows.push(['signal', t('Rumours of a shard here')]);
  if (now.exit) rows.push(['door', t('The backdoor out is here')]);
  if (now.friends) rows.push(['star', t('Friends of yours live here')]);
  if (now.fresh) rows.push(['bulb', t('New: never run here before')]);
  if (pick) rows.push(['compass', pick]);
  return { title: c.name, sub: k?.blurb ?? c.blurb, icon: c.icon, tone: c.color, text: DISTRICT_LORE[c.key], rows };
}

/** `W`×`H`: the map's viewBox; `fit`: the SVG letterboxes inside its box (preserveAspectRatio meet). */
export function MapHotspots({ W, H, card, onPick, level }: { W: number; H: number; card: (id: number) => HintBody; onPick?: (id: number, fx: number, fy: number) => void; level?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box ? CITY.map((c) => {
        const rect = planRect(c.id, W, H, box.w, box.h);
        const pick = (e?: GestureResponderEvent) => {
          if (!onPick) return;
          const f = pressFraction(e, rect, Platform.OS === 'web');
          onPick(c.id, f.x, f.y);
        };
        return (
          <Press key={c.id} accessibilityRole={onPick ? 'button' : 'text'} accessibilityLabel={onPick ? t('{0}: set a waypoint', c.name) : c.name} tip={card(c.id)} level={level} noFocus={!onPick} noScale
            sound={onPick ? 'confirm' : 'none'} onPress={(e) => pick(e)} padPress={() => pick()}
            style={(st) => [{ position: 'absolute', ...rect, borderRadius: u(4), borderWidth: 1.5, borderColor: (st as { hovered?: boolean }).hovered ? c.color : 'transparent', backgroundColor: (st as { hovered?: boolean }).hovered ? `${c.color}18` : 'transparent' },
              Platform.OS === 'web' ? ({ cursor: onPick ? 'crosshair' : 'help', transitionProperty: t('border-color, background-color'), transitionDuration: '140ms' } as unknown as ViewStyle) : null, { boxShadow: (st as { hovered?: boolean }).hovered ? `0 0 14px ${c.color}55` : undefined } as ViewStyle]} />
        );
      }) : null}
    </View>
  );
}
