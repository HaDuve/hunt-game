// The metro's next stops, over the pill on a ride: the one coming up in bright, the two after it dimmed, so staying on is
// no blind bet. The line runs in from the left and fills in amber, the colour of your own trip, until the doors open.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { CITY } from '../../../src/survival/city';
import { t } from '../../../src/survival/i18n';
import { MAP_INK } from './mapInk';
import { T, r, u, word } from './theme';
import { useGameObj } from './useGame';

/** How much of this trip (on the metro: of this leg) is behind you, 0..1, kept up with every display frame. */
export function useTripShare() {
  const g = useGameObj();
  const now = () => { const tr = g.s.travel; return tr ? Math.round(Math.min(1, Math.max(0, (g.s.t - tr.depart) / (tr.arrive - tr.depart))) * 1000) / 1000 : 1; };
  const [f, setF] = useState(now);
  useEffect(() => {
    let id = 0;
    const loop = () => { setF(now()); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps
  return f;
}
const DOT = { next: 16, later: 10 }, LINE = 4;
/** The leg you are on: the line into the next stop. */
function Leg() {
  const f = useTripShare();
  return (
    <View style={{ flex: 1, height: u(LINE), backgroundColor: MAP_INK.metro }}>
      <View style={{ width: `${f * 100}%`, height: '100%', backgroundColor: T.amber }} />
    </View>
  );
}
export function StopList({ stops }: { stops: number[] }) {
  const line = <View style={{ flex: 1, height: u(LINE), backgroundColor: MAP_INK.metro, opacity: 0.35 }} />;
  return (
    <View accessible accessibilityLabel={t('Next stops: {0}', stops.map((d) => CITY[d].name).join(', '))} style={{ flexDirection: 'row', alignSelf: 'stretch', paddingHorizontal: u(8) }}>
      {stops.map((d, i) => {
        const next = !i, size = u(next ? DOT.next : DOT.later);
        return (
          <View key={i} style={{ flex: next ? 1.3 : 1, minWidth: 0, alignItems: 'center', gap: u(3) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', height: u(DOT.next) }}>
              {next ? <Leg /> : line}
              <View style={{ width: size, height: size, borderRadius: r.pill, borderWidth: u(next ? 3 : 2), borderColor: next ? T.amber : MAP_INK.metro, backgroundColor: next ? MAP_INK.metro : T.sheet, opacity: next ? 1 : 0.6 }} />
              {line}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={word(next ? 'lg' : 'sm', next ? '800' : '700', { color: next ? T.ink : T.ink2, textAlign: 'center', paddingHorizontal: u(3) })}>{CITY[d].name}</Text>
          </View>
        );
      })}
    </View>
  );
}
