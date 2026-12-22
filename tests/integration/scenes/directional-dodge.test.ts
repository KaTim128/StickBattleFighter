import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner (22/12/2026, REQ-CTL-20): the dodge goes the way the stick or keys point; with nothing held it is the back-step. */
async function dodge(held: { x: number; y: number } | null) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: { x: 18, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) scenes.update(STEP);
  };
  run(0.3);
  const me = scene.playerFighter;
  const from = { x: me.x, y: me.y };
  if (held) intents.setMove('keyboard', held);
  intents.pressDodge();
  run(STEP);
  intents.setMove('keyboard', { x: 0, y: 0 });
  run(0.6);
  return { x: me.x - from.x, y: me.y - from.y };
}

describe('directional dodge', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const diagonal = Math.SQRT1_2;
  for (const [name, x, y] of [
    ['left', -1, 0],
    ['right', 1, 0],
    ['forward (up)', 0, -1],
    ['backward (down)', 0, 1],
    ['diagonal', -diagonal, diagonal],
  ] as const) {
    it(`goes ${name} when held that way`, async () => {
      const d = await dodge({ x, y });
      const len = Math.hypot(d.x, d.y);
      expect(len).toBeGreaterThan(1.5);
      expect((d.x * x + d.y * y) / len).toBeGreaterThan(0.97);
    });
  }

  it('with nothing held it is still the back-step from the facing', async () => {
    const d = await dodge(null);
    expect(d.x).toBeLessThan(-1.5); // he faces the opponent on his right
    expect(Math.abs(d.y)).toBeLessThan(0.3);
  });
});
