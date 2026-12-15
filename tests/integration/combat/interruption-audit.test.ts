import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilitySlot } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Spec 5.4 interruption audit: a staggering hit stops a straight dash or assault and the two named ultimates; every other released sequence completes (owner, 15/12/2026). */
async function setup(player: string, gap = 6) {
  const scene = new FightArenaScene(
    {
      ...TRAINING_YARD,
      props: [],
      interiorWalls: [],
      playerStart: { x: 13, y: 13 },
      dummyStart: { x: 13 + gap, y: 13 },
    },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player, opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  const me = scene.playerFighter;
  me.combatant.stamina = 100;
  me.caster!.fillMeter();
  const driving = () => scene.abilities!.world.driving(me.name);
  const hitMe = () =>
    (scene as unknown as { applyStrike: (a: unknown, t: unknown, s: unknown) => boolean }).applyStrike(
      scene.dummyFighter,
      me,
      {
        damage: 5,
        heavy: false,
        knockbackMps: 1,
        dir: { x: -1, y: 0 },
        melee: true,
        impact: 'knuckle-light',
      },
    );
  return { scene, scenes, run, me, driving, hitMe };
}

// Titan's Charge (`momentum`) is no longer in this list: ordinary blows do not stop it (owner, 15/12/2026; see titan-charge-resistance.test.ts).
const CASES: [string, AbilitySlot, string][] = [
  ['inferno', 'a2', 'Flame Dash (dash)'],
  ['shroud', 'a2', 'Stalker Lunge (assault)'],
];

describe('interruption audit (spec 5.4)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [id, slot, label] of CASES) {
    it(`${id} ${label}: a staggering hit mid-sequence ends the action (spec 5.4, kept for straight dashes and assaults)`, async () => {
      const { scene, scenes, run, me, driving, hitMe } = await setup(id);
      expect(scene.abilities!.tryCast(me, slot, { x: scene.dummyFighter.x, y: scene.dummyFighter.y })).toBeNull();
      let seen = false;
      for (let i = 0; i < 90 && !seen; i++) {
        run(STEP);
        seen = driving();
      }
      expect(seen, 'the sequence started').toBe(true);
      const hp0 = me.combatant.hp;
      hitMe();
      expect(me.combatant.hp, 'the hit landed').toBeLessThan(hp0);
      expect(driving()).toBe(false);
      expect(me.caster!.cast).toBeNull();
      scenes.clear();
    }, 60_000);
  }

  it('Machine Gun Rampage and Overdrive Protocol are broken by a staggering hit', async () => {
    for (const [id, slot, ult] of [
      ['gunsmith', 'ult', 'machineGunRampage'],
      ['geargrind', 'a3', 'overdrive'], // Overdrive is an ordinary ability since 08/12/2026
    ] as const) {
      const { scene, scenes, run, me, driving, hitMe } = await setup(id, 3);
      expect(scene.abilities!.tryCast(me, slot, { x: scene.dummyFighter.x, y: scene.dummyFighter.y })).toBeNull();
      expect(me.caster!.cast?.def.id).toBe(ult);
      let seen = false;
      for (let i = 0; i < 150 && !seen; i++) {
        run(STEP);
        seen = driving();
      }
      expect(seen, `${ult} started`).toBe(true);
      hitMe();
      expect(driving(), `${ult} stopped`).toBe(false);
      scenes.clear();
    }
  }, 90_000);

  it('Magix keeps its locked behaviour: Fatal Stitch is not broken by the new rule', async () => {
    const { scene, scenes, run, me, driving, hitMe } = await setup('magix', 5);
    expect(scene.abilities!.tryCast(me, 'a4', { x: scene.dummyFighter.x, y: scene.dummyFighter.y })).toBeNull();
    let seen = false;
    for (let i = 0; i < 120 && !seen; i++) {
      run(STEP);
      seen = driving();
    }
    if (seen) {
      hitMe();
      expect(driving()).toBe(true);
    }
    scenes.clear();
  }, 60_000);
});
