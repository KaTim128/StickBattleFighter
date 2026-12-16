import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { weaponScores } from '../../../src/ai/fighter-brain';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

describe('AI weapon choice for Crystal Sovereign: the scores (16/12/2026)', () => {
  const base = {
    distM: 1.2,
    foeHpFrac: 0.8,
    foeOpen: false,
    foeAttacking: false,
    foeSpeedMps: 0,
    armourFrac: 1,
    bladesReachM: 1.5,
  };

  it('favours the quick dual swords up close, against an attacker, against a fast mover and to finish a hurt foe', () => {
    expect(weaponScores(base).blades).toBeGreaterThan(weaponScores(base).longsword);
    const attacker = weaponScores({ ...base, distM: 2.0, foeAttacking: true });
    expect(attacker.blades).toBeGreaterThan(weaponScores({ ...base, distM: 2.0 }).blades);
    const fast = weaponScores({ ...base, foeSpeedMps: 6 });
    expect(fast.blades).toBeGreaterThan(weaponScores(base).blades);
    const finish = weaponScores({ ...base, foeHpFrac: 0.2 });
    expect(finish.blades - finish.longsword).toBeGreaterThan(weaponScores(base).blades - weaponScores(base).longsword);
  });

  it('favours the heavy longsword at the edge of the dual swords reach, against a healthy foe and above all against an open one', () => {
    const edge = weaponScores({ ...base, distM: 1.9 });
    expect(edge.longsword).toBeGreaterThan(edge.blades);
    const open = weaponScores({ ...base, foeOpen: true });
    expect(open.longsword).toBeGreaterThan(open.blades);
    const closeOpenHurt = weaponScores({ ...base, foeOpen: true, foeHpFrac: 0.2 });
    expect(closeOpenHurt.longsword).toBeGreaterThan(closeOpenHurt.blades);
  });
});

describe('AI Prismor in Crystal Sovereign picks its weapon on purpose (16/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  async function start() {
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, props: [], interiorWalls: [], playerStart: { x: 12, y: 13 }, dummyStart: { x: 13.2, y: 13 } },
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'training-dummy', opponent: 'prismor' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number, each?: () => void) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
        each?.();
      }
    };
    run(3.5);
    const ai = scene.dummyFighter;
    const foe = scene.playerFighter;
    foe.combatant.knockdownImmune = true;
    ai.caster!.fillMeter();
    ai.combatant.stamina = 100;
    let cast = false;
    for (let i = 0; i < 4 * 60 && !cast; i++) {
      cast = scene.abilities?.tryCast(ai, 'ult') === null;
      if (!cast) run(STEP);
    }
    expect(cast).toBe(true);
    return { scene, scenes, run, ai, foe };
  }

  it('against a nearly beaten foe it switches from the longsword to the quick dual swords, and the armour is untouched', async () => {
    const { scenes, run, ai, foe } = await start();
    run(1.5);
    expect(ai.heldWeapon).toBe('longsword');
    const armourHp = ai.combatant.crystalArmourHp;
    let switched = false;
    run(10, () => {
      foe.combatant.hp = foe.combatant.stats.maxHp * 0.15; // nearly beaten, however much it is hit
      foe.placeAt({ x: ai.x - 1.2, y: ai.y }); // and right in his face
      foe.combatant.clearInvulnerability();
      if (ai.heldWeapon === 'blades') switched = true;
    });
    expect(switched).toBe(true);
    expect(ai.combatant.crystalArmourHp).toBe(armourHp);
    scenes.clear();
  }, 90_000);

  it('in a steady fight it keeps the weapon it has instead of switching at random', async () => {
    const { scenes, run, ai, foe } = await start();
    run(1.5);
    const seen = new Set<string | null>();
    run(8, () => {
      foe.combatant.hp = foe.combatant.stats.maxHp; // always healthy, so nothing about the situation changes
      foe.combatant.clearInvulnerability();
      foe.placeAt({ x: ai.x - 1.9, y: ai.y }); // held at the edge of the dual swords' reach: the longsword's range
      seen.add(ai.heldWeapon);
    });
    expect([...seen]).toEqual(['longsword']);
    scenes.clear();
  }, 90_000);
});
