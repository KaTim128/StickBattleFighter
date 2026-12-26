import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { SHAOLIN_GARDEN } from '../../../src/data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { TUTORIAL_ZONE } from '../../../src/data/arenas/tutorial-zone';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 23/12/2026 (TD-381): the images get about every arena, among its walls and furniture, without getting stuck. */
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
  SHAOLIN_GARDEN,
];

describe('the images of Grand Illusion in every arena', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each(ARENAS.map((a) => [a.id, a] as const))(
    '%s: they spread out, stay where a body could be and keep moving',
    async (_id, arena) => {
      const scene = new FightArenaScene(
        arena,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: 'magix', opponent: 'inferno', fightBack: false },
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
      caster.combatant.stamina = 100;
      caster.caster?.fillMeter();
      const abilities = scene.abilities!;
      let s = 11;
      (abilities.world as unknown as { rng: () => number }).rng = () => {
        s = (s * 48271) % 2147483647;
        return s / 2147483647;
      };
      abilities.tryCast(caster, 'ult');
      for (let i = 0; i < 60 && !abilities.world.illusionOf(caster.name); i++) run(STEP);
      const ill = abilities.world.illusionOf(caster.name)!;
      expect(ill.figures.length).toBeGreaterThanOrEqual(9);
      const travelled = new Map<number, number>();
      let bad = 0;
      for (let i = 0; i < 7 / STEP; i++) {
        const before = new Map(ill.figures.map((d) => [d.id, { x: d.x, y: d.y }]));
        run(STEP);
        for (const d of ill.figures) {
          // The two that split from him start on his own spot.
          if (d.ageS > 1 && !abilities.imageSpot(d)) bad++;
          const was = before.get(d.id);
          if (was) travelled.set(d.id, (travelled.get(d.id) ?? 0) + Math.hypot(d.x - was.x, d.y - was.y));
        }
      }
      expect(bad).toBe(0);
      const old = ill.figures.filter((d) => d.ageS > 5);
      expect(old.filter((d) => (travelled.get(d.id) ?? 0) < 1.5).length).toBeLessThanOrEqual(1);
      scenes.clear();
    },
    90_000,
  );
});
