// The app's screen logic (src/game/game.ts) without React: the same flow the browser build's ui.ts runs.
import { beforeEach, describe, expect, it } from 'vitest';
import { STOP_BACK, roadToward } from '../../src/survival/gpsRoute';
import { bond, pickPerson, ACT_HOLD, ACT_MAX, ACT_PEOPLE, ENGAGE_ZOOM, nextHop, ARRIVE_MS, BREAKOUT, CINE, DEPART_MS, DEPLOY, CUE_MS, Game, orderNearby, TRANSIT_MS, SPOT_FREEZE_MS, SPOT_TITLE, Store, TIPS, TIP_CALM_MS, ZOOMS } from '../src/game/game';
import { lidRainPlaying, setAudioPlatform, unlock } from '../../src/survival/audio';
import { fakePlatform } from '../../src/survival/fakeAudio';
import { MIN_PER_SEC, START, fenceHop, grid, newSim, queue, roofs, spotsNear } from '../../src/survival/sim';
import { islandAt, storeysAt } from '../../src/survival/roofs';
import { CITY, GATES, ROADS, gateArrival } from '../../src/survival/city';
import { DISTRICT_NEON } from '../../src/survival/neon';
import { SCALE, centre, dist } from '../../src/survival/world';
import { TITLE_SCENE } from '../../src/survival/titleScene';
import { LEAKS } from '../../src/survival/meta';
import { beatMeaning } from '../src/ui/slamPlan';
import { DAY_CARD_MS, DAY_GOALS, LEVEL_CALM_MS as LEVEL_CALM, dayCardText } from '../src/game/game';
import { RAIN2D, headPartsFor, rain2D, set3D, setLayerFactory, setWeather, toScreen } from '../../src/survival/render';
import { HIDEOUT_MS, HIDEOUT_SHOTS, INTRO_SHOTS, crewLines, hideoutFrame, introFrame } from '../../src/survival/story';
import { gateAt, metroStations, planAt, planBox, pointAlong, roadCurve, roadHops, routeProgress, sideTo, spotAt, stationAt, transferRoute } from '../src/ui/mapGeom';
import { PortraitCache, portraitModel, portraitRequest } from '../../src/survival/portrait3d';
import { buildPortraitScene } from '../../src/survival/portraitGL';
import { drawPortrait } from '../../src/survival/render';
import { DAY, SURVIVE_DAYS } from '../../src/survival/sim';
import { debriefTone, dossierData, flipPlan } from '../src/ui/debrief';
import { CATCH, lockBox } from '../../src/survival/catch';
import { NONE, colorMatrix, cssFilter, filterTarget, isNone, stepFilter } from '../src/ui/canvasFilter';

const buzzes: (number | number[])[] = [];
setAudioPlatform({ makeContext: () => null, load: () => null, save: () => {}, vibrate: (p) => { buzzes.push(p); }, onHidden: () => {} });

/** A clock you advance by hand; timers fire in order. */
class FakeClock {
  t = 1000;
  private q: { at: number; f: () => void }[] = [];
  now = () => this.t;
  /** Fixed run seeds (a new one per run, the same every test run): no test depends on the wall clock's city. */
  private seeds = 0;
  seed = () => 424242 + 7919 * this.seeds++;
  setTimeout = (f: () => void, ms: number) => { this.q.push({ at: this.t + ms, f }); this.q.sort((a, b) => a.at - b.at); };
  advance(ms: number, g?: Game, fps = 60) {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 1000 / fps);
      while (this.q.length && this.q[0].at <= this.t) this.q.shift()!.f();
      g?.frame(this.t);
    }
  }
}
const memStore = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); const st: Store & { m: Map<string, string> } = { m, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }; return st; };

let clk: FakeClock;
let store: ReturnType<typeof memStore>;
let g: Game;
beforeEach(() => { clk = new FakeClock(); store = memStore(); g = new Game(store, clk); g.setLayout(390, 844, 90, 700); });

/** Title → intro → briefing → lineup → the crew's opening (skipped) → GO, the way a first-time player goes through it. */
/** Into a run, on the street. `dayCard`: keep the day-1 goal card waiting (else it is cleared, so the older tests' tips and
 *  beats come as they did before the card existed). */
const deployed = (dayCard = false) => {
  g.enter(); g.introDone(); g.deploy();
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup();
  g.breakoutSkip();
  if (!dayCard) g.dayPending = null;
  return g;
};

describe('entrance', () => {
  it('first tap shows the comic once, then the threat screen (first run: starter perks already on)', () => {
    g.enter();
    expect(g.screen).toBe('intro');
    expect(store.m.get('survive.intro')).toBe('1');
    g.introDone();
    expect(g.screen).toBe('deploy');
    const again = new Game(store, clk);
    again.enter();
    expect(again.screen).toBe('deploy');
  });

  it('with perks, the loadout comes first; Next and back move between the two briefing screens', () => {
    g.meta.runs = 1; g.meta.perks = ['bottle']; g.meta.loadout = [];
    g.enter(); g.introDone();
    expect(g.screen).toBe('brief');
    g.togglePerk('bottle');
    g.deploy();
    expect(g.screen).toBe('deploy');
    expect(g.s.perks).toContain('bottle');
    g.backToLoadout();
    expect(g.screen).toBe('brief');
    expect(g.lineup).toBe(null);
  });

  it('the first briefing screen is about you (decision 131): a handle dealt once, rerolled on demand, and a hoodie colour, all saved', () => {
    g.meta.runs = 1; g.meta.perks = ['bottle'];
    g.enter(); g.introDone();
    const first = g.meta.you.alias;
    expect(first).not.toBe('');
    g.rerollAlias();
    expect(g.meta.you.alias).not.toBe(first);
    g.setHood(2);
    const saved = JSON.parse(store.m.get('survive.meta')!);
    expect(saved.you).toEqual({ alias: g.meta.you.alias, hood: 2 });
    g.setHood(99);
    expect(g.meta.you.hood).toBe(2);
  });

  it('you can type your own handle: the board rules, Generate alias deals one, Ⓑ cancels, an empty one keeps the old, deploy keeps it', () => {
    g.meta.runs = 1; g.meta.perks = ['bottle'];
    g.enter(); g.introDone();
    const first = g.meta.you.alias;
    expect(g.aliasDraft).toBe(null);
    g.typeAlias('ignored');
    expect(g.aliasDraft).toBe(null);
    g.editAlias();
    expect(g.aliasDraft).toBe(first);
    g.typeAlias('  Zé_Ro.9 -🙂<b>and a very long tail');
    expect(g.aliasDraft).toBe('Zé_Ro.9 -band a ');
    expect(g.aliasDraft!.length).toBe(16);
    expect(g.doneAlias()).toBe(true);
    expect(g.meta.you.alias).toBe('Zé_Ro.9 -band a');
    expect(JSON.parse(store.m.get('survive.meta')!).you.alias).toBe('Zé_Ro.9 -band a');
    // Generate alias deals a new one into the field; it's kept on Done.
    g.editAlias(); g.generateAlias();
    const dealt = g.aliasDraft!;
    expect(dealt).not.toBe('Zé_Ro.9 -band a');
    g.doneAlias();
    expect(g.meta.you.alias).toBe(dealt);
    // Ⓑ (or Escape) cancels without changing it.
    g.editAlias(); g.typeAlias('Nope');
    expect(g.back()).toBe(true);
    expect(g.aliasDraft).toBe(null);
    expect(g.meta.you.alias).toBe(dealt);
    // Nothing valid typed keeps the old handle.
    g.editAlias(); g.typeAlias('🙂🙂');
    expect(g.doneAlias()).toBe(false);
    expect(g.meta.you.alias).toBe(dealt);
    // Deploying while editing keeps what was typed.
    g.editAlias(); g.typeAlias('Kite');
    g.deploy();
    expect(g.aliasDraft).toBe(null);
    expect(g.meta.you.alias).toBe('Kite');
  });

  it('deploy shows the boss and the elites, waits for a tap, then drops you in with control', () => {
    g.enter(); g.introDone(); g.deploy();
    expect(g.screen).toBe('deploy');
    const cast = g.lineup!.cast;
    // Only officers stand in the lineup (owner QA, Dec 2026): the boss first, then the three elites with their squads.
    expect(cast.length).toBeGreaterThanOrEqual(4);
    expect(cast.length).toBeLessThanOrEqual(5);
    expect(cast[0].rank).toBe(2);
    expect(cast.filter((c) => c.rank === 1).length).toBe(3);
    expect(cast.every((c) => c.rank > 0 || c.nemesis)).toBe(true);
    expect(cast.filter((c) => c.rank === 1).reduce((a, c) => a + c.squad, 0)).toBeGreaterThan(0);
    clk.advance(DEPLOY.first + cast.length * DEPLOY.step + 10000, g);
    expect(g.screen).toBe('deploy');
    g.skipLineup();
    // Every run opens in the crew's server room (decision 154), then the street, the count and GO.
    expect(g.screen).toBe('breakout');
    g.breakoutStreet();
    expect(g.screen).toBe('none');
    expect(g.started).toBe(true);
    expect(g.speed).toBe(0);
    expect(g.flags.deploying).toBe(true);
    clk.advance(BREAKOUT.count + 3 * BREAKOUT.beat + 50, g);
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
    expect(g.loccard?.title).toMatch(/[A-Z]/);
    // The arrival card takes its district's neon colour and a crest (#63).
    const here = CITY[g.s.d];
    expect(g.loccard?.color).toBe(here.color);
    expect(g.loccard?.color).toBe(DISTRICT_NEON[here.key as keyof typeof DISTRICT_NEON]);
    expect(g.loccard?.crest).toBe(here.icon);
    expect(g.loccard?.title).not.toMatch(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    clk.advance(BREAKOUT.bars + 300, g);
    expect(g.flags.deploying).toBe(false);
  });

  it('skipping the opening goes straight to GO, once', () => {
    g.enter(); g.introDone(); g.deploy();
    g.skipLineup();
    g.breakoutSkip();
    const flash = g.flash, go = g.goAt;
    expect(g.screen).toBe('none');
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
    clk.advance(3000, g);
    g.breakoutSkip();
    expect(g.flash).toBe(flash);
    expect(g.goAt).toBe(go);
  });

  it('the breakout steps through the hideout shots, then the street (decision 159, #58)', () => {
    g.enter(); g.introDone(); g.deploy();
    g.skipLineup();
    expect(g.screen).toBe('breakout');
    const shots: string[] = [], traces: number[] = [];
    let alarmAt = -1, sticksGone = -1;
    for (let ms = 0; ms < HIDEOUT_MS - 100; ms += 50) {
      clk.advance(50, g);
      const f = g.hideoutNow()!;
      expect(f).not.toBe(null);
      if (shots[shots.length - 1] !== f.id) shots.push(f.id);
      traces.push(f.trace);
      if (f.alarm && alarmAt < 0) alarmAt = f.ms;
      if (f.sticks.every((x) => !x) && sticksGone < 0) sticksGone = f.ms;
      expect(g.screen).toBe('breakout');
      expect(g.started).toBe(false);
      // The renderer is handed the set, with the four of you in it, while the shots play.
      const st = g.stageNow()!;
      expect(st.crew).toHaveLength(4);
      expect(st.frame.id).toBe(f.id);
    }
    expect(shots).toEqual(HIDEOUT_SHOTS.map((x) => x.id));
    expect(traces).toEqual([...traces].sort((a, b) => a - b));
    expect(traces[0]).toBeGreaterThanOrEqual(38);
    expect(alarmAt).toBeGreaterThan(2300);
    expect(sticksGone).toBeGreaterThan(alarmAt);
    // Then, with no 2D cut in between, the street: clock held, the crew walking out, the count, GO.
    clk.advance(200, g);
    expect(g.hideoutNow()).toBe(null);
    expect(g.screen).toBe('none');
    expect(g.breakout).not.toBe(null);
    expect(g.speed).toBe(0);
    clk.advance(BREAKOUT.count + 3 * BREAKOUT.beat + 50, g);
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
  });

  it('the hideout shots are data: cuts in order, lines from the run, the camera ends on the street frame', () => {
    expect(HIDEOUT_SHOTS[0].from).toBe(0);
    HIDEOUT_SHOTS.forEach((sh, i) => { if (i) expect(sh.from).toBe(HIDEOUT_SHOTS[i - 1].to); });
    expect(HIDEOUT_SHOTS[HIDEOUT_SHOTS.length - 1].to).toBe(HIDEOUT_MS);
    const exits: [number, number][] = [[1, 1], [2, 2], [3, 3], [4, 4]];
    const end = hideoutFrame(HIDEOUT_MS, exits);
    expect(end.done).toBe(true);
    expect(end.cam.zoom).toBeCloseTo(BREAKOUT.zoom, 5);
    expect(end.sink).toBe(1);
    end.seats.forEach((p, k) => { expect(p.x).toBeCloseTo(exits[k][0], 5); expect(p.z).toBeCloseTo(exits[k][1], 5); });
    expect(hideoutFrame(0).sink).toBe(0);
    expect(hideoutFrame(0).trace).toBe(38);
    expect(hideoutFrame(HIDEOUT_MS).trace).toBe(100);
    // Captions: the same two lines as the 2D room, from the run's seed, and then nobody speaks.
    g.enter(); g.introDone(); g.deploy(); g.skipLineup();
    const lines = g.crewScene().lines;
    clk.advance(700, g);
    expect(g.hideoutCaption()?.text).toBe(lines[0]);
    clk.advance(1200, g);
    expect(g.hideoutCaption()?.text).toBe(lines[1]);
    expect(lines).toEqual(crewLines(g.runSeed, g.crewScene().crew.some((x) => x.crew)));
    clk.advance(1000, g);
    expect(g.hideoutCaption()).toBe(null);
  });

  it('skip ends the hideout mid-shot and lands you on the street at GO (#58)', () => {
    g.enter(); g.introDone(); g.deploy(); g.skipLineup();
    clk.advance(1000, g);
    expect(g.hideoutNow()?.id).toBe('table');
    g.breakoutSkip();
    expect(g.screen).toBe('none');
    expect(g.hideoutNow()).toBe(null);
    expect(g.breakout).toBe(null);
    expect(g.started).toBe(true);
    expect(g.speed).toBe(1);
    expect(g.goAt).toBeGreaterThan(0);
    // On the street outside the hideout door, where the run begins.
    const h = g.s.hideout;
    expect(h).toBeTruthy();
    expect(dist(g.s.runner.pos, h!.out)).toBeLessThan(1);
    expect(g.stageNow()).toBe(undefined);
    clk.advance(3000, g);
    expect(g.screen).toBe('none');
  });

  it('perks: loadout keeps at most the slot count, oldest out first, and is saved', () => {
    g.meta.perks = ['bottle', 'burner', 'gobag'] as never;
    g.meta.slots = 2; g.meta.loadout = [];
    for (const k of g.meta.perks) g.togglePerk(k);
    expect(g.meta.loadout).toEqual(g.meta.perks.slice(1));
    expect(JSON.parse(store.m.get('survive.meta')!).loadout).toEqual(g.meta.loadout);
    g.togglePerk(g.meta.perks[1]);
    expect(g.meta.loadout).toEqual([g.meta.perks[2]]);
  });
});

describe('loop', () => {
  it('advances game time at the browser build\'s rate per speed step', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    g.s.hunters = []; g.alert = null; g.timeScale = 1;
    for (const [speed, mult] of [[1, 1], [2, 2]] as const) {
      g.setSpeed(speed);
      g.s.runner.sleep = null;
      const t0 = g.s.t;
      clk.advance(2000, g);
      if (g.s.result) return;
      expect(g.s.t - t0).toBeCloseTo(2 * MIN_PER_SEC * mult, 0);
    }
  });

  it('paces frames: up to 120 while anything moves, never below 60 (playtest feedback)', () => {
    deployed();
    expect(g.targetFps(clk.t)).toBe(120);
    clk.advance(CINE.ms + 300, g);
    g.tip = null; g.skipTips();
    g.s.hunters.forEach((h) => { h.mode = 'patrol'; h.suspicion = 0; });
    g.alert = null;
    expect(g.targetFps(clk.t)).toBe(120);
    g.setSpeed(0);
    expect(g.targetFps(clk.t)).toBe(60);
    const t = clk.t + 100;
    expect(g.frame(t)).toBe(true);
    expect(g.frame(t + 8)).toBe(false);
    expect(g.frame(t + 17)).toBe(true);
  });

  it('overlays pause the clock and the speed buttons show pause', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.tip = null; g.skipTips();
    g.toggleMap();
    expect(g.shownSpeed()).toBe(0);
    const t0 = g.s.t;
    clk.advance(1000, g);
    expect(g.s.t).toBe(t0);
    g.closeMap();
    g.toggleLog();
    expect(g.mapOpen).toBe(false);
    expect(g.unread).toBe(0);
  });

  it('the first spot in a run stops time once; later spots never slow it (playtest feedback)', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    g.tip = null; g.alert = null; g.timeScale = 1; g.setSpeed(1);
    const spot = () => { g.s.spotted = { hunter: g.s.hunters[0].id, t: g.s.t }; };
    spot();
    clk.advance(50, g);
    expect(g.timeScale).toBe(0);
    const t0 = g.s.t;
    clk.advance(SPOT_FREEZE_MS - 200, g);
    expect(g.s.t).toBe(t0);
    clk.advance(800, g);
    expect(g.timeScale).toBeGreaterThan(0.95);
    spot();
    for (let i = 0; i < 10; i++) { clk.advance(50, g); expect(g.timeScale).toBeGreaterThan(0.95); }
  });

  it('a catch clears chatter and leaves only the hunter\'s corp radio call', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    const h = g.s.hunters[0];
    g.bubbles = [{ who: { kind: 'npc', id: 0 }, say: 'Lovely day, huh?', until: clk.t + 5000 }];
    g.s.result = { kind: 'caught', text: 'A corp hunter grabbed you.', by: h.id };
    clk.advance(50, g);
    expect(g.bubbles.length).toBe(1);
    expect(g.bubbles[0].tone).toBe('catch');
    expect(g.bubbles[0].who).toEqual({ kind: 'hunter', id: h.id });
  });

  it('no hand zoom: no zoom button, no pinch', () => {
    expect('cycleZoom' in g).toBe(false);
    expect('pinch' in g).toBe(false);
    expect(g.zoom).toBe(0);
  });
});

