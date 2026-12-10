import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SummonSpec } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { GUTROT_KIT, MINION_LIFE_S } from '../../../src/data/abilities/gutrot';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

type Summons = {
  list: FighterEntity[];
  spawn(owner: FighterEntity, spec: SummonSpec): number;
};

async function setup(at: { x: number; y: number }, dummyAt: { x: number; y: number }) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: at, dummyStart: dummyAt },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'gutrot' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
    }
  };
  run(0.2);
  const summons = (scene as unknown as { summons: Summons }).summons;
  const alive = (owner: FighterEntity) => summons.list.filter((m) => m.summon?.owner === owner && !m.combatant.isKo);
  return { intents, scene, scenes, run, summons, alive };
}

const spec = (slot: 'a1' | 'a2' | 'ult') => GUTROT_KIT[slot].delivery as unknown as SummonSpec;

describe('Gutrot (owner, 10/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Zombie Swarm raises exactly four zombies at separate spots, far from one another', async () => {
    const { scene, scenes, summons, alive } = await setup({ x: 8, y: 13 }, { x: 24, y: 13 });
    const gutrot = scene.playerFighter;
    expect(spec('ult').count).toBe(4);
    expect(summons.spawn(gutrot, spec('ult'))).toBe(4);
    const zs = alive(gutrot);
    expect(zs).toHaveLength(4);
    for (let i = 0; i < zs.length; i++)
      for (let j = i + 1; j < zs.length; j++)
        expect(Math.hypot(zs[i]!.x - zs[j]!.x, zs[i]!.y - zs[j]!.y)).toBeGreaterThan(2);
    scenes.clear();
  });

  it('every minion lives its own 20 s from the moment it rises, however it is hit', async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 24, y: 13 });
    const gutrot = scene.playerFighter;
    expect(MINION_LIFE_S).toBe(20);
    summons.spawn(gutrot, spec('ult'));
    run(8);
    // A fifth minion raised eight seconds later has its own, later, time.
    summons.spawn(gutrot, { ...spec('ult'), count: 1 });
    const first = alive(gutrot).slice(0, 4);
    for (const m of first) m.combatant.hp -= 1;
    run(11.5); // 19.5 s since the first four rose
    expect(alive(gutrot).length).toBeGreaterThanOrEqual(4);
    run(1); // 20.5 s: the first four are gone, the latecomer (12.5 s old) is not
    const left = alive(gutrot);
    expect(left).toHaveLength(1);
    expect(left[0]!.summon!.leftS!).toBeGreaterThan(7);
    expect(left[0]!.summon!.leftS!).toBeLessThan(8);
    scenes.clear();
  });

  it('Ripper Pouncer: the minion crouches, pounces and bites, and the pounces are counted', async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 16, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    summons.spawn(gutrot, spec('a1'));
    const ripper = alive(gutrot)[0]!;
    ripper.placeAt({ x: 12, y: 13 });
    const hp = foe.combatant.hp;
    run(7);
    expect(ripper.summon!.ai!.n).toBeGreaterThanOrEqual(1);
    expect(ripper.summon!.ai!.n).toBeLessThanOrEqual(3);
    expect(foe.combatant.hp).toBeLessThan(hp);
    scenes.clear();
  });

  it('Vomit Spill: acid only when it is hit inside the reaction window', async () => {
    const quiet = await setup({ x: 8, y: 13 }, { x: 17, y: 13 });
    quiet.summons.spawn(quiet.scene.playerFighter, spec('a2'));
    const calm = quiet.alive(quiet.scene.playerFighter)[0]!;
    calm.placeAt({ x: 14, y: 13 });
    quiet.run(1);
    expect(calm.summon!.ai!.phase).toBe('window'); // within range: the window is open
    quiet.run(3.5); // nobody touches it: the window closes and it never vomits
    expect(calm.summon!.ai!.phase).toBe('after');
    quiet.scenes.clear();

    const hit = await setup({ x: 8, y: 13 }, { x: 17, y: 13 });
    const foe = hit.scene.dummyFighter;
    hit.summons.spawn(hit.scene.playerFighter, spec('a2'));
    const bloat = hit.alive(hit.scene.playerFighter)[0]!;
    bloat.placeAt({ x: 14.5, y: 13 });
    hit.run(0.5);
    expect(bloat.summon!.ai!.phase).toBe('window');
    const hp = foe.combatant.hp;
    bloat.combatant.hp -= 5; // the enemy hits it
    hit.run(0.2);
    expect(bloat.summon!.ai!.phase).toBe('rear');
    hit.run(2.2); // rears back, vomits
    expect(foe.combatant.hp).toBeLessThan(hp - 20);
    hit.scenes.clear();
  });

  it('Screech stuns everyone near for exactly 2 s', async () => {
    const { scene, scenes, run } = await setup({ x: 8, y: 13 }, { x: 11, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    expect(GUTROT_KIT.a3.payload.stunS).toBe(2);
    expect(scene.abilities!.tryCast(gutrot, 'a3')).toBeNull();
    // The stun timer is set to exactly 2 s when the scream lands (the peak seen), and the victim is free again soon after (a hit-stop frame or two never stretch it).
    let peakS = 0;
    let stunnedFor = 0;
    for (let i = 0; i < 6 / STEP; i++) {
      run(STEP);
      peakS = Math.max(peakS, foe.combatant.timers[0]);
      if (foe.combatant.state === 'stunned') stunnedFor += STEP;
      else if (peakS > 0) break;
    }
    expect(peakS).toBeGreaterThan(1.95);
    expect(peakS).toBeLessThanOrEqual(2);
    expect(stunnedFor).toBeLessThan(2.3);
    scenes.clear();
  });

  it('Vigorous Infection bites for chip damage that grows, and the victim can break it by hurting Gutrot', async () => {
    const { scene, scenes, run } = await setup({ x: 8, y: 13 }, { x: 9.6, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    const hp = foe.combatant.hp;
    expect(scene.abilities!.tryCast(gutrot, 'a4')).toBeNull();
    run(2.5);
    const afterTwo = foe.combatant.hp;
    expect(afterTwo).toBeLessThan(hp - 30);
    run(2);
    expect(hp - foe.combatant.hp).toBeGreaterThan(hp - afterTwo); // still biting
    // Hurt him past the break threshold: the grip lets go and the damage stops growing.
    gutrot.combatant.hp -= 200;
    run(1.5);
    const frozen = foe.combatant.hp;
    run(3);
    expect(foe.combatant.hp).toBeGreaterThan(frozen - 12);
    scenes.clear();
  });
});
