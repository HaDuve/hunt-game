// A portrait of the figure (decisions 80, 82; #57): a cached off-screen snapshot of the real 3D figure on the spotlight backdrop,
// made on a headless expo-gl context (gl3d.ts). Until it arrives the lit backdrop breathes slowly; if it fails, the backdrop and frame show on their own.
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Easing, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { AlphaType, Canvas, ColorType, Group, Image as SkImageView, LinearGradient, Mask, Picture, Rect, Skia, vec, type SkImage } from '@shopify/react-native-skia';
import { Look, portraitBackdrop, portraitFrame } from '../../../src/survival/render';
import { PORTRAIT_PX, PortraitCache, portraitKey, portraitRequest } from '../../../src/survival/portrait3d';
import type { Appearance } from '../../../src/survival/meta';
import { Skia2D, recordFrame } from '../canvas/skia2d';
import { skiaEnv } from './GameCanvas';
import { has3D, renderPortraitNative } from './gl3d';
import { RAW, u } from './theme';

/** One snapshot per look, however many screens show it. `pending` holds the ones being drawn so a look is never rendered twice at once. */
const snaps = new PortraitCache<SkImage>();
const pending = new Map<string, Promise<SkImage | null>>();
const SCALE = 2, FADE_MS = 240;
function snapshot(req: ReturnType<typeof portraitRequest>, full: boolean, first: boolean): Promise<SkImage | null> {
  const hit = snaps.peek(req.key);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(req.key);
  if (!p) {
    const px = full ? PORTRAIT_PX.full : PORTRAIT_PX.head, w = px.w * SCALE, h = px.h * SCALE;
    p = renderPortraitNative(req.model, w, h, first).then((bytes) => {
      const img = bytes ? Skia.Image.MakeImage({ width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul }, Skia.Data.fromBytes(bytes), w * 4) : null;
      if (img) { snaps.renders++; snaps.put(req.key, img); } else snaps.fail(req.key);
      return img;
    }, () => { snaps.fail(req.key); return null; }).finally(() => pending.delete(req.key));
    pending.set(req.key, p);
  }
  return p;
}

/** `w` × `h` in design points: drawn at the Interface size's screen size, so it stays sharp. */
export default function Portrait({ look, app, nemesis, w: dw, h: dh, radius = 12, ring, bare, full, fade, hood, rim, cctv, unmasked, first }: { /** Drawn before the other faces on the screen: the picked one. */ first?: boolean; /** An officer with the helmet off. */ unmasked?: boolean; rim?: string; cctv?: boolean; look: Look; app?: Appearance; nemesis?: boolean; w: number; h: number; radius?: number; ring?: string; bare?: boolean; full?: boolean; fade?: boolean; hood?: string }) {
  const w = Math.round(u(dw)), h = Math.round(u(dh));
  // The request is memoised on what changes the figure; `st` records the snapshot (or its failure) for one key.
  const o = useMemo(() => ({ nemesis, bare, full, hood, rim, cctv, unmasked }), [nemesis, bare, full, hood, rim, cctv, unmasked]);
  const key = portraitKey(look, app, o);
  const req = useMemo(() => portraitRequest(look, app, o, has3D, snaps.failed), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [st, setSt] = useState<{ key: string; img: SkImage | null; failed: boolean }>(() => ({ key: req.key, img: req.source === '3d' ? snaps.peek(req.key) ?? null : null, failed: false }));
  useEffect(() => {
    if (req.source !== '3d') return;
    let live = true;
    const done = (i: SkImage | null) => { if (live) setSt({ key: req.key, img: i, failed: !i }); };
    snapshot(req, !!full, !!first).then(done, () => done(null));
    return () => { live = false; };
  }, [req.key, req.source, full]); // eslint-disable-line react-hooks/exhaustive-deps
  const img = st.key === req.key ? st.img : snaps.peek(req.key) ?? null;
  const back = useMemo(() => recordFrame(skiaEnv, new Skia2D(skiaEnv), w, h, (c) => portraitBackdrop(c, w, h, o, look)), [look, nemesis, w, h, bare]);
  // The person fades in; one who was already there is simply there. The backdrop breathes while they are on the way.
  const k = useSharedValue(img ? 1 : 0), wait = useSharedValue(1), there = !!img, gone = there || req.source !== '3d' || (st.key === req.key && st.failed);
  useEffect(() => { k.value = gone ? withTiming(1, { duration: FADE_MS }) : 0; wait.value = gone ? withTiming(1, { duration: FADE_MS }) : withRepeat(withTiming(0.55, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true); }, [gone, req.key, k, wait]);
  const frame = useMemo(() => recordFrame(skiaEnv, new Skia2D(skiaEnv), w, h, (c) => portraitFrame(c, w, h, look, o)), [look, nemesis, w, h, bare]);
  const body = <Group><Group opacity={wait}><Picture picture={back} /></Group>{img ? <SkImageView image={img} x={0} y={0} width={w} height={h} fit="contain" opacity={k} /> : null}<Picture picture={frame} /></Group>;
  return (
    <View style={{ width: w, height: h, borderRadius: u(radius), overflow: 'hidden', boxShadow: ring }}>
      <Canvas style={{ width: w, height: h }}>
        {fade ? (
          // Fades out to the left and bottom (the end screen's art, decision 92).
          <Mask mask={<Rect x={0} y={0} width={w} height={h}><LinearGradient start={vec(0, 0)} end={vec(w, 0)} colors={[RAW.clear, RAW.solidBlack]} positions={[0.05, 0.55]} /></Rect>}>
            <Mask mask={<Rect x={0} y={0} width={w} height={h}><LinearGradient start={vec(0, h)} end={vec(0, 0)} colors={[RAW.clear, RAW.solidBlack]} positions={[0, 0.4]} /></Rect>}>
              <Group>{body}</Group>
            </Mask>
          </Mask>
        ) : body}
      </Canvas>
    </View>
  );
}
