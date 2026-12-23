import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { imageAt } from '../../../src/abilities/illusion';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { TUTORIAL_ZONE } from '../../../src/data/arenas/tutorial-zone';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 23/12/2026 (TD-380): the illusion's formation works in every arena, among its walls and furniture. */
const STEP = 1 / 60;
const ARENAS: readonly ArenaLayout[] = [
  TRAINING_YARD,
  TUTORIAL_ZONE,
  COLOSSEUM,
  OFFICE,
  HOUSE_FIGHT,
  TOKYO_STREETS,
  RUINED_CITY,
  CHAIN_CAGE,
];

describe("Illusion Surgery's formation in every arena", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each(ARENAS.map((a) => [a.id, a] as const))(
    '%s: two images, none on the fooled fighter, each as far out as the real one',
    async (_id, arena) => {
      const scene = new FightArenaScene(
        arena,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: 'puncture', opponent: 'inferno', fightBack: false },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const run = (s: number) => {
        for (let i = 0; i < Math.round(s / STEP); i++) {
          scenes.update(STEP);
          scenes.render(1, STEP);
        }
      };
      run(0.2);
      const caster = scene.playerFighter;
      const victim = scene.dummyFighter;
      caster.placeAt({ x: victim.x - 2, y: victim.y });
      run(0.1);
      caster.faceToward(victim.x - caster.x, victim.y - caster.y);
      caster.combatant.stamina = 100;
      caster.caster?.fillMeter();
      const world = scene.abilities!.world;
      scene.abilities!.tryCast(caster, 'ult');
      for (let i = 0; i < 240 && !world.illusionOf(caster.name); i++) run(STEP);
      const ill = world.illusionOf(caster.name)!;
      expect(ill.fakes).toHaveLength(2);
      for (let i = 0; i < 240; i++) {
        run(STEP);
        if (!world.illusionOf(caster.name)) break;
        const real = Math.hypot(caster.x - ill.x, caster.y - ill.y);
        for (const k of ill.fakes) {
          const at = imageAt(ill, caster, k);
          expect(Number.isFinite(at.x) && Number.isFinite(at.y)).toBe(true);
          expect(Math.hypot(at.x - victim.x, at.y - victim.y)).toBeGreaterThan(1.04);
          // As far from the formation's centre as he is, unless eased out off the fooled fighter.
          if (Math.hypot(at.x - ill.vx, at.y - ill.vy) > 1.06)
            expect(Math.hypot(at.x - ill.x, at.y - ill.y)).toBeCloseTo(real, 6);
        }
      }
      scenes.clear();
    },
    60_000,
  );
});
