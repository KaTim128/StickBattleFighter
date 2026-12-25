import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import type { PropPlacement } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const at = { x: 15, y: 13 };

/** Prismor at `at` behind a wall that faces +x, and `foe` on the other side of it. */
async function behindWall(foe: string, props: PropPlacement[] = [], foeX = at.x + 3.4) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'prismor', opponent: foe },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const p = scene.playerFighter;
  const o = scene.dummyFighter;
  const abilities = (scene as unknown as { abilities: NonNullable<FightArenaScene['abilities']> }).abilities;
  scene.playerFighter.placeAt(at);
  o.placeAt({ x: foeX, y: at.y });
  (scene as unknown as { controlAi: () => void }).controlAi = () => {}; // only what the test throws
  const raise = () => abilities.world.release(p.name, p.caster!.def('a4'), { x: at.x + 5, y: at.y }, abilities);
  return { scene, scenes, p, o, abilities, raise };
}

describe("nothing gets through Prismor's crystal wall (owner, 26/12/2026)", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('has no hole where furniture stands: every block of the arc is there', async () => {
    const { scenes, abilities, raise } = await behindWall('inferno', [
      { kind: 'crate', x: 17.4, y: 13 },
      { kind: 'pillar', x: 17, y: 14.4 },
    ]);
    raise();
    const wall = abilities.world.crystalWalls.walls[0]!;
    expect(wall.pieces.length).toBe(wall.spec.segments);
    scenes.clear();
  });

  it('parts the two sides all along its arc, and leaves the way round its ends open', async () => {
    const { scenes, abilities, raise } = await behindWall('inferno');
    raise();
    const walls = abilities.world.crystalWalls;
    for (let a = -1; a <= 1; a += 0.05)
      expect(walls.parts(at, { x: at.x - 0.8 + Math.cos(a) * 5, y: at.y + Math.sin(a) * 5 })).toBe(true);
    expect(walls.parts(at, { x: at.x - 3, y: at.y })).toBe(false);
    expect(walls.parts(at, { x: at.x - 0.5, y: at.y + 5 })).toBe(false);
    scenes.clear();
  });

  const fighters = playableFighters(BUILT_IN_LIBRARY).map((c) => c.id);
  /** What `id`'s abilities do to him from the far side, one ability at a time. */
  async function reaching(id: string, wall: boolean): Promise<string[]> {
    const reached: string[] = [];
    for (const slot of ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const) {
      const { scene, scenes, p, o, abilities, raise } = await behindWall(id);
      if (wall) raise();
      for (let i = 0; i < 10; i++) scenes.update(STEP);
      const def = o.caster!.kit[slot];
      if (!def) continue;
      const before = p.combatant.healthLost;
      abilities.world.release(o.name, def, { x: p.x, y: p.y }, abilities);
      for (let i = 0; i < 170; i++) {
        // Held where they stand, so what is measured is reach, not a walk round the end.
        p.placeAt(at);
        o.placeAt({ x: at.x + 3.4, y: at.y });
        scenes.update(STEP);
        if (wall && !abilities.world.crystalWalls.walls.length) break;
      }
      // Creatures raised on his own side of it, or that walk round its end, may still fight him.
      const minions = (scene as unknown as { fighters: { summon?: unknown }[] }).fighters.some((f) => f.summon);
      const c = p.combatant;
      if (minions) continue;
      if (c.healthLost > before) reached.push(`${slot} ${def.id} -${Math.round(c.healthLost - before)}`);
      else if (c.stunned || c.trapped || c.state === 'knockdown') reached.push(`${slot} ${def.id} ${c.state}`);
      scenes.clear();
    }
    return reached;
  }

  it('the same abilities do reach him with no wall there', async () => {
    expect((await reaching('inferno', false)).length).toBeGreaterThan(2);
  }, 60_000);

  it.each(fighters)(
    '%s: no ability reaches him through it',
    async (id) => {
      expect(await reaching(id, true)).toEqual([]);
    },
    60_000,
  );
});
