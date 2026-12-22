// A CanvasRenderingContext2D on top of Skia, so the game's own renderer (src/survival/render.ts) draws on
// iOS and Android unchanged. It covers exactly what the renderer uses: paths (lines, arcs, ellipses,
// arcTo, quadratic curves), fills and strokes, solid colours and radial gradients, dashes, shadows,
// global alpha, additive blending, transforms, text with emoji (via Skia paragraphs and the system font
// fallback) and offscreen layers (recorded pictures). The Skia API is passed in, so the same code runs
// in the app and in headless tests (CanvasKit in Node).
import type { SkCanvas, SkPaint, SkParagraph, SkPathBuilder, SkPicture, SkPictureRecorder, SkTypefaceFontProvider, Skia as SkiaApi } from '@shopify/react-native-skia';

// Skia enum values (kept local so this file needs no runtime import of the RN module).
const FILL = 0, STROKE = 1;
const CAP = { butt: 0, round: 1, square: 2 } as const;
const JOIN = { miter: 0, round: 1, bevel: 2 } as const;
const BLEND_SRC_OVER = 3, BLEND_PLUS = 12;
/** Canvas composite operations the renderer uses, as Skia blend modes. */
const BLEND: Record<string, number> = { 'source-over': 3, 'destination-out': 8, 'destination-in': 6, 'source-atop': 9, lighter: 12, screen: 14, multiply: 24 };
const TILE_CLAMP = 0;
const FONT_WEIGHT: Record<string, number> = { normal: 400, bold: 700 };

type M = [number, number, number, number, number, number]; // a b c d e f, like DOMMatrix 2D
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const inv = (m: M): M => {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-12;
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
};
/** 2D affine (a b c d e f) as Skia's 3×3 row-major matrix. */
const sk = (m: M) => [m[0], m[2], m[4], m[1], m[3], m[5], 0, 0, 1];

/** A radial (6 numbers) or linear (4) gradient, resolved to a Skia shader when it's used. */
export class SkGradient {
  stops: [number, string][] = [];
  constructor(readonly g: [number, number, number, number, number, number] | [number, number, number, number]) {}
  addColorStop(o: number, c: string) { this.stops.push([o, c]); }
}

type State = {
  fillStyle: string | SkGradient; strokeStyle: string | SkGradient; lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin;
  globalAlpha: number; composite: string; font: string; textAlign: CanvasTextAlign; textBaseline: CanvasTextBaseline;
  dash: number[]; dashOffset: number; shadowColor: string; shadowBlur: number; shadowOffsetX: number; shadowOffsetY: number; m: M;
};
const fresh = (): State => ({
  fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1, composite: 'source-over',
  font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', dash: [], dashOffset: 0,
  shadowColor: 'rgba(0,0,0,0)', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, m: [1, 0, 0, 1, 0, 0],
});

/** Parses a CSS font shorthand the renderer writes ("700 11px system-ui"). */
export function parseFont(f: string) {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(f)?.[1] ?? 10);
  const w = /\b([1-9]00|bold|normal)\b/.exec(f)?.[1] ?? '400';
  const weight = FONT_WEIGHT[w] ?? Number(w);
  const mono = /monospace/.test(f);
  return { size, weight, mono };
}

/** Text is laid out once per (font, text, colour) and reused: a frame draws the same labels over and over. */
class TextCache {
  private m = new Map<string, SkParagraph>();
  constructor(private Skia: typeof SkiaApi, private families: { sans: string[]; mono: string[] }, private provider?: SkTypefaceFontProvider) {}
  get(font: string, text: string, color: string) {
    const k = `${font}|${color}|${text}`;
    let p = this.m.get(k);
    if (!p) {
      const f = parseFont(font);
      const b = this.Skia.ParagraphBuilder.Make({ textStyle: { fontSize: f.size, fontFamilies: f.mono ? this.families.mono : this.families.sans, fontStyle: { weight: f.weight }, color: this.Skia.Color(color) } } as never, this.provider);
      b.addText(text);
      p = b.build();
      p.layout(100000);
      if (this.m.size > 600) this.m.clear();
      this.m.set(k, p);
    }
    return p;
  }
}

/** `provider` supplies fonts where there are no system fonts (CanvasKit in tests and on the web). */
export type SkiaEnv = { Skia: typeof SkiaApi; families?: { sans: string[]; mono: string[] }; provider?: SkTypefaceFontProvider };

