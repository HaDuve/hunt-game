import { describe, expect, it } from 'vitest';
import { toastCue } from '../src/game/cues';

describe('world cues (log overlays removed, QA round Dec 2026)', () => {
  it('a refusal says why, where you stand', () => {
    expect(toastCue('Can’t get there.')?.word).toBe('CAN’T REACH');
    expect(toastCue('⏳ Not again yet: try in 2h.')?.word).toBe('WAIT 2h');
    expect(toastCue('⏳ Not again yet: try in 25 min.')?.word).toBe('WAIT 25m');
    expect(toastCue('🚪 Sealed until 22:00.')?.word).toBe('SEALED TILL 22:00');
  });
  it('danger is big and red; leads and hacks have their own tone', () => {
    expect(toastCue('📞 😠 They called the corp on you!')).toEqual({ word: 'CALLED IN', tone: 'bad', big: true });
    expect(toastCue('📡 Ping in 10 min.')?.word).toBe('PING SOON');
    expect(toastCue('🎫 Thrown out at Harbor. A hunter is waiting: move.')).toEqual({ word: 'THROWN OUT', tone: 'bad', big: true });
    expect(toastCue('💬 A rumour: a 📶 shard signal near the park.')?.tone).toBe('rare');
    expect(toastCue('💬 A rumour: the 🚪 backdoor is right here in this district.')).toMatchObject({ word: 'BACKDOOR LEAD', tone: 'rare' });
    expect(toastCue('📰 An old street plan narrows the 🚪 backdoor down.')?.word).toBe('DOOR AREA NARROWED');
    expect(toastCue('🚪 The backdoor in Old Town opens in 12h.')?.word).toBe('DOOR OPENS IN 12H');
    expect(toastCue('🚪 The backdoor opens in 3h. You still have to find it.')?.word).toBe('DOOR OPENS IN 3H');
    expect(toastCue('🧤 grip.exe: your hands find every hold.')?.word).toBe('FAST CLIMBER');
    expect(toastCue('👁 facejam.exe on. Cameras and eyes slide off you.')?.word).toBe('FACE JAMMED');
    expect(toastCue('👁 No use in hacker gear: put on a disguise first.')).toMatchObject({ word: 'DISGUISE FIRST', tone: 'bad' });
    expect(toastCue('🧥 In any colour it\'s still hacker gear. Swap clothes first.')?.word).toBe('STILL A HACKER');
    expect(toastCue('💥 No hunter is close enough to blind. You keep it.')?.word).toBe('NOBODY IN RANGE');
    expect(toastCue('🎁 A free song lands on the one phone near you: a local warms to you.')?.word).toBe('1 LOCAL WON');
    expect(toastCue('📟 You are in. The good stuff sits deeper.')?.word).toBe('YOU ARE IN');
    expect(toastCue('💥 Every lamp near you strobes. 2 hunters blinded.')?.word).toBe('2 BLINDED');
  });
  it('a speedhunt ping says what to do, and whether it found you', () => {
    const ping = (rest: string) => toastCue(`📡 Speedhunt: ping 2/4${rest}`);
    expect(ping('.')).toMatchObject({ word: 'PING! MOVE', tone: 'bad' });
    expect(ping(', on Byte.')).toMatchObject({ word: 'PING, NOT ON YOU', tone: 'good' });
    expect(ping('. It hits your 🎭 decoy.')?.word).toBe('DECOY HIT');
    expect(ping('. It finds nothing: you’re off the grid.')?.word).toBe('OFF THE GRID');
    expect(ping('. Your jammer sends it to the wrong street.')?.word).toBe('WRONG STREET');
    expect(ping('. Your Faraday skin blanks it.')?.word).toBe('PING BLANKED');
    expect(toastCue('🛡️ The whole crew follows the ping: 6 more hunters are coming in.')).toMatchObject({ word: 'WHOLE CREW COMING', tone: 'bad' });
    expect(toastCue('🚧 Speedhunt over. It was after Byte. The roads are open.')?.word).toBe('ROADS OPEN');
  });
  it('the hunters\' HQ and car: who is off to the cells, who saw you, who is gone for a while', () => {
    expect(toastCue('🚘 They take Byte to the cells in Downtown. Their car will be there soon.')).toMatchObject({ word: 'OFF TO THEIR HQ', big: true });
    expect(toastCue('🚘 Their car has seen you. Get out of sight!')?.word).toBe('THEIR CAR SEES YOU');
    expect(toastCue('🚘 The hunters\' car pulls up. 3 get out.')?.word).toBe('HUNTERS DROPPED OFF');
    expect(toastCue('🏢 Kane needs a break and heads for the HQ. One less on your streets.')).toMatchObject({ word: 'HUNTER ON A BREAK', tone: 'good' });
    expect(toastCue('📼 A corp data dump. You learn a lot.')).toBeNull();
    expect(toastCue('📼 Out with the tapes. No camera knows you any more.')?.word).toBe('CAMERAS FORGET YOU');
  });
  it('what the world already shows, and flavour, stays in the log only', () => {
    for (const t of ['🪑 You sit down for a while.', '🫣 Lid down. Out of sight.', '🪜 Up on the roofs.', '📯 HONK! A driver leans on the horn at you. Heads turn.', '🙂 "Nice talking to you."'])
      expect(toastCue(t)).toBeNull();
  });
  it('a word fits a lane line: short and in capitals', () => {
    const lines = ['Can’t get there.', '🏠 No safehouse in this district. Try another one.', '🧮 Cortex RAM compiled 🎭 Decoy overnight.', '🫧 Faded, creased, different. No longer a match.'];
    for (const l of lines) { const c = toastCue(l)!; expect(c.word.length).toBeLessThanOrEqual(20); expect(c.word).toBe(c.word.toUpperCase()); }
  });
});