describe('tips', () => {
  it('the first tip is you, it freezes time, and dismissing it is remembered', () => {
    deployed();
    clk.advance(400, g);
    expect(g.tip?.key).toBe('you');
    clk.advance(600, g);
    expect(g.timeScale).toBe(0);
    const t0 = g.s.t;
    clk.advance(500, g);
    expect(g.s.t).toBe(t0);
    g.tap(10, 400);
    expect(g.tip).toBeNull();
    expect(JSON.parse(store.m.get('stc-tips-v1')!)).toContain('you');
  });

  it('"skip all" marks every tip seen', () => {
    deployed();
    clk.advance(400, g);
    g.dismissTip(true);
    expect(g.tipsOff).toBe(true);
    expect(JSON.parse(store.m.get('stc-tips-v1')!).sort()).toEqual(Object.keys(TIPS).sort());
    g.replayTips();
    expect(g.tipsOff).toBe(false);
    expect(JSON.parse(store.m.get('stc-tips-v1')!)).toEqual([]);
  });
});

describe('tips: when not to interrupt', () => {
  it('no tip during a chase, nor until it has been calm for a while', () => {
    deployed();
    const h = g.s.hunters.find((x) => x.district === g.s.d)!;
    h.mode = 'chase'; h.giveUpAt = h.chaseUntil = 1e12; h.blindUntil = 1e12;
    clk.advance(1500, g);
    expect(g.tip).toBeNull();
    h.mode = 'patrol';
    clk.advance(TIP_CALM_MS - 1000, g);
    expect(g.tip).toBeNull();
    clk.advance(2000, g);
    expect(g.tip?.key).toBe('you');
  });

  it('no tip for locals or a spot you have already used this run', () => {
    deployed();
    g.npcMenu(0);
    expect(JSON.parse(store.m.get('stc-tips-v1')!)).toContain('npc');
    queue(g.s, { kind: 'spot', at: g.s.runner.pos, spot: 'fountain', verb: 'drink' });
    clk.advance(400, g);
    expect(JSON.parse(store.m.get('stc-tips-v1')!)).toContain('fountain');
  });

  it('no tip for something you already did this run', () => {
    deployed();
    g.usedThisRun.add('you');
    clk.advance(1500, g);
    expect(g.tip?.key).not.toBe('you');
  });
});

describe('first hunter tip', () => {
  /** Puts a hunter of this district right next to you, in plain view. */
  const hunterInView = () => {
    const h = g.s.hunters.find((x) => x.district === g.s.d)!;
    // A tile the runner can see, a few steps away (the run's layout is random, so look for one).
    const gr = grid(g.s), r = g.s.runner.pos, vis = gr.fov(r);
    const near = [];
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const p = { x: Math.round(r.x) + dx, y: Math.round(r.y) + dy }, d = Math.abs(dx) + Math.abs(dy);
      if (d >= 3 && vis.has(gr.key(p)) && gr.walkable(p)) near.push({ p, d });
    }
    near.sort((a, b) => a.d - b.d);
    h.pos = near.length ? near[0].p : gr.nearestWalkable({ x: r.x + 3, y: r.y });
    h.mode = 'patrol';
    return h;
  };
  it('jumps the queue: shown at once, over cooldowns and other tips', () => {
    deployed();
    clk.advance(400, g);
    expect(g.tip?.key).toBe('you');
    hunterInView();
    clk.advance(400, g);
    expect(g.tip?.key).toBe('hunter');
  });
  it('not while chased, and never once you have been chased this run', () => {
    deployed();
    g.tipsSeen.add('you');
    const h = hunterInView();
    h.mode = 'chase';
    clk.advance(800, g);
    expect(g.tip).toBeNull();
    h.mode = 'patrol';
    clk.advance(TIP_CALM_MS + 2000, g);
    expect(g.tip?.key).not.toBe('hunter');
  });
});

describe('ping tips', () => {
  const ping = () => { g.s.ping.last = { d: g.s.d, at: { ...g.s.runner.pos }, r: 40, t: g.s.t }; };
  it('your first ping is explained at once', () => {
    deployed();
    g.tipsSeen.add('you'); g.tipsSeen.add('hunter');
    ping();
    clk.advance(400, g);
    expect(g.tip?.key).toBe('ping');
  });
  it('your first ping in your sleep gets its own warning, even after the plain one', () => {
    deployed();
    // Every other tip already seen: whatever stands near the crew's door at the start (decision 154) can't jump in.
    for (const k of Object.keys(TIPS)) if (k !== 'pingSleep') g.tipsSeen.add(k);
    g.s.runner.sleep = { quality: 'rough', since: g.s.t } as never;
    ping();
    // Hold the clock as the old drop cinematic did (the run now starts ticking at GO, decision 154), so the fake nap stands.
    g.cine = { from: 1, to: 1, t0: clk.now() };
    clk.advance(400, g);
    expect(g.tip?.key).toBe('pingSleep');
    g.dismissTip();
    clk.advance(800, g);
    expect(g.tip?.key).not.toBe('pingSleep');
  });
});

describe('action in progress', () => {
  it('shows progress on the running action and ignores repeat taps', () => {
    deployed();
    g.skipTips(); g.tip = null;
    const n = g.s.npcs.find((x) => x.district === g.s.d)!;
    n.pos = grid(g.s).nearestWalkable({ x: g.s.runner.pos.x + 2, y: g.s.runner.pos.y });
    g.npcMenu(n.id);
    const chat = () => g.curMenu()!.items.find((i) => /chat/i.test(i.label))!;
    expect(chat().progress).toBeNull();
    g.pickItem(chat());
    expect(chat().progress).toBe(0);
    clk.advance(300, g);
    const p1 = chat().progress!;
    const cur = g.s.runner.current;
    g.pickItem(chat());
    expect(g.s.runner.current).toBe(cur);
    clk.advance(300, g);
    if (g.s.runner.current) expect(chat().progress!).toBeGreaterThanOrEqual(p1);
  });
});

describe('waypoints', () => {
  it('a tap marks a waypoint that stays at least 3 s, and a second tap keeps the first', () => {
    deployed();
    g.skipTips(); g.tip = null;
    const gr = grid(g.s);
    const r = g.s.runner.pos;
    const near = (dx: number) => gr.nearestWalkable({ x: r.x + dx, y: r.y });
    g.approach(near(20));
    g.approach(near(-20));
    expect(g.liveWaypoints(clk.t).length).toBe(2);
    g.stop();
    expect(g.liveWaypoints(clk.t + 2900).length).toBe(2);
    expect(g.liveWaypoints(clk.t + 3100).length).toBe(0);
  });
});

describe('hud', () => {
  it('log lines never show over the street: they count as unread, and what matters floats up as a world cue (QA round, Dec 2026)', () => {
    deployed();
    g.skipTips(); g.tip = null;
    const before = g.unread, pops = g.pops.length;
    const push = (text: string) => g.s.toasts.push({ text, t: g.s.t } as never);
    push('🪑 You sit down for a while.'); push('🛏️ Beds open at 20:00.'); push('👣 Followed! A camera saw you. A hunter gets here in 4 min: move away now.');
    clk.advance(50, g);
    expect(g.unread - before).toBe(3);
    expect(g.pops.slice(pops).map((p) => [p.text, p.tone, p.ms])).toEqual([['OPENS 20:00', 'bad', CUE_MS.small], ['FOLLOWED', 'bad', CUE_MS.big]]);
    expect('toasts' in g).toBe(false);
  });
  it('a radio relay you can hear comes in over the radio flash', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.radio = null; g.s.buffs = { scanner: g.s.t + 100 } as never;
    g.s.toasts.push({ t: g.s.t, text: '📻 The crew splits up again.' });
    clk.advance(50, g);
    expect((g.radio as { text: string } | null)?.text).toBe('The crew splits up again.');
  });

  it('a clue draft opens the joker hand; taking one adds it and closes the menu with a glow (playtest feedback)', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.jokers = ['smoke'];
    g.s.draft = ['smoke', 'scan', 'decoy'];
    const before = g.s.jokers.length;
    clk.advance(100, g);
    expect(g.jOpen).toBe(true);
    expect(g.jSel).toEqual({ kind: 'draft', i: 0 });
    g.selectJoker('draft', 1);
    g.confirmJoker();
    expect(g.s.jokers.length).toBe(before + 1);
    expect(g.s.jokers[g.s.jokers.length - 1]).toBe('scan');
    expect(g.jOpen).toBe(false);
    expect(g.jSel).toBeNull();
    expect(Date.now() - g.jokerTook).toBeLessThan(1000);
  });

  it('the dock line shows the hint when idle and the action while busy', () => {
    deployed();
    expect(g.doing()).toMatchObject({ idle: true, icon: '👆' });
    expect(g.doing().label).toMatch(/your photo/);
    g.s.runner.queue.push({ kind: 'walk', to: g.s.runner.pos } as never);
    expect(g.doing()).toMatchObject({ idle: false, icon: '👣', label: 'Walking', stoppable: true });
  });

  it('a tap on a person opens their live menu', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    const n = g.s.npcs[0];
    g.npcMenu(n.id);
    const m = g.curMenu()!;
    expect(m.title).toContain(n.role === 'worker' ? 'Office worker' : '');
    expect(m.items.length).toBeGreaterThan(0);
    expect(m.items.some((i) => i.label.startsWith('Chat') || i.label === 'Keep chatting')).toBe(true);
    g.pickItem(m.items[0]);
    expect(g.s.runner.queue.length).toBeGreaterThan(0);
  });
});

