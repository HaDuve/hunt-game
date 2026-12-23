// Wanted level as red neon stars (#61): lit stars glow in the one danger red, the rest are dim outlines.
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { A, DOLL, T, u } from './theme';
import { StarLamps } from './hudLook';
import { starPoints, starViews } from './debrief';

export function WantedStars({ wanted, size = 11, next }: { wanted: number; size?: number; next?: boolean }) {
  if (DOLL) return <StarLamps wanted={wanted} size={size} next={next} />;
  const pad = Math.round(size * 0.35), box = size + pad * 2, pts = starPoints(size);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {starViews(wanted).map((s, i) => (
        <Svg key={i} width={u(box)} height={u(box)} viewBox={`${-pad} ${-pad} ${box} ${box}`}>
          {s.glow ? <Polygon points={pts} fill="none" stroke={T.danger} strokeWidth={size * 0.5} strokeOpacity={0.22} strokeLinejoin="round" /> : null}
          <Polygon points={pts} fill={s.lit ? T.danger : 'none'} fillOpacity={s.lit ? 0.9 : 0} stroke={s.lit ? T.dangerPale : A.danger(next && i === wanted ? 1 : 0.35)} strokeWidth={s.lit ? 1 : 1.2} strokeLinejoin="round" />
        </Svg>
      ))}
    </View>
  );
}
