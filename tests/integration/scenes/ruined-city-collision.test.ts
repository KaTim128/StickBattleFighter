import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { footprint, kindOf } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup() {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    RUINED_CITY,
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: 'inferno',
      opponent: 'zombie-walker',
      horde: { scale: 1 },
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      each?.();
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.3);
  return { intents, scene, scenes, run };
}

/** Ruined City (owner, 20/12/2026): nobody walks on buildings or scenery; only the designed platforms are climbable. */
describe('Ruined City collision and elevation', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const pushes: readonly {
    name: string;
    from: { x: number; y: number };
    dir: { x: number; y: number };
    seconds?: number;
  }[] = [
    { name: 'north wall (the back buildings)', from: { x: 40, y: 4 }, dir: { x: 0, y: -1 } },
    { name: 'west wall (the left buildings)', from: { x: 4, y: 36 }, dir: { x: -1, y: 0 } },
    { name: 'south shell', from: { x: 56, y: 62 }, dir: { x: 0, y: 1 } },
    { name: 'east shell', from: { x: 103, y: 29 }, dir: { x: 1, y: 0 } },
    { name: 'wrecked car', from: { x: 78, y: 28.5 }, dir: { x: 0, y: 1 }, seconds: 1.2 },
    { name: 'rubble heap', from: { x: 100, y: 35.5 }, dir: { x: 0, y: 1 }, seconds: 1.2 },
    { name: 'tree', from: { x: 26, y: 25 }, dir: { x: 0, y: -1 }, seconds: 1.2 },
  ];

  it.each(pushes)(
    'jumping into the $name never carries a fighter up or past it',
    async ({ from, dir, seconds }) => {
      const { intents, scene, scenes, run } = await setup();
      const p = scene.playerFighter;
      p.placeAt(from);
      run(0.2);
      let best = 0;
      run(seconds ?? 4, () => {
        intents.setMove('t', dir);
        intents.pressJump();
        best = Math.max(best, p.hop.floorM ?? 0);
      });
      intents.setMove('t', { x: 0, y: 0 });
      run(1.5);
      expect(best, 'stood on something it should not').toBeLessThan(0.05);
      expect(p.hop.heightM).toBe(0);
      expect(p.x).toBeGreaterThan(0);
      expect(p.y).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(RUINED_CITY.widthM);
      expect(p.y).toBeLessThan(RUINED_CITY.heightM);
      scenes.clear();
    },
    60_000,
  );

  it('no fighter can walk into the footprint of any solid scenery prop (trailers, wrecks, lamps, signs, trees)', async () => {
    const { intents, scene, scenes, run } = await setup();
    const p = scene.playerFighter;
    const solid = RUINED_CITY.props.filter((q) => {
      const k = kindOf(q.kind);
      return k.solid && k.movable === false && k.climbable === false;
    });
    const trapped: string[] = [];
    for (const q of solid) {
      const { w, d } = footprint(q);
      const x0 = q.x - w / 2;
      const x1 = q.x + w / 2;
      const y0 = q.y - d / 2;
      const y1 = q.y + d / 2;
      // Walk in from the south side (the camera's side, where it would visibly clip).
      const from = { x: q.x, y: y1 + 1.2 };
      if (!(from.y < RUINED_CITY.heightM - 1)) continue;
      p.placeAt(from);
      run(0.1);
      if (Math.abs(p.x - from.x) > 0.5 || Math.abs(p.y - from.y) > 0.5) continue; // the spot is taken by something else
      run(1.2, () => intents.setMove('t', { x: 0, y: -1 }));
      intents.setMove('t', { x: 0, y: 0 });
      const inside = p.x > x0 + 0.05 && p.x < x1 - 0.05 && p.y > y0 + 0.05 && p.y < y1 - 0.05;
      if (inside) trapped.push(`${q.kind} ${q.x},${q.y} -> ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
    }
    expect(trapped).toEqual([]);
    scenes.clear();
  }, 240_000);
});
