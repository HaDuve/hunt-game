import { describe, expect, it } from 'vitest';
import { sceneFor, titleFrame, TITLE_SCENE } from './titleScene';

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
  it('stands your crew above the logo, or beside it when there is no room above', () => {
    const phone = titleFrame(360, 740, 110, { x: 22, y: 405, w: 316 });
    expect(phone.dx).toBe(0);
    expect(phone.y).toBeLessThan(405 - 0.6 * 110);
    const side = titleFrame(740, 360, 110, { x: 192, y: 70, w: 310 });
    expect(740 / 2 + side.dx).toBeGreaterThan(192 + 310 + 50);
  });
});
