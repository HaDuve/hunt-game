import { describe, expect, it } from 'vitest';
import { sceneFor, TITLE_SCENE } from './titleScene';

describe('the title scene (#62)', () => {
  it('asks for rain above 0, night and the hooded figure', () => {
    expect(TITLE_SCENE.rain).toBeGreaterThan(0);
    expect(TITLE_SCENE.wet).toBeGreaterThan(0);
    expect(TITLE_SCENE.night).toBeGreaterThanOrEqual(0.9);
    expect(TITLE_SCENE.hour >= 21 || TITLE_SCENE.hour <= 5).toBe(true);
    expect(TITLE_SCENE.figure).toBe('you-hooded');
  });
  it('is the world view of the title, never of a run', () => {
    expect(sceneFor('title', false)).toBe(TITLE_SCENE);
    expect(sceneFor('none', true)).toBeUndefined();
    expect(sceneFor('title', true)).toBeUndefined();
  });
});
