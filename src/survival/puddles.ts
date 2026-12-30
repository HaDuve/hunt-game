// Where water stands in the streets: the ground shader draws it (render3d.ts) and whoever goes through it splashes (hearing.ts). One place, so you
// never hear a puddle you can't see.

/** A chance number (0..1) for one crossing of the grid, always the same. */
function rnd(a: number, b: number, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = rnd(xi, yi, s), b = rnd(xi + 1, yi, s), c = rnd(xi, yi + 1, s), d = rnd(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** How low the ground lies at (x, y) in cells, 0..1: low spots of a smooth noise. `surf`: 0 street, 1 paved; water stands nowhere else. */
export function puddleDepth(x: number, y: number, surf: number) {
  if (surf > 1) return 0;
  return 0.15 + (surf === 0 ? 0.85 : 0.7) * (vnoise(x / 0.9, y / 0.9, 71) * 0.6 + vnoise(x / 0.38, y / 0.38, 72) * 0.4);
}
/** How far the water reaches up when everything is wet: what lies lower than 1 - PUDDLES * wet is under it. */
export const PUDDLES = 0.38;
/** Is there a puddle at this depth when the ground is this wet (0..1)? */
export const underWater = (depth: number, wet: number) => depth > 1 - PUDDLES * wet;
