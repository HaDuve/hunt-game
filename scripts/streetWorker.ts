// Plays street test runs for street.ts. Apart from simWorker.ts, which is also built against older versions of the sim.
import { parentPort } from 'node:worker_threads';
import { playStreet } from '../src/survival/streetBot';
import type { StreetTask } from './simTasks';

parentPort!.on('message', (t: StreetTask) => parentPort!.postMessage(playStreet(t.seed, t.style)));
