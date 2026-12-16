import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 16/12/2026: an AI Shroud keeps away while Death Mark charges, then spends it on the best blow for the moment. */
describe('AI Shroud and Death Mark in the real scene', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('charges the mark at a distance without breaking it, then lands a tripled blow', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 10, y: 13 }, dummyStart: { x: 14, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'training-dummy',
        opponent: 'shroud',
        loadouts: { opponent: { equipped: ['bloodfade', 'deathMark', 'behindYou', 'rendingFlurry'] } },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const shroud = scene.dummyFighter;
    const foe = scene.playerFighter;
    foe.combatant.knockdownImmune = true;
    for (let i = 0; i < 3.5 * 60; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    shroud.combatant.stamina = 100;
    // He is an AI and may be mid-action: cast it the first moment he can.
    let cast = false;
    for (let i = 0; i < 4 * 60 && !cast; i++) {
      cast = scene.abilities?.tryCast(shroud, 'a2', { x: foe.x, y: foe.y }) === null;
      if (!cast) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    }
    expect(cast).toBe(true);
    let stalked = false;
    let ready = false;
    let nearest = 99;
    const hp0 = foe.combatant.hp;
    let tripled = false;
    for (let i = 0; i < 14 * 60; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      foe.combatant.clearInvulnerability();
      const m = scene.abilities?.world.markOf(shroud.name);
      if (m?.phase === 'stalk') {
        stalked = true;
        // He may have been in the foe's face when he started it; once he has had a moment to back off, he stays off.
        if (m.ageS > 1.6) nearest = Math.min(nearest, Math.hypot(foe.x - shroud.x, foe.y - shroud.y));
      }
      if (m?.phase === 'ready') ready = true;
      if (ready && !m && hp0 - foe.combatant.hp > 60) tripled = true;
    }
    expect(stalked).toBe(true);
    expect(ready, 'the stalk was never broken: he kept away from the foe the whole time').toBe(true);
    expect(nearest).toBeGreaterThan(4);
    expect(tripled, 'the ready mark was spent on a landed blow that hit far harder than a normal one').toBe(true);
    scenes.clear();
  }, 90_000);
});