/** The 2D context. `canvas` is the Skia canvas of the current frame (or of a layer's recording). */
export class Skia2D {
  private st: State = fresh();
  private stack: State[] = [];
  private path: SkPathBuilder;
  private fillPaint: SkPaint;
  private strokePaint: SkPaint;
  private text: TextCache;
  /** Set by drawImage when a layer is drawn: lets callers know what they need. */
  canvas!: SkCanvas;
  constructor(private env: SkiaEnv, cache?: TextCache) {
    const S = env.Skia;
    this.path = S.PathBuilder.Make();
    this.fillPaint = S.Paint(); this.fillPaint.setAntiAlias(true); this.fillPaint.setStyle(FILL as never);
    this.strokePaint = S.Paint(); this.strokePaint.setAntiAlias(true); this.strokePaint.setStyle(STROKE as never);
    this.text = cache ?? new TextCache(S, env.families ?? { sans: ['System', 'sans-serif'], mono: ['Menlo', 'monospace'] }, env.provider);
  }
  /** Starts drawing onto a canvas with a clean state (identity transform). */
  begin(canvas: SkCanvas) { this.canvas = canvas; this.st = fresh(); this.stack = []; this.path = this.env.Skia.PathBuilder.Make(); this.cmds = []; this.built = false; this.lastFill = ''; return this; }
  sharesTextWith() { return this.text; }

  // ----- state -----
  get fillStyle() { return this.st.fillStyle as never; } set fillStyle(v: string | SkGradient) { this.st.fillStyle = v; }
  get strokeStyle() { return this.st.strokeStyle as never; } set strokeStyle(v: string | SkGradient) { this.st.strokeStyle = v; }
  get lineWidth() { return this.st.lineWidth; } set lineWidth(v: number) { this.st.lineWidth = v; }
  get lineCap() { return this.st.lineCap; } set lineCap(v: CanvasLineCap) { this.st.lineCap = v; }
  get lineJoin() { return this.st.lineJoin; } set lineJoin(v: CanvasLineJoin) { this.st.lineJoin = v; }
  get globalAlpha() { return this.st.globalAlpha; } set globalAlpha(v: number) { this.st.globalAlpha = Math.max(0, Math.min(1, v)); }
  get globalCompositeOperation() { return this.st.composite; } set globalCompositeOperation(v: string) { this.st.composite = v; }
  get font() { return this.st.font; } set font(v: string) { this.st.font = v; }
  get textAlign() { return this.st.textAlign; } set textAlign(v: CanvasTextAlign) { this.st.textAlign = v; }
  get textBaseline() { return this.st.textBaseline; } set textBaseline(v: CanvasTextBaseline) { this.st.textBaseline = v; }
  get lineDashOffset() { return this.st.dashOffset; } set lineDashOffset(v: number) { this.st.dashOffset = v; }
  get shadowColor() { return this.st.shadowColor; } set shadowColor(v: string) { this.st.shadowColor = v; }
  get shadowBlur() { return this.st.shadowBlur; } set shadowBlur(v: number) { this.st.shadowBlur = v; }
  get shadowOffsetX() { return this.st.shadowOffsetX; } set shadowOffsetX(v: number) { this.st.shadowOffsetX = v; }
  get shadowOffsetY() { return this.st.shadowOffsetY; } set shadowOffsetY(v: number) { this.st.shadowOffsetY = v; }
  setLineDash(d: number[]) { this.st.dash = d.length % 2 ? [...d, ...d] : [...d]; }
  getLineDash() { return [...this.st.dash]; }
  save() { this.stack.push({ ...this.st, dash: [...this.st.dash] }); this.canvas.save(); }
  restore() { const s = this.stack.pop(); if (!s) return; this.st = s; this.canvas.restore(); }

  // ----- transforms -----
  private apply(n: M) { this.st.m = mul(this.st.m, n); this.canvas.concat(sk(n) as never); }
  translate(x: number, y: number) { this.apply([1, 0, 0, 1, x, y]); }
  scale(x: number, y: number) { this.apply([x, 0, 0, y, 0, 0]); }
  rotate(a: number) { const c = Math.cos(a), s = Math.sin(a); this.apply([c, s, -s, c, 0, 0]); }
  transform(a: number, b: number, c: number, d: number, e: number, f: number) { this.apply([a, b, c, d, e, f]); }
  setTransform(a: number | DOMMatrix2DInit = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
    const n: M = typeof a === 'number' ? [a, b, c, d, e, f] : [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0];
    this.canvas.concat(sk(mul(inv(this.st.m), n)) as never);
    this.st.m = n;
  }
  resetTransform() { this.setTransform(1, 0, 0, 1, 0, 0); }
  getTransform() { const [a, b, c, d, e, f] = this.st.m; return { a, b, c, d, e, f } as DOMMatrix; }

