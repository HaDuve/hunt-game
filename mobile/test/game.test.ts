// The app's screen logic (src/game/game.ts) without React: the same flow the browser build's ui.ts runs.
import { setDollhouse } from '../../src/survival/dollhouse/look';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { spotsOf } from '../../src/survival/corp';
import { shelfHere } from '../../src/survival/tapes';
import { roadToward } from '../../src/survival/gpsRoute';
import { CLOSE, ENGAGE_ZOOM, nextHop, ARRIVE_MS, UP_MS, BED_LOOK_MS, BREAKOUT, CINE, DEPART_MS, DEPLOY, Game, RESULT_GUARD_MS, TRANSIT_MS, SPOT_FREEZE_MS, SPOT_TITLE, OVERVIEW_MS, Store, TIPS, TIP_CALM_MS, UNDER_MS, ZOOMS } from '../src/game/game';
import { markOf, thingKey, type Thing } from '../../src/survival/flow';
import { setAudioPlatform } from '../../src/survival/audio';
import { DAY, IDLE_VERBS, PING, MIN_PER_SEC, FAST_FF, START, UPLOAD_SEC, fenceHop, gpsGoal, grid, newSim, queue, roofs, spotsNear } from '../../src/survival/sim';
import { islandAt, storeysAt } from '../../src/survival/roofs';
import { CITY, GATES, ROADS, gateArrival, gateAt as roadAt, onStreetLine } from '../../src/survival/city';
import { DISTRICT_NEON } from '../../src/survival/neon';
import { SCALE, centre, dist } from '../../src/survival/world';
import { SIGHT, roofReach, roomBox } from '../../src/survival/sight';
import { RADAR_MIN } from '../src/game/radar';
import { atPosts } from '../../src/survival/testkit';
import { TITLE_SCENE } from '../../src/survival/titleScene';
import { LEAKS, RANKS, TRAITS } from '../../src/survival/meta';
import { beatMeaning } from '../src/ui/slamPlan';
import { baseTw, headPartsFor, set3D, setLayerFactory, tileToCell, toScreen } from '../../src/survival/render';
import { INTRO_SHOTS, RUN_PLACE, RUN_TAKES, type RunSet, introFrame, runFrame, runScene } from '../../src/survival/story';
import { gateAt, metroStations, planAt, planBox, pointAlong, roadCurve, roadHops, routeProgress, sideTo, spotAt, stationAt, transferRoute } from '../src/ui/mapGeom';
import { PortraitCache, portraitModel, portraitRequest } from '../../src/survival/portrait3d';
import { buildPortraitScene } from '../../src/survival/portraitGL';
import { debriefTone, flipPlan } from '../src/ui/debrief';
import { BODY_TALL, CATCH, lockBox } from '../../src/survival/catch';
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
// With tutorial hints on, as the tests about them need (they are off by default, decision 287).
beforeEach(() => { clk = new FakeClock(); store = memStore(); g = new Game(store, clk); g.tipsOff = false; g.setLayout(390, 844, 90, 700); });

/** Title → intro → briefing → lineup → the crew's opening (skipped) → GO, the way a first-time player goes through it. */
/** Into a run, on the street. `dayCard`: keep the day-1 goal card waiting (else it is cleared, so the older tests' tips and
 *  beats come as they did before the card existed). */
/** In the city, with the hunters already on their streets (their first minutes at the HQ are corp.test.ts's). */
const deployed = (dayCard = false) => {
  g.enter(); g.introDone(); g.deploy(); atPosts(g.s);
  clk.advance(200 + 4 * DEPLOY.step + 1000, g);
  g.skipLineup();
  g.breakoutSkip(); g.closeControls();
  if (!dayCard) g.dayPending = null;
  return g;
};

/** Pick your first hack on the sheet, upload it and let it land. */
const upload = () => { g.openJokers(); g.toggleUpload(0); g.confirmJoker(); g.uploadFrame(UPLOAD_SEC); };

describe('the way to the camera tapes', () => {
  /** On the street at a way into the HQ, asked to steal the tapes, with nobody about. */
  const door = () => {
    deployed(); g.skipTips(); g.tip = null;
    const s = g.s, spots = spotsOf(s)!, r = s.runner;
    s.d = s.corp!.d; s.npcs = s.people[s.d]; s.hunters = []; s.ping.next = 1e9; s.talk = null;
    for (const n of s.npcs) n.pos = { x: 1, y: 1 };
    s.heist = { npc: 0, home: s.d, phase: 'go', line: 0, say: '' };
    r.pos = { ...spots.steps[0] }; r.queue = []; r.path = [];
    clk.advance(600, g);
    return { s, spots, r };
  };
  it('no button for the walk: you go in, and at the shelf one press takes them (owner, Dec 2026: "no press needed")', () => {
    const { s, spots, r } = door();
    expect(g.mark()?.step.id).not.toBe('goal'); expect(shelfHere(s)).toBeNull();
    queue(s, { kind: 'walk', to: spots.tapes });
    for (let i = 0; i < 120 && r.queue.length; i++) { clk.advance(250, g); expect(g.mark()?.step.id).not.toBe('goal'); }
    expect(shelfHere(s)).toEqual(spots.tapes);
    clk.advance(500, g); expect(g.mark()?.step.id).toBe('tapes');
    g.act();
    for (let i = 0; i < 120 && s.corp!.tapes === undefined; i++) clk.advance(250, g);
    expect(s.corp!.tapes).toBeDefined(); expect(shelfHere(s)).toBeNull();
  });
  it('the shelf is never in reach through a wall', () => {
    const { s, spots, r } = door(), gr = grid(s);
    let near = 0;
    for (let y = spots.y0; y < spots.y0 + 3 * SCALE; y++) for (let x = spots.x0; x < spots.x0 + 3 * SCALE; x++) {
      r.pos = { x, y };
      if (!gr.walkable(r.pos) || !shelfHere(s) || !g.actTargets().some((q) => q.kind === 'spot' && q.spot === 'tapes')) continue;
      near++; expect(gr.lineOfSight(r.pos, spots.tapes), `${x - spots.x0},${y - spots.y0}`).toBe(true);
    }
    expect(near).toBeGreaterThan(0);
  });
});

describe('a goal waiting on your GPS', () => {
  it('a friend and the safehouse have a button, a bag to fetch does not (owner, Dec 2026: "sounds like ai-slop here")', () => {
    deployed(); g.skipTips(); g.tip = null;
    const s = g.s, at = grid(s).nearestWalkable({ x: s.runner.pos.x + 20, y: s.runner.pos.y });
    s.hunters = []; s.talk = null; s.ping.next = 1e9;
    const seen = () => { vi.spyOn(g, 'actTargets').mockReturnValue([]); vi.spyOn(g, 'lookTargets').mockReturnValue([]); clk.advance(200, g); const m = g.mark(); return m && [m.step.word, m.step.gain]; };
    const friend = s.npcs.find((n) => !n.staff)!; friend.pos = { ...at }; friend.path = []; friend.idleUntil = 1e9;
    s.goal = { npc: friend.id, at, since: s.t, d: s.d }; expect(seen()).toEqual(['Go with them', 'They are waiting']);
    s.goal = { npc: null, at, since: s.t, d: s.d }; expect(seen()).toEqual(['Go there', 'A bed for the night']);
    s.goal = null; s.errand = { d: s.d, phase: 'find', park: at, cast: [] } as never;
    expect(gpsGoal(s)).toMatchObject({ bag: true }); expect(seen()).toBeNull();
  });
});