describe('jokers', () => {
  it('📡 pauses, pulls back over the whole district, and flies back in on Continue', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    const search = g.s.hunters.find((h) => h.district === g.s.d)!;
    search.mode = 'investigate'; search.target = { ...g.s.runner.pos };
    g.s.jokers = ['reveal'];
    g.openJokers(); g.selectJoker('hand', 0);
    const twBefore = g.view.tw;
    g.confirmJoker();
    expect(g.overview?.phase).toBe('out');
    expect(search.mode).toBe('investigate'); // no search is called off
    const t0 = g.s.t;
    clk.advance(1500, g);
    expect(g.s.t).toBe(t0); // paused
    expect(g.view.tw).toBeLessThan(twBefore / 2); // zoomed out
    expect(g.view.cam.x).toBeCloseTo(g.s.hunters.length ? CITYW(g) / 2 : 0, 0);
    g.tap(10, 10); // a tap anywhere continues
    expect(g.overview?.phase).toBe('in');
    clk.advance(1200, g);
    expect(g.overview).toBeNull();
    expect(g.view.tw).toBeCloseTo(twBefore, 0);
    expect(g.s.t).toBeGreaterThan(t0); // running again
    expect(g.s.t < g.s.revealUntil).toBe(true); // hunters still shown
  });

  it('🏠 the Safehouse key perk starts you with a safehouse; it walks you there and you sleep like on a couch', () => {
    expect(g.meta.perks).toContain('safehouse');
    expect(g.meta.loadout).not.toContain('safehouse'); // not on by default
    g.meta.loadout = ['safehouse', 'burner'];
    deployed();
    expect(g.s.jokers[0]).toBe('safehouse');
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.hunters = [];
    g.s.runner.needs.energy = 30;
    g.openJokers(); g.selectJoker('hand', 0); g.confirmJoker();
    expect(g.s.escort?.npc).toBeNull();
    expect(g.doing().icon).toBe('🏠');
    // First it pauses and pulls back to show where the safehouse is; Continue resumes.
    clk.advance(50, g);
    expect(g.overview?.kind).toBe('bed');
    const t0 = g.s.t;
    clk.advance(1500, g);
    expect(g.s.t).toBe(t0);
    g.endOverview();
    let slept: unknown = null;
    for (let i = 0; i < 2000 && !slept; i++) { clk.advance(100, g); if (g.s.runner.sleep) slept = { q: g.s.runner.sleep.quality, stay: g.s.stay }; }
    expect(slept).toMatchObject({ q: 'couch', stay: { npc: null } });
  });
});

describe('sleep and transport lock (owner, Dec 2026): nothing you press ends them early', () => {
  type B = import('../src/game/game').PadBtn;
  /** Into the safehouse the perk gives you, the way a player gets there. */
  const inSafehouse = () => {
    g.meta.loadout = ['safehouse', 'burner'];
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.hunters = [];
    g.s.runner.needs.energy = 30;
    g.openJokers(); g.selectJoker('hand', 0); g.confirmJoker();
    clk.advance(50, g); g.endOverview();
    for (let i = 0; i < 2000 && !g.s.stay; i++) clk.advance(100, g);
    if (g.overview) { g.endOverview(); clk.advance(1500, g); }
    g.tip = null;
    expect(g.s.stay).not.toBeNull();
    expect(g.s.runner.sleep?.quality).toBe('couch');
  };
  /** Every way to give an order: taps, the stop button, Act, a stick, the joker button, a controller. */
  const tryEverything = () => {
    const me = g.s.runner.pos;
    g.tap(g.view.w / 2, (g.view.top + g.view.bottom) / 2); g.tap(g.view.w / 2, (g.view.top + g.view.bottom) / 2);
    g.tap(20, g.view.top + 40); clk.advance(100, g); g.tap(20, g.view.top + 40);
    g.stop();
    g.act();
    g.steer(1, 0); clk.advance(300, g); g.steer(0, 0);
    g.openJokers();
    const pad = { x: 0, y: 0, down: new Set<B>(), name: 'Xbox Wireless Controller' };
    g.padSource = () => pad;
    for (const b of ['a', 'b', 'x'] as B[]) { pad.down = new Set([b]); clk.advance(20, g); pad.down = new Set(); clk.advance(20, g); }
    pad.x = 1; clk.advance(300, g); pad.x = 0; clk.advance(20, g);
    g.padSource = null;
    return me;
  };

  it('at a safehouse: no tap, stop, Act, stick, joker or controller gets you up before morning', () => {
    inSafehouse();
    const stay = g.s.stay;
    expect(g.doing().stoppable).toBe(false);
    tryEverything();
    expect(g.s.stay).toBe(stay);
    expect(g.s.runner.sleep?.quality).toBe('couch');
    expect(g.s.runner.queue).toEqual([]);
    expect(g.jOpen).toBe(false);
    expect(g.curMenu()).toBeNull();
    // Morning comes on its own, with the full reset.
    for (let i = 0; i < 4000 && g.s.runner.sleep; i++) { clk.advance(100, g); g.tip = null; if (g.overview) g.endOverview(); }
    expect(g.s.runner.sleep).toBeNull();
    expect(g.s.log.some((l) => l.kind === 'couch')).toBe(true);
  });

  it('a menu left open from before can’t wake you either', () => {
    inSafehouse();
    const n = g.s.npcs.find(Boolean)!;
    g.npcMenu(n.id);
    expect(g.curMenu()).toBeNull();
    expect(g.s.runner.sleep?.quality).toBe('couch');
  });

  it('on a ride: no tap, stop, Act, stick, joker or controller stops the trip', () => {
    deployed(); g.s.hunters = []; clk.advance(3000, g); if (g.tip) g.dismissTip(); clk.advance(500, g);
    const s = g.s, to = CITY.find((c) => c.id !== s.d && c.hasSubway)!.id;
    queue(s, { kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: to });
    for (let i = 0; i < 200 && !s.travel; i++) { if (g.tip) g.dismissTip(); clk.advance(1000 / 60, g); }
    const tr = s.travel;
    expect(tr).not.toBeNull();
    expect(g.doing().stoppable).toBe(false);
    tryEverything();
    if (s.travel) expect(s.travel).toBe(tr);
    while (s.travel) clk.advance(1000 / 60, g);
    expect(s.d).toBe(to);
  });
});

describe('the catch sequence (decision 163)', () => {
  it('runs freeze, grade, lock, headline in order; the headline lands with the slam and the run ends when it always did', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.result = { kind: 'caught', by: g.s.hunters[0].id } as never;
    const t0 = clk.now();
    const grades: number[] = [];
    for (let i = 0; i < 400 && g.screen !== 'result'; i++) { clk.advance(1000 / 60, g); grades.push(g.view.caught ?? 0); }
    expect(g.catchSeen).toEqual(['freeze', 'grade', 'lock', 'headline']);
    expect(g.flags.catchPhase).toBe('headline');
    expect(grades[0]).toBe(0);
    expect(Math.max(...grades)).toBe(1);
    expect(g.screen).toBe('result');
    // The run ends exactly when it always did: the cinematic's length plus 900 ms after the catch (to the next frame).
    const took = clk.now() - t0;
    expect(took).toBeGreaterThanOrEqual(CINE.ms + 900);
    expect(took).toBeLessThan(CINE.ms + 900 + 1000 / 60 * 2 + 150);
  });
  it('the freeze phase really freezes: the world clock stops at the catch, the push-in starts after it', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.result = { kind: 'caught', by: g.s.hunters[0].id } as never;
    clk.advance(150, g);
    expect(g.catchAt).toBeGreaterThan(0);
    const at = g.catchAt;
    expect(g.worldClock(at + 100, 16)).toEqual({ now: at, dt: 0 });
    expect(g.worldClock(at + CATCH.freeze - 1, 16)).toEqual({ now: at, dt: 0 });
    expect(g.worldClock(at + CATCH.freeze, 16)).toEqual({ now: at + CATCH.freeze, dt: 16 });
    expect(g.cine!.t0).toBe(at + CATCH.freeze);
    // The zoom does not move during the freeze.
    const z0 = g.cineVal; 
    while (clk.now() + 16 < at + CATCH.freeze) clk.advance(16, g);
    expect(g.cineVal).toBeCloseTo(z0, 6);
    expect(g.worldClock(at + 5000, 16)).toEqual({ now: at + 5000, dt: 16 }); // long after the freeze: a plain pass-through
  });
  it('the target lock is a UI box in screen pixels (not drawn into the filtered canvas) that closes in, and just appears locked under reduced motion', () => {
    expect(lockBox(100, { x: 200, y: 300 }, 390, 844)).toBeNull();
    const early = lockBox(CATCH.freeze + CATCH.grade + 10, { x: 200, y: 300 }, 390, 844)!, late = lockBox(CATCH.freeze + CATCH.grade + CATCH.lock, { x: 200, y: 300 }, 390, 844)!;
    expect(early.R).toBeGreaterThan(late.R); expect(late.R).toBe(30); expect(late.label).toBe('TARGET LOCKED'); expect(early.label).toMatch(/LOCKING/);
    const still = lockBox(CATCH.freeze + CATCH.grade + 10, { x: 200, y: 300 }, 390, 844, true)!;
    expect(still.R).toBe(30); expect(still.k).toBe(1);
    // In the game it follows the runner and only exists once the catch has happened.
    deployed();
    expect(g.catchLockBox()).toBeNull();
  });
  it('with the 3D post pass on, the caught CSS/Skia filter stays off (post3d grades the world; the lock and overlays stay red)', () => {
    for (const phase of ['freeze', 'grade', 'lock', 'headline']) expect(filterTarget({ starving: false, endKind: 'caught', catchPhase: phase }, true).to).toEqual(NONE);
    expect(filterTarget({ starving: false, endKind: 'caught', catchPhase: 'lock' }, false).to.saturate).toBeLessThan(0.5);
    expect(filterTarget({ starving: false, endKind: 'collapsed' }, true).to.brightness).toBeLessThan(0.5); // other endings unchanged
  });
  it('the caught filter waits out the freeze frame', () => {
    expect(filterTarget({ starving: false, endKind: 'caught', catchPhase: 'freeze' }).to).toEqual(NONE);
    expect(filterTarget({ starving: false, endKind: 'caught', catchPhase: 'grade' }).to.saturate).toBeLessThan(0.5);
  });
});

describe('android back button', () => {
  it('closes the top overlay first, then pauses, then lets the system have it', () => {
    deployed();
    clk.advance(400, g);
    expect(g.tip).not.toBeNull();
    expect(g.back()).toBe(true); expect(g.tip).toBeNull();
    g.skipTips();
    g.toggleMap(); g.npcMenu(g.s.npcs[0].id);
    expect(g.back()).toBe(true); expect(g.curMenu()).toBeNull();
    expect(g.back()).toBe(true); expect(g.mapOpen).toBe(false);
    expect(g.back()).toBe(true); expect(g.speed).toBe(0);
    expect(g.back()).toBe(false);
  });
});