  // ----- paths -----
  // Frame rate on phones: every call into Skia crosses the JS/native bridge, so straight lines and moves are
  // collected in a plain array and handed over in one call (MakeFromCmds) when the path is filled or stroked.
  // Curves still go straight to the builder; the array is flushed into it first, so the order is kept.
  private cmds: number[][] = [];
  private built = false; // anything in the native builder yet
  private flush() {
    if (!this.cmds.length) return;
    const p = this.env.Skia.Path.MakeFromCmds(this.cmds as never);
    if (p) { this.path.addPath(p); this.built = true; }
    this.cmds = [];
  }
  private empty() { return !this.cmds.length && (!this.built || this.path.isEmpty()); }
  /** The path so far, as one native object. */
  private current() {
    if (!this.built) return this.env.Skia.Path.MakeFromCmds(this.cmds as never) ?? this.env.Skia.PathBuilder.Make().build();
    this.flush();
    return this.path.build();
  }
  beginPath() { this.cmds = []; if (this.built) { this.path = this.env.Skia.PathBuilder.Make(); this.built = false; } }
  closePath() { if (this.cmds.length) this.cmds.push([5]); else if (this.built) this.path.close(); }
  moveTo(x: number, y: number) { this.cmds.push([0, x, y]); }
  lineTo(x: number, y: number) { this.cmds.push([this.empty() ? 0 : 1, x, y]); }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) { const e = this.empty(); this.flush(); this.built = true; if (e) this.path.moveTo(cx, cy); this.path.quadTo(cx, cy, x, y); }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number) { const e = this.empty(); this.flush(); this.built = true; if (e) this.path.moveTo(a, b); this.path.cubicTo(a, b, c, d, x, y); }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) { const e = this.empty(); this.flush(); this.built = true; if (e) this.path.moveTo(x1, y1); this.path.arcToTangent(x1, y1, x2, y2, r); }
  rect(x: number, y: number, w: number, h: number) { this.flush(); this.built = true; this.path.addRect(this.env.Skia.XYWHRect(x, y, w, h)); }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw = false) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  /** Canvas arc semantics: a line from the current point to the arc's start, then the arc (a full turn when the sweep is ≥ 2π). */
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw = false) {
    if (rx < 0 || ry < 0) return;
    const TAU = Math.PI * 2;
    let sweep = a1 - a0;
    if (!ccw && sweep >= TAU) sweep = TAU;
    else if (ccw && -sweep >= TAU) sweep = -TAU;
    else if (!ccw) { sweep = ((sweep % TAU) + TAU) % TAU; }
    else { sweep = -((((a0 - a1) % TAU) + TAU) % TAU); }
    const oval = this.env.Skia.XYWHRect(-rx, -ry, rx * 2, ry * 2);
    const deg = (v: number) => (v * 180) / Math.PI;
    const p = this.env.Skia.PathBuilder.Make();
    const first = !this.empty();
    this.flush(); this.built = true;
    // Two half sweeps for a full turn (Skia drops a single 360° arcTo).
    if (Math.abs(sweep) >= TAU - 1e-9) { p.arcToOval(oval, deg(a0), deg(sweep / 2), true); p.arcToOval(oval, deg(a0 + sweep / 2), deg(sweep / 2), false); }
    else p.arcToOval(oval, deg(a0), deg(sweep), true);
    const c = Math.cos(rot), s = Math.sin(rot);
    p.transform([c, -s, x, s, c, y, 0, 0, 1] as never);
    // extend = true joins the arc to the current point with a line, like canvas.
    this.path.addPath(p.build(), undefined, first);
  }

  // ----- paint -----
  /** What the fill paint was last set to: a run of shapes in one colour sets it once. */
  private lastFill = '';
  private colorOf(style: string | SkGradient, paint: SkPaint) {
    const S = this.env.Skia;
    const plain = typeof style === 'string' && !(this.st.shadowBlur > 0 || this.st.shadowOffsetX || this.st.shadowOffsetY);
    const sig = plain && paint === this.fillPaint ? `${style}|${this.st.globalAlpha}|${this.st.composite}` : '';
    if (sig && sig === this.lastFill) return;
    if (paint === this.fillPaint) this.lastFill = sig;
    if (typeof style === 'string') {
      paint.setShader(null as never);
      paint.setColor(S.Color(style));
      paint.setAlphaf(this.alphaOf(style) * this.st.globalAlpha);
    } else {
      const stops = [...style.stops].sort((a, b) => a[0] - b[0]);
      paint.setColor(S.Color('#000'));
      paint.setAlphaf(this.st.globalAlpha);
      const cols = stops.map((x) => S.Color(x[1])), at = stops.map((x) => x[0]);
      if (style.g.length === 4) {
        const [x0, y0, x1, y1] = style.g;
        paint.setShader(S.Shader.MakeLinearGradient(S.Point(x0, y0), S.Point(x1, y1), cols, at, TILE_CLAMP as never));
      } else {
        const [x0, y0, r0, x1, y1, r1] = style.g;
        paint.setShader(S.Shader.MakeTwoPointConicalGradient(S.Point(x0, y0), r0, S.Point(x1, y1), r1, cols, at, TILE_CLAMP as never));
      }
    }
    paint.setBlendMode((BLEND[this.st.composite] ?? BLEND_SRC_OVER) as never);
    const sh = this.st.shadowBlur > 0 || this.st.shadowOffsetX || this.st.shadowOffsetY;
    paint.setImageFilter(sh && this.alphaOf(this.st.shadowColor) > 0
      ? S.ImageFilter.MakeDropShadow(this.st.shadowOffsetX, this.st.shadowOffsetY, this.st.shadowBlur / 2, this.st.shadowBlur / 2, S.Color(this.st.shadowColor), null)
      : (null as never));
  }
  private alphaCache = new Map<string, number>();
  /** The alpha a CSS colour string carries (Skia.Color keeps it, but we multiply with globalAlpha ourselves). */
  private alphaOf(c: string) {
    let a = this.alphaCache.get(c);
    if (a === undefined) { const col = this.env.Skia.Color(c) as unknown as ArrayLike<number> | number; a = typeof col === 'number' ? ((col >>> 24) & 255) / 255 : col[3]; this.alphaCache.set(c, a); }
    return a;
  }
  /** Clips to the current path (restored with the state, like canvas). */
  clip() { this.canvas.clipPath(this.current(), 1 as never, true); }
  fill() { this.colorOf(this.st.fillStyle, this.fillPaint); this.canvas.drawPath(this.current(), this.fillPaint); }
  stroke() {
    const p = this.strokePaint, S = this.env.Skia;
    this.colorOf(this.st.strokeStyle, p);
    p.setStrokeWidth(this.st.lineWidth);
    p.setStrokeCap(CAP[this.st.lineCap] as never);
    p.setStrokeJoin(JOIN[this.st.lineJoin] as never);
    p.setPathEffect(this.st.dash.length && this.st.dash.some((x) => x > 0) ? S.PathEffect.MakeDash(this.st.dash, this.st.dashOffset) : (null as never));
    this.canvas.drawPath(this.current(), p);
  }
  fillRect(x: number, y: number, w: number, h: number) { this.colorOf(this.st.fillStyle, this.fillPaint); this.canvas.drawRect(this.env.Skia.XYWHRect(x, y, w, h), this.fillPaint); }
  strokeRect(x: number, y: number, w: number, h: number) { this.beginPath(); this.rect(x, y, w, h); this.stroke(); }
  clearRect(x: number, y: number, w: number, h: number) { const S = this.env.Skia, p = S.Paint(); p.setBlendMode(0 as never); this.canvas.drawRect(S.XYWHRect(x, y, w, h), p); }
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) { return new SkGradient([x0, y0, r0, x1, y1, r1]) as unknown as CanvasGradient; }
  createLinearGradient(x0: number, y0: number, x1: number, y1: number) { return new SkGradient([x0, y0, x1, y1]) as unknown as CanvasGradient; }

  // ----- text -----
  measureText(t: string) { return { width: this.text.get(this.st.font, t, '#000').getMaxIntrinsicWidth() } as TextMetrics; }
  fillText(t: string, x: number, y: number, maxWidth?: number) {
    const style = typeof this.st.fillStyle === 'string' ? this.st.fillStyle : '#000';
    const a = this.alphaOf(style) * this.st.globalAlpha;
    if (a <= 0) return;
    const p = this.text.get(this.st.font, t, style);
    const w = p.getMaxIntrinsicWidth();
    const lm = p.getLineMetrics()[0];
    const asc = lm?.ascent ?? parseFont(this.st.font).size * 0.8, desc = lm?.descent ?? parseFont(this.st.font).size * 0.2, top2base = lm?.baseline ?? asc;
    const al = this.st.textAlign;
    const sx = maxWidth !== undefined && w > maxWidth && maxWidth > 0 ? maxWidth / w : 1;
    const left = al === 'center' ? -w / 2 : al === 'right' || al === 'end' ? -w : 0;
    const bl = this.st.textBaseline;
    const base = bl === 'middle' ? (asc - desc) / 2 : bl === 'top' || bl === 'hanging' ? asc : bl === 'bottom' || bl === 'ideographic' ? -desc : 0;
    const c = this.canvas;
    c.save();
    c.translate(x, y + base);
    if (sx !== 1) c.scale(sx, 1);
    const S = this.env.Skia;
    const shadow = (this.st.shadowBlur > 0 || this.st.shadowOffsetY || this.st.shadowOffsetX) && this.alphaOf(this.st.shadowColor) > 0;
    let layered = false;
    if (a < 0.999 || shadow || this.st.composite === 'lighter') {
      const lp = S.Paint(); lp.setAlphaf(a);
      if (this.st.composite === 'lighter') lp.setBlendMode(BLEND_PLUS as never);
      if (shadow) lp.setImageFilter(S.ImageFilter.MakeDropShadow(this.st.shadowOffsetX, this.st.shadowOffsetY, this.st.shadowBlur / 2, this.st.shadowBlur / 2, S.Color(this.st.shadowColor), null));
      c.saveLayer(lp); layered = true;
    }
    p.paint(c, left, -top2base);
    if (layered) c.restore();
    c.restore();
  }
  strokeText() { /* not used by the renderer */ }

  // ----- images (offscreen layers) -----
  drawImage(img: unknown, dx: number, dy: number, dw?: number, dh?: number) {
    const l = img as SkiaLayer;
    const pic = l.picture();
    if (!pic) return;
    const c = this.canvas;
    c.save();
    c.translate(dx, dy);
    if (dw !== undefined && dh !== undefined) c.scale(dw / l.cssW, dh / l.cssH);
    // A layer drawn with erasing blends (the night's light mask) must be flattened on its own first, or its
    // 'destination-out' would punch through the main canvas instead of the layer.
    if (this.st.globalAlpha < 1 || (l as { isolate?: boolean }).isolate) { const lp = this.env.Skia.Paint(); lp.setAlphaf(this.st.globalAlpha); c.saveLayer(lp); c.drawPicture(pic); c.restore(); }
    else c.drawPicture(pic);
    c.restore();
  }
}

