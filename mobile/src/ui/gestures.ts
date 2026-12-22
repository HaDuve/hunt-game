// Taps on the map go to the game. No zooming by hand: no 🔍 button, no pinch (playtest feedback); a second finger cancels the tap.
// `skip`: the press belongs to someone else (in a browser a mouse's buttons are handled by GameCanvas.web, QA round 7).
import { useMemo } from 'react';
import type { GestureResponderEvent } from 'react-native';
import type { Game } from '../game/game';

export function useTapAndPinch(g: Game, skip?: () => boolean) {
  return useMemo(() => {
    let start: { x: number; y: number; t: number } | null = null, moved = false, pinching = false;
    return {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderGrant: (e: GestureResponderEvent) => { start = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() }; moved = false; pinching = e.nativeEvent.touches.length > 1; },
      onResponderMove: (e: GestureResponderEvent) => {
        if (e.nativeEvent.touches.length > 1) { pinching = true; return; }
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
