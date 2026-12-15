// React glue: components subscribe to the game and re-render only when what they show changes.
import { createContext, useContext, useRef, useSyncExternalStore } from 'react';
import type { Game } from '../game/game';

export const GameContext = createContext<Game | null>(null);
export const useGameObj = () => useContext(GameContext)!;

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Like the browser build's "write to the DOM only when the value changed" (decision 74). */
export function useGame<T>(sel: (g: Game) => T): T {
  const g = useGameObj();
  const last = useRef<{ v: T } | null>(null);
  const get = () => {
    const v = sel(g);
    if (last.current && same(last.current.v, v)) return last.current.v;
    last.current = { v };
    return v;
  };
  return useSyncExternalStore(g.subscribe, get, get);
}