describe('entrance', () => {
  it('first tap shows the comic once, then the threat screen (first run: no perks yet)', () => {
    g.enter();
    expect(g.screen).toBe('intro');
    expect(store.m.get('survive.intro')).toBe('1');
    g.introDone();
    expect(g.screen).toBe('deploy');
    const again = new Game(store, clk);
    again.enter();
    expect(again.screen).toBe('deploy');
  });

  it('with perks, the loadout comes first; Next and back move between it and the hunters', () => {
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

  it('the hunters come before the map; back goes one screen at a time (decision 229)', () => {
    g.meta.runs = 1; g.meta.perks = ['bottle']; g.meta.loadout = [];
    g.enter(); g.introDone();
    g.showDropMap();
    expect(g.dropMap).toBe(false);
    g.deploy();
    expect(g.dropMap).toBe(false);
    g.showDropMap();
    expect(g.screen).toBe('deploy');
    expect(g.dropMap).toBe(true);
    expect(g.back()).toBe(true);
    expect(g.dropMap).toBe(false);
    expect(g.screen).toBe('deploy');
    expect(g.back()).toBe(true);
    expect(g.screen).toBe('brief');
    // Deploying again starts at the hunters, whatever was open before.
    g.deploy(); g.showDropMap(); g.toTitle(); g.enter(); g.deploy();
    expect(g.dropMap).toBe(false);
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
    g.closeControls(); // the first run's controls card (decision 203)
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
    g.breakoutSkip(); g.closeControls();
    const flash = g.flash, go = g.goAt;
    expect(g.screen).toBe('none');
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
    clk.advance(3000, g);
    g.breakoutSkip(); g.closeControls();
    expect(g.flash).toBe(flash);
    expect(g.goAt).toBe(go);
  });

  it('the opening plays its take, then the street (decision 159, #58)', () => {
    g.enter(); g.introDone(); g.deploy();
    g.skipLineup();
    expect(g.screen).toBe('breakout');
    const T = RUN_TAKES[g.crewScene().set];
    for (let ms = 0; ms < T.ms - 100; ms += 50) {
      clk.advance(50, g);
      const f = g.openingNow()!;
      expect(f).not.toBe(null);
      expect(g.screen).toBe('breakout');
      expect(g.started).toBe(false);
      // The renderer is handed the set, with the four of you in it, and the news on the drone.
      const st = g.stageNow()!;
      expect(st.crew).toHaveLength(4);
      expect(st.frame.id).toBe(f.id);
      expect(st.drone).toBeTruthy();
      expect(st.frame.news).toEqual(g.crewScene().news);
    }
    // Then, with no 2D cut in between, the street: clock held, the count, GO, and nobody has taken a step (decision 351).
    clk.advance(200, g);
    expect(g.openingNow()).toBe(null);
    expect(g.screen).toBe('none');
    expect(g.breakout).not.toBe(null);
    expect(g.speed).toBe(0);
    const where = () => [g.s.runner.pos, ...g.s.rivals!.map((x) => x.body!.pos)].map((p) => ({ ...p })), stood = where();
    for (let ms = 0; ms < BREAKOUT.count + 3 * BREAKOUT.beat; ms += 50) { clk.advance(50, g); if (g.breakout) expect(where()).toEqual(stood); }
    clk.advance(50, g);
    g.closeControls(); // the first run's controls card (decision 203)
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
  });

  it('caught last time: the corp car comes down a real road at night, and the run starts right where the four of you stand when it is gone', () => {
    g.enter(); g.introDone(); g.meta.runs = 3; g.meta.last = 'caught';
    const cities = new Set<string>();
    for (let i = 0; i < 12; i++) {
      g.runSeed = 101 + i * 7919; (g as unknown as { replan(): void }).replan(); g.screen = 'brief'; g.deploy(); g.skipLineup();
      cities.add(`${g.s.runner.pos.x},${g.s.runner.pos.y}`);
      expect(g.openingNow()?.id).toBe('van');
      expect(g.stageNow()!.light!.night).toBeCloseTo(0.8, 5);
      const at = () => { const st = g.stageNow()!; return st.crew.map((c) => ({ x: st.ox + c.x, y: st.oz + c.z })); };
      let last = at(), clear = g.stageNow()!.clear;
      for (let ms = 0; ms < RUN_TAKES.van.ms - 100; ms += 100) {
        clk.advance(100, g);
        const w = g.stageNow()!, x = Math.floor(w.ox + w.van!.x), y = Math.floor(w.oz + w.van!.z);
        // It drives and stops on the street grid, never through a house or a park, and is gone where its road ends.
        if (w.van!.alpha > 0) expect(onStreetLine(x, y), `run ${g.runSeed}: ${x},${y}`).toBe(true);
        // The same houses are down from the first frame to GO.
        expect(w.clear).toBe(clear);
        last = at();
      }
      // Night on the way there, then the hour this run starts at (a few start before dawn).
      expect(g.stageNow()!.light!.hour).toBeCloseTo((g.s.t / 60) % 24, 1);
      clk.advance(200, g);
      expect(g.countClear()).toBe(clear);
      // The street takes over with everyone where the scene left them: nobody goes to a start.
      const here = [g.s.rivals![0].body!.pos, g.s.runner.pos, g.s.rivals![1].body!.pos, g.s.rivals![2].body!.pos].map(tileToCell);
      here.forEach((p, k) => { expect(Math.hypot(p.x - last[k].x, p.y - last[k].y), `run ${g.runSeed} seat ${k}`).toBeLessThan(0.05); });
      expect(new Set(here.map((p) => `${p.x},${p.y}`)).size).toBe(4);
      here.forEach((p) => expect(grid(g.s).walkable({ x: Math.floor(p.x * SCALE), y: Math.floor(p.y * SCALE) })).toBe(true));
      g.breakoutSkip(); g.closeControls(); expect(g.countClear()).toBe(null); g.started = false;
    }
    expect(cities.size).toBeGreaterThan(3);
  });

  it('one set of bars from the first frame of the intro to GO', () => {
    g.enter();
    expect(g.film()).toBe(true);
    g.introDone();
    expect(g.film()).toBe(false);
    g.deploy(); g.skipLineup();
    for (let ms = 0; ms < 12000 && (g.screen === 'breakout' || g.breakout); ms += 100) { if (!g.controlsOpen) expect(g.film()).toBe(true); else g.closeControls(); clk.advance(100, g); }
    expect(g.film()).toBe(false);
  });

  it('the openings are data: lines from the run, the camera ends on the street frame', () => {
    const spots: [number, number][] = [[1, 1], [2, 2], [3, 3], [4, 4]];
    for (const set of Object.keys(RUN_TAKES) as RunSet[]) {
      const end = runFrame(set, RUN_TAKES[set].ms, { ...RUN_PLACE, spots });
      expect(end.done).toBe(true);
      expect(end.cam.zoom).toBeCloseTo(BREAKOUT.zoom, 5);
      expect(end.sink).toBe(1);
      end.seats.forEach((p, k) => { expect(p.x).toBeCloseTo(spots[k][0], 5); expect(p.z).toBeCloseTo(spots[k][1], 5); expect(p.alpha ?? 1).toBe(1); });
    }
    // Two lines, from the run's past and seed: the newsreader's on a plate, the crew's in a bubble, and then nobody speaks.
    g.enter(); g.introDone(); g.deploy(); g.skipLineup();
    const lines = g.crewScene().lines;
    expect(g.openingLine()).toBe(null);
    clk.advance(1300, g);
    expect(g.openingLine()).toMatchObject({ who: 'tv', text: lines[0] });
    expect(g.stageNow()!.say).toBe(undefined);
    clk.advance(1700, g);
    expect(g.stageNow()!.say).toEqual({ seat: 2, text: lines[1], op: 1 });
    expect(lines).toEqual(runScene(g.runSeed, { runs: 0, copies: 0, old: false }).lines);
    clk.advance(1600, g);
    expect(g.openingLine()).toBe(null);
  });

  it('skip ends the opening midway and lands you on the street at GO (#58)', () => {
    g.enter(); g.introDone(); g.deploy(); g.skipLineup();
    clk.advance(1000, g);
    expect(g.openingNow()?.id).toBe('street');
    g.breakoutSkip(); g.closeControls();
    expect(g.screen).toBe('none');
    expect(g.openingNow()).toBe(null);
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

  it('perks: loadout keeps at most the slot count: one too many changes nothing and says so; it is saved', () => {
    g.meta.perks = ['bottle', 'burner', 'gobag'] as never;
    g.meta.slots = 2; g.meta.loadout = [];
    expect(g.meta.perks.map((k) => g.togglePerk(k))).toEqual([true, true, false]);
    expect(g.meta.loadout).toEqual(g.meta.perks.slice(0, 2));
    expect(JSON.parse(store.m.get('survive.meta')!).loadout).toEqual(g.meta.loadout);
    g.togglePerk(g.meta.perks[1]);
    expect(g.meta.loadout).toEqual([g.meta.perks[0]]);
    expect(g.togglePerk(g.meta.perks[2])).toBe(true);
  });
});

describe('loop', () => {
  it('advances game time at the browser build\'s rate per speed step', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    g.s.hunters = []; g.alert = null; g.timeScale = 1;
    for (const [speed, mult] of [[1, 1], [2, 3]] as const) {
      g.setSpeed(speed);
      g.s.runner.sleep = null;
      const t0 = g.s.t;
      clk.advance(2000, g);
      if (g.s.result) return;
      expect(g.s.t - t0).toBeCloseTo(2 * MIN_PER_SEC * mult, 0);
    }
  });

  it('time flies by itself only in safe sleep; rests and unsafe sleep follow the speed key (decision 306)', () => {
    deployed();
    const r = g.s.runner, asleep = (quality: 'rough' | 'couch', hiding = false) => { r.idle = null; r.sleep = { quality }; r.hiding = hiding; };
    const pace = () => ([1, 2] as const).map((k) => { g.speed = k; return g.timeMult(); });
    for (const verb of IDLE_VERBS) { r.idle = { verb, spot: 'bench', at: { ...r.pos }, since: g.s.t }; expect(pace(), verb).toEqual([1, FAST_FF]); }
    asleep('rough'); expect(pace(), 'bench, park or nap').toEqual([1, FAST_FF]);
    asleep('couch'); expect(pace(), 'couch, safehouse or shelter bed').toEqual([FAST_FF, FAST_FF]);
    g.speed = 1; expect(g.shownSpeed(), 'the fast key is lit').toBe(2); g.toggleFast(); expect(g.speed, 'and changes nothing for the morning').toBe(1); g.speed = 0; expect(g.shownSpeed()).toBe(0);
    asleep('rough', true); expect(pace(), 'dumpster').toEqual([FAST_FF, FAST_FF]);
  });

  it('being spotted drops fast forward back to normal speed (decision 199)', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    g.setSpeed(2);
    g.s.spotted = { hunter: g.s.hunters[0].id, t: g.s.t } as typeof g.s.spotted;
    clk.advance(50, g);
    expect(g.speed).toBe(1);
  });

  it('fast forward runs up to the next event, and the key takes you on to the one after (decision 365)', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    const s = g.s;
    s.hunters = []; g.alert = null; s.ping.warned = false; s.ping.next = s.t + PING.warn + 6;
    g.setSpeed(2); clk.advance(100, g);
    expect(g.speed, 'nothing yet').toBe(2);
    clk.advance(1000, g);
    expect(s.ping.warned).toBe(true); expect(g.speed, 'the ping is announced').toBe(1);
    g.tip = null; g.toggleFast(); clk.advance(200, g);
    expect(g.speed, 'pressed again, it runs on').toBe(2);
    s.ping.next = s.t + 0.5; clk.advance(300, g);
    expect(s.ping.warned).toBe(false); expect(g.speed, 'the ping lands').toBe(1);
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

  it('draws the city only a few times a second while a cover screen hides it', () => {
    deployed();
    const drawn = (t0: number) => { let n = 0; for (let t = t0; t < t0 + 1000; t += 10) if (g.worldDue(t)) n++; return n; };
    expect(drawn(0)).toBe(100);
    g.screen = 'result';
    expect(g.worldDue(1000)).toBe(true);
    expect(drawn(1010)).toBeLessThanOrEqual(5);
    g.screen = 'title';
    expect(g.worldDue(2001)).toBe(true);
    expect(drawn(2010)).toBe(100);
  });

  describe('a picture that stands still is not drawn again', () => {
    /** City frames drawn in the next `ms`. */
    const drawn = (ms: number) => { let n = 0; for (let i = 0; i < ms / 10; i++) { clk.t += 10; if (g.frame(clk.t) && g.worldDue(clk.t)) n++; } return n; };
    const street = () => { deployed(); clk.advance(CINE.ms + 300, g); g.tip = null; g.skipTips(); g.setSpeed(1); };
    it('paused on the street, behind the map and behind settings: one frame a second once it has settled', () => {
      street(); expect(drawn(1000)).toBeGreaterThan(45);
      for (const [hold, go] of [[() => g.setSpeed(0), () => g.setSpeed(1)], [() => g.toggleMap(), () => g.closeMap()], [() => g.openSettings(), () => g.closeSettings()]]) {
        hold(); drawn(4000);
        expect(drawn(10000)).toBeLessThanOrEqual(11);
        go(); expect(drawn(1000)).toBeGreaterThan(45);
      }
    });
    it('a change in it is drawn at once, on a city clock that has not moved', () => {
      street(); g.setSpeed(0); drawn(4000);
      const at = g.worldClock(clk.t, 16).now;
      g.setLayout(500, 844, 90, 700);
      expect(drawn(300)).toBeGreaterThan(12);
      expect(g.worldClock(clk.t, 16).now).toBe(at);
      g.setSpeed(1); drawn(20); expect(g.worldClock(clk.t, 16).now).toBe(clk.t);
    });
    it('another window in front: nothing at all, on the title too, until the player is back', () => {
      g.titleLogo = { x: 100, y: 100, w: 190, h: 80 };
      expect(drawn(1000)).toBeGreaterThan(45);
      g.away(); drawn(6000); const cam = { ...g.view.cam };
      expect(drawn(20000)).toBe(0); expect(g.settingsOpen).toBe(false);
      g.awake(); drawn(20);
      expect(Math.hypot(g.view.cam.x - cam.x, g.view.cam.y - cam.y)).toBeLessThan(0.05); // the title's camera goes on from where it stood
      expect(drawn(1000)).toBeGreaterThan(45);
      street(); g.away(); drawn(4000); expect(drawn(10000)).toBe(0); expect(g.settingsOpen).toBe(true);
      g.awake(); expect(drawn(300)).toBeGreaterThan(12); // still behind settings, but drawn afresh
    });
    it('the opening keeps playing at normal pace, and waits while another window is in front', () => {
      g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); g.skipLineup();
      expect(drawn(500)).toBeGreaterThan(20);
      g.away(); expect(g.settingsOpen).toBe(true);
      const at = clk.t - g.openingNow()!.ms; drawn(3000);
      expect(clk.t - g.openingNow()!.ms - at).toBeGreaterThan(2700);
      g.awake(); g.closeSettings(); g.breakoutStreet(); expect(drawn(500)).toBeGreaterThan(20);
    });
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

  it('spotted again within the cooldown: the red flash comes, the sign does not (decision 292)', () => {
    deployed();
    g.skipTips(); g.tip = null;
    clk.advance(CINE.ms + 300, g);
    const spot = () => { g.s.spotted = { hunter: g.s.hunters[0].id, t: g.s.t }; clk.advance(50, g); };
    spot();
    const sign = g.alertbar, flash = g.alert;
    expect(g.signUp()).toBe(true);
    clk.advance(4000, g); spot();
    expect(g.alert).not.toBe(flash); expect(g.alert!.until).toBeGreaterThan(clk.t);
    expect(g.alertbar).toBe(sign); expect(g.signUp()).toBe(false);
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

  it('"skip all" turns the tips off for good; "show tips again" brings them back', () => {
    deployed();
    clk.advance(400, g);
    g.dismissTip(true);
    expect(g.tipsOff).toBe(true);
    expect(new Game(store, clk).tipsOff).toBe(true);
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
    const n = g.s.npcs.find((x) => !x.staff && !x.fixer)!; n.pos = { ...g.s.runner.pos };
    g['take']({ kind: 'npc', id: n.id });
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
  it('the ring fills on a running step, and one tap too many starts nothing', () => {
    deployed();
    g.skipTips(); g.tip = null;
    const n = g.s.npcs.find((x) => !x.staff && !x.fixer && x.district === g.s.d)!;
    for (const x of g.s.npcs) if (x !== n) x.pos = { x: -999, y: -999 };
    n.pos = grid(g.s).nearestWalkable({ x: g.s.runner.pos.x + 1, y: g.s.runner.pos.y }); n.laundry = undefined;
    clk.advance(150, g);
    expect(g.mark()).toMatchObject({ on: { kind: 'npc', id: n.id }, step: { id: 'chat' }, progress: null });
    g.act();
    expect(g.mark()).toMatchObject({ progress: 0, going: true });
    clk.advance(150, g);
    const cur = g.s.runner.current;
    g.act(); // within the guard: a double tap is one tap
    expect(g.s.runner.current).toBe(cur);
    expect(g.s.flow!.done).toEqual(['chat']);
    // The pill never leaves while you talk (decision 218): hello first, then the chat with its stage.
    n.warmUntil = 1e9; g.s.runner.needs = { thirst: 100, hunger: 100, energy: 100 }; g.s.pin = null;
    for (let i = 0; i < 80 && !g.s.talk?.on; i++) { clk.advance(100, g); expect(g.mark()).not.toBeNull(); }
    expect(g.s.talk?.on).toBe(true);
    clk.advance(150, g);
    expect(g.mark()).toMatchObject({ on: { kind: 'npc', id: n.id }, step: { id: 'talking' }, chat: { on: true } });
    const q = g.s.talk; g.act();
    expect(g.s.talk).toBe(q); expect(q!.on).toBe(true); // a tap in the chat breaks nothing off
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
  it('log lines never show over the street: what matters is a word in the lane (QA round, Dec 2026)', () => {
    deployed();
    g.skipTips(); g.tip = null;
    const push = (text: string) => g.s.toasts.push({ text, t: g.s.t } as never);
    push('🪑 You sit down for a while.'); push('🛏️ Beds open at 20:00.'); push('👣 Followed! A camera saw you. A hunter gets here in 4 min: move away now.');
    clk.advance(50, g);
    expect(g.pops).toEqual([]);
    // Danger on top, then the reason something didn't work.
    expect(g.lane.lines.map((l) => [l.text, l.tone, l.danger])).toEqual([['FOLLOWED', 'bad', true], ['OPENS 20:00', 'bad', false]]);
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
    const from = Date.now();
    g.confirmJoker();
    expect(g.s.jokers.length).toBe(before + 1);
    expect(g.s.jokers[g.s.jokers.length - 1]).toBe('scan');
    expect(g.jOpen).toBe(false);
    expect(g.jSel).toBeNull();
    expect(g.jokerTook).toBeGreaterThanOrEqual(from);
  });

  describe('a draft with a full deck (decision 215)', () => {
    const offer = () => {
      deployed();
      clk.advance(CINE.ms + 300, g);
      g.skipTips(); g.tip = null;
      g.s.jokers = ['smoke', 'reveal', 'decoy'];
      g.s.draft = ['coffee', 'scan', 'mask'];
      clk.advance(100, g);
      expect(g.jOpen).toBe(true);
    };
    it('asks which hack to replace after you pick; a double tap never answers it', () => {
      offer();
      g.selectJoker('draft', 1); g.confirmJoker();
      expect(g.jOpen).toBe(true);
      expect(g.jSel).toEqual({ kind: 'hand', i: 0, swap: 1 });
      g.confirmJoker();
      expect(g.s.jokers).toEqual(['smoke', 'reveal', 'decoy']);
      clk.advance(500, g);
      g.selectJoker('hand', 2); g.confirmJoker();
      expect(g.s.jokers).toEqual(['smoke', 'reveal', 'scan']);
      expect(g.s.draft).toBeNull();
      expect(g.jOpen).toBe(false);
    });
    it('skip keeps the deck, before or after you pick one', () => {
      offer();
      g.selectJoker('draft', 1); g.confirmJoker(); g.skipDraft();
      expect(g.s.jokers).toEqual(['smoke', 'reveal', 'decoy']);
      expect(g.s.draft).toBeNull();
      expect(g.jOpen).toBe(false);
    });
    it('back goes to the new hacks first, then closes and keeps the offer', () => {
      offer();
      g.selectJoker('draft', 1); g.confirmJoker();
      expect(g.back()).toBe(true);
      expect(g.jSel).toEqual({ kind: 'draft', i: 1 });
      expect(g.back()).toBe(true);
      expect(g.jOpen).toBe(false);
      expect(g.s.draft).toHaveLength(3);
    });
  });

  it('the dock line shows the hint when idle and the action while busy', () => {
    deployed();
    expect(g.doing()).toMatchObject({ idle: true, icon: '👆' });
    expect(g.doing().label).toMatch(/your photo/);
    g.s.runner.queue.push({ kind: 'walk', to: g.s.runner.pos } as never);
    expect(g.doing()).toMatchObject({ idle: false, icon: '👣', label: 'Walking', stoppable: true });
  });

});

describe('uploading hacks (decision 272)', () => {
  const sheet = (jokers: string[]) => {
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.s.hunters = []; g.s.npcs = []; g.s.ping.next = 1e9; g.s.perks = []; g.s.jokers = jokers as never;
    g.openJokers();
  };
  it('a tap picks a hack, another takes it out; the order is the order you tapped', () => {
    sheet(['pills', 'coin', 'gloves']);
    expect(g.jUp).toEqual([]);
    g.confirmJoker(); expect(g.jOpen).toBe(true); // nothing picked: nothing happens
    g.toggleUpload(2); g.toggleUpload(0); g.toggleUpload(1); g.toggleUpload(0);
    expect(g.jUp).toEqual([2, 1]);
    g.confirmJoker();
    expect(g.jOpen).toBe(false);
    expect(g.s.upload?.queue).toEqual(['gloves', 'coin']);
    expect(g.s.jokers).toHaveLength(3);
  });
  it('each takes 5 real seconds, one after another, at any speed; a pause holds it', () => {
    sheet(['pills', 'coin', 'gloves']);
    g.toggleUpload(1); g.toggleUpload(0); g.confirmJoker();
    g.setSpeed(3);
    clk.advance(4800, g); expect(g.s.jokers).toHaveLength(3);
    clk.advance(400, g); expect(g.s.jokers).toEqual(['pills', 'gloves']);
    const left = g.s.upload!.left;
    g.setSpeed(0); clk.advance(9000, g); expect(g.s.upload!.left).toBe(left);
    g.setSpeed(1); clk.advance(4500, g); expect(g.s.jokers).toHaveLength(2);
    clk.advance(500, g); expect(g.s.jokers).toEqual(['gloves']);
    expect(g.s.upload).toBeUndefined();
  });
  it('opened again, the sheet shows what is on its way: add to it, or take everything out to stop', () => {
    sheet(['pills', 'coin', 'gloves']);
    g.toggleUpload(1); g.confirmJoker(); clk.advance(2000, g);
    g.openJokers(); expect(g.jUp).toEqual([1]);
    const left = g.s.upload!.left;
    g.toggleUpload(2); g.confirmJoker();
    expect(g.s.upload).toEqual({ queue: ['coin', 'gloves'], left });
    g.openJokers(); g.toggleUpload(1); g.toggleUpload(2); g.confirmJoker();
    expect(g.s.upload).toBeUndefined();
    expect(g.s.jokers).toHaveLength(3);
  });
  it('with a new hack on offer you can still upload one to make room; back on the offer the pick is off', () => {
    sheet(['pills', 'coin', 'gloves']); g.closeJokers();
    g.s.draft = ['smoke', 'scan', 'mask']; g.openJokers();
    g.toggleUpload(0); expect(g.jSel).toEqual({ kind: 'hand', i: 0 });
    g.selectJoker('draft', 1); expect(g.jUp).toEqual([]);
    g.toggleUpload(0); g.toggleUpload(0); expect(g.jSel).toEqual({ kind: 'draft', i: 0 });
    g.toggleUpload(0); g.confirmJoker();
    expect(g.s.upload?.queue).toEqual(['pills']);
    expect(g.s.draft).toHaveLength(3);
  });
});

describe('jokers', () => {
  it('📡 pauses, pulls back to you and the hunters around you, and flies back in on Continue', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    const search = g.s.hunters.find((h) => h.district === g.s.d)!;
    search.mode = 'investigate'; search.target = { ...g.s.runner.pos };
    g.s.jokers = ['reveal'];
    const twBefore = g.view.tw;
    upload();
    expect(g.overview?.phase).toBe('out');
    expect(search.mode).toBe('investigate'); // no search is called off
    const t0 = g.s.t;
    clk.advance(1500, g);
    expect(g.s.t).toBe(t0); // paused
    expect(g.view.tw).toBeLessThan(twBefore * 0.8); expect(g.view.tw).toBeGreaterThanOrEqual(twBefore * RADAR_MIN); // pulled back, people still big enough to see
    const me = g.meOnScreen(), wide = g.view.wide!; expect(me.x > 0 && me.x < g.view.w && me.y > wide.top && me.y < wide.bottom).toBe(true);
    g.tap(10, 10); // a tap anywhere continues
    expect(g.overview?.phase).toBe('in');
    clk.advance(1200, g);
    expect(g.overview).toBeNull();
    expect(g.view.tw).toBeCloseTo(twBefore, 0);
    expect(g.s.t).toBeGreaterThan(t0); // running again
    expect(g.s.t < g.s.revealUntil).toBe(true); // hunters still shown
  });

  it('a couch or a lift starts by itself: the pull-back flies in and you both walk, with nothing pressed', () => {
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    const s = g.s, n = s.npcs.find((x) => !x.staff && !x.fixer)!;
    s.hunters = [];
    n.pos = grid(s).nearestWalkable({ x: s.runner.pos.x + 2, y: s.runner.pos.y }); n.path = [];
    s.escort = { npc: n.id, at: grid(s).nearestWalkable({ x: s.runner.pos.x + 40, y: s.runner.pos.y + 30 }), since: s.t };
    const you = { ...s.runner.pos }, host = { ...n.pos };
    clk.advance(50, g);
    expect(g.overview?.kind).toBe('bed');
    clk.advance(OVERVIEW_MS * 2 + BED_LOOK_MS + 200, g);
    expect(g.overview).toBeNull();
    clk.advance(3000, g);
    expect(s.escort).not.toBeNull();
    expect(s.runner.pos).not.toEqual(you);
    expect(n.pos).not.toEqual(host);
  });

  it('🏠 the Safehouse key perk starts you with a safehouse; it walks you there and you sleep like on a couch', () => {
    g.meta.perks = ['safehouse', 'burner']; g.meta.loadout = ['safehouse', 'burner'];
    deployed();
    expect(g.s.jokers[0]).toBe('safehouse');
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.hunters = [];
    g.s.runner.needs.energy = 30;
    upload();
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
    g.meta.perks = ['safehouse', 'burner']; g.meta.loadout = ['safehouse', 'burner'];
    deployed();
    clk.advance(CINE.ms + 300, g);
    g.skipTips(); g.tip = null;
    g.s.hunters = [];
    g.s.runner.needs.energy = 30;
    upload();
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
    expect(g.mark()).toBeNull();
    // Morning comes on its own, with the full reset.
    for (let i = 0; i < 4000 && g.s.runner.sleep; i++) { clk.advance(100, g); g.tip = null; if (g.overview) g.endOverview(); }
    expect(g.s.runner.sleep).toBeNull();
    expect(g.s.log.some((l) => l.kind === 'couch')).toBe(true);
  });


  it('on a ride: no tap, stop, Act, stick, joker or controller stops the trip', () => {
    deployed(); g.s.hunters = []; clk.advance(3000, g); if (g.tip) g.dismissTip(); clk.advance(500, g);
    const s = g.s, to = CITY.find((c) => c.id !== s.d && c.hasSubway)!.id;
    queue(s, { kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: to });
    for (let i = 0; i < 400 && !s.travel; i++) { if (g.tip) g.dismissTip(); clk.advance(1000 / 60, g); }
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
    expect(lockBox(100, { x: 200, y: 300 }, 160, 390, 844)).toBeNull();
    const early = lockBox(CATCH.freeze + CATCH.grade + 10, { x: 200, y: 300 }, 160, 390, 844)!, late = lockBox(CATCH.freeze + CATCH.grade + CATCH.lock, { x: 200, y: 300 }, 160, 390, 844)!;
    expect(early.R).toBeGreaterThan(late.R); expect(late.R * 2).toBeCloseTo(160 * BODY_TALL * 1.4);
    // All of you is inside, feet to hands, at any zoom.
    for (const tw of [70, 160, 400]) { const b = lockBox(5000, { x: 200, y: 300 }, tw, 390, 844)!; expect(b.y + b.R).toBeGreaterThan(300); expect(b.y - b.R).toBeLessThan(300 - tw * BODY_TALL); }
    expect(late.label).toBe('TARGET LOCKED'); expect(early.label).toMatch(/LOCKING/);
    const still = lockBox(CATCH.freeze + CATCH.grade + 10, { x: 200, y: 300 }, 160, 390, 844, true)!;
    expect(still.R).toBe(late.R); expect(still.k).toBe(1);
    // In the game it follows the runner and only exists once the catch has happened.
    deployed();
    expect(g.catchLockBox()).toBeNull();
  });
  it('the caught CSS/Skia filter stays off (post3d grades the world; the lock and overlays stay red)', () => {
    for (const phase of ['freeze', 'grade', 'lock', 'headline']) expect(filterTarget({ starving: false, endKind: 'caught', catchPhase: phase }).to).toEqual(NONE);
    expect(filterTarget({ starving: false, endKind: 'collapsed' }).to.brightness).toBeLessThan(0.5); // other endings unchanged
  });
});

describe('the ending has the screen to itself, and the run is safe (endings audit, Dec 2026)', () => {
  const end = (result: object, ms = 150) => { g.skipTips(); g.tip = null; g.s.result = result as never; clk.advance(ms, g); };
  const ready = () => { deployed(); clk.advance(CINE.ms + 300, g); };
  const atCaseFile = () => { for (let i = 0; i < 600 && g.screen !== 'result'; i++) clk.advance(1000 / 60, g); expect(g.screen).toBe('result'); };

  it('the run is saved as the film starts, once', () => {
    ready();
    const saved = () => JSON.parse(store.get('survive.meta') ?? '{}');
    const runs = g.meta.runs;
    end({ kind: 'win' });
    expect(g.screen).toBe('none');
    expect(saved()).toMatchObject({ runs: runs + 1, wins: 1 });
    expect(saved().crew).toHaveLength(1);
    atCaseFile();
    expect(saved().runs).toBe(runs + 1);
  });
  it('the alarm, the chatter and the cards go at the catch; the radio line ends as the headline lands', () => {
    ready();
    const h = g.s.hunters[0];
    g.cues.spotted(); g.cues.loccard = { id: 1 } as never;
    end({ kind: 'caught', by: h.id });
    expect([g.alertbar, g.loccard, g.fx, g.radio]).toEqual([0, null, null, null]);
    expect(g.bubbles.map((b) => b.tone)).toEqual(['catch']);
    expect(g.bubbles[0].until - g.catchAt).toBeCloseTo(CATCH.freeze + CATCH.grade + CATCH.lock);
    clk.advance(1700, g);
    expect(g.catchNow(clk.now())).toBe('headline');
    expect(g.bubbles).toEqual([]);
  });
  it('nothing leaves the case file for a second, whoever asks', () => {
    ready(); end({ kind: 'caught', by: g.s.hunters[0].id });
    atCaseFile();
    for (const ms of [100, 300, 300]) { clk.advance(ms, g); g.afterResult(); g.back(); expect([g.screen, g.resultReady()]).toEqual(['result', false]); }
    clk.advance(400, g);
    expect(g.resultReady()).toBe(true);
    g.afterResult(); expect(g.screen).toBe('spoils');
  });
  it('reduced motion: no white flash, and the camera cuts once and holds', () => {
    for (const kind of ['win', 'caught'] as const) {
      g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700); ready();
      g.reducedMotion = true;
      end({ kind, by: g.s.hunters[0].id }, 40);
      expect(g.fx).toBeNull();
      const cam = () => ({ tw: g.view.tw, cy: g.view.cy, ...g.view.cam }), at = cam();
      for (let i = 0; i < 30; i++) { clk.advance(100, g); expect(cam()).toEqual(at); }
    }
  });
  it('the film counts what the case file counts', () => {
    ready(); g.s.t = START + 5 * DAY; g.s.runner.clues = 3;
    end({ kind: 'win' });
    expect(g.beat?.kicker).toBe('2/2 days · 3/3 shards');
    expect([g.debrief()!.days, g.debrief()!.shards]).toEqual(['2/2', '3/3']);
  });
});

describe('Ⓑ, Esc and Android\'s back: closes what is on top, else one step back (owner, Dec 2026)', () => {
  const buzzed = () => { const n = buzzes.length; expect(g.back()).toBe(true); return buzzes.length > n; };

  it('before a run: every screen leads back to the title', () => {
    expect(g.screen).toBe('title');
    expect(g.back()).toBe(false);
    g.openSlots(); g.askErase(0);
    g.back(); expect([g.screen, g.erasing]).toEqual(['slots', null]);
    g.back(); expect(g.screen).toBe('title');
    // The first run has no loadout: the briefing goes back to the title.
    g.enter(); if (g.screen === 'intro') g.back();
    expect(g.screen).toBe('deploy');
    g.back(); expect(g.screen).toBe('title');
    // Later runs go through the loadout.
    g.meta.runs = 1; g.meta.perks = ['bottle'];
    g.enter(); if (g.screen === 'intro') g.introDone();
    expect(g.screen).toBe('brief');
    g.deploy(); g.back(); expect(g.screen).toBe('brief');
    g.editAlias(); g.back(); expect([g.screen, g.aliasDraft]).toEqual(['brief', null]);
    g.back(); expect(g.screen).toBe('title');
  });

  it('settings and the leaderboard close first, over any screen', () => {
    g.openSlots(); g.openSettings();
    g.back(); expect([g.screen, g.settingsOpen]).toEqual(['slots', false]);
    g.openBoard(); g.back(); expect([g.screen, g.boardOpen]).toEqual(['slots', null]);
    g.closeSlots(); g.enter();
    const was = g.screen;
    g.openSettings(); g.back(); expect([g.screen, g.settingsOpen]).toEqual([was, false]);
  });

  it('after a run: the case file and the unlocks lead on to the title; a pick still open says no', () => {
    deployed(); g.skipTips();
    Object.assign(g.s.rpg!.stats, { looks: 3, jacks: 3 });
    g.s.result = { kind: 'caught', text: '' } as never;
    for (let i = 0; i < 200 && (g.screen as string) !== 'result'; i++) clk.advance(100, g);
    // A press still meant for the street does nothing yet.
    g.back(); expect(g.screen).toBe('result');
    clk.advance(1100, g); g.back(); expect(g.screen).toBe('spoils');
    g.back(); expect(buzzed()).toBe(true); expect(g.screen).toBe('spoils');
    g.claimCard(0); expect(g.meta.offer).toBeNull();
    g.back(); expect(g.screen).toBe('title');
  });

  it('a level-up waits for its pick, the metro map for its stop: no, and nothing closes', () => {
    deployed(); g.skipTips(); g.tip = null;
    g.lvl = { phase: 'pick' } as never;
    expect(buzzed()).toBe(true); expect(g.lvl).not.toBeNull();
    g.lvl = null; g.toggleMap(); g.s.travel = { eta: 5 } as never;
    const speed = g.speed;
    expect(buzzed()).toBe(true); expect([g.mapOpen, g.speed]).toEqual([true, speed]);
  });
});

describe('android back button', () => {
  it('closes the top overlay first, then pauses, then asks to leave, and lets the system have it on the title', () => {
    deployed();
    clk.advance(400, g);
    expect(g.tip).not.toBeNull();
    expect(g.back()).toBe(true); expect(g.tip).toBeNull();
    g.skipTips();
    g.toggleMap();
    expect(g.back()).toBe(true); expect(g.mapOpen).toBe(false);
    expect(g.back()).toBe(true); expect(g.speed).toBe(0);
    // Once more on a paused street asks whether to leave the run (menu audit, 1); from the title the system has it.
    expect(g.back()).toBe(true); expect(g.leaveAsk).toBe(true);
    g.leaveRun(); expect(g.back()).toBe(false);
  });
});

describe('endings', () => {
  for (const kind of ['caught', 'collapsed', 'win'] as const) {
    it(`${kind}: the ending plays, then the case file, then the spoils and a new run`, async () => {
      deployed();
      clk.advance(CINE.ms + 300, g);
      g.skipTips(); g.tip = null;
      Object.assign(g.s.rpg!.stats, { looks: 3, jacks: 3 });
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
      expect(debriefTone(d.kind).gone).toBe(kind === 'win');
      for (const gl of [true, false]) {
        const req = portraitRequest(g.s.runner.look as never, undefined, { full: true, hood: '#fff' }, gl);
        expect(req.source).toBe(gl ? '3d' : 'none');
        expect(req.model.parts.length).toBeGreaterThan(0);
      }
      const meta = JSON.parse(store.m.get('survive.meta')!);
      expect(meta.runs).toBe(1);
      expect(meta.wins).toBe(kind === 'win' ? 1 : 0);
      g.toSpoils();
      expect(g.screen).toBe('spoils');
      // #61: the spoils' pick flips in (or not, under reduced motion) and the nemesis has a name, a rank and tricks to show.
      for (const reduced of [true, false]) expect(flipPlan(reduced, g.spoils!.cards.length)).toHaveLength(g.spoils!.cards.length);
      const nr = g.spoils!.settled.nemesis;
      if (nr) { expect(nr.rec.name).toBeTruthy(); expect(RANKS[nr.rec.rank]).toBeTruthy(); expect(nr.rec.traits.every((k) => TRAITS[k])).toBe(true); }
      expect(g.spoils!.cards).toHaveLength(2); g.claimCard(0); expect(g.spoils!.got).toHaveLength(1);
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

describe('canvas effects', () => {
  it('filters ease toward their target, settle exactly, and match the CSS look', () => {
    const { to, secs } = filterTarget({ starving: false, endKind: 'collapsed' });
    let f = { ...NONE };
    for (let i = 0; i < 2000; i++) f = stepFilter(f, to, secs, 16);
    expect(f).toEqual(to);
    expect(cssFilter(f)).toMatch(/saturate\(/);
    expect(colorMatrix(NONE)).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    let back = f;
    for (let i = 0; i < 2000; i++) back = stepFilter(back, NONE, secs, 16);
    expect(isNone(back)).toBe(true);
  });
});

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
    // Out by road (set off inside the sim's own tick, as in play): the metro has its own shot down the steps (decision 285).
    const s = g.s, side = (Object.keys(CITY[s.d].gates) as (keyof typeof GATES)[])[0], at = grid(s).nearestWalkable(centre(GATES[side][1]));
    s.runner.pos = { ...at }; queue(s, { kind: 'spot', at, spot: 'gate', verb: 'go', dest: CITY[s.d].gates[side]! });
    for (let i = 0; i < 400 && !g.departFx; i++) { if (g.tip) g.dismissTip(); clk.advance(1000 / 60, g); }
    expect(g.departFx).not.toBeNull();
    const r = smoothness(1200);
    expect(g.departFx).not.toBeNull();
    expect(r.jump).toBeLessThan(1.5);
    expect(r.zoom).toBeLessThan(1.15);
  });

  it('the metro cuts to its entrance once, then closes in smoothly on the steps until the dark (decision 285)', () => {
    settle();
    const s = g.s, st = grid(s).spots('S')[0];
    if (!st) return;
    s.npcs = []; s.runner.pos = { ...grid(s).nearestWalkable(st) };
    g['take']({ kind: 'spot', spot: 'subway', p: st });
    for (let i = 0; i < 400 && s.onboard?.phase !== 'in'; i++) { g.tip = null; clk.advance(1000 / 60, g); }
    expect(s.onboard?.phase).toBe('in');
    setDollhouse(true); onTestFinished(() => setDollhouse(false)); // the 3D look has the steps
    const wide = g.view.tw; clk.advance(1000 / 60, g); const r = smoothness(2150);
    expect(s.travel).toBeNull(); // the walk takes about 2.4 real seconds
    expect(r.jump).toBeLessThan(0.1); expect(r.zoom).toBeLessThan(1.02);
    expect(g.view.tw).toBeGreaterThan(wide);
    for (let i = 0; i < 60 && !g.departFx; i++) clk.advance(1000 / 60, g);
    expect(s.travel?.loop).toBeTruthy(); expect(g.departFx?.under).toBe(true);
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
  const board = (by: 'subway' | 'walk' = 'subway') => {
    const s = g.s, side = (Object.keys(CITY[s.d].gates) as (keyof typeof GATES)[])[0];
    const to = by === 'walk' ? CITY[s.d].gates[side]! : CITY.find((c) => c.id !== s.d && c.hasSubway)!.id;
    if (by === 'walk') { const at = grid(s).nearestWalkable(centre(GATES[side][1])); s.runner.pos = { ...at }; queue(s, { kind: 'spot', at, spot: 'gate', verb: 'go', dest: to }); }
    else queue(s, { kind: 'spot', at: { ...s.runner.pos }, spot: 'subway', verb: 'go', dest: to });
    for (let i = 0; i < 400 && !s.travel; i++) { if (g.tip) g.dismissTip(); clk.advance(1000 / 60, g); }
    expect(s.travel).not.toBeNull();
    return to;
  };
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.01);

  it('the whole trip takes two thirds of the old 2.2 s pull-back plus 3 s map', () => {
    expect(DEPART_MS + TRANSIT_MS).toBeLessThanOrEqual(Math.round((2200 + 3000) * 0.66) + 10);
    settle();
    const s = g.s;
    board('walk');
    const t0 = clk.t;
    while (s.travel && clk.t - t0 < 8000) clk.advance(1000 / 60, g);
    expect(s.travel).toBeNull();
    expect(clk.t - t0).toBeGreaterThan(DEPART_MS + TRANSIT_MS - 150);
    expect(clk.t - t0).toBeLessThan(DEPART_MS + TRANSIT_MS + 150);
  });

  it('pausing holds every part of a ride: setting off, the map, arriving; by ❚❚, settings or losing focus (owner feedback)', () => {
    settle(); g.skipTips(); g.tip = null;
    const s = g.s;
    /** Pauses with `on`, checks nothing moves for longer than the whole trip, then resumes with `off`. */
    const holds = (on: () => void, off: () => void) => {
      on();
      expect(g.shownSpeed()).toBe(0);
      const was = { t: s.t, travel: s.travel, depart: !!g.departFx, arrive: !!g.arriveFx };
      clk.advance(4000, g);
      expect({ t: s.t, travel: s.travel, depart: !!g.departFx, arrive: !!g.arriveFx }).toEqual(was);
      off();
      expect(g.shownSpeed()).toBe(1);
    };
    const ways: [() => void, () => void][] = [
      [() => g.togglePause(), () => g.togglePause()],
      [() => g.openSettings(), () => g.closeSettings()],
      [() => g.away(), () => g.closeSettings()],
      [() => g.toggleLog(), () => g.closeLog()],
    ];
    board();
    clk.advance(200, g);
    expect(g.departFx).not.toBeNull();
    for (const [on, off] of ways) holds(on, off);
    while (g.departFx) clk.advance(1000 / 60, g);
    clk.advance(200, g);
    expect(s.travel).not.toBeNull();
    for (const [on, off] of ways) holds(on, off);
    g.toggleMap(); expect(g.mapOpen).toBe(false); // the trip draws the map itself
    while (s.travel) clk.advance(1000 / 60, g);
    clk.advance(200, g);
    expect(g.arriveFx).not.toBeNull();
    for (const [on, off] of ways) holds(on, off);
    const t = s.t;
    clk.advance(ARRIVE_MS + 500, g);
    expect(g.arriveFx).toBeNull();
    expect(s.t).toBeGreaterThan(t);
  });

  it('pausing holds the clock aboard a car, asleep and resting too', () => {
    settle();
    const s = g.s, r = s.runner;
    const holds = () => {
      g.setSpeed(0);
      const t = s.t; clk.advance(1000, g); expect(s.t).toBe(t);
      g.setSpeed(1); clk.advance(100, g); expect(s.t).toBeGreaterThan(t);
    };
    s.onboard = { mode: 'subway', phase: 'in', since: s.t, started: s.t, to: null, from: { ...r.pos }, door: { ...r.pos } };
    holds();
    s.onboard = null;
    r.sleep = { quality: 'rough' } as never;
    holds();
    r.sleep = null;
    r.idle = { verb: 'rest' } as never;
    holds();
  });

  it('on arrival the camera starts pulled back on the side you came from, then flies in onto you, the clock held', () => {
    settle();
    const s = g.s, from = s.d, to = board('walk');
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
    const s = g.s, from = s.d, to = board('walk');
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
    expect(JSON.parse(store.m.get('survive.settings')!)).toEqual({ controls: 'thumbs', ui: 1, mode: 'twinstick', lang: 'en', tips: true });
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

  it('losing window focus pauses the run behind settings and leaves it paused on return; a pause the player set stays theirs (QA round 7)', () => {
    g.away(); expect(g.settingsOpen).toBe(false); // nothing to pause before the run
    deployed(); clk.advance(3000, g);
    g.away();
    expect(g.settingsOpen).toBe(true);
    const t0 = g.s.t; clk.advance(1000, g);
    expect(g.s.t).toBe(t0);
    clk.advance(1000, g); expect(g.settingsOpen).toBe(true); // coming back doesn't resume by itself
    g.closeSettings();
    g.toggleMap(); g.away();
    expect(g.settingsOpen).toBe(false);
    expect(g.mapOpen).toBe(true);
  });

  it('open settings are a busy state: tips, the opening and the day card wait behind them', () => {
    // The opening's countdown stands still.
    g.enter(); g.introDone(); g.deploy(); clk.advance(200 + 4 * DEPLOY.step + 1000, g); g.skipLineup(); g.breakoutStreet();
    clk.advance(500, g);
    g.openSettings(); expect(g.busy.is('menu')).toBe(true);
    clk.advance(BREAKOUT.count + 4 * BREAKOUT.beat, g);
    expect(g.breakout).not.toBeNull(); expect(g.controlsOpen).toBe(false);
    g.closeSettings(); g.breakoutSkip();
    expect(g.controlsOpen).toBe(true); expect(g.busy.is('menu')).toBe(true);
    g.closeControls(); clk.advance(3000, g);
    // The day card that was up is there again, whole, when you come back.
    expect(g.dayCard).not.toBeNull();
    g.openSettings(); clk.advance(20000, g);
    expect(g.dayCard).not.toBeNull(); expect(g.tip).toBeNull();
    g.closeSettings(); clk.advance(500, g);
    expect(g.dayCard).not.toBeNull();
    clk.advance(8000, g);
    expect(g.dayCard).toBeNull();
    // Whatever tip is due comes up after you close them, never behind them.
    g.tip = null; g.openSettings(); g.tipsSeen.clear(); clk.advance(15000, g);
    expect(g.tip).toBeNull();
    g.closeSettings(); g.s.hunters = []; clk.advance(15000, g);
    expect(g.tip).not.toBeNull();
  });

  it('the mark says what the next tap does: drink at a fountain, a bin hides you in a chase and feeds you otherwise', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const gr = grid(g.s);
    const at = (c: string) => { for (let y = 0; y < gr.rows.length; y++) for (let x = 0; x < gr.rows[y].length; x++) if (gr.rows[y][x] === c) return { x: x * SCALE + SCALE / 2, y: y * SCALE + SCALE / 2 }; return null; };
    for (const n of g.s.npcs) if (n) n.pos = { x: -999, y: -999 };
    const f = at('F');
    if (f) {
      g.s.runner.pos = { ...gr.nearestWalkable(f) }; g.s.runner.needs.thirst = 20;
      clk.advance(150, g);
      expect(g.mark()).toMatchObject({ on: { spot: 'fountain' }, step: { id: 'drink' } });
      g.act();
      expect([g.s.runner.current?.action, ...g.s.runner.queue].some((a) => a && a.kind === 'spot' && a.verb === 'drink')).toBe(true);
    }
    const b = at('b');
    if (b) {
      g.s.runner.queue = []; g.s.runner.current = null; g.s.flow = null; g.s.runner.needs.hunger = 30;
      g.s.runner.pos = { ...gr.nearestWalkable(b) };
      const t = g.actTargets().find((x) => x.kind === 'spot' && x.spot === 'bin')!;
      expect(markOf(g.s, t)?.step.id).toBe('search');
      const h = g.s.hunters.find((x) => x.district === g.s.d)!;
      h.mode = 'chase'; h.pos = { ...g.s.runner.pos };
      expect(markOf(g.s, t)?.step.id).toBe('hide');
      h.mode = 'patrol'; h.pos = { x: -999, y: -999 };
    }
  });


  it('the camera stays close with the unseen street dark, darkens round a room, and pulls back on a roof and for the 📡 (decision 216)', () => {
    deployed(); g.skipTips(); clk.advance(3000, g);
    const base = baseTw(g.view.w, g.view.h) * ZOOMS[0], gr = grid(g.s), out = { ...g.s.runner.pos };
    const stand = (p: { x: number; y: number }, z = 0) => { const r = g.s.runner; r.queue = []; r.current = null; r.path = []; r.pos = { ...p }; r.z = z as typeof r.z; g.s.hunters.forEach((h) => { h.pos = { x: -999, y: -999 }; h.mode = 'patrol'; }); g.setSpeed(0); clk.advance(5000, g); };
    stand(out);
    expect(g.view.tw / base).toBeGreaterThan(CLOSE.street * 0.99);
    expect(g.view.dark).toBe(1); expect(g.view.roomK).toBe(0);
    let room: { x: number; y: number } | null = null;
    gr.rows.forEach((row, y) => [...row].forEach((c, x) => { if (!room && 'iclyz'.includes(c)) room = { x, y }; }));
    stand(gr.nearestWalkable({ x: room!.x * SCALE + 4, y: room!.y * SCALE + 4 }));
    expect(g.view.roomK).toBe(1); expect(g.view.room).toEqual(roomBox(gr.rows, room!.x, room!.y));
    expect(g.view.tw).toBeCloseTo(Math.min(g.view.w * CLOSE.room, (g.view.bottom - g.view.top) * CLOSE.roomTall), 0);
    stand(out);
    expect(g.view.roomK).toBe(0); expect(g.view.room).toBeNull();
    const l = roofs(g.s).ladders[0];
    stand(l.top, 1);
    // Decision 329: up there only what you can't see goes dim, and not as dark as on the street.
    expect(g.view.dark).toBe(SIGHT.roof); expect(g.view.tw / base).toBeLessThan(1);
    expect(g.view.far).toBeCloseTo(roofReach(storeysAt(roofs(g.s), l.top)), 1);
    stand(out);
    expect(g.view.dark).toBe(1); expect(g.view.far).toBeCloseTo(SIGHT.far, 1);
    g.overview = { phase: 'out', t0: g['frameNow'], kind: 'radio' }; clk.advance(3000, g);
    expect(g.view.dark).toBe(0); expect(g.view.tw).toBeLessThan(base * CLOSE.street * 0.9);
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
    // No goal here: the route runs right into the road to take.
    expect(g.pinShown()!.at).toBeNull();
    expect(roadAt(here, g.pinShown()!.walk)).toEqual({ side: road.side, lane: road.lane });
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
    g.s.runner.queue = []; g.s.runner.current = null;
    const want = g.engageWant(g['frameNow']);
    expect([ENGAGE_ZOOM.stand, ENGAGE_ZOOM.glow]).toContain(want);
    g.s.talk = { npc: 0, patience: 1, last: g.s.t };
    expect(g.engageWant(g['frameNow'])).toBe(ENGAGE_ZOOM.busy);
    g.s.talk = null;
    expect(ENGAGE_ZOOM.stand).toBeLessThan(ENGAGE_ZOOM.walk);
    expect(ENGAGE_ZOOM.walk).toBeLessThan(ENGAGE_ZOOM.glow);
    expect(ENGAGE_ZOOM.glow).toBeLessThan(ENGAGE_ZOOM.busy);
  });

  it('standing between things: the mark is on one, F moves it to the next, and it stays there until you walk off', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const gr = grid(g.s);
    g.s.npcs = [];
    let found = false;
    for (let y = 4; y < gr.H && !found; y += 4) for (let x = 4; x < gr.W && !found; x += 4) {
      const p = { x, y };
      if (!gr.walkable(p)) continue;
      g.s.runner.pos = p;
      found = g.actTargets().length >= 2;
    }
    expect(found).toBe(true);
    clk.advance(150, g);
    const ts = g.actTargets(), key = () => thingKey(g.mark()!.on as Thing);
    expect(key()).toBe(thingKey(ts[0]));
    g.next(); expect(key()).toBe(thingKey(ts[1]));
    clk.advance(300, g); expect(key()).toBe(thingKey(ts[1]));
    for (let i = 0; i < ts.length - 1; i++) g.next();
    expect(key()).toBe(thingKey(ts[0]));
  });

  it('someone who steps closer does not take over the flow you are in', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const [a, b] = g.s.npcs.filter((x) => !x.staff && !x.fixer), me = g.s.runner.pos;
    for (const x of g.s.npcs) x.pos = { x: -999, y: -999 };
    a.pos = grid(g.s).nearestWalkable({ x: me.x + 3, y: me.y }); a.laundry = undefined; a.loyal = true;
    g['take']({ kind: 'npc', id: a.id });
    clk.advance(1500, g);
    b.pos = { ...me }; b.loyal = true; b.affinity = 9;
    clk.advance(200, g);
    const m = g.mark();
    if (m) expect(m.on).toMatchObject({ kind: 'npc', id: a.id });
    expect(g.s.flow?.key).toBe(thingKey({ kind: 'npc', id: a.id }));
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

  it('running into a fence with the stick hops it (owner, Dec 2026): at a price', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const { fc, hop } = aFence();
    g.s.runner.pos = { ...hop.at }; g.s.runner.path = []; g.s.runner.look = 'local';
    const d = stickTo(hop.at, centre(fc));
    for (let i = 0; i < 30 && dist(g.s.runner.pos, hop.land!) > 2; i++) { g.steer(d.x, d.y); clk.advance(50, g); }
    g.steer(0, 0);
    expect(dist(g.s.runner.pos, hop.land!)).toBeLessThan(2);
    expect(g.s.runner.oocUntil).toBeGreaterThan(g.s.t);
  });

  it('tapping a fence runs into it and hops; fences and roads out never get the mark', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    // A fence with nothing drawn in front of it (a booth or a ladder in front takes the tap: you point at what you see)
    // and nothing else in reach (a tap by your hero takes the mark's step).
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
    expect(g.actTargets().some((t) => t.kind === 'spot' && (t.spot === 'fence' || (t.spot as string) === 'gate'))).toBe(false);
    g.tap(sc.x, sc.y);
    expect(g.s.runner.queue[0]).toMatchObject({ kind: 'spot', verb: 'hop' });
    clk.advance(3000, g);
    expect(dist(g.s.runner.pos, hop.land!)).toBeLessThan(2);
  });

  it('walking into a road out, up to its sign, sets off for the next district at once', () => {
    deployed(); clk.advance(3000, g);
    g.skipTips(); g.tip = null;
    const s = g.s, side = (Object.keys(CITY[s.d].gates) as (keyof typeof GATES)[])[0];
    const cell = GATES[side][1], at = centre(cell);
    s.runner.pos = { ...grid(s).nearestWalkable({ x: at.x - (side === 'E' ? SCALE : side === 'W' ? -SCALE : 0), y: at.y - (side === 'S' ? SCALE : side === 'N' ? -SCALE : 0) }) };
    s.runner.path = [];
    const sc = toScreen(g.view, at.x / SCALE, at.y / SCALE);
    g.tap(sc.x, sc.y);
    for (let i = 0; i < 100 && !s.travel; i++) clk.advance(50, g);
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
  clk.advance(RESULT_GUARD_MS + 100, g);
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
  it('an escape short of the third skips the unlocks when nothing is new, straight to the title', () => {
    winRun();
    expect(g.spoils?.settled.leak).toBe(1);
    expect(g.resultStep()).not.toBe('finale');
    expect(g.resultStep()).toBe('again');
    g.afterResult();
    expect(g.screen).toBe('title');
    expect(g.meta.runs).toBe(1);
  });
});

describe('"Run again" and "Back to menu" on the end screens (decision 286)', () => {
  it('nothing new: the case file itself starts the next run at its briefing, or goes to the title', () => {
    winRun();
    const seed = g.runSeed;
    g.runAgain();
    expect([g.screen, g.spoils, g.s.result]).toEqual(['brief', null, null]);
    expect(g.runSeed).not.toBe(seed);
    g.deploy(); expect(g.screen).toBe('deploy');
    g = new Game(memStore(), clk); g.setLayout(390, 844, 90, 700);
    winRun(); g.toMenu();
    expect(g.screen).toBe('title');
  });
  it('neither works before the case file could be read, nor in the street', () => {
    deployed(); clk.advance(CINE.ms + 300, g); g.skipTips(); g.tip = null;
    g.runAgain(); g.toMenu(); expect(g.screen).toBe('none');
    g.s.result = { kind: 'win' } as never;
    for (let i = 0; i < 600 && (g.screen as string) !== 'result'; i++) clk.advance(1000 / 60, g);
    g.runAgain(); g.toMenu(); expect(g.screen).toBe('result');
  });
  it('something new: it is shown first, and an open pick holds "Run again" but not the menu', () => {
    winRun();
    g.meta.offer = { cards: [{ kind: 'perk', key: 'bottle' }, { kind: 'perk', key: 'burner' }], picks: 1 } as never;
    expect(g.resultStep()).toBe('next');
    g.runAgain(); expect(g.screen).toBe('result');
    g.afterResult(); expect(g.screen).toBe('spoils');
    g.runAgain(); expect(g.screen).toBe('spoils');
    // The menu keeps the pick: the title leads back to it, and from there on to the next run.
    g.toMenu(); expect(g.screen).toBe('title');
    g.enter(); expect(g.screen).toBe('spoils');
    g.claimCard(0); expect(g.meta.offer).toBeNull();
    g.runAgain(); expect(g.screen).toBe('brief');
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
  /** A stand-in 3D renderer that records every frame the world hands it (what the title actually asks the GPU to draw). */
  const spy3D = () => {
    const frames: { rain?: number; wet?: number; hour: number; nightK: number; figs: { heads: { parts: unknown }[] } }[] = [];
    set3D({ frame: (_sc: unknown, f: never) => { frames.push(f); }, sceneDpr: () => 1, figEveryMs: 0, groundRes: 8, ready: () => true, prepare: function* () {}, warm: () => false } as never);
    return frames;
  };
  // The world is always drawn in 3D: every test here gets the stand-in renderer.
  beforeEach(() => { spy3D(); });
  afterEach(() => { set3D(null); });
  it('the title world view takes the rainy night scene; a run does not', () => {
    expect(g.screen).toBe('title');
    g.draw(ctx2D(), 1000);
    expect(g.view.scene).toBe(TITLE_SCENE);
    expect(g.view.scene!.rain).toBeGreaterThan(0);
    deployed();
    g.draw(ctx2D(), 2000);
    expect(g.view.scene).toBeUndefined();
  });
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
      g.setHood(0); g.s.runner.look = 'worker';
      g.draw(ctx2D(), 1000);
      const hooded = headPartsFor(undefined, false, 'hacker', undefined);
      const heads = frames.at(-1)!.figs.heads.map((x) => x.parts);
      expect(heads).toContainEqual(hooded);
      expect(heads).not.toContainEqual(headPartsFor(undefined, false, 'worker', undefined));
    } finally { set3D(null); }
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
  /** A portrait's 3D scene builds with meshes (no GL needed to build it). */
  const both = (look: Parameters<typeof portraitRequest>[0], app: unknown, o: Parameters<typeof portraitRequest>[2]) => {
    const m = portraitModel(look, app as never, o);
    const sc = buildPortraitScene(m, 192, 232);
    let meshes = 0;
    sc.scene.traverse((x) => { if ((x as { isMesh?: boolean }).isMesh) meshes++; });
    sc.dispose();
    expect(meshes).toBeGreaterThan(m.parts.length);
  };
  it('the threat screen builds a 3D scene for every hunter in the lineup', () => {
    g.enter(); g.introDone();
    const cast = g.lineup!.cast;
    expect(cast.length).toBeGreaterThan(0);
    for (const h of cast) both('hunter', h.app, { nemesis: h.nemesis });
  });
  it('the debrief screen builds a 3D scene for its art', () => {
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
  it('advances through 5 beats, each with its lines, then the briefing', () => {
    g.enter();
    expect(g.screen).toBe('intro');
    const ids: string[] = [];
    for (let i = 0; i < INTRO_SHOTS.length; i++) {
      const n = g.introNow()!;
      expect(n.shot).toBe(i);
      expect(n.count).toBe(5);
      ids.push(n.id);
      // The renderer is handed this run's set: you and the crew, with your names.
      expect(g.stageNow()!.crew.length).toBeGreaterThan(0);
      expect(g.stageNow()!.crew.some((c) => c.name === g.meta.you.alias)).toBe(true);
      expect(g.stageNow()!.frame.cam.zoom).toBeGreaterThan(0);
      // Its first line: a subtitle or the radio for the overlay, or a bubble over the crew member who says it.
      const L = INTRO_SHOTS[i].lines[0];
      clk.advance(L.at + 400 - n.ms, g);
      expect(g.introNow()!.line?.text).toBe(L.text);
      expect(g.stageNow()!.say?.text).toBe(typeof L.who === 'number' ? L.text : undefined);
      g.introNext();
    }
    expect(ids).toEqual(['forecast', 'doubt', 'lockdown', 'hunt', 'plan']);
    expect(g.screen).toBe('deploy');
    expect(g.introNow()).toBe(null);
  });

  it('each beat holds its time, then the next comes by itself', () => {
    g.enter();
    INTRO_SHOTS.forEach((sh, i) => {
      expect(g.introNow()!.shot).toBe(i);
      clk.advance(sh.ms - 100 - g.introNow()!.ms, g);
      expect(g.introNow()!.shot).toBe(i);
      clk.advance(150, g);
    });
    expect(g.screen).toBe('deploy');
  });

  it('a played intro has shown the room: the run then opens on the street with the four of you there, the room is not shown twice', () => {
    g.enter();
    for (let i = 0; i < 3; i++) g.introNext();
    expect(g.introNow()!.id).toBe('hunt');
    g.introDone();
    expect(g.screen).toBe('deploy');
    g.skipLineup();
    expect(g.screen).toBe('none');
    expect(g.openingNow()).toBe(null);
    expect(g.breakout).not.toBe(null);
    clk.advance(BREAKOUT.count + 3 * BREAKOUT.beat + 50, g);
    g.closeControls(); // the first run's controls card (decision 203)
    expect(g.breakout).toBe(null);
    expect(g.speed).toBe(1);
  });

  it('the hunters come in from the left, the right, the top and the bottom of the picture, all four in view on a phone, in any city', () => {
    for (let n = 0; n < 20; n++) {
      const h = new Game(memStore(), clk);
      h.enter();
      for (let i = 0; i < 3; i++) h.introNext();
      clk.advance(4600, h);
      const st = h.stageNow()!, cam = st.frame.cam;
      const at = st.hunters!.map((q) => { const c = tileToCell(q.pos), x = c.x - st.ox - cam.x, z = c.y - st.oz - cam.z; return { x: (x - z) / 2, y: (x + z) / 4 }; });
      expect(at).toHaveLength(4);
      expect(at[0].x).toBeLessThan(0); expect(at[1].x).toBeGreaterThan(0);
      expect(at[2].y).toBeLessThan(0); expect(at[3].y).toBeGreaterThan(0);
      // Half a phone is 2.1 cells wide at this zoom.
      for (const p of at) expect(Math.abs(p.x)).toBeLessThan(2.1);
    }
  });

  it('skipped before the hunters, the run still opens in the hideout', () => {
    g.enter();
    g.introNext(); g.introNext();
    expect(g.introNow()!.id).toBe('lockdown');
    g.introDone();
    expect(g.screen).toBe('deploy');
    g.skipLineup();
    expect(g.screen).toBe('breakout');
    expect(g.openingNow()).not.toBe(null);
  });

  it('the beats are data: one camera that only jumps in the dark, the headline, the lockdown, the alarm, the lights go out, the hunters', () => {
    let cuts = 0;
    let prev = introFrame(0, 0).cam;
    INTRO_SHOTS.forEach((sh, k) => {
      for (let ms = 0; ms <= sh.ms; ms += 50) {
        const f = introFrame(k, ms), c = f.cam, step = Math.hypot(c.x - prev.x, c.z - prev.z);
        if (f.dark > 0.99 && step > 1) cuts++;
        else { expect(step).toBeLessThan(0.25); expect(Math.abs(Math.log(c.zoom / prev.zoom))).toBeLessThan(0.05); }
        prev = c;
      }
    });
    expect(cuts).toBe(1);
    expect(introFrame(0, 0).news.head[1]).toBe('0%');
    expect(introFrame(1, 0).news).toMatchObject({ time: '00:00', hit: true });
    expect(introFrame(2, 6000).alarm).toBe(false);
    expect(introFrame(2, 6600).alarm).toBe(true);
    expect(introFrame(2, 100).sink).toBe(0);
    expect(introFrame(2, INTRO_SHOTS[2].ms).sink).toBe(1);
    expect(introFrame(3, 100).hunters).toBe(0);
    expect(introFrame(3, 1500).hunters).toBe(1);
    // The four of you never leave the room (decision 351): nobody walks, and they are gone before the street shows.
    INTRO_SHOTS.forEach((sh, k) => {
      for (let ms = 0; ms <= sh.ms; ms += 50) {
        const f = introFrame(k, ms);
        expect(f.seats).toEqual(introFrame(0, 0).seats);
        if (f.sink > 0.12) expect(f.crew).toBe(0);
        // Nothing sinks in front of you: the room is there, or it is gone.
        expect([0, 1]).toContain(f.sink);
      }
    });
    // The night runs to the morning the run starts in.
    expect(introFrame(3, 100).night).toBeGreaterThan(0.8);
    expect(introFrame(4, 1000).night).toBe(0);
    expect(introFrame(4, 1000).hour).toBeCloseTo(8.2, 1);
    expect(introFrame(0, 100).sink).toBe(0);
  });


});

describe('one-tap metro and rides (QA round 7)', () => {
  const settle = () => { deployed(); g.s.hunters = []; clk.advance(3000, g); if (g.tip) g.dismissTip(); clk.advance(500, g); };
  it('the metro runs in a loop: the mark offers the way out, staying on gets riskier, a tap gets you off at the next station', () => {
    settle();
    const s = g.s;
    if (!CITY[s.d].hasSubway) return;
    const st = grid(s).spots('S')[0], from = s.d;
    s.runner.pos = { ...grid(s).nearestWalkable(st) };
    s.npcs = [];
    g['take']({ kind: 'spot', spot: 'subway', p: st });
    for (let i = 0; i < 400 && !s.travel; i++) { g.tip = null; clk.advance(1000 / 60, g); }
    expect(s.travel?.loop).toBeTruthy();
    // Down there is no view of the city: the camera holds and it goes dark, no compass, no pull-back.
    const cam = { ...g.view.cam }, tw = g.view.tw;
    clk.advance(UNDER_MS / 2, g); expect(g.departFx?.under).toBe(true); expect(g.view.cam).toEqual(cam); expect(g.view.tw).toBe(tw);
    clk.advance(UNDER_MS, g); expect(g.departFx).toBeNull();
    expect(g.mark()).toMatchObject({ on: null, step: { id: 'off' } });
    expect(g.mark()!.step.loss).toBe('Stay on: inspectors on this line');
    // A stop takes 6 real seconds.
    const first = s.travel!.to, frame = () => { g.tip = null; clk.advance(1000 / 60, g); };
    let ms = 0;
    for (const from = s.t; s.t < from + 6; ms += 1000 / 60) frame();
    expect(ms).toBeGreaterThan(2800); expect(ms).toBeLessThan(3200);
    // Pause to think: nothing moves. Get off is the decision, so the clock runs again.
    g.setSpeed(0); const t0 = s.t; clk.advance(1000, g); expect(s.t).toBe(t0);
    g.act(); expect(g.speed).toBe(1); expect(s.travel!.loop!.off).toBe(true);
    expect(g.mark()).toMatchObject({ on: null, going: true, step: { id: 'leaving' } });
    // The train speeds up to the doors, but never jumps.
    const share = () => (s.travel ? (s.t - s.travel.depart) / (s.travel.arrive - s.travel.depart) : 1);
    for (let i = 0, was = share(); i < 1000 && s.travel; i++) { frame(); expect(share() - was).toBeLessThan(0.05); was = share(); }
    expect(s.travel).toBeNull();
    expect(s.d).toBe(first); expect(s.d).not.toBe(from);
    // Coming up is going down backwards: dark for a moment, no flight over the city, and the camera is already on the steps.
    const door = s.onboard!.door, near = () => Math.hypot(g.view.cam.x - (door.x + 0.5) / SCALE, g.view.cam.y - (door.y + 0.5) / SCALE);
    expect(g.arriveFx?.under).toBe(true);
    for (let ms = 0; ms < UP_MS + 60; ms += 1000 / 60) { frame(); expect(near()).toBeLessThan(1); }
    expect(g.arriveFx).toBeNull(); expect(s.onboard).toMatchObject({ phase: 'out' });
  });
});

describe('scout drone (decision 228)', () => {
  const launch = () => {
    deployed(); g.skipTips();
    const s = g.s; s.hunters = []; s.npcs = []; s.ping.next = 1e9;
    s.jokers = ['scout']; upload();
    clk.advance(600, g);
    return s;
  };
  it('the stick flies the drone and you stay where you are; the view zooms out and follows it', () => {
    const s = launch(), at = { ...s.runner.pos }, cam = { ...g.view.cam };
    clk.advance(1500, g);
    const wide = g.view.tw;
    expect(s.scout).toBeTruthy();
    g.steer(1, 0); clk.advance(1500, g);
    expect(dist(s.scout!.at, at)).toBeGreaterThan(5);
    expect(s.runner.pos).toEqual(at);
    expect(Math.hypot(g.view.cam.x - cam.x, g.view.cam.y - cam.y)).toBeGreaterThan(1);
    g.steer(0, 0); g.callDrone(); clk.advance(4000, g);
    expect(wide).toBeLessThan(g.view.tw * 0.8);
  });
  it('lasts 30 real seconds at any speed setting', () => {
    const s = launch();
    g.setSpeed(3); const left = g.droneLeft()!;
    clk.advance(10_000, g);
    expect(left - g.droneLeft()!).toBeCloseTo(10, 0);
    clk.advance(21_000, g);
    expect(s.scout).toBeNull();
    expect(g.droneLeft()).toBeNull();
  });
  it('a tap sends it there, the act key calls it back', () => {
    const s = launch(), at = { ...s.runner.pos };
    g.tap(300, 300);
    expect(s.scout!.to).toBeTruthy();
    clk.advance(800, g);
    expect(dist(s.scout!.at, at)).toBeGreaterThan(1);
    g.act(); clk.advance(50, g);
    expect(s.scout).toBeNull();
    expect(s.runner.pos).toEqual(at);
  });
  it('a push still held when the drone is back does not walk you off', () => {
    const s = launch(), at = { ...s.runner.pos };
    g.steer(1, 0); clk.advance(300, g);
    g.callDrone(); clk.advance(50, g);
    g.steer(1, 0); clk.advance(500, g);
    expect(s.runner.pos).toEqual(at);
  });
  it('the new-day card makes way for the drone and comes again once you are up', () => {
    deployed(true); clk.advance(1500, g); g.skipTips();
    const s = g.s; s.hunters = []; s.npcs = []; s.ping.next = 1e9;
    expect(g.dayCard).toBeTruthy();
    s.jokers = ['scout']; upload();
    clk.advance(3000, g);
    expect(s.scout).toBeTruthy();
    expect(g.dayCard).toBeNull();
    g.callDrone(); clk.advance(3000, g);
    expect(g.dayCard).toBeTruthy();
  });
});
