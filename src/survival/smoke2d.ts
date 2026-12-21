// The smoke bomb's cloud on a 2D canvas (decision 176): soft billowing puffs that sort with the people around them.
// Used by the 2D renderer and as the 3D renderer's fallback when its GPU effects are off. Allocation per frame is a
// few gradients per puff; the puff layouts are cached per seed.
import { type Puff, SMOKE, type SmokeFx, smokePuffs } from './smoke';

type Sprite = { depth: number; draw: () => void };
type Scr = (cx: number, cy: number) => { x: number; y: number };

const layouts = new Map<number, Puff[]>();
function layout(seed: number): Puff[] {
  let p = layouts.get(seed);
  if (!p) {
    if (layouts.size > 8) layouts.clear();
    p = smokePuffs(seed, SMOKE.puffsLow);
    layouts.set(seed, p);
  }
  return p;
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Push one sprite per puff (plus the ground haze and the burst ring) for every cloud.
 * `tw`: tile width in px; `nowMs`: real time for the billowing; `night`: 0..1; `calm`: reduced motion (no rolling, no burst ring).
 */
export function smokeSprites(ctx: CanvasRenderingContext2D, toScr: Scr, tw: number, clouds: SmokeFx[], nowMs: number, night: number, calm: boolean, out: Sprite[]) {
  const t = nowMs / 1000;
  // Neon noir: a cool grey by day, a blue-violet by night, lit from above, a magenta and cyan rim from the signs.
  const base = [mix(150, 62, night), mix(156, 66, night), mix(170, 96, night)];
  const cap = [mix(214, 120, night), mix(218, 126, night), mix(228, 170, night)];
  for (const c of clouds) {
    const puffs = layout(c.seed), k = c.k, thin = 1 - Math.min(1, k * 1.25);
    // Late in its life the cloud spreads, rises and goes see-through.
    const expand = 1 + 0.35 * (c.age > SMOKE.minutes / 2 ? thin : 0);
    const cellPx = tw / Math.SQRT2;
    // Ground haze: the cloud's foot, under everything in it.
    out.push({
      depth: c.x + c.y - c.r,
      draw: () => {
        const p = toScr(c.x, c.y), R = c.r * cellPx * 1.25 * c.spread * expand;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.scale(1, 0.5);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        g.addColorStop(0, `rgba(${base[0] | 0},${base[1] | 0},${base[2] | 0},${0.42 * k})`);
        g.addColorStop(0.7, `rgba(${base[0] | 0},${base[1] | 0},${base[2] | 0},${0.2 * k})`);
        g.addColorStop(1, `rgba(${base[0] | 0},${base[1] | 0},${base[2] | 0},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
        ctx.restore();
      },
    });
    // The burst: a bright ring rushing out in the first instant.
    if (!calm && c.age < SMOKE.grow) {
      const u = c.age / SMOKE.grow;
      out.push({
        depth: c.x + c.y + c.r,
        draw: () => {
          const p = toScr(c.x, c.y), R = c.r * cellPx * (0.3 + 1.1 * u);
          ctx.save();
          ctx.translate(p.x, p.y); ctx.scale(1, 0.5);
          ctx.strokeStyle = `rgba(235,240,255,${0.55 * (1 - u)})`; ctx.lineWidth = 6 * (1 - u) + 1;
          ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
          ctx.restore();
        },
      });
    }
    for (const pf of puffs) {
      // Each puff rolls on its own little circle and bobs; reduced motion keeps them still.
      const a = calm ? pf.phase : pf.phase + t * pf.spin * 1.6;
      const roll = calm ? 0 : 0.1 * c.r;
      const ox = (pf.dx / SMOKE.r) * c.r * c.spread * expand + Math.cos(a) * roll;
      const oy = (pf.dy / SMOKE.r) * c.r * c.spread * expand + Math.sin(a) * roll;
      const x = c.x + ox, y = c.y + oy;
      out.push({
        depth: x + y,
        draw: () => {
          const p = toScr(x, y);
          const bob = calm ? 0 : Math.sin(t * 0.9 + pf.phase) * 0.06;
          const lift = (pf.h * 0.55 + 0.4 * thin + bob) * tw * 0.62;
          const R = (pf.size / SMOKE.r) * c.r * cellPx * 1.35 * c.spread * (1 + 0.25 * thin);
          const al = Math.min(0.92, k * (0.78 + 0.22 * pf.tone));
          const cx = p.x, cy = p.y - lift;
          // Body: soft edged, denser at the core.
          const g = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
          g.addColorStop(0, `rgba(${base[0] | 0},${base[1] | 0},${base[2] | 0},${al})`);
          g.addColorStop(0.6, `rgba(${base[0] | 0},${base[1] | 0},${base[2] | 0},${al * 0.8})`);
          g.addColorStop(1, `rgba(${base[0] | 0},${base[1] | 0},${base[2] | 0},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
          // Lit top: a lighter cap up and to the left gives the puff volume.
          const hx = cx - R * 0.22, hy = cy - R * 0.3, H = R * 0.62;
          const h = ctx.createRadialGradient(hx, hy, 0, hx, hy, H);
          h.addColorStop(0, `rgba(${cap[0] | 0},${cap[1] | 0},${cap[2] | 0},${al * 0.55})`);
          h.addColorStop(1, `rgba(${cap[0] | 0},${cap[1] | 0},${cap[2] | 0},0)`);
          ctx.fillStyle = h; ctx.beginPath(); ctx.arc(hx, hy, H, 0, 7); ctx.fill();
          // Neon rim: magenta on one flank, cyan on the other, stronger at night.
          const rim = al * (0.1 + 0.3 * night);
          if (rim > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const side = pf.tone > 0.5 ? 1 : -1, rx = cx + side * R * 0.45, ry = cy + R * 0.2;
            const n = ctx.createRadialGradient(rx, ry, 0, rx, ry, R * 0.6);
            n.addColorStop(0, side > 0 ? `rgba(255,61,240,${rim})` : `rgba(46,230,255,${rim})`);
            n.addColorStop(1, side > 0 ? 'rgba(255,61,240,0)' : 'rgba(46,230,255,0)');
            ctx.fillStyle = n; ctx.beginPath(); ctx.arc(rx, ry, R * 0.6, 0, 7); ctx.fill();
            ctx.restore();
          }
        },
      });
    }
  }
}
