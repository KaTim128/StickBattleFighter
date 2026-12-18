import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import {
  BODY_RELEASE,
  type FadeTarget,
  furnitureHides,
  TALL_WALL_M,
  wallCoverage,
  wallHides,
  wallOutline,
} from '../../../src/rendering/occlusion-fader';
import { isBehindViewer } from '../../../src/rendering/wall-occlusion';

/**
 * Owner, 17/12/2026: walls were seen going see-through with nobody behind them. In every arena, after fighters have been put in many places and the scene
 * has drawn frames, anything that is faded must be justified by a fighter's body really standing behind it (the same world rules the fader applies); nothing
 * fades from proximity, effects or an unrelated entity.
 */
/** The fighter's drawn body on screen, as the fader tests it. */
const pointsOf = (f: FightArenaScene['playerFighter']) => f.view?.bodyPoints() ?? [];

describe('walls stay opaque unless somebody is behind them (every arena)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const arenas: [string, ArenaLayout][] = [
    ['training yard', TRAINING_YARD],
    ['office', OFFICE],
    ['colosseum', COLOSSEUM],
    ['house', HOUSE_FIGHT],
  ];

  for (const [name, arena] of arenas) {
    it(`${name}: every faded piece has a fighter behind it`, async () => {
      const scene = new FightArenaScene(
        arena,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: 'inferno', opponent: 'training-dummy', difficulty: 'normal', fightBack: false },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const step = (s: number): void => {
        for (let i = 0; i < Math.round(s * 60); i++) {
          scenes.update(1 / 60);
          scenes.render(1, 1 / 60);
        }
      };
      const targets = (scene.occlusion as unknown as { targets: FadeTarget[] }).targets;
      const w = arena.widthM;
      const h = arena.heightM;
      const spots = [
        [0.25, 0.3],
        [0.5, 0.5],
        [0.75, 0.7],
        [0.3, 0.8],
        [0.8, 0.25],
      ] as const;
      let checked = 0;
      let fadedSeen = 0;
      for (const [fx, fy] of spots) {
        scene.playerFighter.placeAt({ x: w * fx, y: h * fy });
        scene.dummyFighter.placeAt({ x: w * (1 - fx), y: h * (1 - fy) });
        step(1.2); // longer than a fade, so what should be solid has settled
        const people = [scene.playerFighter, scene.dummyFighter].map((f) => ({
          x: f.x,
          y: f.y,
          z: f.view?.root.zIndex ?? 0,
          floorM: f.hop.floorM ?? 0,
          points: pointsOf(f),
        }));
        for (const t of targets) {
          if (!t.node.visible || t.node.destroyed) continue;
          checked++;
          if (t.node.alpha >= 0.999) continue;
          fadedSeen++;
          const justified = people.some((p) => {
            if (t.rect)
              return (
                !isBehindViewer(t.rect, p) &&
                t.node.zIndex > p.z &&
                wallCoverage(wallOutline(t.rect, t.wallHeightM ?? TALL_WALL_M), p.points) >= BODY_RELEASE
              );
            if (t.furniture) return furnitureHides(t.furniture, p, p.floorM);
            return false;
          });
          expect(
            justified,
            `${name}: a piece is faded at ${JSON.stringify(people.map((q) => [q.x, q.y]))} with nobody behind it`,
          ).toBe(true);
        }
      }
      expect(checked).toBeGreaterThan(0);
      expect(fadedSeen).toBeGreaterThanOrEqual(0);
      scenes.clear();
    }, 120_000);
  }

  it('house: a wall fades while someone stands hidden behind it and is solid again the moment they step out', async () => {
    const scene = new FightArenaScene(
      HOUSE_FIGHT,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'training-dummy', difficulty: 'normal', fightBack: false },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const step = (sec: number): void => {
      for (let i = 0; i < Math.round(sec * 60); i++) {
        scenes.update(1 / 60);
        scenes.render(1, 1 / 60);
      }
    };
    const targets = (scene.occlusion as unknown as { targets: FadeTarget[] }).targets;
    const walls = targets.filter((t) => t.rect && !t.furniture && (t.wallHeightM ?? TALL_WALL_M) >= 2);
    let proven = 0;
    for (const t of walls.slice(0, 60)) {
      const r = t.rect!;
      // A spot just behind the wall's middle along the camera's line (north-west of it), kept inside the arena.
      const spot = { x: (r.x0 + r.x1) / 2 - 0.8, y: (r.y0 + r.y1) / 2 - 0.8 };
      if (spot.x < 1 || spot.y < 1 || spot.x > HOUSE_FIGHT.widthM - 1 || spot.y > HOUSE_FIGHT.heightM - 1) continue;
      scene.playerFighter.placeAt(spot);
      scene.dummyFighter.placeAt({ x: 2, y: 2 });
      step(0.6);
      const p = scene.playerFighter;
      const outline = wallOutline(r, t.wallHeightM ?? TALL_WALL_M);
      if (!wallHides(outline, pointsOf(p)) || t.node.zIndex <= (p.view?.root.zIndex ?? 0)) continue;
      expect(t.node.alpha, 'a wall drawn over a stickman it really covers fades').toBeLessThan(0.99);
      // Step out far to the north-west, in the open: the wall goes solid again.
      scene.playerFighter.placeAt({ x: spot.x - 6, y: spot.y + 6 });
      step(0.6);
      if (
        wallCoverage(outline, pointsOf(scene.playerFighter)) < BODY_RELEASE &&
        wallCoverage(outline, pointsOf(scene.dummyFighter)) < BODY_RELEASE
      )
        expect(t.node.alpha, 'the same wall is solid once it covers nobody').toBeGreaterThanOrEqual(0.999);
      proven++;
    }
    expect(proven).toBeGreaterThan(0);
    scenes.clear();
  }, 120_000);
});
