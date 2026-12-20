// Public entry of the game core. Renderers, audio, UI and tools import from here only.
export * from './api';
export * from './world';
export * from './city';
export * from './props';
export * from './meta';
export * from './pigeons';
export * from './story';
export * from './sim';
export { playRun } from './bot';
export type { RunStats } from './bot';
// city.ts and sim.ts both name a `Look` and a `Role`: the people's ones win, the block one is BlockLook.
export type { Look, Role } from './sim';
export type { Look as BlockLook, Role as BlockRole } from './city';
