// The comic-chrome finish, shared by the street (actors.ts) and the portraits (bust.ts): light falls in steps, shade is hatched with
// ink once it is large enough to see, steel mirrors a small painted sky, and a thin ink line runs along the edges.
/** `comic(...)`: `n` normal, `E` to the eye, `L` to the key light, `mark` 1 chrome, 0.5 skin, 0 the rest (sculpt.ts), `h` how far along
 *  the hatching (figure units), `line` how much ink on the edges. */
export const COMIC = `
  float inkStep(float x, float e, float w) { return smoothstep(e - w, e + w, x); }
  vec3 comic(vec3 col, vec3 n, vec3 E, vec3 L, vec3 amb, vec3 sun, float mark, float gloss, float h, float line) {
    float nl = dot(n, L), soft = mark > 0.25 && mark < 0.75 ? 0.035 : 0.07;
    float t = 0.1 + 0.24 * inkStep(nl, -0.22, soft) + 0.34 * inkStep(nl, 0.2, soft) + 0.32 * inkStep(nl, 0.62, soft);
    bool flesh = mark > 0.25 && mark < 0.75;
    vec3 c = col * (amb * (0.42 + 0.6 * t) + sun * t) * (flesh ? vec3(0.93, 0.86, 0.82) : vec3(1.0)), r = reflect(-E, n);
    if (mark > 0.75) {
      // Dark horizon, pale floor glow, bright sky, white lamp: hard bands, as a pen would put them.
      float low = 1.0 - inkStep(r.y, -0.5, 0.05), sky = inkStep(r.y, 0.18, 0.04), top = inkStep(r.y, 0.66, 0.05);
      vec3 env = mix(vec3(0.17, 0.14, 0.27), vec3(0.5, 0.56, 0.8), low * 0.75); env = mix(env, vec3(0.62, 0.72, 0.95), sky) + vec3(0.8, 0.78, 0.72) * top;
      env += vec3(0.42, 0.06, 0.3) * smoothstep(0.45, 0.9, -r.x + r.z) * 0.5 + vec3(0.04, 0.3, 0.38) * smoothstep(0.45, 0.9, r.x - r.z) * 0.5;
      c = mix(c, col * env * (amb + sun * 0.75), 0.82);
    }
    c += (amb * 0.35 + sun) * inkStep(max(dot(r, L), 0.0), 0.93 - 0.05 * gloss, 0.02) * max(gloss, 0.0) * 0.55;
    // Ink: hatching in the dark steps, fading out where its lines would be thinner than a pixel or two, and a line at the edge.
    float w = fwidth(h) , room = 1.0 - smoothstep(0.12, 0.3, w), dark = 1.0 - inkStep(nl, -0.02, 0.16);
    float hatch = smoothstep(0.62 - 0.35 * dark, 0.72 - 0.35 * dark + w * 2.0, abs(fract(h) - 0.5) * 2.0) * dark * room * (mark > 0.75 ? 0.25 : 0.5);
    float f = 1.0 - max(dot(n, E), 0.0), edge = smoothstep(0.7, 0.86, f) * line;
    vec3 ink = vec3(0.022, 0.012, 0.034) + col * 0.06;
    return mix(c, ink, max(hatch, edge));
  }`;
