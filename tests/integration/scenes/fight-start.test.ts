import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIGHT_INTRO,
  FightArenaScene,
  WARMUP_FADE_S,
  WARMUP_GAP_M,
  WARMUP_RADIUS_M,
} from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 13/11/2026: before the fight the two stand a little apart, facing each other. */
describe('squaring up before the fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [name, arena] of [
    ['office', OFFICE],
    ['training yard', TRAINING_YARD],
  ] as const) {
    it(`${name}: a short distance apart and facing each other through READY... FIGHT!`, async () => {
      const scene = new FightArenaScene(
        arena,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        {
          player: 'inferno',
          opponent: 'rampage',
        },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      scene.startIntro();
      const check = () => {
        const p = scene.playerFighter;
        const o = scene.dummyFighter;
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        // Spec 7.5 (30/11/2026): further apart than any basic melee reach, so nobody is hit the instant FIGHT starts.
        // 7.5 m apart since 02/12/2026 (owner: neither can attack at once; it was 4.5 m).
        expect(d).toBeGreaterThan(7);
        expect(d).toBeLessThan(8);
        // Each faces the other.
        expect((p.aim.x * (o.x - p.x) + p.aim.y * (o.y - p.y)) / d).toBeGreaterThan(0.9);
        expect((o.aim.x * (p.x - o.x) + o.aim.y * (p.y - o.y)) / d).toBeGreaterThan(0.9);
      };
      check();
      for (let i = 0; i < 60; i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
      check(); // still squared up through the countdown
      scenes.clear();
    });
  }
});

/** Owner, 17/12/2026: during 3, 2, 1 the player may walk a little to get ready, but nothing else. */
describe('warming up during the countdown', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('walks inside a small radius, cannot cast or throw an ultimate, and the freedom ends with the countdown', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'rampage',
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    scene.startIntro();
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.1);
    const p = scene.playerFighter;
    const o = scene.dummyFighter;
    const start = { x: p.x, y: p.y };
    const foeStart = { x: o.x, y: o.y };
    intents.setMove('t', { x: 1, y: 0 });
    intents.pressAbility('a1');
    intents.pressAbility('ult');
    intents.pressMelee();
    run(0.5);
    expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeGreaterThan(0.3); // he walks
    expect(p.caster!.cast).toBeNull(); // but casts nothing
    expect(p.combo.attack).toBeNull(); // and does not punch
    run(1.5); // keep pushing: the radius holds him
    expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeLessThanOrEqual(WARMUP_RADIUS_M + 0.15); // the position read lags the clamp by one physics step
    expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeGreaterThan(WARMUP_RADIUS_M - 0.4);
    expect(Math.hypot(o.x - foeStart.x, o.y - foeStart.y)).toBeLessThan(0.05); // the opponent waits
    intents.setMove('t', { x: 0, y: 0 });
    run(2);
    expect(scene.introState).toBeNull();
    intents.setMove('t', { x: 1, y: 0 });
    run(1);
    expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeGreaterThan(WARMUP_RADIUS_M + 0.5); // free once FIGHT has passed
    scenes.clear();
  }, 30_000);

  it('the player and opponent circles keep their distance: close starts shrink them so they never touch', async () => {
    const intents = new PlayerIntents();
    const close = { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 15.5, y: 13 } };
    const scene = new FightArenaScene(close, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
      player: 'inferno',
      opponent: 'rampage',
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    scene.startIntro({ fixedStarts: true });
    const run = (sec: number) => {
      for (let i = 0; i < Math.round(sec / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.1);
    const p = scene.playerFighter;
    const o = scene.dummyFighter;
    const gap = Math.hypot(o.x - p.x, o.y - p.y);
    const start = { x: p.x, y: p.y };
    intents.setMove('t', { x: 1, y: 0 }); // straight at the opponent
    run(1.2);
    const reach = Math.hypot(p.x - start.x, p.y - start.y);
    expect(reach).toBeLessThanOrEqual((gap - WARMUP_GAP_M) / 2 + 0.15); // his circle was shrunk to leave the gap
    expect(Math.hypot(o.x - p.x, o.y - p.y)).toBeGreaterThanOrEqual(WARMUP_GAP_M + 0.8 - 0.15); // still clear of the other circle
    intents.setMove('t', { x: 0, y: 0 });
    scenes.clear();
  }, 30_000);

  it('the Colosseum starts them 16 m apart, level to within a metre, a roomier circle each, and the circles dissolve when combat starts', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'rampage',
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    scene.startIntro();
    const run = (sec: number) => {
      for (let i = 0; i < Math.round(sec / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    const p = scene.playerFighter;
    const o = scene.dummyFighter;
    expect(Math.abs(o.y - p.y)).toBeLessThanOrEqual(1); // level: the opponent stands up to a metre off it, on open floor
    expect(o.x - p.x).toBeGreaterThanOrEqual(15.9); // far apart, on opposite sides of the floor
    expect(p.aim.x).toBeGreaterThan(0.99); // each faces the other
    expect(o.aim.x).toBeLessThan(-0.99);
    expect(WARMUP_RADIUS_M).toBeGreaterThan(2);
    const ring = (scene as unknown as { warmupRing: { geometry: unknown } | null }).warmupRing;
    run(0.2);
    const active = () => (scene as unknown as { warmupFade: unknown }).warmupFade;
    expect(active()).toBeNull(); // still counting down: the circles are the live ones, not dissolving
    intents.setMove('t', { x: 1, y: 0 });
    const left = () => (active() as { leftS: number }).leftS;
    run(FIGHT_INTRO.fightAtS - 0.2 + 0.05); // the count is over: FIGHT is called
    expect(scene.introState?.phase).toBe('fight');
    expect(left()).toBeLessThan(WARMUP_FADE_S); // the circles are dissolving at once, not after the hold...
    run(FIGHT_INTRO.combatAtS - FIGHT_INTRO.fightAtS);
    expect(scene.introState).toBeNull(); // ...combat starts when it always did...
    expect(left()).toBe(0); // ...and they are gone by then
    expect(ring).toBeDefined();
    const x1 = p.x;
    run(1.5);
    expect(p.x - x1).toBeGreaterThan(2); // nothing holds him in any more (the opponent now starts 16 m away and meets him a little sooner, so 2 m rather than 2.5)
    intents.setMove('t', { x: 0, y: 0 });
    scenes.clear();
  }, 30_000);

  it('the countdown makes up time lost to long frames without skipping a number (TD-373)', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'rampage' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    scene.startIntro();
    const phase = () => scene.introState!.phase;
    scene.catchUpCountdown(FIGHT_INTRO.threeAtS + 5); // a long load before "3": it starts at once, at "3"
    expect(phase()).toBe('three');
    scene.catchUpCountdown(0.4);
    expect(scene.introState!.t).toBeCloseTo(FIGHT_INTRO.threeAtS + 0.4, 6);
    scene.catchUpCountdown(5);
    expect(phase()).toBe('two');
    scene.catchUpCountdown(5);
    expect(phase()).toBe('one');
    scene.catchUpCountdown(5);
    expect(phase()).toBe('fight');
    scenes.clear();

    // Online the server's clock runs the countdown, so this device adds nothing to it.
    const online = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'rampage' },
    );
    await scenes.switchTo(() => online);
    online.startIntro({ fixedStarts: true, serverClock: true });
    online.catchUpCountdown(5);
    expect(online.introState!.t).toBe(0);
    scenes.clear();
  }, 30_000);
});
