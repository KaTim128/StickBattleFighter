import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { VESPER_KIT } from '../../../src/data/abilities/vesper';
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
  return { scene, scenes, run, intents, p: scene.playerFighter, d: scene.dummyFighter };
}

/** Vesper's Bat Tempest (Addendum 3.1): stationary, four alternating swings, four independent wide swarms. */
describe("Vesper's Bat Tempest", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is four swarms released 0.3 s apart, each its own projectile with its own damage, and nothing else moves him', async () => {
    const { scene, scenes, run, intents, p, d } = await setup();
    expect(VESPER_KIT.ult.delivery).toMatchObject({ type: 'projectile', burst: { count: 4, gapS: 0.3 } });
    d.placeAt({ x: p.x + 20, y: p.y }); // out of range: no hit-stop to stretch the gaps, the swarms fly straight
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult')).toBeNull();
    const start = { x: p.x, y: p.y };
    const seen: number[] = [];
    const known = new Set<object>();
    let maxAlive = 0;
    let moved = 0;
    for (let i = 0; i < Math.round(2.4 / STEP); i++) {
      // Every movement pathway is pressed throughout: walking, jumping and dodging must all be refused.
      intents.setMove('keyboard', { x: -1, y: 0.4 });
      if (i % 20 === 0) intents.pressJump();
      if (i % 25 === 0) intents.pressDodge();
      run(STEP);
      if (p.caster?.cast) moved = Math.max(moved, Math.hypot(p.x - start.x, p.y - start.y)); // for as long as the ultimate runs
      const alive = scene.abilities!.world.projectiles.filter((q) => q.def.id === 'batTempest');
      maxAlive = Math.max(maxAlive, alive.length);
      for (const q of alive)
        if (!known.has(q)) {
          known.add(q);
          seen.push(i * STEP);
        } // each swarm is a projectile of its own
    }
    expect(moved).toBeLessThan(0.05); // completely stationary for the whole ultimate
    expect(seen).toHaveLength(4);
    for (let k = 1; k < 4; k++) expect(seen[k]! - seen[k - 1]!).toBeGreaterThan(0.25); // distinct, readable releases
    for (let k = 1; k < 4; k++) expect(seen[k]! - seen[k - 1]!).toBeLessThan(0.4);
    expect(maxAlive).toBeGreaterThanOrEqual(2); // separate projectiles in flight at once, not one combined cloud
    scenes.clear();
  }, 60_000);

  it('hurts only on real contact: damage never lands unless a swarm is inside its radius, and a far target is untouched', async () => {
    const { scene, scenes, run, p, d } = await setup();
    const radius = (VESPER_KIT.ult.delivery as { radiusM: number }).radiusM;
    expect(radius).toBeGreaterThanOrEqual(1.4); // much wider than the old single bolt
    d.placeAt({ x: p.x + 6, y: p.y + 0.5 });
    p.caster!.fillMeter();
    scene.abilities?.tryCast(p, 'ult');
    let hp = d.combatant.hp;
    let landed = 0;
    for (let i = 0; i < Math.round(3 / STEP); i++) {
      const before = scene
        .abilities!.world.projectiles.filter((q) => q.def.id === 'batTempest')
        .map((q) => ({ x: q.x, y: q.y }));
      run(STEP);
      const after = scene
        .abilities!.world.projectiles.filter((q) => q.def.id === 'batTempest')
        .map((q) => ({ x: q.x, y: q.y }));
      if (d.combatant.hp < hp) {
        landed++;
        const near = [...before, ...after].some((q) => Math.hypot(q.x - d.x, q.y - d.y) <= radius + 0.6 + 0.5);
        expect(near).toBe(true); // a swarm was really on top of him
      }
      hp = d.combatant.hp;
    }
    expect(landed).toBeGreaterThanOrEqual(2); // separate damage events, one per swarm
    expect(1000 - d.combatant.hp).toBeLessThanOrEqual(4 * 40 * 2); // four swarms of 40, each at most doubled by a critical hit
    // Out of range (beyond 12 m) nothing reaches him.
    const far = await setup();
    far.d.placeAt({ x: far.p.x + 15, y: far.p.y });
    far.p.caster!.fillMeter();
    const foe = far.d.combatant.hp;
    far.scene.abilities?.tryCast(far.p, 'ult');
    far.run(3);
    expect(far.d.combatant.hp).toBe(foe);
    far.scenes.clear();
    scenes.clear();
  }, 60_000);

  it('the first swarm lands for the listed damage and no more than once', async () => {
    const { scene, scenes, p, d } = await setup();
    d.placeAt({ x: p.x + 5, y: p.y });
    d.combatant.knockdownImmune = true;
    p.caster!.fillMeter();
    const before = d.combatant.hp;
    scene.abilities?.tryCast(p, 'ult');
    let first = 0;
    for (let i = 0; i < Math.round(1.2 / STEP) && first === 0; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      first = before - d.combatant.hp;
    }
    expect(first).toBeGreaterThan(25);
    expect(first).toBeLessThanOrEqual(40 * 2); // 40, doubled at most by a critical hit
    scenes.clear();
  }, 60_000);
});