describe('endings', () => {
  for (const kind of ['caught', 'collapsed', 'win'] as const) {
    it(`${kind}: the ending plays, then the case file, then the spoils and a new run`, async () => {
      deployed();
      clk.advance(CINE.ms + 300, g);
      g.skipTips(); g.tip = null;
      g.s.result = kind === 'caught' ? { kind, by: g.s.hunters[0].id } as never : { kind } as never;
      buzzes.length = 0;
      clk.advance(150, g);
      expect(g.flags.ending).toBe(true);
      expect(g.flags.endKind).toBe(kind);
      expect(g.beat?.kind).toBe({ caught: 'caughtby', collapsed: 'collapse', win: 'win' }[kind]);
      expect(g.beat?.meaning).toBe({ caught: 'danger', collapsed: 'neutral', win: 'good' }[kind]);
      if (kind === 'caught') expect(g.beat?.hunter?.name).toBe(g.s.hunters[0].name);
      clk.advance(500, g);
      expect(buzzes.length).toBeGreaterThan(0);
      clk.advance(kind === 'collapsed' ? 4400 : CINE.ms + 500, g);
      expect(g.screen).toBe('result');
      expect(g.debrief()?.heading).toBe({ caught: 'CAUGHT', collapsed: 'COLLAPSED', win: 'ESCAPED' }[kind]);
      // #61: one layout, its tone chosen by the debrief kind; the freeze frame's figure is you, in 3D or 2D, without errors.
      const d = g.debrief()!;
      expect(d.kind).toBe(kind);
      expect(debriefTone(d.kind).meaning).toBe({ caught: 'danger', collapsed: 'neutral', win: 'good' }[kind]);
      expect(debriefTone(d.kind).leaving).toBe(kind === 'win');
      for (const gl of [true, false]) {
        const req = portraitRequest(g.s.runner.look as never, undefined, { full: true, hood: '#fff' }, gl);
        expect(req.source).toBe(gl ? '3d' : '2d');
        expect(req.model.parts.length).toBeGreaterThan(0);
      }
      const meta = JSON.parse(store.m.get('survive.meta')!);
      expect(meta.runs).toBe(1);
      expect(meta.wins).toBe(kind === 'win' ? 1 : 0);
      g.toSpoils();
      expect(g.screen).toBe('spoils');
      // #61: the spoils' pick flips in (or not, under reduced motion) and the nemesis dossier has its data.
      for (const reduced of [true, false]) expect(flipPlan(reduced, g.spoils!.cards.length)).toHaveLength(g.spoils!.cards.length);
      const nr = g.spoils!.settled.nemesis;
      if (nr) { const dos = dossierData(nr.rec); expect(dos.rank).toBeTruthy(); expect(dos.traits).toHaveLength(nr.rec.traits.length); }
      if (g.spoils!.cards.length) { g.claimCard(0); expect(g.spoils!.got).toHaveLength(1); }
      const seed = g.runSeed;
      g.nextRun();
      expect(g.screen).toBe('title'); // back to the main menu after a run (decision 152)
      expect(g.started).toBe(false);
      expect(g.runSeed).not.toBe(seed);
      expect(g.s.t).toBe(g.setup.startAt); // a fresh run, at a random time of day after the first (decision 109)
      g.enter();
      expect(['brief', 'deploy', 'spoils']).toContain(g.screen);
    });
  }
});

describe('save compatibility', () => {
  it('reads the browser build\'s saved progress and tips', () => {
    const a = new Game(memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7, wins: 2 }), 'stc-tips-v1': '["you","hunter"]', 'survive.intro': '1' }), clk);
    expect(a.meta.runs).toBe(7);
    expect(a.tipsSeen.has('hunter')).toBe(true);
    expect(a.introSeen).toBe(true);
  });
});

describe('canvas effects', () => {
  it('filters ease toward their target, settle exactly, and match the CSS look', () => {
    const { to, secs } = filterTarget({ starving: false, endKind: 'caught' });
    let f = { ...NONE };
    for (let i = 0; i < 400; i++) f = stepFilter(f, to, secs, 16);
    expect(f).toEqual(to);
    expect(cssFilter(f)).toMatch(/saturate\(/);
    expect(colorMatrix(NONE)).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    let back = f;
    for (let i = 0; i < 400; i++) back = stepFilter(back, NONE, secs, 16);
    expect(isNone(back)).toBe(true);
  });
});

const CITYW = (x: Game) => grid(x.s).CW;
function newGameMeta() { return JSON.parse(JSON.stringify(new Game(memStore(), clk).meta)); }
void newSim;

describe('camera pull-backs (playtest feedback: no jumping)', () => {
  /** Largest frame-to-frame move of the camera centre (in cells) and zoom (ratio) over `ms`. */
  const smoothness = (ms: number) => {
    let prev = { x: g.view.cam.x, y: g.view.cam.y, tw: g.view.tw }, jump = 0, zoom = 1;
    const end = clk.t + ms;
    while (clk.t < end) {
      clk.advance(1000 / 60, g);
      const c = { x: g.view.cam.x, y: g.view.cam.y, tw: g.view.tw };
      jump = Math.max(jump, Math.hypot(c.x - prev.x, c.y - prev.y));
      zoom = Math.max(zoom, c.tw / prev.tw, prev.tw / c.tw);
      prev = c;
    }
    return { jump, zoom };
  };
  const settle = () => { deployed(); g.s.hunters = []; clk.advance(3000, g); if (g.tip) g.dismissTip(); clk.advance(500, g); };

  it('setting off for another district pulls back from where the camera is, not from the arrival spot', () => {
    settle();
    const s = g.s, other = s.d === 0 ? 1 : 0;
    // Take the subway from right here (set off inside the sim's own tick, as in play).
    queue(s, { kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: other });
    const r = smoothness(1500);
    expect(g.departFx).not.toBeNull();
    expect(r.jump).toBeLessThan(1.5);
    expect(r.zoom).toBeLessThan(1.15);
  });

  it('the couch / safehouse pull-back starts from the current view', () => {
    settle();
    const s = g.s;
    s.escort = { npc: null, at: grid(s).nearestWalkable({ x: s.runner.pos.x + 20, y: s.runner.pos.y + 10 }), since: s.t };
    const r = smoothness(1200);
    expect(g.overview).not.toBeNull();
    expect(r.jump).toBeLessThan(1.5);
    expect(r.zoom).toBeLessThan(1.15);
  });
});

describe('district transfer (owner feedback: precise map, 66% of the time, arrival flies back in)', () => {
  const settle = () => { deployed(); g.s.hunters = []; clk.advance(3000, g); if (g.tip) g.dismissTip(); clk.advance(500, g); };
  const W = 340, H = 500;
  /** Take the metro from right here (set off inside the sim's own tick, as in play) to another district. */
  const board = () => {
    const s = g.s, to = CITY.find((c) => c.id !== s.d && c.hasSubway)!.id;
    queue(s, { kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: to });
    for (let i = 0; i < 200 && !s.travel; i++) { if (g.tip) g.dismissTip(); clk.advance(1000 / 60, g); }
    expect(s.travel).not.toBeNull();
    return to;
  };
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.01);

  it('the whole trip takes two thirds of the old 2.2 s pull-back plus 3 s map', () => {
    expect(DEPART_MS + TRANSIT_MS).toBeLessThanOrEqual(Math.round((2200 + 3000) * 0.66) + 10);
    settle();
    const s = g.s;
    board();
    const t0 = clk.t;
    while (s.travel && clk.t - t0 < 8000) clk.advance(1000 / 60, g);
    expect(s.travel).toBeNull();
    expect(clk.t - t0).toBeGreaterThan(DEPART_MS + TRANSIT_MS - 150);
    expect(clk.t - t0).toBeLessThan(DEPART_MS + TRANSIT_MS + 150);
  });

  it('on arrival the camera starts pulled back on the side you came from, then flies in onto you, the clock held', () => {
    settle();
    const s = g.s, from = s.d, to = board();
    while (s.travel) clk.advance(1000 / 60, g);
    expect(g.arriveFx).not.toBeNull();
    const tw0 = g.view.tw, cam0 = { ...g.view.cam }, t = s.t;
    // Pulled back and off toward the district you left (in screen terms: the side its map square lies on).
    // Pulled back and off toward the district you left, along the diagonal street grid: the plans on the city map
    // are drawn in grid order, so its direction there is the cell direction here (owner feedback).
    const gr = grid(s), mid = { x: gr.CW / 2, y: gr.CH / 2 };
    const back = { x: CITY[from].map.x - CITY[to].map.x, y: CITY[from].map.y - CITY[to].map.y }, bl = Math.hypot(back.x, back.y);
    const off = { x: cam0.x - mid.x, y: cam0.y - mid.y };
    expect((off.x * back.x + off.y * back.y) / bl).toBeGreaterThan(gr.CW * 0.4);
    // ...and straight along it, not sideways.
    expect(Math.abs(off.x * back.y - off.y * back.x) / bl).toBeLessThan(1);
    // Smooth all the way in, clock held.
    let prev = { ...g.view.cam, tw: g.view.tw }, jump = 0;
    let held = t;
    while (g.arriveFx) {
      held = s.t;
      clk.advance(1000 / 60, g);
      jump = Math.max(jump, Math.hypot(g.view.cam.x - prev.x, g.view.cam.y - prev.y));
      prev = { ...g.view.cam, tw: g.view.tw };
    }
    expect(held).toBe(t);
    expect(jump).toBeLessThan(1.5);
    expect(g.view.tw).toBeGreaterThan(tw0 * 1.5);
    // Ends on you.
    const cell = { x: s.runner.pos.x / SCALE, y: s.runner.pos.y / SCALE };
    expect(Math.hypot(g.view.cam.x - cell.x - 0.5, g.view.cam.y - cell.y - 0.5)).toBeLessThan(1.5);
    clk.advance(500, g);
    expect(s.t).toBeGreaterThan(t);
  });

  it('the departure drifts out along the diagonal street grid toward the side you leave by', () => {
    settle();
    const s = g.s, from = s.d, to = board();
    void to;
    clk.advance(1000 / 60, g); // the shot starts the frame after you set off
    expect(g.departFx).not.toBeNull();
    let cam = { ...g.view.cam };
    while (g.departFx) { cam = { ...g.view.cam }; clk.advance(1000 / 60, g); }
    // The last frame of the shot: compare where the camera ended up with the district's middle.
    const tr = s.travel!, gr = grid(s), mid = { x: gr.CW / 2, y: gr.CH / 2 };
    const way = { x: CITY[tr.to].map.x - CITY[from].map.x, y: CITY[tr.to].map.y - CITY[from].map.y }, wl = Math.hypot(way.x, way.y);
    const off = { x: cam.x - mid.x, y: cam.y - mid.y };
    expect((off.x * way.x + off.y * way.y) / wl).toBeGreaterThan(gr.CW * 0.4);
    expect(Math.abs(off.x * way.y - off.y * way.x) / wl).toBeLessThan(1);
  });

  it('the map route runs from exactly where you set off to exactly where you step out, on foot, by metro or by van', () => {
    deployed();
    const s = g.s, start = { ...s.runner.pos };
    const nb = Object.values(CITY[s.d].gates)[0] as number;
    const at = { x: 40, y: 50 };
    const onGate = (r: { x: number; y: number }[], d: number, other: number) => { const q = gateAt(d, sideTo(d, other)!, W, H); return r.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01); };
    // A van to a neighbour and to the farthest district by road; on foot to a neighbour; the metro.
    const far = CITY.map((c) => c.id).sort((a, b) => roadHops(s.d, b).length - roadHops(s.d, a).length)[0];
    const trips = [['walk', nb], ['van', nb], ['van', far], ['subway', CITY.find((c) => c.id !== s.d && c.hasSubway)!.id]] as const;
    for (const [mode, to] of trips) {
      const r = transferRoute({ mode, from: s.d, to, at }, start, W, H);
      near(r[0], spotAt(s.d, start, W, H));
      near(r[r.length - 1], spotAt(to, at, W, H));
      near(pointAlong(r, 0), r[0]);
      near(pointAlong(r, 1), r[r.length - 1]);
      // On foot: the direct way, straight across (owner feedback).
      if (mode === 'walk') expect(r.length).toBe(2);
      // A van keeps to the roads: out and in through the gates of every leg.
      if (mode === 'van') {
        const hops = roadHops(s.d, to);
        expect(hops[0]).toBe(s.d); expect(hops[hops.length - 1]).toBe(to);
        for (let i = 1; i < hops.length; i++) { expect(onGate(r, hops[i - 1], hops[i])).toBe(true); expect(onGate(r, hops[i], hops[i - 1])).toBe(true); }
      }
      if (mode === 'subway' && CITY[s.d].hasSubway) {
        for (const id of [s.d, to]) expect(r.some((p) => Math.hypot(p.x - stationAt(id, W, H).x, p.y - stationAt(id, W, H).y) < 0.01)).toBe(true);
      }
    }
    expect(roadHops(s.d, far).length).toBeGreaterThan(2);
  });

  it('the marker rests on both ends of the route before and after it moves', () => {
    expect(routeProgress(0)).toBe(0);
    expect(routeProgress(0.1)).toBe(0);
    expect(routeProgress(0.5)).toBeCloseTo(0.5);
    expect(routeProgress(0.9)).toBe(1);
    expect(routeProgress(1)).toBe(1);
  });
});

