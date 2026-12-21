import { describe, expect, it } from 'vitest';
import { toastCue } from '../src/game/cues';

describe('world cues (log overlays removed, QA round Dec 2026)', () => {
  it('a refusal says why, where you stand', () => {
    expect(toastCue('Can’t get there.')?.word).toBe('CAN’T REACH');
    expect(toastCue('⏳ Not again yet: try in 2h.')?.word).toBe('WAIT 2h');
    expect(toastCue('⏳ Not again yet: try in 25 min.')?.word).toBe('WAIT 25m');
    expect(toastCue('🚪 Sealed until 22:00.')?.word).toBe('SEALED TILL 22:00');
    expect(toastCue('🃏 Your deck is full.')?.tone).toBe('bad');
  });
  it('danger is big and red; leads and hacks have their own tone', () => {
    expect(toastCue('📞 😠 They called the corp on you!')).toEqual({ word: 'CALLED IN', tone: 'bad', big: true });
    expect(toastCue('📡 Ping in 10 min.')?.word).toBe('PING SOON');
    expect(toastCue('💬 A rumour: a 📶 shard signal near the park.')?.tone).toBe('rare');
    expect(toastCue('🧤 grip.exe: your hands find every hold.')?.word).toBe('GRIP.EXE');
    expect(toastCue('💥 Every lamp near you strobes. 2 hunters blinded.')?.word).toBe('2 BLINDED');
  });
  it('what the world already shows, and flavour, stays in the log only', () => {
    for (const t of ['🪑 You sit down for a while.', '🫣 Lid down. Out of sight.', '🪜 Up on the roofs.', '📯 HONK! A driver leans on the horn at you. Heads turn.', '🙂 "Nice talking to you."'])
      expect(toastCue(t)).toBeNull();
  });
  it('a word fits a pop: short and in capitals', () => {
    const lines = ['Can’t get there.', '🏠 No safehouse in this district. Try another one.', '🧮 Cortex RAM compiled 🎭 Decoy overnight.', '🫧 Faded, creased, different. No longer a match.'];
    for (const l of lines) { const c = toastCue(l)!; expect(c.word.length).toBeLessThanOrEqual(20); expect(c.word).toBe(c.word.toUpperCase()); }
  });
});
