import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/**
 * Owner, 15/12/2026: a computer fighter sometimes threw a directional ability behind itself while its foe stood in front. The aim was
 * read once when the cast began (with a lead that could carry it past the caster); now it follows the foe's real position through the wind-up.
 */
describe('AI aims its abilities at the foe', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const fighter of ['inferno', 'voltar', 'aerion', 'gunsmith']) {
    it(`${fighter}: while an ability winds up, its aim never points away from a foe that keeps moving around it`, async () => {
      const scene = new FightArenaScene(
        { ...TRAINING_YARD, playerStart: { x: 14, y: 13 }, dummyStart: { x: 18, y: 13 } },
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: 'inferno', opponent: fighter, fightBack: true, difficulty: 'expert' },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const ai = scene.dummyFighter;
      const overrides = (scene as unknown as { abilities: { aimOverrides: Map<string, { x: number; y: number }> } })
        .abilities.aimOverrides;
      let checked = 0;
      let worst = 1;
      for (let i = 0; i < 60 * 40; i++) {
        // The foe circles the AI at 4 m, a quarter turn every 0.4 s: every cast starts with the foe somewhere else by its release.
        if (i % 24 === 0) {
          const a = (i / 24) * (Math.PI / 2);
          scene.playerFighter.placeAt({ x: ai.x + Math.cos(a) * 4, y: ai.y + Math.sin(a) * 4 });
        }
        scenes.update(STEP);
        scenes.render(1, STEP);
        const cast = ai.caster?.cast;
        const at = overrides.get(ai.name);
        if (i % 24 === 0) continue; // the frame the foe is set down: bodies sync a step later
        if (!cast || cast.phase !== 'windup' || !at || cast.def.delivery.type === 'beam') continue;
        if (cast.def.delivery.type === 'projectile' && cast.def.delivery.chargeAim) continue;
        const fx = scene.playerFighter.x - ai.x;
        const fy = scene.playerFighter.y - ai.y;
        const ax = at.x - ai.x;
        const ay = at.y - ai.y;
        const cos = (fx * ax + fy * ay) / (Math.hypot(fx, fy) * Math.hypot(ax, ay) || 1);
        worst = Math.min(worst, cos);
        checked++;
      }
      expect(checked, 'the AI cast something aimed').toBeGreaterThan(5);
      expect(worst, 'its aim stays on the foe').toBeGreaterThan(0.5);
      scenes.clear();
    }, 120_000);
  }
});
