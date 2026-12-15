// React glue: components subscribe to the game and re-render only when what they show changes.
import { createContext, useContext, useRef, useSyncExternalStore } from 'react';
import type { Game } from '../game/game';

export const GameContext = createContext<Game | null>(null);
export const useGameObj = () => useContext(GameContext)!;

/** Like the browser build's "write to the DOM only when the value changed" (decision 74). */
export function useGame<T>(sel: (g: Game) => T): T {
  const g = useGameObj();
  const last = useRef<{ v: T; key: string | null } | null>(null);
  const get = () => {
    const v = sel(g), l = last.current;
    if (l && l.v === v) return l.v;
    // Objects are compared by content; the previous value's key is kept so each check stringifies once.
    const key = v !== null && typeof v === 'object' ? JSON.stringify(v) : null;
    if (l && key !== null && l.key === key) return l.v;
    last.current = { v, key };
    return v;
  };
  return useSyncExternalStore(g.subscribe, get, get);
}
