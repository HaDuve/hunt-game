// What stands in front of you turns to glass where it covers you or the ground you stand on (decision 328), instead of sinking or
// letting you show through a solid wall: a taller building while you are up on a roof, a locked place on the street.
// Pure data and the shader's half of it; render3d.ts cuts the hole and lays the glass over it.

/** `solid`: how much of the building is left in the glass (0..1), `clear`: the same right in front of you. `edge`: where the glass begins; just before it the ink lines stop, or they would draw its rim. `near`, `far`: cells round you that show in full, and where the glass
 *  ends; `street`: how much of that on the street, where only your own spot matters. `tall`: your height in the picture, `body`, `rim`: how far the glass reaches round you (cells). `ms`: how fast it comes and goes. */
export const GLASS = { solid: 0.2, clear: 0.03, edge: 0.1, near: 1.15, far: 1.6, street: 0.5, tall: 0.84, body: 0.3, rim: 0.46, ms: 160 } as const;
/** The map's marks: your ground, and what may turn to glass. */
export const GROUND = 255, COVER = 128;
/** You (cells, and storeys up), and one mark per cell. */
export type Glass = { x: number; y: number; h: number; map: Uint8Array };

/** A storey's height in the world (cells). */
const STOREY = 0.2 / 0.61237;
/** The way to the camera, which is orthographic, so a constant (cells). */
const D = { x: 0.61237, y: 0.5, z: 0.61237 };
/** Whether a building `st` storeys high on cell (x, y) stands between the camera and point (px, py), `h` cells up. */
export function covers(x: number, y: number, st: number, px: number, py: number, h: number): boolean {
  const into = Math.max((x - px) / D.x, (y - py) / D.z, 0), out = Math.min((x + 1 - px) / D.x, (y + 1 - py) / D.z, (st * STOREY - h) / D.y);
  return out > into + 0.01;
}
/** Your ground (joined cells for which `ground` holds, from the one you are on) and what may cover it, or null when nothing does. */
export function glassFor(CW: number, CH: number, me: { x: number; y: number }, h: number, ground: (x: number, y: number) => boolean, cover: (x: number, y: number) => number): Glass | null {
  const map = new Uint8Array(CW * CH), mx = Math.floor(me.x), my = Math.floor(me.y), R = 2, todo = [[mx, my]], inside = (x: number, y: number) => x >= 0 && y >= 0 && x < CW && y < CH;
  while (todo.length) {
    const [x, y] = todo.pop()!;
    if (!inside(x, y) || Math.abs(x - mx) > R || Math.abs(y - my) > R || map[y * CW + x] || !ground(x, y)) continue;
    map[y * CW + x] = GROUND; todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  // What has to show: you, and the ground close round you.
  const base = h * STOREY, pts = [0, 0.35, 0.7].map((q) => [me.x, me.y, base + q]);
  for (let a = 0; a < 16; a++) for (const r of [0.5, 1]) {
    const x = me.x + Math.cos((a * Math.PI) / 8) * r, y = me.y + Math.sin((a * Math.PI) / 8) * r;
    if (inside(Math.floor(x), Math.floor(y)) && map[Math.floor(y) * CW + Math.floor(x)] === GROUND) pts.push([x, y, base]);
  }
  let hit = false;
  for (let y = Math.max(0, my - 1); y < Math.min(CH, my + 7); y++) for (let x = Math.max(0, mx - 1); x < Math.min(CW, mx + 7); x++) {
    const st = map[y * CW + x] ? 0 : cover(x, y);
    if (!st) continue;
    map[y * CW + x] = COVER; hit ||= pts.some(([px, py, q]) => covers(x, y, st, px, py, q));
  }
  return hit ? { x: me.x, y: me.y, h, map } : null;
}

/** GLSL `glassAt(p)`: x is 0 where world point `p` is as solid as ever, up to 1 where it is glass, y the share of it that is there for you. `pane(g)`: what is left of the building there (0..1). Needs uGrid before it. */
export const GLASS_GLSL = `uniform sampler2D uGlass; uniform vec4 uGlassAt; uniform float uGlassK;
  float pane(vec2 g) { return mix(1.0, mix(${GLASS.solid.toFixed(2)}, ${GLASS.clear.toFixed(2)}, g.y), smoothstep(${GLASS.edge.toFixed(2)}, 1.0, g.x)); }
  int markAt(vec2 c) { float m = texture2D(uGlass, c / uGrid).r; return m > 0.75 ? 2 : m > 0.25 ? 1 : 0; }
  vec2 glassAt(vec3 p) {
    if (uGlassK <= 0.0) return vec2(0.0);
    vec3 me = uGlassAt.xyz;
    // A wall stands right on the edge of its cell, and its trim, ladders and signs a little out from it: look a little to every side.
    // What is low and touches your own roof is that roof's rim.
    if (markAt(p.xz - 0.004) != 1) {
      ivec4 by = ivec4(markAt(p.xz - 0.12), markAt(p.xz + 0.12), markAt(p.xz + vec2(0.12, -0.12)), markAt(p.xz + vec2(-0.12, 0.12)));
      if (!any(equal(by, ivec4(1))) || (any(equal(by, ivec4(2))) && p.y < me.y + 0.14)) return vec2(0.0);
    }
    // Your ground behind this pixel. It asks about the whole line of sight, so what is inside the building goes with its front ...
    vec2 q = p.xz - vec2(${(D.x / D.y).toFixed(5)}) * (p.y - me.y);
    float k = texture2D(uGlass, q / uGrid).r > 0.75 ? 1.0 - smoothstep(${GLASS.near.toFixed(2)}, ${GLASS.far.toFixed(2)}, distance(q, me.xz) / uGlassAt.w) : 0.0, you = 0.0;
    // ... and you: a line from your feet up, seen on the screen. Nothing below your feet: past your roof's edge that is the inside of the building.
    if (p.x + p.z > me.x + me.z) {
      vec2 s = vec2((p.x - p.z - me.x + me.z) * 0.70711, (p.y - me.y) * 0.86603 - (p.x + p.z - me.x - me.z) * 0.35355);
      float feet = s.y; s.y -= clamp(s.y, 0.0, ${GLASS.tall.toFixed(2)});
      you = step(-0.04, feet) * (1.0 - smoothstep(${GLASS.body.toFixed(2)}, ${GLASS.rim.toFixed(2)}, length(s)));
    }
    return vec2(max(k, you) * uGlassK, you);
  }`;
