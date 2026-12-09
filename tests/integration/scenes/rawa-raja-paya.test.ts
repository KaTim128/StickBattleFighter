import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { RAWA_KIT } from '../../../src/data/abilities/rawa';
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
    { player: 'rawa' },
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

/** Rawa's Raja Paya (Addendum 5): planted for the whole ability, roots spread outward, only fighters they reached are swept. */
describe("Rawa's Raja Paya", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('keeps him planted through the cast, the root growth and the sweep, whatever the player presses', async () => {
    const { scene, scenes, run, intents, p, d } = await setup();
    const delivery = RAWA_KIT.ult.delivery;
    if (delivery.type !== 'nova') throw new Error('nova');
    d.placeAt({ x: p.x + 4, y: p.y });
    p.caster!.fillMeter();
    expect(scene.abilities?.tryCast(p, 'ult', { x: d.x, y: d.y })).toBeNull();
    const start = { x: p.x, y: p.y };
    let moved = 0;
    for (let i = 0; i < Math.round((RAWA_KIT.ult.castS + delivery.telegraphS + 0.3) / STEP); i++) {
      intents.setMove('keyboard', { x: -1, y: 0.5 });
      if (i % 30 === 0) intents.pressDodge();
      run(STEP);
      moved = Math.max(moved, Math.hypot(p.x - start.x, p.y - start.y));
    }
    expect(moved).toBeLessThan(0.05);
    scenes.clear();
  }, 60_000);

  it('grips and sweeps a foe the roots reach, and leaves one beyond the radius untouched', async () => {
    const { scene, scenes, run, p, d } = await setup();
    const delivery = RAWA_KIT.ult.delivery;
    if (delivery.type !== 'nova') throw new Error('nova');
    d.combatant.knockdownImmune = true;
    d.placeAt({ x: p.x + 3, y: p.y });
    p.caster!.fillMeter();
    const before = d.combatant.hp;
    scene.abilities?.tryCast(p, 'ult', { x: d.x, y: d.y });
    run(RAWA_KIT.ult.castS + delivery.telegraphS + 0.6);
    expect(d.combatant.hp).toBeLessThan(before); // inside R: gripped, then swept
    scenes.clear();
  }, 60_000);

  it('a foe beyond the radius takes nothing', async () => {
    const { scene, scenes, run, p, d } = await setup();
    const delivery = RAWA_KIT.ult.delivery;
    if (delivery.type !== 'nova') throw new Error('nova');
    d.combatant.knockdownImmune = true;
    d.placeAt({ x: p.x + delivery.radiusM + 1.5, y: p.y });
    p.caster!.fillMeter();
    const before = d.combatant.hp;
    scene.abilities?.tryCast(p, 'ult', { x: d.x, y: d.y });
    run(RAWA_KIT.ult.castS + delivery.telegraphS + 0.6);
    expect(d.combatant.hp).toBe(before);
    scenes.clear();
  }, 60_000);
});
