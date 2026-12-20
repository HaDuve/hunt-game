import type { SceneFactory } from './types';
import { createNeonRender } from './neon-render';
import { createCastCrowd } from './cast-crowd';

/** Register new scenes here (e.g. the GLB vertical slice from thread 3 once it lands). */
export const SCENES: Record<string, SceneFactory> = {
  'neon-render': createNeonRender,
  'cast-crowd': createCastCrowd,
};
