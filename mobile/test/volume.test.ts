// The volume sliders (menu audit, 8): 0 is off, off remembers how loud it was, and old saves without a loudness play full.
import { beforeEach, expect, it } from 'vitest';
import * as sfx from '../../src/survival/audio';

let m: Map<string, string>;
const load = () => sfx.setAudioPlatform({ makeContext: () => null, load: (k) => m.get(k) ?? null, save: (k, v) => { m.set(k, v); }, vibrate: () => {}, onHidden: () => {} });
beforeEach(() => { m = new Map(); load(); });

it('starts at full, also for a save from before the sliders', () => {
  expect([sfx.musicOn, sfx.musicLevel, sfx.soundOn, sfx.soundLevel]).toEqual([true, 1, true, 1]);
  m.set('survive.music', '0'); load();
  expect([sfx.musicOn, sfx.musicLevel]).toEqual([false, 1]);
});
it('keeps a level across a restart, each its own', () => {
  sfx.setMusicLevel(0.3); sfx.setSoundLevel(0.7000001); load();
  expect([sfx.musicLevel, sfx.soundLevel]).toEqual([0.3, 0.7]);
});
it('0 is off, and turning it on again brings the old loudness back', () => {
  sfx.setSoundLevel(0.4); sfx.setSoundLevel(0); load();
  expect(sfx.soundOn).toBe(false);
  sfx.toggleSound();
  expect([sfx.soundOn, sfx.soundLevel]).toEqual([true, 0.4]);
  sfx.setSoundLevel(0); sfx.setSoundLevel(0.1);
  expect([sfx.soundOn, sfx.soundLevel]).toEqual([true, 0.1]);
});
it('a broken level plays full', () => {
  m.set('survive.sound.level', 'loud'); load();
  expect(sfx.soundLevel).toBe(1);
});