describe('settings, thumb sticks and controllers (decision 116)', () => {
  type B = import('../src/game/game').PadBtn;
  let pad: { x: number; y: number; down: Set<B>; name: string | null };
  const press = (...b: B[]) => { pad.down = new Set(b); clk.advance(20, g); pad.down = new Set(); clk.advance(20, g); };
  beforeEach(() => { pad = { x: 0, y: 0, down: new Set(), name: 'Xbox Wireless Controller' }; g.padSource = () => pad; });

  it('controls default to tap, the choice is saved, and settings pause the run', () => {
    expect(g.settings.controls).toBe('tap');
    g.setControls('thumbs');
    expect(JSON.parse(store.m.get('survive.settings')!)).toEqual({ controls: 'thumbs', ui: 1, mode: 'twinstick', lang: 'en' });
    // Read back by a fresh Game before the run starts: a Game builds its own city into the shared CITY, so one made
    // mid-run would swap the running game's districts out from under it (the flaky "threw inside Game.director").
    expect(new Game(store, clk).settings.controls).toBe('thumbs');
    deployed(); clk.advance(3000, g);
    g.openSettings();
    const t0 = g.s.t; clk.advance(1000, g);
    expect(g.s.t).toBe(t0);
    expect(g.shownSpeed()).toBe(0);
    expect(g.back()).toBe(true);
    expect(g.settingsOpen).toBe(false);
  });

  it('steering walks toward the stick and stops on release', () => {
    deployed(); clk.advance(3000, g);
    const from = { ...g.s.runner.pos };
    for (let i = 0; i < 40; i++) { g.steer(1, 0); clk.advance(50, g); }
    expect(Math.hypot(g.s.runner.pos.x - from.x, g.s.runner.pos.y - from.y)).toBeGreaterThan(1);
    g.steer(0, 0);
    expect(g.s.runner.queue.length).toBe(0);
  });

  it('the stick moves the hero directly (owner, Dec 2026): no waypoint, along the screen line, stops dead on release', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    // Screen right in the isometric view is +x and -y in tiles, in equal measure.
    g.steer(1, 0);
    expect(g.s.runner.queue).toEqual([]);
    const d = g.s.runner.drive!;
    expect(d.x).toBeGreaterThan(0.6);
    expect(d.y).toBeCloseTo(-d.x, 5);
    // Screen up is -x and -y.
    g.steer(0, -1);
    expect(g.s.runner.drive!.x).toBeCloseTo(g.s.runner.drive!.y, 5);
    expect(g.s.runner.drive!.x).toBeLessThan(0);
    // A light touch inside the dead zone does nothing; past it the push grows from zero.
    g.steer(0, 0);
    g.steer(0.1, 0);
    expect(g.s.runner.drive ?? null).toBeNull();
    g.steer(0.3, 0);
    expect(Math.hypot(g.s.runner.drive!.x, g.s.runner.drive!.y)).toBeLessThan(0.25);
    g.steer(0, 0);
    expect(g.s.runner.drive ?? null).toBeNull();
    expect(g.liveWaypoints(clk.now())).toEqual([]);
  });

  it('a push stops while settings are open and picks up again after; letting go meanwhile stays let go', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.steer(1, 0); clk.advance(100, g);
    g.openSettings(); clk.advance(50, g);
    expect(g.s.runner.drive ?? null).toBeNull();
    g.closeSettings(); clk.advance(50, g);
    expect(g.s.runner.drive).toBeTruthy();
    g.openSettings(); clk.advance(50, g);
    g.steer(0, 0);
    g.closeSettings(); clk.advance(50, g);
    expect(g.s.runner.drive ?? null).toBeNull();
  });

  it('a controller stick walks with its own dead zone only (no second one on top)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const pad = { x: 0.1, y: 0, down: new Set<B>(), name: 'Xbox Wireless Controller' };
    g.padSource = () => pad;
    clk.advance(20, g);
    // readPad already took its dead zone off: a small value here is a small, real push.
    expect(g.s.runner.drive).toBeTruthy();
    pad.x = 0; clk.advance(20, g);
    expect(g.s.runner.drive ?? null).toBeNull();
  });

  it('on covers and overlays the controller drives the focus ring: direction moves it, Ⓐ down/up press or hold it, Ⓑ backs out', () => {
    const calls: string[] = [];
    g.focusNav = { active: () => true, move: (d) => calls.push(`move:${d}`), down: () => { calls.push('down'); g.enter(); }, up: () => calls.push('up'), show: () => calls.push('show'), sync: () => {} };
    press('right');
    expect(calls).toContain('move:right');
    press('a');
    expect(calls.filter((c) => c === 'down' || c === 'up')).toEqual(['down', 'up']);
    expect(g.screen).toBe('intro');
    press('b');
    expect(g.screen).not.toBe('intro');
    expect(g.padName).toBe('Xbox Wireless Controller');
    expect(calls).toContain('show');
  });

  it('in a run: Ⓐ acts on the nearest thing, the d-pad moves the highlight, Ⓑ closes; Ⓧ jokers, Ⓨ map, View settings', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.focusNav = { active: () => true, move: () => {}, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    clk.advance(50, g);
    expect(g.actTarget()).not.toBeNull();
    press('a');
    expect(g.curMenu()).not.toBeNull();
    expect(g.padUsed).toBe(true);
    const items = g.curMenu()!.items.length;
    press('right');
    expect(g.menuSel).toBe(Math.min(1, items - 1));
    press('b');
    expect(g.curMenu()).toBeNull();
    press('up'); expect(g.mapOpen).toBe(true);
    press('b'); expect(g.mapOpen).toBe(false);
    press('x'); expect(g.jOpen).toBe(true);
    press('b'); expect(g.jOpen).toBe(false);
    press('select'); expect(g.settingsOpen).toBe(true);
    press('b'); expect(g.settingsOpen).toBe(false);
  });

  it('holding past a menu edge for 0.5 s closes it and walks on; a tap at the edge closes nothing (decision 136)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.focusNav = { active: () => true, move: () => {}, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    clk.advance(50, g);
    press('a');
    expect(g.curMenu()).not.toBeNull();
    expect(g.menuSel).toBe(0);
    // A tap left on the leftmost choice: nothing moves, nothing closes.
    pad.down = new Set(['left']); clk.advance(300, g);
    expect(g.edgePush?.dir).toBe('left');
    pad.down = new Set(); clk.advance(400, g);
    expect(g.edgePush).toBeNull();
    expect(g.curMenu()).not.toBeNull();
    // Up on the top row, held on the stick: closes after half a second, then the hero walks that way (the d-pad
    // opens the map now, so it no longer walks).
    const from = { ...g.s.runner.pos };
    pad.y = -1; clk.advance(450, g);
    expect(g.curMenu()).not.toBeNull();
    clk.advance(150, g);
    expect(g.curMenu()).toBeNull();
    clk.advance(1500, g);
    pad.y = 0; clk.advance(50, g);
    expect(g.s.runner.pos.y).toBeLessThan(from.y);
  });

  it('menu highlight follows the layout: right stops at the row end, the thumb menu is mirrored', () => {
    deployed(); clk.advance(3000, g);
    const items = Array.from({ length: 5 }, (_, i) => ({ icon: '✋', label: `c${i}`, run: () => {} }));
    g.menu = { at: () => g.s.runner.pos, title: 'Test', items } as never;
    g.menuSel = 2;
    expect(g.menuStep('right')).toBeNull();
    expect(g.menuStep('down')).toBe(4);
    expect(g.menuStep('up')).toBeNull();
    g.menuSel = 3;
    expect(g.menuStep('left')).toBeNull();
    expect(g.menuStep('up')).toBe(0);
    g.setControls('thumbs');
    g.menuSel = 0; // bottom right
    expect(g.menuStep('right')).toBeNull();
    expect(g.menuStep('left')).toBe(1);
    expect(g.menuStep('up')).toBe(3);
    expect(g.menuStep('down')).toBeNull();
    g.setControls('tap');
  });

  it('pushing past the edge of an in-run overlay closes it too, but never settings', async () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    let edge = false;
    g.focusNav = { active: () => true, move: () => !edge, canMove: () => !edge, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const tick = async (ms: number) => { for (let t = 0; t < ms; t += 50) { clk.advance(50, g); await Promise.resolve(); await Promise.resolve(); } };
    press('x'); expect(g.jOpen).toBe(true);
    edge = true;
    pad.down = new Set(['right']); await tick(200);
    pad.down = new Set(); await tick(100);
    expect(g.jOpen).toBe(true);
    pad.down = new Set(['right']); await tick(700);
    expect(g.jOpen).toBe(false);
    pad.down = new Set(); await tick(100);
    press('select'); expect(g.settingsOpen).toBe(true);
    pad.down = new Set(['right']); await tick(700);
    expect(g.settingsOpen).toBe(true);
    pad.down = new Set(); g.closeSettings();
  });

  it('Ⓐ does one thing to the glowing thing (owner, Dec 2026): chat with a person, drink at a fountain, a bin hides you in a chase and feeds you otherwise', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const gr = grid(g.s);
    const at = (c: string) => { for (let y = 0; y < gr.rows.length; y++) for (let x = 0; x < gr.rows[y].length; x++) if (gr.rows[y][x] === c) return { x: x * SCALE + SCALE / 2, y: y * SCALE + SCALE / 2 }; return null; };
    for (const n of g.s.npcs) if (n) n.pos = { x: -999, y: -999 };
    const f = at('F');
    if (f) {
      g.s.runner.pos = { ...gr.nearestWalkable(f) }; g.s.runner.needs.thirst = 20;
      const t = g.actTarget()!;
      expect(t.primary?.verb).toBe('drink');
      g.act();
      expect([g.s.runner.current?.action, ...g.s.runner.queue].some((a) => a && a.kind === 'spot' && a.verb === 'drink')).toBe(true);
    }
    const b = at('b');
    if (b) {
      g.s.runner.queue = []; g.s.runner.current = null; g.menu = null;
      g.s.runner.pos = { ...gr.nearestWalkable(b) };
      const t = g.actTargets().find((x) => x.kind === 'spot' && x.spot === 'bin')!;
      expect(g.primaryOf(t)?.verb).toBe('search');
      const h = g.s.hunters.find((x) => x.district === g.s.d)!;
      h.mode = 'chase'; h.pos = { ...g.s.runner.pos };
      expect(g.primaryOf(t)?.verb).toBe('hide');
      h.mode = 'patrol'; h.pos = { x: -999, y: -999 };
    }
  });

  it('a person in reach: Ⓐ starts a chat, Ⓨ opens everything else nearby', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    g.focusNav = { active: () => true, move: () => {}, down: () => {}, up: () => {}, show: () => {}, sync: () => {} };
    const n = g.s.npcs.find(Boolean)!;
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n.pos.x + 1, y: n.pos.y }) };
    clk.advance(50, g);
    const t = g.actTarget()!;
    if (t.kind === 'npc') {
      expect(t.primary?.verb).toBe('chat');
      press('a');
      expect([g.s.runner.current?.action, ...g.s.runner.queue].some((a) => a && a.kind === 'npc' && a.verb === 'chat')).toBe(true);
    }
    g.menu = null;
    press('y');
    expect(g.curMenu()).not.toBeNull();
  });

  it('pressing the city map sets a waypoint: here it is the point, elsewhere the road out toward it; it clears on arrival', () => {
    deployed(); clk.advance(3000, g);
    g.setPin(g.s.d, 0.5, 0.5);
    expect(g.pinHere()).toEqual(g.gpsPin!.walk);
    const far = CITY.find((c) => c.id !== g.s.d)!;
    g.setPin(far.id, 0.5, 0.5);
    const hop = nextHop(g.s.d, far.id);
    expect(hop).not.toBeNull();
    expect(Object.values(CITY[g.s.d].gates)).toContain(hop);
    expect(g.pinHere()).not.toBeNull();
    g.setPin(g.s.d, 0.5, 0.5);
    g.s.runner.pos = { ...g.gpsPin!.walk };
    clk.advance(50, g);
    expect(g.gpsPin).toBeNull();
  });

  it('the map waypoint keeps the exact spot pressed: here it is drawn there, from another district once you arrive', () => {
    deployed(); clk.advance(3000, g);
    const here = g.s.d, gh = CITY[here].grid;
    g.setPin(here, 0.3141, 0.7182);
    expect(g.pinShown()!.at).toEqual({ x: 0.3141 * gh.W, y: 0.7182 * gh.H });
    expect(g.pinHere()).toEqual(g.gpsPin!.walk);
    expect(gh.walkable(g.pinHere()!)).toBe(true);
    // Another district: the street shows the road out (no spot yet), then the exact spot once you're there.
    const far = CITY.find((c) => c.id !== here && nextHop(here, c.id) !== null)!;
    g.setPin(far.id, 0.8123, 0.2047);
    const road = roadToward(here, g.s.runner.pos, far.id, g.gpsPin!.walk)!;
    expect(Object.values(CITY[here].gates)).toContain(road.to);
    // The goal sits a cell before the sign on your street route there, not under it.
    const path = CITY[here].grid.path(g.s.runner.pos, road.at);
    expect(path.length).toBeGreaterThan(STOP_BACK);
    expect(g.pinShown()).toEqual({ at: null, walk: path[path.length - 1 - STOP_BACK] });
    expect(dist(g.pinShown()!.walk, road.at)).toBeGreaterThan(STOP_BACK / 2);
    expect(road.at).toEqual(gateArrival(here, road.to, road.lane));
    g.s.d = far.id;
    expect(g.pinShown()!.at).toEqual({ x: 0.8123 * far.grid.W, y: 0.2047 * far.grid.H });
    expect(far.grid.walkable(g.pinShown()!.walk)).toBe(true);
    g.s.d = here;
  });

  it('the camera leans in the busier you are: standing, walking, something in reach, doing something', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    for (const n of g.s.npcs) if (n) n.pos = { x: -999, y: -999 };
    g.menu = null; g.s.runner.queue = []; g.s.runner.current = null;
    const want = g.engageWant(g['frameNow']);
    expect([ENGAGE_ZOOM.stand, ENGAGE_ZOOM.glow]).toContain(want);
    g.menu = { at: () => g.s.runner.pos, title: 'x', items: [{ icon: '✋', label: 'x', run: () => {} }] };
    expect(g.engageWant(g['frameNow'])).toBe(ENGAGE_ZOOM.busy);
    g.menu = null;
    expect(ENGAGE_ZOOM.stand).toBeLessThan(ENGAGE_ZOOM.walk);
    expect(ENGAGE_ZOOM.walk).toBeLessThan(ENGAGE_ZOOM.glow);
    expect(ENGAGE_ZOOM.glow).toBeLessThan(ENGAGE_ZOOM.busy);
  });

  it('standing between things: Act opens a "Nearby" chooser, nearest first, at most six, and a pick opens that thing', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const gr = grid(g.s);
    // Find a spot with two or more things in reach.
    let found = false;
    for (let y = 4; y < gr.H && !found; y += 4) for (let x = 4; x < gr.W && !found; x += 4) {
      const p = { x, y };
      if (!gr.walkable(p)) continue;
      g.s.runner.pos = p;
      const ts = g.actTargets();
      // The second pick must be a thing with a menu (a ladder climbs at once, no menu).
      if (ts.length >= 2 && ts[1].kind === 'spot' && ts[1].spot !== 'ladder') found = true;
    }
    expect(found).toBe(true);
    const ts = g.actTargets();
    expect(ts.length).toBeLessThanOrEqual(ACT_MAX);
    for (let i = 1; i < ts.length; i++) expect(ts[i - 1].d).toBeLessThanOrEqual(ts[i].d);
    expect(g.actTarget()!.more).toBe(ts.length - 1);
    g.more();
    const m = g.curMenu()!;
    expect(m.title).toBe('✋ Nearby');
    expect(m.sub).toBe('Nearest first');
    expect(m.items.map((i) => i.label)).toEqual(ts.map((t) => t.label));
    const pick = ts[1];
    g.menuSel = 1; g.act();
    const opened = g.curMenu();
    expect(opened?.title).not.toBe('✋ Nearby');
    expect(opened?.title).toContain(pick.label.replace(/ [←↑→↓↖↗↘↙].*$/, ''));
  });

  it('a loyal friend in a crowd comes first, in the Nearby list and under a tap or the mouse (owner QA, Dec 2026)', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const people = g.s.npcs.filter(Boolean);
    const n0 = people[0];
    people.forEach((n, i) => { n.pos = { x: n0.pos.x + (i % 5) * 0.2, y: n0.pos.y }; n.loyal = false; n.affinity = 0; n.informant = false; });
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n0.pos.x - 1, y: n0.pos.y }) };
    const strangers = g.actTargets().filter((t) => t.kind === 'npc');
    expect(strangers.length).toBeGreaterThan(1);
    // The farthest person in reach (not even among the three nearest) is the friend.
    const far = [...people].filter((n) => dist(n.pos, g.s.runner.pos) <= 3).sort((a, b) => dist(b.pos, g.s.runner.pos) - dist(a.pos, g.s.runner.pos))[0];
    far.loyal = true; far.affinity = 3;
    const ts = g.actTargets();
    expect(ts[0]).toMatchObject({ kind: 'npc', id: far.id });
    expect(g.actTarget()!.primary!.verb).toBe('chat');
    // Of the people under the pointer, the most loyal; strangers by distance.
    const a = people.find((n) => n !== far)!, b = people.find((n) => n !== far && n !== a)!;
    expect(pickPerson(g.s, [{ n: a, d: 1 }, { n: far, d: 9 }, { n: b, d: 4 }])!.n).toBe(far);
    b.affinity = 1;
    expect(pickPerson(g.s, [{ n: a, d: 1 }, { n: b, d: 4 }])!.n).toBe(b);
    b.informant = true;
    expect(pickPerson(g.s, [{ n: a, d: 1 }, { n: b, d: 4 }])!.n).toBe(a);
    expect(bond(g.s, far)).toBeGreaterThan(bond(g.s, a));
  });

  it('a crowd in reach offers at most three people (told apart by direction), all ordered by distance', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const n0 = g.s.npcs.find(Boolean)!;
    for (const n of g.s.npcs) if (n) n.pos = { ...n0.pos };
    g.s.runner.pos = { ...grid(g.s).nearestWalkable({ x: n0.pos.x + 1, y: n0.pos.y }) };
    const ts = g.actTargets();
    expect(ts.length).toBeLessThanOrEqual(ACT_MAX);
    const people = ts.filter((t) => t.kind === 'npc');
    expect(people.length).toBeLessThanOrEqual(ACT_PEOPLE);
    expect(people.every((t) => /[←↑→↓↖↗↘↙]/.test(t.label))).toBe(true);
    for (let i = 1; i < ts.length; i++) expect(ts[i - 1].d).toBeLessThanOrEqual(ts[i].d);
  });

  it('the Nearby order is by distance but holds still while you shuffle (owner, Dec 2026)', () => {
    const t = (key: string, d: number, rank = 0) => ({ key, d, rank });
    const keys = (xs: { key: string }[]) => xs.map((x) => x.key);
    // No memory: plain nearest first, importance only breaks exact ties.
    expect(keys(orderNearby([t('bench', 9), t('bin', 3), t('cafe', 6)], []))).toEqual(['bin', 'cafe', 'bench']);
    expect(keys(orderNearby([t('b', 4, 5), t('a', 4, 1)], []))).toEqual(['a', 'b']);
    // A step that makes the second thing barely nearer keeps the slots as they were.
    expect(keys(orderNearby([t('bin', 5), t('cafe', 5 - ACT_HOLD + 0.1)], ['bin', 'cafe']))).toEqual(['bin', 'cafe']);
    // Clearly nearer now: it takes the first slot.
    expect(keys(orderNearby([t('bin', 5), t('cafe', 5 - ACT_HOLD - 0.1)], ['bin', 'cafe']))).toEqual(['cafe', 'bin']);
    // Something new in reach slots in by its distance; things gone drop out.
    expect(keys(orderNearby([t('bin', 2), t('phone', 4), t('cafe', 7)], ['cafe', 'shop', 'bin']))).toEqual(['bin', 'phone', 'cafe']);
  });

  it('walking a few steps keeps the Nearby chooser in the same order unless something got clearly nearer', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const gr = grid(g.s);
    let checked = 0;
    for (let y = 4; y < gr.H && checked < 20; y += 4) for (let x = 4; x < gr.W && checked < 20; x += 4) {
      const p = { x, y }, q = { x: x + 1, y };
      if (!gr.walkable(p) || !gr.walkable(q)) continue;
      g.s.runner.pos = p;
      const a = g.actTargets();
      if (a.length < 2) continue;
      g.s.runner.pos = q;
      const b = g.actTargets();
      // Any two things in both lists swap places only if the one now first is nearer by more than ACT_HOLD.
      const id = (t: (typeof a)[0]) => (t.kind === 'npc' ? `n${t.id}` : t.label);
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
        const ai = a.findIndex((t) => id(t) === id(b[i])), aj = a.findIndex((t) => id(t) === id(b[j]));
        if (ai >= 0 && aj >= 0 && ai > aj) expect(b[j].d - b[i].d).toBeGreaterThan(ACT_HOLD);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(3);
  });

  /** A fence with room on both sides in the district you're in, and where you'd stand to hop it. */
  const aFence = () => {
    const gr = grid(g.s);
    // A fence with nothing else in reach: a ladder or phone booth there would open its own menu, and two things in reach
    // turn a tap on yourself into the Nearby chooser.
    const fc = gr.cells('f').find((c) => {
      const h = fenceHop(g.s, c);
      if (!h || spotsNear(g.s, centre(c)).length) return false;
      g.s.runner.pos = { ...h.at };
      return g.actTargets().length <= 1;
    })!;
    return { fc, hop: fenceHop(g.s, fc)! };
  };
  /** The stick direction (screen x right, y down) from tile a toward tile b. */
  const stickTo = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const p = toScreen(g.view, a.x / SCALE, a.y / SCALE), q = toScreen(g.view, b.x / SCALE, b.y / SCALE);
    const dx = q.x - p.x, dy = q.y - p.y, m = Math.hypot(dx, dy);
    return { x: dx / m, y: dy / m };
  };

  it('running into a fence with the stick hops it (owner, Dec 2026): no menu, same side effects as the old action', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const { fc, hop } = aFence();
    g.s.runner.pos = { ...hop.at }; g.s.runner.path = []; g.s.runner.look = 'local';
    const d = stickTo(hop.at, centre(fc));
    for (let i = 0; i < 30 && dist(g.s.runner.pos, hop.land!) > 2; i++) { g.steer(d.x, d.y); clk.advance(50, g); }
    g.steer(0, 0);
    expect(dist(g.s.runner.pos, hop.land!)).toBeLessThan(2);
    expect(g.s.runner.oocUntil).toBeGreaterThan(g.s.t);
    expect(g.curMenu()).toBeNull();
  });

  it('tapping a fence runs into it and hops, no menu; fences and roads out are not in Act or the Nearby chooser', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    // A fence with nothing drawn in front of it (a booth or a ladder in front takes the tap: you point at what you see)
    // and nothing else in reach (a tap by your hero with two things near opens the Nearby chooser).
    const pick = () => {
      for (const fc of grid(g.s).cells('f')) {
        const hop = fenceHop(g.s, fc);
        if (!hop) continue;
        g.s.runner.pos = { ...hop.at }; g.s.runner.path = [];
        const c = centre(fc), sc = toScreen(g.view, c.x / SCALE, c.y / SCALE);
        if (!g.objectUnder(sc, 12 * g.view.tw / 64) && g.actTargets().length <= 1) return { fc, hop, sc };
      }
      throw new Error('no clear fence');
    };
    const { hop, sc } = pick();
    expect(g.actTargets().some((t) => t.kind === 'spot' && (t.label === 'Fence' || t.label === 'Road out' || /[↗↘↙↖]$/.test(t.label)))).toBe(false);
    g.tap(sc.x, sc.y);
    console.log("DBG", JSON.stringify(g.actTargets().map((t) => [t.label, t.kind === "spot" && t.p, t.d])), JSON.stringify(g.s.runner.pos));
    expect(g.curMenu()).toBeNull();
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', verb: 'hop' });
    clk.advance(3000, g);
    expect(dist(g.s.runner.pos, hop.land!)).toBeLessThan(2);
  });

  it('walking into a road out, up to its sign, sets off for the next district at once, no menu', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const s = g.s, side = (Object.keys(CITY[s.d].gates) as (keyof typeof GATES)[])[0];
    const cell = GATES[side][1], at = centre(cell);
    s.runner.pos = { ...grid(s).nearestWalkable({ x: at.x - (side === 'E' ? SCALE : side === 'W' ? -SCALE : 0), y: at.y - (side === 'S' ? SCALE : side === 'N' ? -SCALE : 0) }) };
    s.runner.path = [];
    const sc = toScreen(g.view, at.x / SCALE, at.y / SCALE);
    g.tap(sc.x, sc.y);
    expect(g.curMenu()).toBeNull();
    for (let i = 0; i < 100 && !s.travel; i++) { clk.advance(50, g); expect(g.curMenu()).toBeNull(); }
    expect(s.travel?.mode).toBe('walk');
  });
});

