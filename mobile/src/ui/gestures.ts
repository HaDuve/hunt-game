// Taps on the map go to the game; a two-finger pinch steps the zoom (new in the port: the browser build
// only has the 🔍 button, which stays).
import { useMemo } from 'react';
import type { GestureResponderEvent } from 'react-native';
import type { Game } from '../game/game';

export function useTapAndPinch(g: Game) {
  return useMemo(() => {
    let start: { x: number; y: number; t: number } | null = null, moved = false, pinchBase = 0, pinching = false;
    const spread = (e: GestureResponderEvent) => { const t = e.nativeEvent.touches; return t.length < 2 ? 0 : Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY); };
    return {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderGrant: (e: GestureResponderEvent) => { start = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() }; moved = false; pinching = false; pinchBase = spread(e); },
      onResponderMove: (e: GestureResponderEvent) => {
        const d = spread(e);
        if (d) {
          pinching = true;
          if (!pinchBase) pinchBase = d;
          if (d / pinchBase > 1.3) { g.pinch(1); pinchBase = d; } else if (d / pinchBase < 0.77) { g.pinch(-1); pinchBase = d; }
          return;
        }
        if (start && Math.hypot(e.nativeEvent.locationX - start.x, e.nativeEvent.locationY - start.y) > 12) moved = true;
      },
      onResponderRelease: (e: GestureResponderEvent) => {
        if (start && !moved && !pinching) g.tap(start.x, start.y);
        void e; start = null;
      },
      onResponderTerminationRequest: () => true,
    };
  }, [g]);
}
