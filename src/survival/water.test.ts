// Water that mirrors the city (decision 334): the camera under the street, and the water in a fountain.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror, WATER, basinGeometry } from './water';
import { Clay } from './dollhouse/clay';
import { fountain } from './dollhouse/props';

const KY = 0.61237, D = 120, at = { x: 17.3, z: 9.8 };
const view = () => {
  const c = new THREE.OrthographicCamera(-5, 5, 7, -4, 1, 400);
  c.position.set(at.x + D * KY, D * 0.5, at.z + D * KY); c.lookAt(at.x, 0, at.z); c.updateProjectionMatrix(); c.updateMatrixWorld(); return c;
};
/** Where a point is on screen, in world units across and up. */
const seen = (c: THREE.Camera, x: number, y: number, z: number) => { const o = c as THREE.OrthographicCamera, v = new THREE.Vector3(x, y, z).project(c); return [o.left + (v.x + 1) / 2 * (o.right - o.left), o.bottom + (v.y + 1) / 2 * (o.top - o.bottom)]; };

describe('the mirror in the water', () => {
  const c = view(), m = new Mirror(false, 0, 1, 1); m.aim(c, at.x, at.z);
  const pic = (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(m.U.uMirM.value); return [v.x, v.y]; };
  it('shows in level water at any height what stands above it, exactly where its mirror image belongs', () => {
    // A thing at (x, y, z), mirrored in water at height h, looks as if it stood at 2h - y. The water there must read the thing's own spot in the picture.
    for (const h of [0, WATER.basin[0], WATER.bowl[0]]) for (const [x, y, z] of [[16, 1.4, 8], [18.2, 0.6, 9.1], [17, 2.2, 10.4]]) {
      const [u, v] = seen(c, x, 2 * h - y, z);
      // The bit of water on that line of sight: go from the image toward the camera until the height is h.
      const t = (h - (2 * h - y)) / 0.5, p = [x + KY * t, h, z + KY * t] as const, [pu, pv] = seen(c, ...p);
      expect(pu).toBeCloseTo(u, 3); expect(pv).toBeCloseTo(v, 3);
      const a = pic(...p), b = pic(x, y, z); expect(a[0]).toBeCloseTo(b[0], 4); expect(a[1]).toBeCloseTo(b[1], 4);
    }
  });
  it('covers the whole view with some to spare', () => {
    // The ground at the four corners of the screen.
    for (const u of [c.left, c.right]) for (const v of [c.bottom, c.top]) {
      const s = -v / 0.35355 / 2, d = u / 0.70711 / 2, [a, b] = pic(at.x + s + d, 0, at.z + s - d);
      for (const q of [a, b]) { expect(q).toBeGreaterThan(0.01); expect(q).toBeLessThan(0.99); }
    }
  });
  it('rests between pictures: every frame, every other one, and one less on a slow device', () => {
    const drawn = (every: number, ms: number) => { const q = new Mirror(false, 0, 1, every); expect(q.due(ms)).toBe(true); q.U.uMirT.value = new THREE.Texture(); let n = 0; for (let i = 0; i < 12; i++) if (q.due(ms)) n++; return n; };
    expect([drawn(1, 8), drawn(1, 30), drawn(2, 8), drawn(2, 30)]).toEqual([12, 6, 6, 4]);
  });
});
describe('a fountain', () => {
  const k = new Clay(); fountain(k);
  it('keeps its basin out of its own mirror, and only the basin', () => {
    const own = [], rest = []; for (let i = 0; i < k.mark; i++) (k.mat[i * 2 + 1] < 0 ? own : rest).push(k.pos[i * 3 + 1]);
    expect(own.length).toBeGreaterThan(0); expect(Math.max(...own)).toBeLessThan(0.17); expect(Math.max(...rest)).toBeGreaterThan(0.3);
  });
  it('has its water just over the basin and the bowl, facing up', () => {
    const g = basinGeometry([{ x: 3.5, y: 4.5 }]), p = g.getAttribute('position'), i = g.index!.array, v = (n: number) => new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, n);
    expect(new Set(Array.from({ length: p.count }, (_, n) => +p.getY(n).toFixed(4)))).toEqual(new Set([WATER.basin[0], WATER.bowl[0]]));
    for (let q = 0; q < i.length; q += 3) expect(v(i[q + 1]).sub(v(i[q])).cross(v(i[q + 2]).sub(v(i[q]))).y).toBeGreaterThan(0);
  });
});
