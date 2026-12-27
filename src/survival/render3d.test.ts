// Leaving a district gives its graphics memory back. No GL: Three.js tells whoever holds a texture on the GPU by a `dispose` event.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { freePart } from './render3d';

const freed = (x: THREE.Texture | THREE.Material | THREE.BufferGeometry) => { const seen = { n: 0 }; (x as THREE.Texture).addEventListener('dispose', () => { seen.n++; }); return seen; };

describe('a district you leave', () => {
  it('frees the ground picture, which its shader has in a uniform', () => {
    const map = new THREE.Texture(), shared = new THREE.Texture(), ground = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ uniforms: { map: { value: map }, uFac: { value: shared } } }));
    ground.userData.ownMap = true;
    const all = [map, ground.geometry, ground.material].map(freed), other = freed(shared);
    freePart(ground);
    expect(all.map((x) => x.n)).toEqual([1, 1, 1]); expect(other.n).toBe(0);
  });
  it('frees the lamp glow, which has it in `map`', () => {
    const map = new THREE.Texture(), halos = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map })), seen = freed(map);
    halos.userData.ownMap = true; freePart(halos);
    expect(seen.n).toBe(1);
  });
  it('keeps what other districts use too: a picture that is not its own, and the signs', () => {
    const map = new THREE.Texture(), wall = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { map: { value: map } } })), sign = new THREE.Sprite(new THREE.SpriteMaterial({ map }));
    const pic = freed(map), quad = freed(sign.geometry);
    freePart(wall); freePart(sign);
    expect([pic.n, quad.n]).toEqual([0, 0]);
  });
});
