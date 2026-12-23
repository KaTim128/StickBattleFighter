import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { PlayerIntents } from '../../../src/input/intents';
import { withOnlineStarts } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** The Chain Cage (owner brief 22/12/2026 section 13): small and square, closed on all sides, followed by the camera like any arena, and fair to start in. */
const STEP = 1 / 60;

describe('Chain Cage', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is square and much smaller than a standard arena, with mirrored starts', () => {
    expect(CHAIN_CAGE.widthM).toBe(CHAIN_CAGE.heightM);
    expect(CHAIN_CAGE.widthM).toBeLessThan(TOKYO_STREETS.heightM);
    expect(CHAIN_CAGE.playerStart.x + CHAIN_CAGE.dummyStart.x).toBe(CHAIN_CAGE.widthM);
    const online = withOnlineStarts(CHAIN_CAGE);
    expect(online.playerStart.x + online.dummyStart.x).toBe(CHAIN_CAGE.widthM);
    expect(online.squadStarts!.player.x + online.squadStarts!.foe.x).toBe(CHAIN_CAGE.widthM);
  });

  it('holds a fighter inside on every side', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      CHAIN_CAGE,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'training-dummy',
        fightBack: false,
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (const dir of [
      { x: -1, y: 0 },
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ]) {
      intents.setMove('keyboard', dir);
      for (let i = 0; i < 300; i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
      const { x, y } = scene.playerFighter;
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(CHAIN_CAGE.widthM);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(CHAIN_CAGE.heightM);
    }
    scenes.clear();
  }, 60_000);
});

/** Owner, 23/12/2026: the camera stays in on the fighters; it no longer frames the whole venue. */
describe('Chain Cage camera', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  it('is far closer than a fit of the whole venue', async () => {
    const scene = new FightArenaScene(
      CHAIN_CAGE,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'training-dummy', fightBack: false },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 240; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const inner = scene as unknown as { cameraState: { scale: number }; viewBounds(): { minY: number; maxY: number } };
    const b = inner.viewBounds();
    expect(inner.cameraState.scale).toBeGreaterThan((720 / (b.maxY - b.minY)) * 1.5);
    scenes.clear();
  }, 60_000);
});
