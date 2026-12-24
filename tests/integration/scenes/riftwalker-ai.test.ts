import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FighterBrain } from '../../../src/ai/fighter-brain';
import { PortalBrain } from '../../../src/ai/portal-brain';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Riftwalker played by its own controller in real fights (TD-394). */
const STEP = 1 / 60;

async function fight(opponent: string, seconds: number, level = 'expert') {
  const arena: ArenaLayout = {
    ...TRAINING_YARD,
    props: [],
    playerStart: { x: 8, y: 13 },
    dummyStart: { x: 14, y: 13 },
  };
  const scene = new FightArenaScene(
    arena,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: 'riftwalker',
      opponent,
      match: { spectate: true },
      difficulty: level,
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const casts = new Set<string>();
  for (let i = 0; i < seconds / STEP; i++) {
    scenes.update(STEP);
    scenes.render(1, STEP);
    const id = scene.playerFighter.caster?.cast?.def.id;
    if (id) casts.add(id);
  }
  return { scene, casts };
}

describe('Riftwalker in a fight (TD-394)', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each(['easy', 'normal', 'hard', 'expert'])(
    'uses its portals on %s, and only it has the portal controller',
    async (level) => {
      const { scene, casts } = await fight('inferno', 25, level);
      expect(scene.playerFighter.brain).toBeInstanceOf(PortalBrain);
      expect(scene.dummyFighter.brain).toBeInstanceOf(FighterBrain);
      expect(casts.size).toBeGreaterThanOrEqual(2);
    },
  );

  it('fights in 2 vs 2 among several enemies without ever turning on its partner', async () => {
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'riftwalker',
        opponent: 'inferno',
        squad: { ally: 'necro', foe: 'gunsmith' },
        match: { spectate: true },
        difficulty: 'expert',
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const me = scene.playerFighter;
    const mate = (scene as unknown as { fighters: (typeof me)[] }).fighters.find(
      (f) => f !== me && f.team === me.team,
    )!;
    let casts = 0;
    for (let i = 0; i < 25 / STEP; i++) {
      scenes.update(STEP);
      if (me.caster?.cast) casts++;
      expect(me.aiTargetId).not.toBe(mate.name);
    }
    expect(me.brain).toBeInstanceOf(PortalBrain);
    expect(casts).toBeGreaterThan(0);
  });
});
