// The conversation status strip and its cards (QA notes, Dec 2026): read from the real conversation rules.
import { describe, expect, it } from 'vitest';
import { CHAT_ANNOY, ODDS, PATIENCE, SNUB_MINUTES, START, TALK_IDLE, grid, mood, moodShown, newSim, queue, tick } from './sim';
import { CITY } from './city';
import { askOdds, dangerOf, statCard, talkStatus } from './talkStatus';

const run = (s: ReturnType<typeof newSim>, minutes: number) => { for (let i = 0; i < minutes * 4 && !s.result; i++) tick(s, 0.25); };
const setup = (seed = 31) => {
  const s = newSim(seed);
  s.hunters = [];
  s.t = START + 2 * 60; // mid-morning: nobody tired
  const n = s.npcs.find((x) => x.district === s.d && !x.staff && x.role !== 'worker' && x.role !== 'cleaner' && !x.informant && !x.loyal)!;
  n.pos = CITY[s.d].grid.nearestWalkable({ x: s.runner.pos.x + 3, y: s.runner.pos.y }); n.path = [];
  return { s, n };
};

describe('mood over the head (owner QA, Dec 2026)', () => {
  it('neutral and busy people show no icon until they stop to talk with you', () => {
    const { s, n } = setup();
    expect(mood(s, n)).toBe('neutral');
    expect(moodShown(s, n)).toBe(false);
    n.snubUntil = s.t + 30;
    expect(mood(s, n)).toBe('busy');
    expect(moodShown(s, n)).toBe(false);
    n.snubUntil = 0; s.talk = { npc: n.id, patience: 3, last: s.t };
    expect(moodShown(s, n)).toBe(true);
  });
  it('every other mood still shows', () => {
    const { s, n } = setup();
    n.affinity = 1; expect(moodShown(s, n)).toBe(true);
    n.affinity = 0; n.suspiciousUntil = s.t + 30; expect(moodShown(s, n)).toBe(true);
    n.hostileUntil = s.t + 30; expect(moodShown(s, n)).toBe(true);
    n.loyal = true; expect(moodShown(s, n)).toBe(true);
  });
});

describe('talk status', () => {
  it('a stranger has no patience yet, and their mood stays hidden until you have watched them', () => {
    const { s, n } = setup();
    const st = talkStatus(s, n, false);
    expect(st).toMatchObject({ tier: 0, tierName: 'Stranger', heart: 0, patience: null, mood: null, chat: null, danger: 'ok' });
    expect(talkStatus(s, n, true).mood).toBe('neutral');
    expect(talkStatus(s, n, true).chat).toBeCloseTo(ODDS.chat.neutral);
  });
  it('a chat that lands starts a talk: the meter is as long as their mood allows', () => {
    const { s, n } = setup();
    // Odds, not certainty: ask again until one lands.
    for (let i = 0; i < 30 && s.talk?.npc !== n.id; i++) { s.runner.pos = grid(s).nearestWalkable(n.pos); queue(s, { kind: 'npc', npc: n.id, verb: 'chat' }); run(s, 15); n.snubUntil = 0; }
    expect(s.talk?.npc).toBe(n.id);
    const st = talkStatus(s, n, true);
    expect(st.patience).toMatchObject({ max: s.talk!.max, endless: false });
    expect([PATIENCE.neutral, PATIENCE.friendly]).toContain(s.talk!.max);
    expect(st.heart).toBe(Math.min(3, n.affinity));
  });
  it('danger: full is ok, worn is low, the last point is last; loyal never runs out', () => {
    expect(dangerOf({ left: 3, max: 3, endless: false })).toBe('ok');
    expect(dangerOf({ left: 2, max: 3, endless: false })).toBe('low');
    expect(dangerOf({ left: 1, max: 3, endless: false })).toBe('last');
    expect(dangerOf({ left: 1, max: 1, endless: false })).toBe('last');
    const { s, n } = setup();
    n.loyal = true; n.affinity = 3; s.talk = { npc: n.id, patience: 99, last: s.t };
    expect(talkStatus(s, n, true)).toMatchObject({ tier: 3, heart: 3, mood: 'loyal', danger: 'ok', patience: { endless: true } });
  });
  it('an old save without the meter length still draws a sensible one', () => {
    const { s, n } = setup();
    s.talk = { npc: n.id, patience: 2, last: s.t };
    expect(talkStatus(s, n, true).patience).toEqual({ left: 2, max: 2, endless: false });
  });
});

describe('stat cards', () => {
  it('patience explains the real rules: cost of a no, the grate chance at this mood, the snub', () => {
    const { s, n } = setup();
    n.affinity = 1; s.talk = { npc: n.id, patience: 1, max: 3, last: s.t };
    const st = talkStatus(s, n, true);
    expect(st.mood).toBe('friendly');
    const c = statCard(s, st, 'patience');
    expect(c).toMatchObject({ title: 'Patience 1 of 3', sub: 'One more no and they leave', tone: 'danger' });
    const text = c.rows!.map((r) => r[1]).join('\n');
    expect(text).toContain(`${Math.round(CHAT_ANNOY.friendly * 100)}% now (friendly)`);
    expect(text).toContain(`friendly ${PATIENCE.friendly}, neutral ${PATIENCE.neutral}`);
    expect(text).toContain(`cold for ${SNUB_MINUTES / 60}\u00a0h`);
    expect(text).toContain(`${TALK_IDLE}\u00a0min without a word`);
  });
  it('mood shows the odds of every ask, Easy charm included', () => {
    const { s, n } = setup();
    s.rpg.skills.charm = 2;
    const st = talkStatus(s, n, true);
    const c = statCard(s, st, 'mood');
    const lift = askOdds(s, 'lift', 'neutral');
    expect(lift).toBeGreaterThan(ODDS.lift.neutral);
    expect(c.rows!.map((r) => r[1]).join(' ')).toContain(`lift ${Math.round(lift * 100)}%`);
    expect(askOdds(s, 'couch', 'neutral')).toBe(0); // never-yes stays never, charm or not
  });
  it('an unknown mood says to watch first; the stage card marks where you are', () => {
    const { s, n } = setup();
    expect(statCard(s, talkStatus(s, n, false), 'mood').title).toBe('Mood unknown');
    const rows = statCard(s, talkStatus(s, n, false), 'tier').rows!;
    expect(rows[0][1].startsWith('▸')).toBe(true);
    expect(rows.filter((r) => r[1].startsWith('▸'))).toHaveLength(1);
  });
});
