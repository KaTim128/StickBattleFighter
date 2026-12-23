import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import type { ArenaProps } from '../../../src/environment/arena-props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Nobody ends up inside a solid (owner, 21/12/2026: Vesper and Titan stood inside the parked car in Tokyo Streets). Two AI fighters fight beside the cars for a
 * long time; every step, each fighter's feet must be outside every standing solid prop's footprint (less a small skin) unless the fighter is up on top of it.
 */
const STEP = 1 / 60;
/** How far into a solid a fighter's centre may be, metres: the foot radius is the fighter's own skin, so the centre may not cross the face. */
const SKIN_M = 0.04;

/** The fight rolls dice (crits, AI choices): a fixed seed makes each of these fights the same one every run. */
function seedRandom(seed: number): void {
  let s = seed;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

describe('fighters never end up inside a solid prop', () => {
  vi.setConfig({ testTimeout: 240_000 });
  beforeAll(async () => {
    await initPhysics();
  });

  async function fight(
    a: string,
    b: string,
    layout: ArenaLayout,
    seconds: number,
    seed = 1,
  ): Promise<{ worst: number; where: string }> {
    seedRandom(seed);
    const scene = new FightArenaScene(
      layout,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: a, opponent: b, match: { spectate: true } },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const props = (scene as unknown as { props: ArenaProps }).props;
    let worst = 0;
    let where = '';
    for (let i = 0; i < seconds * 60; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      for (const f of [scene.playerFighter, scene.dummyFighter]) {
        if (f.combatant.hp <= 0) continue;
        for (const p of props.props) {
          if (!p.body || p.broken || p.phased || p.held || !p.kind.solid) continue;
          // Only a prop standing still counts: one being carried, thrown or tumbling is meant to move through the space round its holder, and a turned
          // piece is not the axis-aligned box the footprint describes.
          const v = p.body.linvel();
          if (p.toppled || Math.hypot(v.x, v.y) > 0.15 || Math.abs(p.body.rotation()) > 0.05) continue;
          const r = p.rect;
          const top = p.size.h;
          // On top of it (standing or jumping above its top) is not inside it.
          if (f.hop.heightM >= top - 0.05 || (f.hop.floorM ?? 0) >= top - 0.05) continue;
          const dx = Math.min(f.x - r.x0, r.x1 - f.x);
          const dy = Math.min(f.y - r.y0, r.y1 - f.y);
          if (dx > 0 && dy > 0) {
            const depth = Math.min(dx, dy);
            if (depth > worst) {
              worst = depth;
              where = `${p.kind.label} t=${(i / 60).toFixed(1)}s ${f.name} at ${f.x.toFixed(2)},${f.y.toFixed(2)}`;
            }
          }
        }
      }
    }
    return { worst, where };
  }

  /** The two cars with both fighters starting right beside them. */
  const beside = (): ArenaLayout => ({
    ...TOKYO_STREETS,
    playerStart: { x: 17.2, y: 8.6 },
    dummyStart: { x: 22.8, y: 8.6 },
  });

  for (const [a, b] of [
    ['vesper', 'titan'],
    ['rampage', 'vesper'],
    ['inferno', 'goliath'],
  ] as const)
    it(`${a} against ${b}, fighting beside the parked car, never gets inside it`, async () => {
      const { worst, where } = await fight(a, b, beside(), 70);
      expect(worst, where).toBeLessThanOrEqual(SKIN_M);
    });

  /** Seed 3: Titan was knocked down holding a sign board, which landed on them (5 cm inside it). */
  it('an object dropped by a knocked-down carrier lands beside them', async () => {
    const { worst, where } = await fight('rampage', 'vesper', beside(), 25, 3);
    expect(worst, where).toBeLessThanOrEqual(SKIN_M);
  });

  /** The clash lock-up glides both fighters to a midpoint spot; with a car beside them that spot used to be inside it. */
  it('a clash started right against the parked car locks up clear of it', async () => {
    const scene = new FightArenaScene(
      beside(),
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'vesper', opponent: 'titan', match: { spectate: true } },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const props = (scene as unknown as { props: ArenaProps }).props;
    for (let i = 0; i < 30; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const car = props.props.find((p) => p.kind.solid && p.size.w > 3);
    expect(car).toBeDefined();
    const r = car!.rect;
    // One fighter each side of the car's south face, so their midpoint is inside it.
    scene.playerFighter.placeAt({ x: (r.x0 + r.x1) / 2 - 0.7, y: r.y1 + 0.4 });
    scene.dummyFighter.placeAt({ x: (r.x0 + r.x1) / 2 + 0.7, y: r.y0 - 0.4 });
    scene.clashes.start(scene.playerFighter, scene.dummyFighter);
    // Both lock-up spots, not just where the fighters end up after the solver pushed them out, must be clear of the car.
    const spots = (scene.clashes as unknown as { spots: { a: { x: number; y: number }; b: { x: number; y: number } } })
      .spots;
    for (const at of [spots.a, spots.b]) {
      const inside = Math.min(at.x - r.x0, r.x1 - at.x, at.y - r.y0, r.y1 - at.y);
      expect(inside, `spot ${at.x.toFixed(2)},${at.y.toFixed(2)}`).toBeLessThanOrEqual(0);
    }
    for (let i = 0; i < 90; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      for (const f of [scene.playerFighter, scene.dummyFighter]) {
        const inside = Math.min(f.x - r.x0, r.x1 - f.x, f.y - r.y0, r.y1 - f.y);
        expect(inside, `${f.name} at ${f.x.toFixed(2)},${f.y.toFixed(2)}`).toBeLessThanOrEqual(SKIN_M);
      }
    }
    scenes.clear();
  });
});
