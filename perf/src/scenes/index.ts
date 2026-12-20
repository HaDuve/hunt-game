import type { SceneFactory } from './types';
import { createNeonRender } from './neon-render';

/** Register new scenes here (e.g. the GLB vertical slice from thread 3 once it lands). */
export const SCENES: Record<string, SceneFactory> = {
  'neon-render': createNeonRender,
};
