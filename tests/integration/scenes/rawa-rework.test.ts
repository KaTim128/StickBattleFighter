import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(player: string) {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number, each?: () => void) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      each?.();
    }
  };
  run(3.5);
  return { scene, scenes, run, p: scene.playerFighter, d: scene.dummyFighter };
}

/** Owner 15/12/2026: Rawa's knee knocks down, Pusaran's last blow knocks down, Belit Akar's vines hold the legs and a jump avoids them. */
describe('Rawa rework (15/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it("Pusaran Sabit's finishing slash knocks the opponent down", async () => {
    const { scene, scenes, run, p, d } = await setup('rawa');
    d.placeAt({ x: p.x + 1.4, y: p.y });
    d.combatant.clearInvulnerability();
    expect(scene.abilities?.tryCast(p, 'a2', { x: d.x, y: d.y })).toBeNull();
    let down = false;
    run(2.2, () => {
      d.combatant.clearInvulnerability();
      if (d.combatant.state === 'knockdown') down = true;
    });
    expect(down).toBe(true);
    scenes.clear();
  }, 60_000);

  it('Jerat Rawa hauls the target in, draws a knee, and the knee floors them', async () => {
    const { scene, scenes, run, p, d } = await setup('rawa');
    d.placeAt({ x: p.x + 5, y: p.y });
    d.combatant.clearInvulnerability();
    expect(scene.abilities?.tryCast(p, 'a3', { x: d.x, y: d.y })).toBeNull();
    let sawKnee = false;
    let down = false;
    run(3, () => {
      const pull = scene.abilities!.world.pullOf(p.name);
      if (pull?.phase === 'strike') sawKnee = true;
      d.combatant.clearInvulnerability();
      if (d.combatant.state === 'knockdown') down = true;
    });
    expect(sawKnee, 'the knee was drawn while the target was held').toBe(true);
    expect(down).toBe(true);
    scenes.clear();
  }, 60_000);

  it('Belit Akar wraps a grounded opponent in vines, and an opponent that jumps in the forming window is missed', async () => {
    const caught = await setup('rawa');
    caught.d.placeAt({ x: caught.p.x + 4, y: caught.p.y });
    expect(caught.scene.abilities?.tryCast(caught.p, 'a4', { x: caught.d.x, y: caught.d.y })).toBeNull();
    let held = false;
    caught.run(2, () => {
      if (caught.d.combatant.trapped) held = true;
    });
    expect(held).toBe(true);
    caught.scenes.clear();

    const jumper = await setup('rawa');
    jumper.d.placeAt({ x: jumper.p.x + 4, y: jumper.p.y });
    expect(jumper.scene.abilities?.tryCast(jumper.p, 'a4', { x: jumper.d.x, y: jumper.d.y })).toBeNull();
    let trapped = false;
    jumper.run(2, () => {
      jumper.d.hop = { heightM: 0.9, verticalSpeedMps: 4 }; // kept in the air through the whole forming and locking window
      if (jumper.d.combatant.trapped) trapped = true;
    });
    expect(trapped).toBe(false);
    jumper.scenes.clear();
  }, 60_000);
});