/** Play a run to its end as a win, the way the screen does: ending, then the case file. */
const winRun = () => {
  deployed();
  clk.advance(CINE.ms + 300, g);
  g.skipTips(); g.tip = null;
  g.s.result = { kind: 'win' } as never;
  clk.advance(150 + 500 + CINE.ms + 500, g);
  expect(g.screen).toBe('result');
};

describe('the end of the campaign (decision 151)', () => {
  it('the escape that gets the third copy out plays the ending, then New Game+ starts with the old crew', () => {
    const m = newGameMeta();
    m.runs = 6; m.wins = 2; m.you = { alias: 'Moth', hood: 2 };
    m.crew = [{ alias: 'Wren', hood: 4, run: 2 }, { alias: 'Moth', hood: 2, run: 5 }];
    m.nemesis = { name: 'Vex', app: { skin: 1, hair: 1, len: 1, beard: false }, rank: 1, traits: ['eagle'], caught: 2, since: 1 };
    store = memStore({ 'survive.meta': JSON.stringify(m), 'survive.intro': '1' });
    g = new Game(store, clk); g.setLayout(390, 844, 90, 700);
    winRun();
    expect(g.spoils?.settled.finale).toBe(true);
    expect(g.resultStep()).toBe('finale');
    g.afterResult();
    expect(g.screen).toBe('finale');
    expect(g.finale?.crew.map((c) => c.alias)).toEqual(['Wren', 'Moth', 'Moth']);
    // Decision 178: the ending plays as the end; its button rolls the credits and the twist, still on the ending.
    expect(g.finale?.stage).toBe('end');
    g.finaleTwist();
    expect(g.finale?.stage).toBe('twist');
    expect(g.screen).toBe('finale');
    expect(g.meta.ng).toBe(0);
    // Closing the app on the ending doesn't skip it.
    const again = new Game(store, clk);
    again.enter();
    expect(again.screen).toBe('finale');
    g.startNewGamePlus();
    expect(g.meta.ng).toBe(1);
    expect(g.meta.crew).toEqual([]);
    expect(g.meta.nemesis).toBeNull();
    expect(g.screen).toBe('spoils');
    g.nextRun();
    expect(g.setup.ng).toBe(1);
    // You run as Moth now, so only Wren joins the other hackers.
    expect(g.s.rivals!.map((x) => x.name)).toContain('Wren');
    expect(g.s.rivals!.map((x) => x.name)).not.toContain('Moth');
  });
  it('saves from before the surprise keep working: 2 of 3 plays the new ending, a New Game+ save keeps its cycle and crew', () => {
    const m = newGameMeta();
    m.runs = 6; m.wins = 2; m.you = { alias: 'Moth', hood: 2 };
    m.crew = [{ alias: 'Wren', hood: 4, run: 2 }, { alias: 'Moth', hood: 2, run: 5 }];
    store = memStore({ 'survive.meta': JSON.stringify(m), 'survive.intro': '1' });
    g = new Game(store, clk); g.setLayout(390, 844, 90, 700);
    expect(g.meta.crew).toHaveLength(2);
    winRun(); g.afterResult();
    expect(g.finale?.stage).toBe('end');
    // A restart on the twist plays the ending again from the top; nothing is lost.
    g.finaleTwist();
    const again = new Game(store, clk); again.enter();
    expect(again.screen).toBe('finale');
    expect(again.finale?.stage).toBe('end');
    // Already in New Game+: the cycle, the old crew and the leak so far load untouched, and the ending is not replayed.
    const ng = newGameMeta();
    ng.ng = 2; ng.runs = 30; ng.you = { alias: 'Nyx', hood: 1 }; ng.crew = [{ alias: 'Nyx', hood: 1, run: 29 }]; ng.lastCrew = [{ alias: 'Wren', hood: 4, run: 12 }];
    const g2 = new Game(memStore({ 'survive.meta': JSON.stringify(ng), 'survive.intro': '1' }), clk);
    expect(g2.meta).toMatchObject({ ng: 2, crew: [{ alias: 'Nyx' }], lastCrew: [{ alias: 'Wren' }] });
    g2.enter();
    expect(g2.screen).not.toBe('finale');
  });
  it('an escape short of the third goes on to the unlocks as before', () => {
    winRun();
    expect(g.spoils?.settled.leak).toBe(1);
    expect(g.resultStep()).not.toBe('finale');
    g.afterResult();
    expect(g.screen).toBe('spoils');
  });
});

