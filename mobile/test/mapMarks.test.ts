// The city maps' icons (QA, Dec 2026): the deploy map shows where the run starts with the "you" pin (which replaced the
// glowing dot on the in-run map too), and every icon on every map has a card that says what it is.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-native', async () => (await import('./rn-mock')).rn());
vi.mock('react-native-reanimated', async () => (await import('./rn-mock')).reanimated());
vi.mock('react-native-svg', async () => (await import('./rn-mock')).svg());
vi.mock('../src/ui/Portrait', async () => (await import('./rn-mock')).portrait());
vi.mock('../src/ui/Carriage', async () => (await import('./rn-mock')).carriage());

import { CINE, DEPLOY, Game, UNDER_MS, type Store } from '../src/game/game';
import { place } from '../src/ui/readouts';
import { GameContext } from '../src/ui/useGame';
import { BARRIERS, CITY, CITY_SHAPE } from '../../src/survival/city';
import { grid, queue, spotsNear } from '../../src/survival/sim';
import { setAudioPlatform } from '../../src/survival/audio';
import { DE } from '../../src/survival/i18n.de';
import { MARK_CARD, MARK_MIN, baseMarks, markOnPlan, markRect, type MapMark } from '../src/ui/MapMarks';
import { dropFrame, mapCentre, mapScale, planRect, plateText, spotAt } from '../src/ui/mapGeom';
import { T } from '../src/ui/theme';
import { YOU_TAG_H, youTagAt, youTagText, youTagWidth } from '../src/ui/youTag';

setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: () => {}, onHidden: () => {} });
class FakeClock {
  t = 1000; private q: { at: number; f: () => void }[] = []; private seeds = 0;
  now = () => this.t;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game) { const end = this.t + ms; while (this.t < end) { this.t = Math.min(end, this.t + 1000 / 60); while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f(); g?.frame(this.t); } }
}
const memStore = (): Store => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; };
let clk: FakeClock, g: Game;
beforeEach(() => { clk = new FakeClock(); g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700); });
const render = (el: ReactElement) => renderToStaticMarkup(h(GameContext.Provider, { value: g }, el));
const W = 340, H = 500;
const toLineup = () => { g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); };
const cardOk = (m: MapMark) => {
  expect(typeof m.card, m.key).toBe('object');
  const c = m.card as { title: string; text?: string; rows?: unknown[] };
  expect(c.title.length, m.key).toBeGreaterThan(2);
  expect((c.text ?? '').length + (c.rows?.length ?? 0), m.key).toBeGreaterThan(0);
  expect(m.label.length, m.key).toBeGreaterThan(2);
};

describe('the full-screen map before the drop (decision 229)', () => {
  const room = { top: 102, bottom: 84, left: 70, right: 296, edge: { top: 8, bottom: 8 } };
  it('the canvas covers the screen, and the city is as large as the free space allows, clear of the controls', () => {
    const shapes = [[3, 3], [2, 2], [3, 2], [2, 3]], old = { ...CITY_SHAPE };
    try {
      for (const [cols, rows] of shapes) for (const [w, h] of [[390, 844], [360, 640], [820, 1180], [1440, 900], [844, 390]]) {
        CITY_SHAPE.cols = cols; CITY_SHAPE.rows = rows;
        const { whole: f, close } = dropFrame(w, h, room), at = `${cols}x${rows} on ${w}x${h}`;
        for (const x of close ? [f, close] : [f]) {
          expect(x.canvas, at).toBeGreaterThanOrEqual(w);
          // The plan and its padding add up to the canvas exactly, so the spots to press sit on the art.
          expect(x.W * x.k + x.pad.l + x.pad.r, at).toBeCloseTo(x.canvas, 6);
          expect(x.H * x.k + x.pad.t + x.pad.b, at).toBeCloseTo(h, 6);
        }
        // The districts reach across or down nearly all of the free space.
        const k = mapScale(f.W, f.H), tall = rows * 170 * k / f.H, broad = cols * 116 * k / f.W;
        expect(Math.max(tall, broad), at).toBeGreaterThan(0.85);
        expect(Math.max(tall, broad), at).toBeLessThanOrEqual(1);
        if (w > h) expect(f.side, at).toBe(true);
      }
      // Three across and two down on a phone: wider than the screen, so it opens close up.
      CITY_SHAPE.cols = 3; CITY_SHAPE.rows = 2;
      const c = dropFrame(390, 844, room);
      expect(c.close!.canvas).toBeGreaterThan(390);
      expect(mapScale(c.close!.W, c.close!.H) * c.close!.k).toBeGreaterThan(mapScale(c.whole.W, c.whole.H) * c.whole.k * 1.2);
    } finally { Object.assign(CITY_SHAPE, old); }
  });
});

