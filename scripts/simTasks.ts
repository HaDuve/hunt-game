// What simPool.ts asks its workers to play.
import type { StreetStyle } from '../src/survival/streetBot';

export type RunTask = { kind: 'run'; seed: number; maxDays?: number; joker?: string; mix?: { perks: string[] }; /** A Custom Mode run with its default settings. */ quick?: true };
/** Copy the run at the start of each of `days`, then play that day holding each of `jokers`. */
export type DaysTask = { kind: 'days'; seed: number; days: number[]; jokers: string[] };
/** A whole run, watched for when it levels up and what the XP came from. */
export type LevelsTask = { kind: 'levels'; seed: number };
/** `ups`: real seconds at 1× into the run of each level-up. `xp`: how much each source paid. */
export type Levels = { ups: number[]; xp: Record<string, number>; realSec: number; level: number; win: boolean };
/** One street test run (streetWorker.ts plays these). */
export type StreetTask = { kind: 'street'; seed: number; style: StreetStyle };
/** One chase route, mouse and stick (chaseWorker.ts runs these). `hand`: which of padHand.ts HANDS. */
export type ChaseTask = { kind: 'chase'; seed: number; hand: string };
export type Task = RunTask | DaysTask | LevelsTask | StreetTask | ChaseTask;

/** Environment variables that override the sim's tables for one measurement, and the table each one changes:
 *  MOB='{"chance":0.2}' npm run balance. */
export const KNOBS: Record<string, string> = {
  MOB: 'MOB', RADIO: 'RADIO', NIGHT: 'NIGHT', CALL: 'CALL', OUTFIT: 'OUTFIT', SPEED: 'SPEED', DRAIN: 'DRAIN', PING: 'PING', BODY: 'BODY',
  SEARCH: 'SEARCH', PURSUIT: 'PURSUIT', CARRY: 'CARRY', BOSS: 'BOSS_INTEL', READ: 'READ_BONUS', SKILL: 'SKILL_K', JT: 'JOKER_TIME', JS: 'JOKER_SCALE',
  LEVEL: 'LEVEL', XP: 'XP', WEAR: 'WEAR', CLOSE: 'CLOSE', GRADE: 'GRADE_XP',
};