describe('save slots and starting over (decision 151)', () => {
  it('three slots; the first is the old save; each keeps its own progress and the choice survives a restart', () => {
    store = memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7, wins: 2, you: { alias: 'Moth', hood: 1 } }), 'survive.intro': '1' });
    g = new Game(store, clk);
    expect(g.slot).toBe(0);
    expect(g.slotList().map((x) => x.empty)).toEqual([false, true, true]);
    expect(g.slotList()[0]).toMatchObject({ alias: 'Moth', runs: 7, leaks: 0, ng: 0, active: true });
    g.openSlots();
    expect(g.screen).toBe('slots');
    g.useSlot(1);
    expect(g.screen).toBe('title');
    expect(g.meta.runs).toBe(0);
    // A new player: the comic plays again, and the first-time tips come back.
    expect(g.introSeen).toBe(false);
    expect(g.tipsSeen.size).toBe(0);
    g.enter();
    expect(g.screen).toBe('intro');
    g.introDone();
    expect(store.m.get('survive.meta.2')).toBeTruthy();
    expect(JSON.parse(store.m.get('survive.meta')!).runs).toBe(7);
    const later = new Game(store, clk);
    expect(later.slot).toBe(1);
    later.useSlot(0);
    expect(later.meta.runs).toBe(7);
    expect(later.introSeen).toBe(true);
  });
  it('erasing a slot wipes only that slot; erasing the one in use starts that slot over as a new player', () => {
    store = memStore({ 'survive.meta': JSON.stringify({ ...newGameMeta(), runs: 7 }), 'survive.meta.2': JSON.stringify({ ...newGameMeta(), runs: 3, you: { alias: 'Nyx', hood: 0 } }), 'survive.intro': '1' });
    g = new Game(store, clk);
    g.eraseSlot(1);
    expect(g.slotList().map((x) => x.empty)).toEqual([false, true, true]);
    expect(g.meta.runs).toBe(7);
    g.eraseSlot(0);
    expect(g.slotList()[0].empty).toBe(true);
    expect(g.meta.runs).toBe(0);
    expect(g.introSeen).toBe(false);
    expect(new Game(store, clk).meta.runs).toBe(0);
  });
  it('slots open only from the title, and back closes them', () => {
    g.openSlots();
    expect(g.back()).toBe(true);
    expect(g.screen).toBe('title');
    deployed();
    g.openSlots();
    expect(g.screen).toBe('none');
  });
});

