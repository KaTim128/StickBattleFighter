import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { AERION_KIT } from '../../../src/data/abilities/aerion';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup() {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'aerion' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(3.5); // past the countdown
  return { scene, scenes, run, intents, p: scene.playerFighter, d: scene.dummyFighter };
}

/** Aerion's Hailing Light (Addendum 4): scripted rise in place, bolts of light inside a circle, damage only where a bolt really lands. */
describe("Aerion's Hailing Light", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('keeps him on the spot while he rises (walk, jump and dodge all refused), then he is back on the ground', async () => {
    const { scene, scenes, run, intents, p, d } = await setup();
    const delivery = AERION_KIT.ult.delivery;
    if (delivery.type !== 'leap') throw new Error('leap');
    d.placeAt({ x: p.x + 6, y: p.y });
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult', { x: d.x, y: d.y })).toBeNull();
    const start = { x: p.x, y: p.y };
    let moved = 0;
    let peak = 0;
    for (let i = 0; i < Math.round((AERION_KIT.ult.castS + delivery.airS + 0.3) / STEP); i++) {
      intents.setMove('keyboard', { x: -1, y: 0.6 });
      if (i % 20 === 0) intents.pressJump();
      if (i % 25 === 0) intents.pressDodge();
      run(STEP);
      moved = Math.max(moved, Math.hypot(p.x - start.x, p.y - start.y));
      peak = Math.max(peak, scene.abilities!.world.liftOf(p.name));
    }
    expect(moved).toBeLessThan(0.05);
    expect(peak).toBeGreaterThan(delivery.peakM * 0.9); // the rise plays
    expect(scene.abilities!.world.liftOf(p.name)).toBe(0);
    scenes.clear();
  }, 60_000);

  it('the circle is centred where it was aimed and a target beyond its edge is never hurt', async () => {
    const { scene, scenes, run, p, d } = await setup();
    const delivery = AERION_KIT.ult.delivery;
    if (delivery.type !== 'leap') throw new Error('leap');
    const centre = { x: p.x + 5, y: p.y };
    d.placeAt({ x: centre.x + delivery.radiusM + 1.5, y: centre.y });
    d.combatant.knockdownImmune = true;
    p.caster!.fillMeter();
    const before = d.combatant.hp;
    scene.abilities?.tryCast(p, 'ult', centre);
    run(AERION_KIT.ult.castS + 0.3); // past the cast: the leap has begun
    expect(scene.abilities!.world.telegraphs[0]!.radiusM).toBe(delivery.radiusM); // the drawn circle is the damage circle
    expect(scene.abilities!.world.telegraphs[0]!.x).toBeCloseTo(centre.x, 1);
    run(delivery.airS + 0.5);
    expect(d.combatant.hp).toBe(before);
    scenes.clear();
  }, 60_000);

  it('hurts a target standing inside, once per bolt that really lands on it, and never above the per-bolt damage', async () => {
    const { scene, scenes, run, p, d } = await setup();
    const delivery = AERION_KIT.ult.delivery;
    if (delivery.type !== 'leap' || !delivery.hail) throw new Error('hail');
    const centre = { x: p.x + 5, y: p.y };
    d.placeAt(centre);
    d.combatant.knockdownImmune = true;
    p.caster!.fillMeter();
    const before = d.combatant.hp;
    // Seed the storm: the same spots every run.
    let seed = 12345;
    (scene.abilities!.world as unknown as { rng: () => number }).rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    scene.abilities?.tryCast(p, 'ult', centre);
    let strikes = 0;
    let last = before;
    for (let i = 0; i < Math.round((AERION_KIT.ult.castS + delivery.airS + 0.5) / STEP); i++) {
      run(STEP);
      if (d.combatant.hp < last) {
        strikes++;
        // Whatever hit him was a bolt of this storm, and he stood inside its circle.
        expect(Math.hypot(d.x - centre.x, d.y - centre.y)).toBeLessThanOrEqual(delivery.radiusM);
        last = d.combatant.hp;
      }
    }
    expect(strikes).toBeGreaterThan(0);
    expect(strikes).toBeLessThanOrEqual(delivery.hail.count);
    expect(before - d.combatant.hp).toBeLessThanOrEqual(strikes * delivery.hail.payload.damage * 2); // critical hits at most double a bolt
    scenes.clear();
  }, 60_000);
});
