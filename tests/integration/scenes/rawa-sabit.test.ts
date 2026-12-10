import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { loadCharacter } from '../../../src/characters/load';
import { MoveController } from '../../../src/combat/moves';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const GROUND = { airborne: false, falling: false, forward: false };

async function setup() {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 8, y: 13 }, dummyStart: { x: 20, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'rawa' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (n: number) => {
    for (let i = 0; i < n; i++) scenes.update(STEP);
  };
  run(12);
  return { scene, scenes, run };
}

describe("Rawa's sabit (owner, 10/12/2026): what is seen to touch is hit, once", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('every sabit blow stays live through its whole active window, and only then', () => {
    const def = loadCharacter('rawa', BUILT_IN_LIBRARY).def;
    expect(Object.keys(def.moves)).toHaveLength(7);
    for (const move of Object.values(def.moves)) {
      expect(move.sweep, move.id).toBe(true);
      const mc = new MoveController(def.moves, def.starters);
      (mc as unknown as { begin(a: unknown): void }).begin(move);
      let hits = 0;
      let sweeps = 0;
      for (let t = 0; t < move.windupS + move.activeS + move.recoveryS + 0.1; t += STEP) {
        const ev = mc.update(STEP, false);
        if (ev.hit) hits++;
        if (ev.sweep) {
          sweeps++;
          expect(mc.attack, `${move.id} sweeps only while swinging`).not.toBeNull();
        }
      }
      expect(hits, move.id).toBe(1);
      // Light blows have a short window; every one still gets at least one later look.
      expect(sweeps, move.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('a target inside the swing is struck exactly once, however long the blow stays live', async () => {
    const { scene, scenes, run } = await setup();
    const rawa = scene.playerFighter;
    const foe = scene.dummyFighter;
    const hp = foe.combatant.hp;
    foe.placeAt({ x: rawa.x + 1.1, y: rawa.y });
    Object.assign(rawa.aim, { x: 1, y: 0 });
    rawa.combo.press(GROUND);
    run(30);
    expect(rawa.hits).toBe(1);
    expect(rawa.sweepHit.size).toBe(1);
    const lost = hp - foe.combatant.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(40); // one 18-damage blow (crits aside), not two
    scenes.clear();
  });

  it('a target that the blade sweeps into after the first instant is still hit', async () => {
    const { scene, scenes, run } = await setup();
    const rawa = scene.playerFighter;
    const foe = scene.dummyFighter;
    const hp = foe.combatant.hp;
    foe.placeAt({ x: rawa.x + 3, y: rawa.y }); // well out of reach when the blow first lands
    Object.assign(rawa.aim, { x: 1, y: 0 });
    rawa.combo.press(GROUND);
    run(5); // the first look (end of the wind-up)
    expect(foe.combatant.hp).toBe(hp);
    foe.placeAt({ x: rawa.x + 1.2, y: rawa.y }); // now inside the blade's path, with the blow still live
    run(2);
    expect(foe.combatant.hp).toBeLessThan(hp);
    expect(rawa.hits).toBe(1);
    run(40);
    expect(rawa.hits).toBe(1);
    scenes.clear();
  });

  it('a target well beyond the blade is not hit', async () => {
    const { scene, scenes, run } = await setup();
    const rawa = scene.playerFighter;
    const foe = scene.dummyFighter;
    const hp = foe.combatant.hp;
    foe.placeAt({ x: rawa.x + 3, y: rawa.y });
    Object.assign(rawa.aim, { x: 1, y: 0 });
    rawa.combo.press(GROUND);
    run(40);
    expect(foe.combatant.hp).toBe(hp);
    expect(rawa.hits).toBe(0);
    scenes.clear();
  });
});
