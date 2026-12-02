import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { ELECTRIC_STUN } from '../../../src/data/combat/electric-stun';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

async function setup() {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 16, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'voltar', opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 12; i++) scenes.update(1 / 60);
  const hit = (electric: boolean, roll: number) => {
    (scene as unknown as { rng: () => number }).rng = () => roll;
    return (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(
      scene.playerFighter,
      scene.dummyFighter,
      {
        damage: 20,
        heavy: false,
        knockbackMps: 0,
        dir: { x: 1, y: 0 },
        melee: !electric,
        impact: 'knuckle-light',
        noFlinch: true,
        ...(electric ? { electric: true } : {}),
      },
    );
  };
  return { scene, scenes, hit };
}

describe('Voltar electric stun (spec 5.6)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('only electrical damage builds the stage; one check per hit; no chaining; physical blows add nothing', async () => {
    const { scene, scenes, hit } = await setup();
    const c = scene.playerFighter.combatant;
    const foe = scene.dummyFighter.combatant;
    hit(false, 0.0); // a physical blow: no progress, no roll
    expect(c.electricDamage).toBe(0);
    expect(foe.state).not.toBe('stunned');
    hit(true, 0.039); // stage 1 is 4 %: a roll under it paralyses
    expect(c.electricDamage).toBeGreaterThan(0);
    expect(foe.state).toBe('stunned');
    // Chain protection: an immediate second lucky roll does nothing while protected.
    foe.stun(0); // clear the stun
    (foe as unknown as { stunS: number }).stunS = 0;
    expect(foe.electricImmuneS).toBeGreaterThan(0);
    hit(true, 0.0);
    expect(foe.state).not.toBe('stunned');
    // A roll above the chance does not stun after the protection ends.
    foe.electricImmuneS = 0;
    hit(true, 0.9);
    expect(foe.state).not.toBe('stunned');
    expect(ELECTRIC_STUN.chances).toEqual([0.04, 0.09, 0.15, 0.22, 0.3]);
    expect(scene.topHud.left.electric?.stage).toBeGreaterThanOrEqual(1);
    scenes.clear();
  }, 30_000);
});

describe('Voltar paralysis interrupts an attack midway (owner, 02/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function setupFoe() {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 13, y: 13 }, dummyStart: { x: 16, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'voltar', opponent: 'shroud', fightBack: false },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 60 * 6; i++) scenes.update(1 / 60);
    return { scene, scenes };
  }
  const paralyse = (scene: FightArenaScene) => {
    (scene as unknown as { rng: () => number }).rng = () => 0; // the roll that always succeeds
    (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(
      scene.playerFighter,
      scene.dummyFighter,
      {
        damage: 5,
        heavy: false,
        knockbackMps: 0,
        dir: { x: 1, y: 0 },
        melee: false,
        impact: 'knuckle-light',
        noFlinch: true,
        electric: true,
      },
    );
  };

  it('a normal ability under way is cut off, not just prevented from starting', async () => {
    const { scene, scenes } = await setupFoe();
    const foe = scene.dummyFighter;
    expect(scene.abilities!.tryCast(foe, 'a1', { x: 10, y: 13 })).toBeNull();
    for (let i = 0; i < 6; i++) scenes.update(1 / 60);
    expect(foe.caster!.cast, 'the foe is mid-cast').not.toBeNull();
    paralyse(scene);
    expect(foe.caster!.cast).toBeNull();
    expect(foe.combatant.state).toBe('stunned');
    scenes.clear();
  }, 60_000);

  it('a melee string under way is cut off too', async () => {
    const { scene, scenes } = await setupFoe();
    const foe = scene.dummyFighter;
    foe.combo.press({ airborne: false, falling: false, forward: false });
    for (let i = 0; i < 4; i++) scenes.update(1 / 60);
    expect(foe.combo.attack, 'the foe is mid-punch').not.toBeNull();
    paralyse(scene);
    expect(foe.combo.attack).toBeNull();
    expect(foe.combatant.state).toBe('stunned');
    scenes.clear();
  }, 60_000);
});
