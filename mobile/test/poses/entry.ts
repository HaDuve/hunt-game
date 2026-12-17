// Frame strips of every action clip (pose.ts): each row is one clip sampled across its beats, drawn with the game's own figure.
import { CLIPS, N, poseState, drive, playing } from '../../../src/survival/pose';
import { poseFrame } from '../../../src/survival/render';

declare const window: any;
/** Rows: [label, clip sequence]. Each sequence is driven like the game drives it, so exits and crossfades show. */
window.strips = (rows: { label: string; want: string; ms: number; then?: string | null; thenMs?: number }[], frames: number, tw: number, look: string, hood: string) => {
  const cw = tw * 0.62, ch = tw * 0.62, lw = 150;
  const c = document.createElement('canvas');
  c.width = (lw + frames * cw) * 2; c.height = rows.length * ch * 2;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.fillStyle = '#0d1020'; ctx.fillRect(0, 0, c.width, c.height);
  rows.forEach((r, j) => {
    const y0 = j * ch;
    ctx.fillStyle = j % 2 ? '#121630' : '#0f1328'; ctx.fillRect(0, y0, c.width, ch);
    ctx.fillStyle = '#cfe8ff'; ctx.font = '600 15px system-ui'; ctx.textBaseline = 'middle';
    ctx.fillText(r.label, 10, y0 + ch / 2);
    // Drive at 60 fps over the whole sequence; keep `frames` evenly spaced snapshots.
    const total = r.ms + (r.thenMs ?? 0), ps = poseState(), snaps: { o: Float32Array | null; clip: string | null }[] = [];
    const every = total / (frames - 1);
    let next = 0;
    for (let t = 0; t <= total + 1; t += 1000 / 120) {
      const want = t < r.ms ? r.want : r.then === undefined ? null : r.then;
      const o = drive(ps, want, CLIPS[r.want]?.mode === 0 ? Math.min(1, t / r.ms) : -1, t, false);
      if (t >= next - 1e-6 && snaps.length < frames) { snaps.push({ o: o ? o.slice() : null, clip: playing(ps) }); next += every; }
    }
    snaps.forEach((sn, i) => {
      const x = lw + i * cw + cw / 2;
      ctx.strokeStyle = 'rgba(120,160,255,0.12)'; ctx.beginPath(); ctx.moveTo(x - cw / 2, y0 + ch * 0.86); ctx.lineTo(x + cw / 2, y0 + ch * 0.86); ctx.stroke();
      const alpha = sn.clip === 'hideIn' ? 0.6 : 1;
      poseFrame(ctx, x, y0 + ch * 0.86, tw, look as any, sn.o, hood, alpha);
      ctx.fillStyle = 'rgba(207,232,255,0.45)'; ctx.font = '10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(sn.clip ?? 'walk', x, y0 + ch * 0.95); ctx.textAlign = 'left';
    });
  });
  void N;
  return c.toDataURL('image/png');
};
