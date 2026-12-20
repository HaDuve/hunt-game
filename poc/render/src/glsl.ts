// GLSL shared by the wet ground material (forward pass) and the SSR pass, so both agree on where water stands.

export const NOISE = /* glsl */ `
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y);
}
float fbm3(vec2 p) { return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.13 + 7.1) + 0.15 * vnoise(p * 4.37 + 3.3); }
`;

export const WET = /* glsl */ `
// Water depth 0..1 at a ground point. uWet 0 = dry, 1 = soaked: puddles grow out of the low spots of a noise field.
float puddle(vec2 xz, float wet) {
  float n = fbm3(xz * 0.21);
  return smoothstep(0.62 - 0.32 * wet, 0.70 - 0.30 * wet, n) * step(0.01, wet);
}
// Rain ripples: one expanding ring per cell per period, random phase. Returns a tangent-space normal tilt (x, z).
vec2 ripples(vec2 xz, float t, float rain) {
  if (rain < 0.01) return vec2(0.0);
  vec2 acc = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 p = xz * (k == 0 ? 1.3 : 1.9) + float(k) * 11.3;
    vec2 c = floor(p), f = fract(p) - 0.5;
    float r = h12(c + float(k)), ph = fract(t * (0.9 + 0.5 * r) + r * 7.0);
    vec2 o = (vec2(h12(c + 3.1), h12(c + 5.7)) - 0.5) * 0.5;
    vec2 d = f - o; float l = length(d);
    float ring = sin((l - ph * 0.5) * 40.0) * smoothstep(0.0, 0.08, ph * 0.5 - l + 0.08) * (1.0 - ph) * smoothstep(0.5, 0.3, l);
    acc += d / max(l, 1e-3) * ring;
  }
  return acc * 0.12 * rain;
}
`;
