import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
type Strike = {
  damage: number;
  heavy: boolean;
  knockbackMps: number;
  dir: { x: number; y: number };
  melee: boolean;
  impact: string;
};
const strike = (damage: number): Strike => ({
  damage,
  heavy: false,
  knockbackMps: 0,
  dir: { x: 1, y: 0 },
  melee: true,
  impact: 'knuckle-light',
});

async function setup() {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'vesper' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.3);
  const hit = (a: FighterEntity, t: FighterEntity, dmg: number) =>
    (scene as unknown as { applyStrike(a: FighterEntity, t: FighterEntity, s: Strike): boolean }).applyStrike(
      a,
      t,
      strike(dmg),
    );
  return { scene, scenes, run, hit, p: scene.playerFighter, d: scene.dummyFighter };
}

/** Vesper's Umbral Flight (owner, 02/12/2026, TD-184). */
describe("Vesper's bat form", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is very fast, lasts 5 seconds, and ends on its own', async () => {
    const { scene, scenes, run, p } = await setup();
    p.combatant.stamina = 100;
    expect(scene.abilities?.tryCast(p, 'a3')).toBeNull();
    run(0.5);
    expect(p.buff?.batForm).toBeDefined();
    expect(p.buff?.speedFactor).toBeGreaterThan(1.5);
    run(5.2);
    expect(p.buff).toBeNull();
    scenes.clear();
  }, 30_000);

  it('absorbs the damage he really deals, but never more than a fifth of his health per flight', async () => {
    const { scene, scenes, run, hit, p, d } = await setup();
    p.combatant.stamina = 100;
    p.combatant.hp = p.combatant.stats.maxHp * 0.3;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    const before = p.combatant.hp;
    const foeBefore = d.combatant.hp;
    hit(p, d, 40);
    const dealt = foeBefore - d.combatant.hp;
    expect(dealt).toBeGreaterThan(0);
    expect(p.combatant.hp - before).toBeCloseTo(dealt, 0); // all of what it really took comes back
    for (let i = 0; i < 10; i++) hit(p, d, 60);
    const gained = p.combatant.hp - before;
    expect(gained).toBeLessThanOrEqual(p.combatant.stats.maxHp * 0.2 + 0.01); // the flight's cap
    expect(gained).toBeGreaterThan(p.combatant.stats.maxHp * 0.19);
    scenes.clear();
  }, 30_000);

  it('cannot cast abilities in bat form, and one blow that gets through turns him back', async () => {
    const { scene, scenes, run, hit, p, d } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    expect(scene.abilities?.tryCast(p, 'a1')).not.toBeNull(); // only bites in bat form
    expect(hit(d, p, 20)).toBe(true);
    run(0.2);
    expect(p.buff).toBeNull(); // back to a stickman at once
    expect(p.absorbS).toBe(0);
    scenes.clear();
  }, 30_000);

  it('a bat has no hands: it drops what it was carrying and cannot lift or throw furniture (owner, 08/12/2026)', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      {
        ...TRAINING_YARD,
        props: [{ kind: 'office-chair', x: 13.6, y: 13 }],
        playerStart: { x: 13, y: 13 },
        dummyStart: { x: 20, y: 13 },
      } as never,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'vesper' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    const p = scene.playerFighter;
    run(0.3);
    intents.interactPress();
    run(STEP * 2);
    intents.interactRelease();
    run(1.5); // lifted
    expect(p.carrying).not.toBeNull();
    p.combatant.stamina = 100;
    expect(scene.abilities?.tryCast(p, 'a3')).toBeNull(); // turns into a bat
    run(0.5);
    expect(p.buff?.batForm).toBeDefined();
    expect(p.carrying).toBeNull(); // dropped
    intents.interactPress(); // and cannot pick it up again as a bat
    run(STEP * 2);
    intents.interactRelease();
    run(1);
    expect(p.carrying).toBeNull();
    scenes.clear();
  }, 30_000);
});
