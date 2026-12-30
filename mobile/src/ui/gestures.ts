// Taps on the map go to the game; two fingers pinch it closer or further away (decision 342), and cancel the tap.
// `skip`: the press belongs to someone else (in a browser a mouse's buttons are handled by GameCanvas.web, QA round 7).
import { useMemo } from 'react';
import type { GestureResponderEvent } from 'react-native';
import type { Game } from '../game/game';
import { PinchReader } from '../game/zoom';

export function useTapAndPinch(g: Game, skip?: () => boolean) {
  return useMemo(() => {
    let start: { x: number; y: number; t: number } | null = null, moved = false, pinching = false, on: unknown = null;
    const pinch = new PinchReader();
    // Only fingers on the city itself: a thumb on the stick is one finger too many.
    const read = (e: GestureResponderEvent) => { const n = pinch.move(e.nativeEvent.touches.filter((f) => f.target === on).map((f) => ({ id: f.identifier, x: f.pageX, y: f.pageY }))); if (n) g.zoomBy(n); };
    return {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderGrant: (e: GestureResponderEvent) => { start = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() }; moved = false; pinching = e.nativeEvent.touches.length > 1; on = e.nativeEvent.target; pinch.end(); },
      onResponderMove: (e: GestureResponderEvent) => {
        if (e.nativeEvent.touches.length > 1) { pinching = true; read(e); return; }
        if (start && Math.hypot(e.nativeEvent.locationX - start.x, e.nativeEvent.locationY - start.y) > 12) moved = true;
      },
      onResponderRelease: (e: GestureResponderEvent) => {
        if (start && !moved && !pinching && !skip?.()) g.tap(start.x, start.y);
        void e; start = null;
      },
      onResponderTerminationRequest: () => true,
    };
  }, [g, skip]);
}
