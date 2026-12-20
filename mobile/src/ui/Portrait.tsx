// A portrait drawn by the game's own figure code (decisions 80, 82), through the Skia 2D bridge.
import { useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Group, LinearGradient, Mask, Picture, Rect, vec } from '@shopify/react-native-skia';
import { drawPortrait, Look } from '../../../src/survival/render';
import type { Appearance } from '../../../src/survival/meta';
import { Skia2D, recordFrame } from '../canvas/skia2d';
import { skiaEnv } from './GameCanvas';
import { RAW } from './theme';

export default function Portrait({ look, app, nemesis, w, h, radius = 12, ring, bare, full, fade, hood }: { look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string; bare?: boolean; full?: boolean; fade?: boolean; hood?: string }) {
  const pic = useMemo(() => recordFrame(skiaEnv, new Skia2D(skiaEnv), w, h, (c) => drawPortrait(c, w, h, look, app, { nemesis, bare, full, hood })), [look, app, nemesis, w, h, bare, full, hood]);
  return (
    <View style={{ width: w, height: h, borderRadius: radius, overflow: 'hidden', boxShadow: ring }}>
      <Canvas style={{ width: w, height: h }}>
        {fade ? (
          // Fades out to the left and bottom (the end screen's art, decision 92).
          <Mask mask={<Rect x={0} y={0} width={w} height={h}><LinearGradient start={vec(0, 0)} end={vec(w, 0)} colors={[RAW.x00000000, RAW.x000000ff]} positions={[0.05, 0.55]} /></Rect>}>
            <Mask mask={<Rect x={0} y={0} width={w} height={h}><LinearGradient start={vec(0, h)} end={vec(0, 0)} colors={[RAW.x00000000, RAW.x000000ff]} positions={[0, 0.4]} /></Rect>}>
              <Group><Picture picture={pic} /></Group>
            </Mask>
          </Mask>
        ) : <Picture picture={pic} />}
      </Canvas>
    </View>
  );
}
