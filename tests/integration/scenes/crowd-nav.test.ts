import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { NavGrid } from '../../../src/ai/nav-grid';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * 4 vs 4 performance (owner, 18/12/2026): the walking map is rebuilt once every NAV_REFRESH_S (2 s) of fight time, however many AI fighters there are. Every
 * AI fighter used to add its own step to one shared age, so eight AI fighters rebuilt the whole map eight times as often (a rebuild every quarter second).
 */
describe('4 vs 4 crowd', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('rebuilds the walking map on the fight clock, not once per AI fighter', async () => {
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'aquaris',
        match: { spectate: true },
        difficulty: 'hard',
        squad: { ally: 'voltar', foe: 'psion', more: { allies: ['necro', 'geargrind'], foes: ['rampage', 'vesper'] } },
      },
    );
    const scenes = new SceneManager({
      onError: (_n, e) => {
        throw e;
      },
    });
    await scenes.switchTo(() => scene);
    const rebuild = vi.spyOn(NavGrid.prototype, 'rebuild');
    for (let i = 0; i < 6 * 60; i++) scenes.update(1 / 60);
    // 6 s of fight time: at most one rebuild per 2 s (the countdown may hold the fight clock for part of it). The old shared age gave about 24.
    expect(rebuild.mock.calls.length).toBeLessThanOrEqual(4);
    rebuild.mockRestore();
    scenes.clear();
  });
});