describe('title, slots and finale in neon noir (#62)', () => {
  const ctx2D = () => new Proxy({}, {
    get: (_t, k: string) => {
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
      if (k === 'getTransform') return () => ({ a: 1 });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => undefined;
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  beforeEach(() => { setLayerFactory(() => ({ width: 0, height: 0, getContext: () => ctx2D() }) as never); });
  it('the title world view takes the rainy night scene; a run does not', () => {
    expect(g.screen).toBe('title');
    g.draw(ctx2D(), 1000);
    expect(g.view.scene).toBe(TITLE_SCENE);
    expect(g.view.scene!.rain).toBeGreaterThan(0);
    deployed();
    g.draw(ctx2D(), 2000);
    expect(g.view.scene).toBeUndefined();
  });
  /** A stand-in 3D renderer that records every frame the world hands it (what the title actually asks the GPU to draw). */
  const spy3D = () => {
    const frames: { rain?: number; wet?: number; hour: number; nightK: number; figs: { heads: { parts: unknown }[] } }[] = [];
    set3D({ frame: (_sc: unknown, f: never) => { frames.push(f); }, sceneDpr: () => 1, figEveryMs: 0, groundRes: 8 } as never);
    return frames;
  };
  it('on the title the renderer is handed rain, a wet night street and the hour 23; a run gets its own weather', () => {
    const frames = spy3D();
    try {
      g.draw(ctx2D(), 1000);
      const f = frames.at(-1)!;
      expect(f.rain).toBeGreaterThan(0);
      expect(f.wet).toBeGreaterThan(0.5);
      expect(f.hour).toBe(23);
      expect(f.nightK).toBe(1);
      deployed();
      g.draw(ctx2D(), 2000);
      expect(frames.at(-1)!.hour).toBe((g.s.t / 60) % 24);
    } finally { set3D(null); }
  });
  it('the title shows you in your hood: the head the renderer gets is the hooded hacker\'s, whatever you wore last', () => {
    const frames = spy3D();
    try {
      g.s.runner.look = 'worker';
      g.draw(ctx2D(), 1000);
      const hooded = headPartsFor(undefined, false, 'hacker', undefined);
      const heads = frames.at(-1)!.figs.heads.map((x) => x.parts);
      expect(heads).toContainEqual(hooded);
      expect(heads).not.toContainEqual(headPartsFor(undefined, false, 'worker', undefined));
    } finally { set3D(null); }
  });
  it('the 2D fallback draws the title\'s rain as streaks; a dry scene draws none', () => {
    const calls: string[] = [];
    const ctx = new Proxy({}, { get: (_t, k: string) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'getTransform' ? () => ({ a: 1 }) : (..._a: unknown[]) => { calls.push(k); }), set: () => true }) as unknown as CanvasRenderingContext2D;
    rain2D(ctx, g.view, 0.85, 1000);
    expect(calls.filter((c) => c === 'lineTo').length).toBe(Math.round(RAIN2D.streaks * 0.85));
    calls.length = 0;
    rain2D(ctx, g.view, 0, 1000);
    expect(calls).toEqual([]);
  });
  it('slot info exposes the leak count for the pips', () => {
    const m = newGameMeta();
    m.runs = 5; m.you = { alias: 'Moth', hood: 2 };
    m.crew = [{ alias: 'Wren', hood: 4, run: 2 }, { alias: 'Moth', hood: 2, run: 5 }];
    store = memStore({ 'survive.meta': JSON.stringify(m), 'survive.intro': '1' });
    g = new Game(store, clk);
    expect(g.slotList()[0]).toMatchObject({ leaks: 2, alias: 'Moth' });
    expect(g.slotList()[1].empty).toBe(true);
  });
  it('a campaign reaches the finale and the broadcast draws without errors', () => {
    const m = newGameMeta();
    m.runs = 6; m.wins = 2; m.you = { alias: 'Moth', hood: 2 };
    m.crew = [{ alias: 'Wren', hood: 4, run: 2 }, { alias: 'Moth', hood: 2, run: 5 }];
    store = memStore({ 'survive.meta': JSON.stringify(m), 'survive.intro': '1' });
    g = new Game(store, clk); g.setLayout(390, 844, 90, 700);
    winRun();
    g.afterResult();
    expect(g.screen).toBe('finale');
    expect(g.finale!.crew).toHaveLength(LEAKS);
    expect(beatMeaning('finale')).toBe('good');
    expect(() => { g.draw(ctx2D(), 3000); clk.advance(500, g); g.draw(ctx2D(), 3500); }).not.toThrow();
    expect(g.screen).toBe('finale');
  });
});

describe('portraits (#57)', () => {
  /** A 2D context that accepts every call (the proxy portrait3d.test.ts uses). */
  const proxy2D = () => new Proxy({}, {
    get: (_t, k: string) => {
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
      if (k === 'getTransform') return () => ({ a: 1 });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => undefined;
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  /** Both sources of a portrait: the 3D scene builds with meshes (no GL needed to build it) and the 2D drawing doesn't throw. */
  const both = (look: Parameters<typeof portraitRequest>[0], app: unknown, o: Parameters<typeof portraitRequest>[2]) => {
    const m = portraitModel(look, app as never, o);
    const sc = buildPortraitScene(m, 192, 232);
    let meshes = 0;
    sc.scene.traverse((x) => { if ((x as { isMesh?: boolean }).isMesh) meshes++; });
    sc.dispose();
    expect(meshes).toBeGreaterThan(m.parts.length);
    expect(() => drawPortrait(proxy2D(), 192, 232, look, app as never, o)).not.toThrow();
  };
  it('the threat screen builds a 3D scene and a 2D drawing for every hunter in the lineup', () => {
    g.enter(); g.introDone();
    const cast = g.lineup!.cast;
    expect(cast.length).toBeGreaterThan(0);
    for (const h of cast) both('hunter', h.app, { nemesis: h.nemesis });
  });
  it('the debrief screen builds a 3D scene and a 2D drawing for its art', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.result = { kind: 'caught', by: g.s.hunters[0].id } as never;
    clk.advance(150, g);
    clk.advance(500, g);
    clk.advance(CINE.ms + 500, g);
    expect(g.screen).toBe('result');
    // What the debrief's CCTV freeze asks for (Covers.tsx Freeze): your own figure, bare and full length.
    both(g.s.runner.look as never, undefined, { bare: true, full: true });
  });
});

describe('headline beats the game raises carry their meaning (#51)', () => {
  /** In a run, past the cinematic and tips, with the director primed. */
  const running = () => { deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; g.beat = null; clk.advance(100, g); g.beat = null; };
  it('day rollover raises the new-day card, not a beat', () => {
    running();
    g.s.t = (Math.floor(g.s.t / DAY) + 1) * DAY + 1;
    clk.advance(100, g);
    expect(g.beat).toBeNull();
    expect(g.dayCard?.title).toBe(`DAY ${Math.floor(g.s.t / DAY) + 1}/${SURVIVE_DAYS}`);
  });
  it('a shard pickup is info', () => {
    running();
    g.s.runner.clues += 1;
    clk.advance(100, g);
    expect(g.beat?.kind).toBe('clue'); expect(g.beat?.meaning).toBe('info');
  });
  it('wanted rising is danger', () => {
    running();
    g.s.wanted += 1;
    clk.advance(100, g);
    expect(g.beat?.kind).toBe('wanted'); expect(g.beat?.meaning).toBe('danger');
  });
  it('losing them is good', () => {
    running();
    g.s.log.push({ t: g.s.t, d: g.s.d, kind: 'escaped', text: 'lost them', mins: 3 });
    clk.advance(100, g);
    expect(g.beat?.kind).toBe('lost'); expect(g.beat?.meaning).toBe('good');
  });
  it('a rival being caught is info', () => {
    running();
    g.s.log.push({ t: g.s.t, d: g.s.d, kind: 'rival', text: 'Kai got caught' });
    clk.advance(100, g);
    expect(g.beat?.kind).toBe('rival'); expect(g.beat?.meaning).toBe('info');
  });
});

describe('radio flash (#61)', () => {
  it('a hunter radio line flashes for a moment, then clears; a plain line does not', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    const say = (g as unknown as { say: (w: unknown, s: string, n: number) => void }).say.bind(g);
    say({ kind: 'npc', id: 1 }, 'Hello there', clk.now());
    expect(g.radio).toBeNull();
    // Only with the 📻 scanner hack (or tapped radios) does the hero hear it (owner's QA round).
    g.s.buffs = { scanner: g.s.t + 240 };
    say({ kind: 'hunter', id: 1 }, '📻 Hoodie on the run!', clk.now());
    expect(g.radio?.text).toBe('Hoodie on the run!');
    const hu = g.s.hunters.find((x) => x.id === 1)!;
    expect(g.radio?.call).toBe(`${hu.name.toUpperCase()}-02`);
    expect(g.bubbles.find((b) => b.who.kind === 'hunter')?.at).toBe(clk.now());
    clk.advance(2600, g);
    expect(g.radio).toBeNull();
  });
  it('without the scanner, hunter radio stays off screen: no flash, no bubble, no radio toast', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.s.buffs = {}; g.s.revealUntil = 0;
    const say = (g as unknown as { say: (w: unknown, s: string, n: number) => void }).say.bind(g);
    say({ kind: 'hunter', id: 2 }, '📻 Flanking left.', clk.now());
    expect(g.radio).toBeNull();
    expect(g.bubbles.some((b) => b.who.kind === 'hunter' && b.who.id === 2)).toBe(false);
    g.s.toasts.push({ t: g.s.t, text: '📻 They\'re searching round where they lost you.' });
    clk.advance(100, g);
    expect(g.radio).toBeNull();
    // A hunter shouting in plain sight is still heard.
    say({ kind: 'hunter', id: 3 }, 'Hey, you!', clk.now());
    expect(g.bubbles.some((b) => b.who.kind === 'hunter' && b.who.id === 3)).toBe(true);
  });
});

describe('rain on the dumpster lid (#52 follow-up)', () => {
  it('drums only while you hide, unpaused, in the rain; pausing or ending the run silences it', () => {
    setAudioPlatform(fakePlatform().platform);
    unlock();
    setWeather(1);
    try {
      deployed();
      g.s.runner.hiding = { at: g.s.runner.pos } as never;
      clk.advance(300, g);
      expect(lidRainPlaying()).toBe(true);
      g.settingsOpen = true;
      clk.advance(300, g);
      expect(lidRainPlaying()).toBe(false);
      g.settingsOpen = false;
      clk.advance(300, g);
      expect(lidRainPlaying()).toBe(true);
      g.intro();
      expect(lidRainPlaying()).toBe(false);
    } finally { setWeather(null); }
  });
});

describe('neon city map (#54)', () => {
  /** What the map draws from the game's layout: every geometry call the plans, roads and metro make. */
  const drawMap = () => {
    const W = 340, H = 500;
    for (const c of CITY) { planAt(c.id, W, H); planBox(c.id, W, H); stationAt(c.id, W, H); expect(c.color).toMatch(/^#[0-9a-f]{6}$/); }
    for (const [a, b] of ROADS) expect(roadCurve(a, b, W, H)).toBeTruthy();
    expect(metroStations(W, H).length).toBeGreaterThan(0);
  };
  it('opening the threat screen and the city map raises no errors', () => {
    g.enter(); g.introDone();
    expect(g.screen).toBe('deploy');
    expect(() => drawMap()).not.toThrow();
    deployed();
    expect(() => { g.toggleMap(); drawMap(); expect(g.mapOpen).toBe(true); g.closeMap(); }).not.toThrow();
    expect(g.mapOpen).toBe(false);
  });
});

describe('the intro as one take (decision 162, reworked)', () => {
  it('advances through 6 beats, each with its caption, then the briefing', () => {
    g.enter();
    g.intro3d = true;
    expect(g.screen).toBe('intro');
    const ids: string[] = [];
    for (let i = 0; i < INTRO_SHOTS.length; i++) {
      const n = g.introNow()!;
      expect(n.shot).toBe(i);
      expect(n.caption).toBe(INTRO_SHOTS[i].caption);
      expect(n.count).toBe(6);
      ids.push(n.id);
      // The renderer is handed this run's set: you and the crew, with your names.
      expect(g.stageNow()!.crew.length).toBeGreaterThan(0);
      expect(g.stageNow()!.crew.some((c) => c.name === g.meta.you.alias)).toBe(true);
      expect(g.stageNow()!.frame.cam.zoom).toBeGreaterThan(0);
      g.introNext();
    }
    expect(ids).toEqual(['room', 'download', 'trace', 'cam7', 'hunt', 'plan']);
    expect(g.screen).toBe('deploy');
    expect(g.introNow()).toBe(null);
  });

  it('each beat holds its time, then the next comes by itself', () => {
    g.enter(); g.intro3d = true;
    INTRO_SHOTS.forEach((sh, i) => {
      expect(g.introNow()!.shot).toBe(i);
      clk.advance(sh.ms - 100 - g.introNow()!.ms, g);
      expect(g.introNow()!.shot).toBe(i);
      clk.advance(150, g);
    });
    expect(g.screen).toBe('deploy');
  });

  it('a played intro has shown the room: the run then opens on the street, the room is not shown twice', () => {
    g.enter(); g.intro3d = true;
    for (let i = 0; i < 4; i++) g.introNext();
    expect(g.introNow()!.id).toBe('hunt');
    g.introDone();
    expect(g.screen).toBe('deploy');
    g.skipLineup();
    expect(g.screen).toBe('none');
    expect(g.hideoutNow()).toBe(null);
    expect(g.breakout).not.toBe(null);
    clk.advance(BREAKOUT.count + 3 * BREAKOUT.beat + 50, g);
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
  });

  it('skipped before the street, the run still opens in the hideout', () => {
    g.enter(); g.intro3d = true;
    g.introNext(); g.introNext();
    expect(g.introNow()!.id).toBe('trace');
    g.introDone();
    expect(g.screen).toBe('deploy');
    g.skipLineup();
    expect(g.screen).toBe('breakout');
    expect(g.hideoutNow()).not.toBe(null);
  });

  it('the beats are data: one camera with no jumps, the download, the alarm, the room sinks, camera 7, the hunters', () => {
    // One take: the camera never jumps between consecutive moments, across every beat.
    let prev = introFrame(0, 0).cam;
    INTRO_SHOTS.forEach((sh, k) => {
      for (let ms = 0; ms <= sh.ms; ms += 50) {
        const c = introFrame(k, ms).cam;
        expect(Math.hypot(c.x - prev.x, c.z - prev.z)).toBeLessThan(0.25);
        expect(Math.abs(Math.log(c.zoom / prev.zoom))).toBeLessThan(0.05);
        prev = c;
      }
    });
    expect(introFrame(0, 0).screen!.pct).toBe(0);
    expect(introFrame(1, 2500).screen!.pct).toBe(100);
    expect(introFrame(1, 4400).sticks.every(Boolean)).toBe(true);
    expect(introFrame(2, 1000).alarm).toBe(false);
    expect(introFrame(2, 2000).alarm).toBe(true);
    expect(introFrame(2, 3000).sticks.some(Boolean)).toBe(false);
    expect(introFrame(2, 100).sink).toBe(0);
    expect(introFrame(2, 4800).sink).toBe(1);
    expect(introFrame(3, 500).lock.op).toBe(0);
    expect(introFrame(3, 2200).lock.k).toBe(1);
    expect(introFrame(4, 100).hunters).toBe(0);
    expect(introFrame(4, 4000).hunters).toBe(1);
    expect(introFrame(4, 4000).crew).toBe(1);
    // The night runs to the morning the run starts in.
    expect(introFrame(3, 100).night).toBeGreaterThan(0.8);
    expect(introFrame(5, 1000).night).toBe(0);
    expect(introFrame(5, 1000).hour).toBeCloseTo(8.2, 1);
    expect(introFrame(0, 100).sink).toBe(0);
  });

  it('without the 3D renderer the 2D slides stay (the game does not drive the shots)', () => {
    g.enter();
    expect(g.intro3d).toBe(false);
    clk.advance(60000, g);
    expect(g.screen).toBe('intro');
    expect(g.stageNow()).toBeUndefined();
  });
});

describe('leaping between roofs (owner, Dec 2026: on a tap, a push or a controller, like a fence)', () => {
  /** Up on the roofs by a gap, with nothing to chase or zap you: `back` tiles behind its take-off edge. */
  const onGap = (l: { a: { x: number; y: number }; b: { x: number; y: number } }, back = 4) => {
    const R = roofs(g.s), r = g.s.runner, u = { x: (l.b.x - l.a.x) / dist(l.a, l.b), y: (l.b.y - l.a.y) / dist(l.a, l.b) };
    g.s.hunters = []; g.s.roof = undefined as never; g.lvl = null; g.menu = null;
    // No level-up card in the way (each leap earns a little XP).
    if (g.s.rpg) { g.s.rpg.xp = 0; g.s.rpg.picks = 0; }
    (g as unknown as { lvlQueue: unknown[] }).lvlQueue = [];
    r.z = 1; r.pos = R.grid.nearestWalkable({ x: Math.round(l.a.x - u.x * back), y: Math.round(l.a.y - u.y * back) });
    r.path = []; r.queue = []; r.current = null; r.breath = 999; r.winded = false;
    clk.advance(100, g);
  };
  /** The stick direction (screen x right, y down) from tile a toward tile b. */
  const stickTo = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const p = toScreen(g.view, a.x / SCALE, a.y / SCALE), q = toScreen(g.view, b.x / SCALE, b.y / SCALE);
    const dx = q.x - p.x, dy = q.y - p.y, m = Math.hypot(dx, dy);
    return { x: dx / m, y: dy / m };
  };
  /** A screen point over tile p, lifted to the roof you stand on. */
  const roofScreen = (p: { x: number; y: number }) => {
    const q = toScreen(g.view, p.x / SCALE, p.y / SCALE);
    return { x: q.x, y: q.y - storeysAt(roofs(g.s), g.s.runner.pos) * g.view.tw * 0.2 };
  };

  it('tapping a gap between roofs leaps it, no menu (owner, Dec 2026: like a fence); tapping the next roof walks and leaps on the way', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const R = roofs(g.s), r = g.s.runner;
    // A gap with no ladder or cable by it (those are things you point at).
    const l = R.leaps.find((l) => R.ladders.every((d) => dist(d.top, l.a) > 8) && R.cables.every((c) => dist(c.from, l.a) > 8))!;
    // The gap itself, or the edge you'd take off from.
    for (const at of [{ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 }, l.a]) {
      onGap(l);
      const sc = roofScreen(at);
      g.tap(sc.x, sc.y);
      expect(g.curMenu()).toBeNull();
      expect(r.queue[0]).toMatchObject({ kind: 'spot', verb: 'leap' });
      clk.advance(3000, g);
      expect(islandAt(R, r.pos)).toBe(l.ib);
    }
    // Further onto the next roof: no "sleep up here" menu in the way, you walk there and leap the gap on the way.
    onGap(l);
    const far = R.grid.nearestWalkable({ x: l.b.x + (l.b.x - l.a.x) / 2, y: l.b.y + (l.b.y - l.a.y) / 2 });
    expect(islandAt(R, far)).toBe(l.ib);
    const sc = roofScreen(far);
    g.tap(sc.x, sc.y);
    expect(g.curMenu()).toBeNull();
    clk.advance(5000, g);
    expect(islandAt(R, r.pos)).toBe(l.ib);
    // Gaps aren't in Act or the Nearby chooser: you run at them.
    onGap(l, 1);
    expect(g.actTargets().some((t) => t.kind === 'spot' && t.spot === 'leap')).toBe(false);
  });

  it('pushing the stick (or keys, or a controller) at any gap between roofs leaps it, even with a ladder down the same wall', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const R = roofs(g.s), r = g.s.runner;
    let n = 0;
    for (const l of R.leaps) for (const [a, b, from, to] of [[l.a, l.b, l.ia, l.ib], [l.b, l.a, l.ib, l.ia]] as const) {
      onGap({ a, b });
      expect(islandAt(R, r.pos)).toBe(from);
      const d = stickTo(r.pos, b);
      for (let i = 0; i < 60 && islandAt(R, r.pos) === from; i++) { g.steer(d.x, d.y); clk.advance(50, g); }
      g.steer(0, 0); clk.advance(1500, g);
      expect(r.z).toBe(1);
      expect(islandAt(R, r.pos)).toBe(to);
      expect(g.curMenu()).toBeNull();
      n++;
    }
    expect(n).toBeGreaterThan(10);
  });
});

describe('new-day card: day x/x and the goal for the day (QA round 4)', () => {
  const running = () => { deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null; };
  const nextDay = () => { g.s.t = (Math.floor(g.s.t / DAY) + 1) * DAY + 1; };
  it('says day x/x and the owner\'s goal for each day, then the backdoor past the last', () => {
    expect(dayCardText(1)).toMatchObject({ title: `DAY 1/${SURVIVE_DAYS}`, goals: ['Get new clothes', 'Keep away from hunters', 'Survive'] });
    expect(dayCardText(2)).toMatchObject({ title: `DAY 2/${SURVIVE_DAYS}`, kicker: 'Survived day 1', goals: ['Get water, food and sleep', 'Survive'], pips: { n: 1, of: SURVIVE_DAYS } });
    expect(dayCardText(3).goals).toEqual(['Get contacts', 'Find shards', 'Survive']);
    expect(dayCardText(4).goals).toEqual(['One last day to survive']);
    for (const d of [SURVIVE_DAYS + 1, SURVIVE_DAYS + 3]) { expect(dayCardText(d)).toMatchObject({ title: `DAY ${d}`, goals: ['Find the backdoor and get out'] }); expect(dayCardText(d).pips).toBeUndefined(); }
    expect(DAY_GOALS).toHaveLength(SURVIVE_DAYS);
  });
  it('day 1 shows once the run starts, then goes after DAY_CARD_MS', () => {
    deployed(true); clk.advance(BREAKOUT.bars + 100, g);
    expect(g.tip).toBeNull();
    expect(g.dayCard?.day).toBe(1);
    clk.advance(DAY_CARD_MS + 100, g);
    expect(g.dayCard).toBeNull();
  });
  it('waits behind a chat and shows a beat after it ends', () => {
    running(); clk.advance(DAY_CARD_MS + 100, g); g.tip = null;
    const talk = { npc: 0 } as never;
    g.s.talk = talk; nextDay(); clk.advance(200, g);
    expect(g.dayCard).toBeNull(); expect(g.dayPending).not.toBeNull();
    g.s.talk = null as never; clk.advance(200, g);
    expect(g.dayCard).toBeNull();
    clk.advance(LEVEL_CALM, g);
    expect(g.dayCard?.day).toBe(Math.floor(g.s.t / DAY) + 1);
  });
  it('waits behind an open menu, and holds headline beats while it is up', () => {
    running(); clk.advance(DAY_CARD_MS + 100, g);
    g.mapOpen = true; nextDay(); clk.advance(200, g);
    expect(g.dayCard).toBeNull();
    g.mapOpen = false; clk.advance(LEVEL_CALM + 200, g);
    expect(g.dayCard).not.toBeNull();
    g.beat = null; g.s.wanted += 1; clk.advance(100, g);
    expect(g.beat).toBeNull();
    clk.advance(DAY_CARD_MS, g);
    expect(g.dayCard).toBeNull(); expect(g.beat).toMatchObject({ kind: 'wanted' });
  });
});
