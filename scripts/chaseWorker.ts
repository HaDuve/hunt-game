// Runs chase routes for chase.ts. Apart from simWorker.ts, which is also built against older versions of the sim.
import { parentPort } from 'node:worker_threads';
import { HANDS, chasePair } from '../src/survival/padHand';
import type { ChaseTask } from './simTasks';

parentPort!.on('message', (t: ChaseTask) => parentPort!.postMessage(chasePair(t.seed, HANDS[t.hand])));
