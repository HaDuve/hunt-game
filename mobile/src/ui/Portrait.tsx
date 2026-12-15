// A portrait drawn by the game's own figure code (decisions 80, 82), through the Skia 2D bridge.
import { useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Picture } from '@shopify/react-native-skia';
import { drawPortrait, Look } from '../../../src/survival/render';
import type { Appearance } from '../../../src/survival/meta';
import { Skia2D, recordFrame } from '../canvas/skia2d';
import { skiaEnv } from './GameCanvas';

export default function Portrait({ look, app, nemesis, w, h, radius = 12, ring }: { look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string }) {
  const pic = useMemo(() => recordFrame(skiaEnv, new Skia2D(skiaEnv), w, h, (c) => drawPortrait(c, w, h, look, app, { nemesis })), [look, app, nemesis, w, h]);
  return (
    <View style={{ width: w, height: h, borderRadius: radius, overflow: 'hidden', boxShadow: ring }}>
      <Canvas style={{ width: w, height: h }}><Picture picture={pic} /></Canvas>
    </View>
  );
}
