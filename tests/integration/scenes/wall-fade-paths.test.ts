import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import {
  BODY_COVER,
  BODY_RELEASE,
  boxPoints,
  type FadeTarget,
  TALL_WALL_M,
  wallCoverage,
  wallOutline,
} from '../../../src/rendering/occlusion-fader';
import { isBehindViewer } from '../../../src/rendering/wall-occlusion';

/**
 * Owner, 18/12/2026: a wall turns see-through ONLY while it is drawn over a fighter and its drawn shape really covers part of that fighter's drawn body on
 * screen. Standing behind a wall (north or west of it), beside it, touching it or near it must never fade it on its own. A fighter is walked along all four
 * sides of the house walls (touching them and up to 1.5 m away, past both ends), and after each step every wall piece is checked against exactly that rule,
 * using the stickman's real drawn bones and head.
 */
describe('house walls along walking paths', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a wall fades only while it covers the drawn body, on every side of every wall', async () => {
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
    /** Each wall's opacity one frame before the last: a wall on its way back to solid is not a wall that fades. */
    const before = new Map<unknown, number>();
    const settle = (): void => {
      for (let i = 0; i < 30; i++) {
        if (i === 29) for (const w of walls) before.set(w.node, w.node.alpha);
        scenes.update(1 / 60);
        scenes.render(1, 1 / 60);
      }
    };
    const targets = (scene.occlusion as unknown as { targets: FadeTarget[] }).targets;
    const walls = targets.filter((t) => t.rect && !t.furniture).slice(0, 30);
    const W = HOUSE_FIGHT.widthM;
    const H = HOUSE_FIGHT.heightM;
    const dummyAway = { x: W - 1.5, y: H - 1.5 };
    const people = () =>
      [scene.playerFighter, scene.dummyFighter].map((f) => {
        const body = f.view?.bodyExtentM() ?? { halfW: 0.5, heightM: 1.9, liftM: 0 };
        const feet = { x: f.view?.root.position.x ?? 0, y: f.view?.root.position.y ?? 0 };
        const w = body.halfW * 0.85;
        const bottom = feet.y - body.liftM;
        return {
          x: f.x,
          y: f.y,
          z: f.view?.root.zIndex ?? 0,
          points: f.view?.bodyPoints() ?? [],
          // The box the fader used to test before 18/12/2026, kept here only to find the spots where it went wrong.
          box: { minX: feet.x - w, maxX: feet.x + w, minY: bottom - body.heightM * 0.95, maxY: bottom },
        };
      });

    const wrongFade: string[] = [];
    const missedFade: string[] = [];
    const besideNotHidden: string[] = [];
    let besideSpots = 0;
    let fadedSeen = 0;
    let steps = 0;
    for (const t of walls) {
      const r = t.rect!;
      for (const d of [0.1, 0.4, 0.9, 1.5]) {
        const sides = [
          { a: { x: r.x0 - d, y: r.y0 - d }, b: { x: r.x0 - d, y: r.y1 + d } }, // west
          { a: { x: r.x1 + d, y: r.y0 - d }, b: { x: r.x1 + d, y: r.y1 + d } }, // east
          { a: { x: r.x0 - d, y: r.y0 - d }, b: { x: r.x1 + d, y: r.y0 - d } }, // north
          { a: { x: r.x0 - d, y: r.y1 + d }, b: { x: r.x1 + d, y: r.y1 + d } }, // south
        ];
        for (const s of sides) {
          for (const k of [0, 0.5, 1]) {
            const p = { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k };
            if (p.x < 0.8 || p.y < 0.8 || p.x > W - 0.8 || p.y > H - 0.8) continue;
            scene.playerFighter.placeAt(p);
            scene.dummyFighter.placeAt(dummyAway);
            settle();
            steps++;
            const ps = people();
            const where = `walker at ${scene.playerFighter.x.toFixed(2)},${scene.playerFighter.y.toFixed(2)}`;
            for (const w of walls) {
              if (!w.node.visible) continue;
              const outline = wallOutline(w.rect!, w.wallHeightM ?? TALL_WALL_M);
              const shares = ps.map((q) =>
                !isBehindViewer(w.rect!, q) && w.node.zIndex > q.z ? wallCoverage(outline, q.points) : 0,
              );
              const faded = w.node.alpha < 0.999;
              if (faded) fadedSeen++;
              // (26/12/2026: a figure breathing on the very edge lets go of the wall in the last frames; it is then already returning.)
              const returning = w.node.alpha > before.get(w.node)!;
              if (faded && !returning && !shares.some((c) => c >= BODY_RELEASE))
                wrongFade.push(
                  `${where}: ${JSON.stringify(w.rect)} faded but covers ${shares.map((c) => c.toFixed(2))} of the bodies`,
                );
              if (!faded && shares.some((c) => c >= 0.2))
                missedFade.push(
                  `${where}: ${JSON.stringify(w.rect)} covers ${shares.map((c) => c.toFixed(2))} of a body yet stays solid`,
                );
              // The old fault: the wall covers part of the box round the walker but none of the drawn figure. It must stay solid.
              const me = ps[0]!;
              if (
                !isBehindViewer(w.rect!, me) &&
                w.node.zIndex > me.z &&
                wallCoverage(outline, boxPoints(me.box)) >= 0.05 &&
                shares.every((c) => c === 0)
              ) {
                besideSpots++;
                if (faded)
                  besideNotHidden.push(`${where}: ${JSON.stringify(w.rect)} faded with the figure in plain view`);
              }
            }
          }
        }
      }
    }
    expect(steps).toBeGreaterThan(200);
    expect(fadedSeen, 'walls do fade when a body is really behind them').toBeGreaterThan(0);
    expect(
      besideSpots,
      'the walk passes spots where only the empty space beside the figure is covered',
    ).toBeGreaterThan(0);
    expect(besideNotHidden.slice(0, 5)).toEqual([]);
    expect(wrongFade.slice(0, 5)).toEqual([]);
    expect(missedFade.slice(0, 5)).toEqual([]);
    scenes.clear();
  }, 600_000);

  it('standing on the camera side of a wall, touching it or walking along it, never fades it', async () => {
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
    const targets = (scene.occlusion as unknown as { targets: FadeTarget[] }).targets;
    const walls = targets.filter((t) => t.rect && !t.furniture).slice(0, 30);
    const W = HOUSE_FIGHT.widthM;
    const H = HOUSE_FIGHT.heightM;
    const inFront: string[] = [];
    let probed = 0;
    for (const t of walls) {
      const r = t.rect!;
      const alongX = r.x1 - r.x0 >= r.y1 - r.y0;
      for (const d of [0.1, 0.5, 1.2]) {
        for (const k of [0, 0.25, 0.5, 0.75, 1, 1.15, -0.15]) {
          const p = alongX
            ? { x: r.x0 + (r.x1 - r.x0) * k, y: r.y1 + d }
            : { x: r.x1 + d, y: r.y0 + (r.y1 - r.y0) * k };
          if (p.x < 0.8 || p.y < 0.8 || p.x > W - 0.8 || p.y > H - 0.8) continue;
          scene.playerFighter.placeAt(p);
          scene.dummyFighter.placeAt({ x: W - 1.5, y: H - 1.5 });
          for (let i = 0; i < 30; i++) {
            scenes.update(1 / 60);
            scenes.render(1, 1 / 60);
          }
          // A spot touching the wall can be pushed out the far side by the wall's collision: judge where the walker really ended up.
          if (!isBehindViewer(r, scene.playerFighter)) continue;
          probed++;
          if (t.node.alpha < 0.999)
            inFront.push(
              `${JSON.stringify(r)} faded for a walker at ${scene.playerFighter.x.toFixed(2)},${scene.playerFighter.y.toFixed(2)}`,
            );
        }
      }
    }
    expect(probed).toBeGreaterThan(100);
    expect(inFront.slice(0, 5)).toEqual([]);
    scenes.clear();
  }, 600_000);
});
