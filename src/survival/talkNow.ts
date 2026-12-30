// Somebody waits for what you say: whoever asks who you are (cover.ts), a friend with a favour
// (tail.ts), or somebody in the park (bagSwap.ts).
// One shape for all of them, so the bubble, your answers and the camera don't care which it is.
import { errandTalk, reply } from './bagSwap';
import { answer } from './cover';
import { heistReply, heistTalk } from './tapes';
import type { SimState } from './sim';
import { tailReply, tailTalk } from './tail';
import { sweepReply, sweepTalk } from './bugHunt';

/** `key` changes with every turn. `answers`: none while they make up their mind. `mood`: how your last answer went down. */
export type Talk = { npc: number; key: string; say: string; answers: string[]; mood?: 'good' | 'bad' };
export function talkNow(s: SimState): Talk | null {
  const c = s.cover;
  return c ? { npc: c.npc, key: `${c.at}|${c.phase}|${c.slips}`, say: c.say, answers: c.phase === 'ask' ? c.answers.map((a) => a.say) : [], ...(c.phase === 'hear' ? { mood: c.frown ? 'bad' as const : 'good' as const } : {}) } : errandTalk(s) ?? heistTalk(s) ?? tailTalk(s) ?? sweepTalk(s);
}
/** You say answer `i`. True if it was your turn. */
export const sayNow = (s: SimState, i: number): boolean => (s.cover ? answer(s, i) : reply(s, i) || heistReply(s, i) || tailReply(s, i) || sweepReply(s, i));
