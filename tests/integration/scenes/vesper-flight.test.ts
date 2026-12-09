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

  it('is very fast, lasts exactly 6 seconds, and ends on its own', async () => {
    const { scene, scenes, run, p } = await setup();
    p.combatant.stamina = 100;
    expect(scene.abilities?.tryCast(p, 'a3')).toBeNull();
    run(0.5);
    expect(p.buff?.batForm).toBeDefined();
    expect(p.buff?.speedFactor).toBeGreaterThan(1.5);
    expect(p.buff?.durationS).toBe(6);
    run(5.2); // 5.7 s after the cast
    expect(p.buff?.batForm).toBeDefined();
    run(0.9); // 6.6 s: over
    expect(p.buff).toBeNull();
    expect(p.caster?.batForm).toBe(false);
    scenes.clear();
  }, 30_000);

  it('nothing refreshes or extends the flight: the flight button is disabled while a bat', async () => {
    const { scene, scenes, run, p } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(3);
    expect(scene.abilities?.tryCast(p, 'a3')).toBe('disabled');
    const left = p.buff?.leftS ?? 0;
    run(1);
    expect((p.buff?.leftS ?? 0) < left).toBe(true); // keeps counting down
    scenes.clear();
  }, 30_000);

  it('only the two bat abilities work; every other button is disabled and the HUD says so', async () => {
    const { scene, scenes, run, p } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    for (const slot of ['a3', 'a4', 'ult'] as const) expect(scene.abilities?.tryCast(p, slot)).toBe('disabled');
    const hud = scene.abilityHud!;
    expect(hud.meleeDisabled).toBe(true);
    expect(hud.slots.find((s) => s.slot === 'a1')?.name).toBe('Echolocation');
    expect(hud.slots.find((s) => s.slot === 'a2')?.name).toBe('Blood Sucker');
    for (const slot of ['a3', 'a4', 'ult']) expect(hud.slots.find((s) => s.slot === slot)?.disabled).toBe(true);
    for (const slot of ['a1', 'a2']) expect(hud.slots.find((s) => s.slot === slot)?.disabled).toBe(false);
    run(6); // the flight is over: the normal kit is back at once
    const back = scene.abilityHud!;
    expect(back.meleeDisabled).toBe(false);
    expect(back.slots.find((s) => s.slot === 'a1')?.name).toBe('Nightwing Volley');
    expect(back.slots.every((s) => !s.disabled)).toBe(true);
    scenes.clear();
  }, 30_000);

  it('a press on a disabled button through the real input path starts nothing, not even point aiming', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'vesper' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (sec: number) => {
      for (let i = 0; i < Math.round(sec / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    const p = scene.playerFighter;
    run(3.5); // past the countdown
    p.combatant.stamina = 100;
    intents.pressAbility('a3');
    run(0.8);
    expect(p.buff?.batForm).toBeDefined();
    for (const slot of ['a4', 'ult', 'a3'] as const) {
      p.caster!.fillMeter();
      intents.pressAbility(slot);
      run(0.4);
      expect(p.caster?.cast).toBeNull();
      expect((scene as unknown as { pointAim: unknown }).pointAim).toBeNull(); // no targeting mode either
    }
    scenes.clear();
  }, 30_000);

  it('Echolocation pulses a 360 degree ring: only opponents inside are hurt and disoriented for 1.5 s', async () => {
    const { scene, scenes, run, p, d } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    d.placeAt({ x: p.x - 3, y: p.y }); // behind him, inside the ring
    const inside = d.combatant.hp;
    expect(scene.abilities?.tryCast(p, 'a1')).toBeNull();
    run(0.8);
    expect(d.combatant.hp).toBeLessThan(inside);
    expect(d.combatant.disrupted).toBe(true);
    run(1.8);
    expect(d.combatant.disrupted).toBe(false);
    scenes.clear();
  }, 30_000);

  it('Echolocation leaves anyone outside the ring untouched', async () => {
    const { scene, scenes, run, p, d } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    d.placeAt({ x: p.x + 8, y: p.y });
    const outside = d.combatant.hp;
    expect(scene.abilities?.tryCast(p, 'a1')).toBeNull();
    run(0.8);
    expect(p.buff?.batForm).toBeDefined(); // still a bat: it was the pulse that was cast
    expect(d.combatant.hp).toBe(outside);
    expect(d.combatant.disrupted).toBe(false);
    scenes.clear();
  }, 30_000);

  it('Blood Sucker heals half of the damage it really does, nothing on a miss, never above the maximum', async () => {
    const { scene, scenes, run, p, d } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    p.combatant.hp = p.combatant.stats.maxHp * 0.5;
    d.placeAt({ x: p.x + 9, y: p.y }); // far away: a miss
    p.faceToward(1, 0);
    const missHp = p.combatant.hp;
    const foe0 = d.combatant.hp;
    expect(scene.abilities?.tryCast(p, 'a2')).toBeNull();
    run(0.8);
    expect(d.combatant.hp).toBe(foe0);
    expect(p.combatant.hp).toBeLessThanOrEqual(missHp); // no healing
    run(3);
    d.placeAt({ x: p.x + 0.9, y: p.y }); // touching
    p.faceToward(1, 0);
    p.combatant.stamina = 100;
    const before = p.combatant.hp;
    const foe1 = d.combatant.hp;
    expect(scene.abilities?.tryCast(p, 'a2')).toBeNull();
    run(0.8);
    const dealt = foe1 - d.combatant.hp;
    expect(dealt).toBeGreaterThan(0);
    expect(p.combatant.hp - before).toBeCloseTo(dealt * 0.5, 0);
    // At full health nothing is gained past the maximum.
    run(3);
    p.combatant.hp = p.combatant.stats.maxHp;
    p.combatant.stamina = 100;
    d.placeAt({ x: p.x + 0.9, y: p.y });
    p.faceToward(1, 0);
    scene.abilities?.tryCast(p, 'a2');
    run(0.8);
    expect(p.combatant.hp).toBeLessThanOrEqual(p.combatant.stats.maxHp);
    scenes.clear();
  }, 30_000);

  it('one blow that gets through turns him back at once', async () => {
    const { scene, scenes, run, hit, p, d } = await setup();
    p.combatant.stamina = 100;
    scene.abilities?.tryCast(p, 'a3');
    run(0.5);
    expect(hit(d, p, 20)).toBe(true);
    run(0.2);
    expect(p.buff).toBeNull(); // back to a stickman at once
    expect(p.caster?.batForm).toBe(false);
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
