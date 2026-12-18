import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { type FadeTarget, TALL_WALL_M, wallCoversBox } from '../../../src/rendering/occlusion-fader';
import { iso } from '../../../src/rendering/projection';
import { isBehindViewer } from '../../../src/rendering/wall-occlusion';

/**
 * Owner, 18/12/2026: walking toward, along, right beside or around the corners of a wall must never fade it. A wall may be faded only while a fighter really
 * stands behind it: the wall is in front of them in the draw order AND its drawn shape covers part of their body on screen. Fighters are walked along paths
 * hugging every house wall, and after each step every faded wall is checked against exactly that.
 */
describe('house walls along walking paths', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a faded wall always has a fighter genuinely behind it, on every path hugging the walls', async () => {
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
    const walls = targets.filter((t) => t.rect && !t.furniture);
    const people = () =>
      [scene.playerFighter, scene.dummyFighter].map((f) => {
        const body = f.view?.bodyExtentM() ?? { halfW: 0.5, heightM: 1.9, liftM: 0 };
        const feet = iso(f.x, f.y);
        const w = body.halfW * 0.85;
        const bottom = feet.y - body.liftM;
        return {
          x: f.x,
          y: f.y,
          z: f.view?.root.zIndex ?? 0,
          box: { minX: feet.x - w, maxX: feet.x + w, minY: bottom - body.heightM * 0.95, maxY: bottom },
        };
      });
    const bad: string[] = [];
    let faded = 0;
    const check = (label: string): void => {
      const ps = people();
      for (const t of walls) {
        if (!t.node.visible || t.node.alpha >= 0.999) continue;
        faded++;
        const ok = ps.some(
          (p) =>
            !isBehindViewer(t.rect!, p) &&
            t.node.zIndex > p.z &&
            wallCoversBox(t.rect!, t.wallHeightM ?? TALL_WALL_M, p.box),
        );
        if (!ok) bad.push(`${label}: ${JSON.stringify(t.rect)} faded with nobody behind it`);
      }
    };
    const W = HOUSE_FIGHT.widthM;
    const H = HOUSE_FIGHT.heightM;
    const dummyAway = { x: W - 1.5, y: H - 1.5 };
    // Walk each wall's sides at several offsets (0.1 m = touching, up to 1.5 m), the way a fighter strolls along, toward and past its ends.
    const offsets = [0.1, 0.4, 0.9, 1.5];
    let n = 0;
    for (const t of walls.slice(0, 30)) {
      const r = t.rect!;
      for (const d of offsets) {
        const sides = [
          { a: { x: r.x0 - d, y: r.y0 - d }, b: { x: r.x0 - d, y: r.y1 + d } },
          { a: { x: r.x1 + d, y: r.y0 - d }, b: { x: r.x1 + d, y: r.y1 + d } },
          { a: { x: r.x0 - d, y: r.y0 - d }, b: { x: r.x1 + d, y: r.y0 - d } },
          { a: { x: r.x0 - d, y: r.y1 + d }, b: { x: r.x1 + d, y: r.y1 + d } },
        ];
        for (const s of sides) {
          for (const k of [0, 0.5, 1]) {
            const p = { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k };
            if (p.x < 0.8 || p.y < 0.8 || p.x > W - 0.8 || p.y > H - 0.8) continue;
            scene.playerFighter.placeAt(p);
            scene.dummyFighter.placeAt(dummyAway);
            for (let i = 0; i < 30; i++) {
              scenes.update(1 / 60);
              scenes.render(1, 1 / 60);
            }
            check(`walker at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
            n++;
          }
        }
      }
    }
    // Standing on the camera's side of a wall (south of an east-west one, east of a north-south one), touching it or walking along it, never fades that wall.
    const inFront: string[] = [];
    let probed = 0;
    for (const t of walls.slice(0, 30)) {
      const r = t.rect!;
      const alongX = r.x1 - r.x0 >= r.y1 - r.y0;
      for (const d of [0.1, 0.5, 1.2]) {
        for (const k of [0, 0.25, 0.5, 0.75, 1, 1.15, -0.15]) {
          const p = alongX
            ? { x: r.x0 + (r.x1 - r.x0) * k, y: r.y1 + d }
            : { x: r.x1 + d, y: r.y0 + (r.y1 - r.y0) * k };
          if (p.x < 0.8 || p.y < 0.8 || p.x > W - 0.8 || p.y > H - 0.8) continue;
          scene.playerFighter.placeAt(p);
          scene.dummyFighter.placeAt(dummyAway);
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
    expect(n).toBeGreaterThan(200);
    expect(faded).toBeGreaterThan(0);
    expect(bad.slice(0, 5)).toEqual([]);
    scenes.clear();
  }, 600_000);
});