describe('the start point on the deploy map', () => {
  it('a pin stands on the exact street the run drops you onto, and says so on hover', async () => {
    const { Lineup } = await import('../src/ui/Covers');
    toLineup();
    expect(g.screen).toBe('deploy');
    g.showDropMap();
    // Rendered without a layout pass on the mock's 390×844 screen, close up when the city is wide.
    const fr = dropFrame(390, 844, { top: 102, bottom: 84, left: 70, right: 296, edge: { top: 8, bottom: 8 } }), { W, H } = fr.close ?? fr.whole;
    const html = render(h(Lineup, { insets: { top: 0, bottom: 0 } }));
    const p = spotAt(g.setup.start, g.s.runner.pos, W, H);
    expect(html).toContain(`translate(${p.x},${p.y}) scale(1.3)`);
    // Not the district's centre: the drop spot itself.
    const c = mapCentre(g.setup.start, W, H);
    expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeGreaterThan(0.5);
    const card = MARK_CARD.start(CITY[g.setup.start].name, '08:00') as { title: string; sub: string; tone: string };
    expect(card.title).toBe('Start point');
    expect(card.sub).toContain(CITY[g.setup.start].name);
    expect(card.tone).toBe(T.amber);
  });
});

describe('the in-run map', () => {
  it('shows you as the same pin, not the old glowing dot', async () => {
    const { CityMap } = await import('../src/ui/Overlays');
    toLineup(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.toggleMap();
    const html = render(h(CityMap, { maxWidth: 370, maxHeight: 820 }));
    expect(html).toMatch(/translate\([-\d.]+,[-\d.]+\) scale\(1\)/);
    // The dot was an amber disc with a faint amber ring round it.
    expect(html).not.toMatch(/strokeOpacity="0.4"[^>]*stroke="#[0-9a-f]+"[^>]*r="10"/i);
  });
  it('lights you up and says "You are here", over everything else on the map', async () => {
    const { CityMap, mapFrame } = await import('../src/ui/Overlays');
    toLineup(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.toggleMap();
    const html = render(h(CityMap, { maxWidth: 370, maxHeight: 820 })), F = mapFrame(370, 820), p = spotAt(g.s.d, g.s.runner.pos, F.W, F.H);
    const glow = html.match(/<svg-circle cx="([-\d.]+)" cy="([-\d.]+)" r="46" fill="url\(#youGlow\)"/)!;
    expect(Math.abs(+glow[1] - p.x)).toBeLessThan(1); expect(Math.abs(+glow[2] - p.y)).toBeLessThan(1);
    // The tag is over every name plate, the glow under them.
    expect(html).toContain('YOU ARE HERE');
    for (const c of CITY) expect(html.indexOf('url(#youGlow)')).toBeLessThan(html.indexOf(`>${c.name}</svg-text>`));
    for (const c of CITY) expect(html.indexOf('YOU ARE HERE')).toBeGreaterThan(html.lastIndexOf(`>${c.name}</svg-text>`));
  });
  it('the tag stays on the map, off the pin, and moves off an icon it would cover', () => {
    const w = youTagWidth(youTagText());
    for (let x = 0; x <= W; x += 10) for (let y = 0; y <= H; y += 10) {
      const q = youTagAt({ x, y }, w, W, H);
      expect(q.x - w / 2).toBeGreaterThanOrEqual(0); expect(q.x + w / 2).toBeLessThanOrEqual(W);
      expect(q.y - YOU_TAG_H / 2).toBeGreaterThanOrEqual(0); expect(q.y + YOU_TAG_H / 2).toBeLessThanOrEqual(H);
    }
    const you = { x: 170, y: 250 }, up = youTagAt(you, w, W, H);
    expect(up.y).toBeLessThan(you.y - 32);
    expect(youTagAt(you, w, W, H, [{ ...up, r: 9 }]).y).toBeGreaterThan(you.y);
  });
  it('has a card for you, your waypoint and every shared icon', async () => {
    const { cityMapData, cityMarks } = await import('../src/ui/Overlays');
    toLineup(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.toggleMap();
    const other = CITY.find((c) => c.id !== g.s.d)!.id;
    g.setPin(other, 0.3, 0.6);
    const m = cityMapData(g)!;
    const marks = cityMarks(m, W, H);
    const keys = marks.map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('you');
    if (m.pin) expect(keys).toContain('pin');
    marks.forEach(cardOk);
    // The waypoint mark sits on the waypoint, and a press on it sets the waypoint there again.
    const pin = marks.find((x) => x.key === 'pin');
    if (pin) { const f = markOnPlan(pin, W, H)!; expect(f.x).toBeCloseTo(m.pin!.x, 2); expect(f.y).toBeCloseTo(m.pin!.y, 2); }
  });
});

describe('the map opens on what a note said (decision 328)', () => {
  const run = () => { toLineup(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; g.s.hunters = []; g.s.rpg!.picks = 0; };
  /** You stand at a board that knows of a shard next door, or narrows one down here, and read it. */
  const read = (rough = false) => {
    const s = g.s, at = grid(s).spots('N')[0], d = rough ? s.d : (s.d + 1) % CITY.length, spot = CITY[d].grid.nearestWalkable({ x: 60, y: 90 });
    s.exit.known = false; s.exit.found = false;
    s.clues = [{ d, at: spot, hint: { x: spot.x + 8, y: spot.y }, r: 24, known: rough }];
    s.runner.pos = grid(s).nearestWalkable(at); s.used = {};
    queue(s, { kind: 'spot', ...spotsNear(s, at).find((o) => o.verb === 'read')! }); g.setSpeed(1);
    for (let i = 0; i < 200 && !s.notice; i++) { clk.advance(50, g); g.tip = null; }
    expect(s.notice).toHaveLength(1);
    return s.clues[0];
  };
  const settle = () => { for (let i = 0; i < 100 && !g.mapOpen; i++) { clk.advance(50, g); g.tip = null; } };
  it('a new shard: the map comes up by itself with the note on its circle, and time stands still', async () => {
    const { CityMap, cityMapData, cityMarks, newsMarks } = await import('../src/ui/Overlays');
    run(); const c = read(); settle();
    expect(g.mapOpen).toBe(true); expect(g.paused()).toBe(true);
    const m = cityMapData(g)!, [n] = newsMarks(m, W, H), mark = cityMarks(m, W, H).find((x) => x.key.startsWith('sg'))!;
    expect(n).toMatchObject({ d: c.d, door: false, was: null });
    // The paper lies in the middle of the circle, where the shard's icon is on the plain map.
    expect(mark.key).toBe(`sg${c.d}-0`); expect(mark.x).toBeCloseTo(n.x, 5); expect(mark.y).toBeCloseTo(n.y, 5);
    const html = render(h(CityMap, { maxWidth: 370, maxHeight: 820 }));
    expect(html).toContain('New lead'); expect(html).toContain('A shard is hidden in this circle.'); expect(html).toContain(CITY[c.d].name);
    // Nothing else on it asks for attention: no tag on you, no crew, one button.
    expect(html).not.toContain('YOU ARE HERE'); expect(html).not.toContain(g.s.rivals![0].name); expect(html.split('Set waypoint').length).toBeGreaterThan(1);
    // A press meant for the street sets no waypoint.
    expect(g.mapSettling()).toBe(true); clk.advance(600, g); expect(g.mapSettling()).toBe(false);
    // Only once: opened again it is the city map, with the shard as a mark like any other.
    g.closeMap(); clk.advance(1500, g); expect(g.mapOpen).toBe(false);
    g.toggleMap(); expect(cityMapData(g)!.signals[0].news).toBeNull(); expect(render(h(CityMap, { maxWidth: 370, maxHeight: 820 }))).toContain('City map');
  });
  it('a shard you knew of roughly: the smaller circle, with the old one round it', async () => {
    const { cityMapData, newsMarks } = await import('../src/ui/Overlays');
    run(); read(true); settle();
    const [n] = newsMarks(cityMapData(g)!, W, H);
    expect(n.was!.r / n.r).toBeCloseTo(2, 0); expect(g.mapNews!.marks[0].from!.r).toBe(24);
  });
  it('waits for a chase to end, and M shows it before that', () => {
    run(); const s = g.s; read(); g.mapOpen = false; g.mapNews = null;
    const hint = s.clues[0].hint; s.notice = [{ d: s.clues[0].d, door: false, hint: { ...hint }, r: 24 }];
    const chase = vi.spyOn(g.busy, 'free').mockReturnValue(false);
    clk.advance(1000, g); expect(g.mapOpen).toBe(false);
    g.toggleMap(); expect(g.mapNews!.marks).toHaveLength(1); expect(s.notice).toBeUndefined();
    chase.mockRestore();
  });
});

describe('every map icon explains itself', () => {
  it('one mark per metro station, barrier and name plate, plus the glyphs, each with a card', () => {
    const marks = baseMarks(W, H, (id) => ({ title: CITY[id].name, text: 'x' }));
    expect(marks.filter((m) => m.key.startsWith('st'))).toHaveLength(CITY.filter((c) => c.hasSubway).length);
    expect(marks.filter((m) => m.key.startsWith('ba'))).toHaveLength(BARRIERS.length);
    expect(marks.filter((m) => m.key.startsWith('pl'))).toHaveLength(CITY.length);
    marks.forEach(cardOk);
    // A station's press lands inside its own district's plan.
    for (const m of marks.filter((x) => x.key.startsWith('st'))) { const f = markOnPlan(m, W, H)!; expect(f.x).toBeGreaterThan(0); expect(f.x).toBeLessThan(1); expect(f.y).toBeGreaterThan(0); expect(f.y).toBeLessThan(1); }
  });
  it('a mark covers its icon on screen, never smaller than a fingertip spot', () => {
    const box = { w: 390, h: 600 };
    const r = markRect({ x: 170, y: 250, r: 1 }, W, H, box.w, box.h);
    expect(r.width).toBe(MARK_MIN); expect(r.height).toBe(MARK_MIN);
    const k = Math.min(box.w / W, box.h / H), ox = (box.w - W * k) / 2, oy = (box.h - H * k) / 2;
    expect(r.left + r.width / 2).toBeCloseTo(ox + 170 * k, 5); expect(r.top + r.height / 2).toBeCloseTo(oy + 250 * k, 5);
    const big = markRect({ x: 170, y: 250, r: 20 }, W, H, box.w, box.h);
    expect(big.width).toBeCloseTo(40 * k, 5);
    // Same frame as the districts' own hotspots.
    const pr = planRect(0, W, H, box.w, box.h);
    expect(pr.width).toBeGreaterThan(0);
  });
  it('a name plate never writes over its own icon or past its edges, in either language', () => {
    // About as wide as the letters come out in the browser's extra bold.
    const real = (n: string, size: number) => n.length * 0.6 * size;
    for (const en of ['Old Town', 'Downtown', 'Harbor', 'Riverside', 'Market', 'Campus', 'Central Station', 'Rail Yards', 'Suburbs', 'Neon Strip', 'Civic Quarter', 'Underpass']) for (const n of [en, DE[en]]) {
      const p = plateText(n), w = real(n, p.size);
      expect(p.x + w / 2, n).toBeLessThan(51); expect(p.x - w / 2, n).toBeGreaterThan(p.icon ? -33 : -51);
      expect(p.size, n).toBeGreaterThan(9.5);
    }
    // A map drawn at half size: short names reach 10 px by growing in their plates, and still fit.
    const small = plateText('Harbor', 0.56); expect(small.size * 0.56).toBeCloseTo(10, 1); expect(real('Harbor', small.size) / 2 + small.x).toBeLessThan(51);
    expect(plateText('Old Town').icon).toBe(true); expect(plateText('Hauptbahnhof').icon).toBe(false);
  });
  it('a trip map names no crew; a phone on its side keeps the drawing at full height', async () => {
    const { CityMap, mapFrame } = await import('../src/ui/Overlays');
    toLineup(); g.skipLineup(); g.breakoutSkip(); g.closeControls(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    const s = g.s, to = CITY.find((c) => c.hasSubway && c.id !== s.d)!, crew = s.rivals![0];
    crew.last = { d: s.d, at: { ...s.runner.pos }, r: 5, t: s.t };
    g.toggleMap();
    const map = () => render(h(CityMap, { maxWidth: 370, maxHeight: 820 }));
    // Your own map names the crew under the drawing, and never says where they were pinged (decision 328).
    expect(map()).toContain(crew.name); expect(map()).not.toContain(`${crew.name.toUpperCase()}</svg-text>`); expect(map()).not.toContain('last ping');
    g.closeMap();
    s.travel = { mode: 'subway', from: s.d, to: to.id, depart: s.t, arrive: s.t + 12, at: { x: 1, y: 1 }, loop: { order: [to.id, s.d], i: 0, passed: 0, start: s.d } };
    clk.advance(UNDER_MS + 100, g);
    const html = map();
    expect(html).toContain('in 12 min'); expect(html).not.toContain(crew.name); expect(html).toContain(`+ ${to.edge}`);
    // The status bar keeps the district you left until you step out.
    expect(place(s).name).toBe(CITY[s.d].name);
    expect(mapFrame(824, 370).h).toBeGreaterThan(250);
    // Two stops on it is still where you got on, not the last station the train went through.
    const third = CITY.find((c) => c.id !== s.d && c.id !== to.id)!;
    s.travel.from = to.id; s.travel.to = third.id; s.travel.loop = { ...s.travel.loop!, order: [to.id, third.id, s.d], i: 1, passed: 1 };
    expect(place(s).name).toBe(CITY[s.d].name);
  });
  it('the stops say what you know of them, and end where you get off', async () => {
    const { StopList } = await import('../src/ui/StopList');
    const [a, b, c] = CITY, none = { shard: false, door: null };
    const list = (ends: boolean) => render(h(StopList, { stops: [a.id, b.id, c.id], leads: [none, { shard: true, door: 'area' }, { shard: false, door: 'found' }], ends }));
    expect(list(false)).toContain(`aria-label="Next stops: ${a.name}, ${b.name} · Shard signal · Backdoor area, ${c.name} · Backdoor"`);
    expect(list(true)).toContain(`aria-label="Next stops: ${a.name}"`);
  });
  it('the ride is square on an upright phone and never pushes the pill off a small one', async () => {
    const { rideFrame } = await import('../src/ui/Overlays');
    const phone = rideFrame(374, 820), small = rideFrame(344, 600), big = rideFrame(1000, 860), low = rideFrame(824, 370);
    expect(phone.h).toBe(phone.w); expect(small.h).toBeGreaterThan(260); expect(small.h).toBeLessThanOrEqual(600 - 240);
    expect(big.h / big.w).toBeCloseTo(0.66, 1); expect(low.h).toBeGreaterThan(250);
  });
  it('the barrier cards name each kind of barrier', () => {
    for (const k of ['canal', 'rail', 'highway'] as const) expect((MARK_CARD.barrier(k, 'A', 'B') as { title: string }).title.length).toBeGreaterThan(3);
  });
});