/**
 * An offscreen layer (what render.ts gets from setLayerFactory): drawing into it records a Skia picture,
 * which is thread-safe and replays on the GPU without any JavaScript work. Setting width or height
 * starts a fresh recording, like resizing a canvas clears it.
 */
export class SkiaLayer {
  private rec: SkPictureRecorder | null = null;
  private pic: SkPicture | null = null;
  private ctx: Skia2D;
  private w = 300; private h = 150;
  constructor(private env: SkiaEnv, text?: Skia2D) { this.ctx = new Skia2D(env, text?.sharesTextWith()); }
  get width() { return this.w; } set width(v: number) { this.w = v; this.reset(); }
  get height() { return this.h; } set height(v: number) { this.h = v; this.reset(); }
  /** Size in the units the layer was drawn in (the renderer scales by the context's transform, 1 on native). */
  cssW = 300; cssH = 150;
  private reset() { this.rec = null; this.pic = null; }
  getContext(): CanvasRenderingContext2D {
    if (!this.rec) {
      this.rec = this.env.Skia.PictureRecorder();
      const c = this.rec.beginRecording(this.env.Skia.XYWHRect(0, 0, this.w, this.h));
      this.ctx.begin(c);
      this.pic = null;
    }
    this.cssW = this.w; this.cssH = this.h;
    return this.ctx as unknown as CanvasRenderingContext2D;
  }
  picture() {
    if (this.rec) { this.pic = this.rec.finishRecordingAsPicture(); this.rec = null; }
    return this.pic;
  }
}

/** Records one frame: hands `draw` a 2D context and returns the picture. */
export function recordFrame(env: SkiaEnv, ctx: Skia2D, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): SkPicture {
  const rec = env.Skia.PictureRecorder();
  const c = rec.beginRecording(env.Skia.XYWHRect(0, 0, w, h));
  ctx.begin(c);
  draw(ctx as unknown as CanvasRenderingContext2D);
  return rec.finishRecordingAsPicture();
}
