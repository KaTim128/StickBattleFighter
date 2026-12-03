import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Online (TD-188): a second human drives the opponent through the same player controls; no AI runs for it. */
describe('second human opponent', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function setup() {
    const one = new PlayerIntents();
    const two = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      one,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'shroud', difficulty: 'hard', humanOpponent: two, match: { spectate: false } },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 60 * 6; i++) scenes.update(1 / 60); // past the intro
    return { scene, scenes, one, two };
  }

  it('stands still with no input (no AI), then walks and fights when its human does', async () => {
    const { scene, scenes, two } = await setup();
    const o = scene.dummyFighter;
    const x0 = o.x;
    const y0 = o.y;
    for (let i = 0; i < 120; i++) scenes.update(1 / 60);
    expect(Math.hypot(o.x - x0, o.y - y0)).toBeLessThan(0.05);
    // Walk toward the first fighter (world direction), as the server would feed it.
    const dx = scene.playerFighter.x - o.x;
    const dy = scene.playerFighter.y - o.y;
    const len = Math.hypot(dx, dy);
    two.setMove('net', { x: dx / len, y: dy / len });
    for (let i = 0; i < 60; i++) scenes.update(1 / 60);
    expect(Math.hypot(o.x - x0, o.y - y0)).toBeGreaterThan(1);
    scenes.clear();
  }, 60_000);

  it('its presses are its own: its punches hurt the first fighter', async () => {
    const { scene, scenes, one, two } = await setup();
    const o = scene.dummyFighter;
    one.setMove('kb', { x: 1, y: 0 });
    // Put the human opponent next to the first fighter and let it throw punches.
    const p = scene.playerFighter;
    const hp0 = p.combatant.hp;
    for (let i = 0; i < 60 * 10; i++) {
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const len = Math.hypot(dx, dy) || 1;
      two.setMove('net', len > 1.2 ? { x: dx / len, y: dy / len } : { x: 0, y: 0 });
      if (len < 1.6 && i % 20 === 0) two.pressMelee();
      scenes.update(1 / 60);
    }
    expect(p.combatant.hp).toBeLessThan(hp0);
    scenes.clear();
  }, 60_000);
});

describe('second human faces its foe', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  // Regression (02/12/2026): the target lock only applied to the first player, so a second human never turned toward a standing foe and every punch missed.
  it('turns toward a target that stands still and hurts it', async () => {
    const two = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'shroud',
        humanOpponent: two,
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 360; i++) scenes.update(1 / 60);
    const p = scene.playerFighter;
    const o = scene.dummyFighter;
    const hp0 = p.combatant.hp;
    for (let i = 0; i < 600; i++) {
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const len = Math.hypot(dx, dy) || 1;
      two.setMove('net', len > 1.2 ? { x: dx / len, y: dy / len } : { x: 0, y: 0 });
      if (len < 1.6 && i % 20 === 0) two.pressMelee();
      scenes.update(1 / 60);
    }
    expect(o.aim.x * (p.x - o.x) + o.aim.y * (p.y - o.y)).toBeGreaterThan(0);
    expect(p.combatant.hp).toBeLessThan(hp0);
    scenes.clear();
  }, 60_000);
});

describe('online snapshot', () => {
  beforeAll(async () => {
    await initPhysics();
  });
  it('reports both fighters and changes nothing', async () => {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [] },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'shroud',
        humanOpponent: new PlayerIntents(),
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 30; i++) scenes.update(1 / 60);
    const a = scene.onlineSnapshot(7, [3, 2]);
    const b = scene.onlineSnapshot(7, [3, 2]);
    expect(b).toEqual(a);
    expect(a.fighters[0]!.hp).toBe(scene.playerFighter.combatant.hp);
    expect(a.fighters[1]!.x).toBeCloseTo(scene.dummyFighter.x, 2);
    expect(a.acked).toEqual([3, 2]);
    expect(JSON.stringify(a).length).toBeLessThan(420);
    scenes.clear();
  });
});
