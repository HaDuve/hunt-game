import type * as THREE from 'three';
import type { TierCfg } from '../tiers';
import type { BenchScene } from './types';
import { createNeonBlock } from './neon-block';
import { createCastCrowd } from './cast-crowd';

/** Register new scenes here (e.g. the GLB vertical slice from thread 3 once it lands). */
export const SCENES: Record<string, (r: THREE.WebGLRenderer, cfg: TierCfg) => BenchScene | Promise<BenchScene>> = {
  'neon-block': createNeonBlock,
  'cast-crowd': createCastCrowd,
};
