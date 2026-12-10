import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SummonSpec } from '../../../src/abilities/ability-def';
import { infectionPose } from '../../../src/animation/ability-poses';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { finalPower } from '../../../src/characters/final-stats';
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

const spec = (slot: 'a1' | 'ult') => GUTROT_KIT[slot].delivery as unknown as SummonSpec;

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
    // While it crouches a warning lane runs from it to where the leap will end, and it is gone once the leap starts.
    let laned = false;
    let laneEndsBeyondFoe = false;
    for (let i = 0; i < 4 / STEP; i++) {
      run(STEP);
      if (ripper.pounceLane) {
        laned = true;
        laneEndsBeyondFoe ||= Math.hypot(ripper.pounceLane.toX - ripper.x, ripper.pounceLane.toY - ripper.y) > 3;
      } else if (laned) break;
    }
    expect(laned).toBe(true);
    expect(laneEndsBeyondFoe).toBe(true);
    expect(ripper.pounceLane).toBeNull();
    run(3);
    expect(ripper.summon!.ai!.n).toBeGreaterThanOrEqual(1);
    expect(ripper.summon!.ai!.n).toBeLessThanOrEqual(3);
    expect(foe.combatant.hp).toBeLessThan(hp);
    scenes.clear();
  });

  it('Vomit Spill raises no zombie: while it lasts, a blow that hurts Gutrot makes him spit acid back at the one who struck it', async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 11, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    expect(scene.abilities!.tryCast(gutrot, 'a2')).toBeNull();
    run(1.5);
    expect(gutrot.buff?.spitBack).toBeDefined();
    expect(summons.list).toHaveLength(0);
    expect(alive(gutrot)).toHaveLength(0);
    const hp = foe.combatant.hp;
    // The enemy lands a blow on him: he spits, and the acid costs it far more than the blow cost him.
    scene.abilities!.hitFighter(
      foe.name,
      gutrot.name,
      { damage: 8, knockbackMps: 0, heavy: false, strength: 0 },
      { x: -1, y: 0 },
    );
    run(0.3);
    expect(gutrot.minionPose).toBe('vomit');
    expect(foe.combatant.hp).toBeLessThan(hp - 20);
    // A second blow right after is inside the gap: no second spit.
    const after = foe.combatant.hp;
    scene.abilities!.hitFighter(
      foe.name,
      gutrot.name,
      { damage: 8, knockbackMps: 0, heavy: false, strength: 0 },
      { x: -1, y: 0 },
    );
    run(0.1);
    expect(foe.combatant.hp).toBeGreaterThan(after - 12);
    scenes.clear();
  });

  it('Vomit Spill: with no buff running, being hit spits nothing', async () => {
    const { scene, scenes, run } = await setup({ x: 8, y: 13 }, { x: 11, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    const hp = foe.combatant.hp;
    scene.abilities!.hitFighter(
      foe.name,
      gutrot.name,
      { damage: 8, knockbackMps: 0, heavy: false, strength: 0 },
      { x: -1, y: 0 },
    );
    run(0.5);
    expect(foe.combatant.hp).toBe(hp);
    scenes.clear();
  });

  /** Floors the dummy with a heavy blow, as a real knockdown would. */
  const knockDown = (foe: FighterEntity) =>
    foe.combatant.receive({ baseDamage: 1, attackerPower: 1, heavy: true, fromFront: true, critRoll: 0.99 }, 0, 1.5);

  it('Zombie Maul can only be started when an enemy is lying knocked down', async () => {
    const { scene, scenes } = await setup({ x: 8, y: 13 }, { x: 11, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    expect(scene.abilities!.tryCast(gutrot, 'a3')).toBe('condition');
    knockDown(foe);
    expect(foe.combatant.state).toBe('knockdown');
    expect(scene.abilities!.tryCast(gutrot, 'a3')).toBeNull();
    scenes.clear();
  });

  it('Zombie Maul: tackles, pins the victim on the floor through six blows, then throws it aside for high damage', async () => {
    const { scene, scenes, run } = await setup({ x: 8, y: 13 }, { x: 12, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    knockDown(foe);
    const hp = foe.combatant.hp;
    const maul = GUTROT_KIT.a3.delivery as unknown as { maul: { hits: number; hitEveryS: number } };
    expect(scene.abilities!.tryCast(gutrot, 'a3')).toBeNull();
    const phases = new Set<string>();
    let downThroughPin = true;
    for (let i = 0; i < 6 / STEP; i++) {
      run(STEP);
      const m = scene.abilities!.world.maulOf(gutrot.name);
      if (m) {
        phases.add(m.phase);
        if (m.phase === 'pin' && foe.combatant.state !== 'knockdown') downThroughPin = false;
      }
    }
    expect([...phases]).toEqual(['rush', 'pin', 'throw']);
    expect(downThroughPin).toBe(true);
    expect(maul.maul.hits).toBe(6);
    // High damage: tackle, three punches, three bites and the throw.
    expect(hp - foe.combatant.hp).toBeGreaterThan(150);
    // Thrown aside: well off the line he came in on.
    expect(Math.abs(foe.y - 13)).toBeGreaterThan(1.5);
    // The bites infected it and wore its defence down.
    expect(foe.combatant.infectionStacks).toBeGreaterThanOrEqual(3);
    expect(foe.combatant.status.defenceFactor).toBeLessThan(0.95);
    scenes.clear();
  });

  it('Half Dead thrown at a near enemy clings on at once: it cannot walk, is bitten, and the zombie lets go and fades after 5 s', async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 13, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    summons.spawn(gutrot, GUTROT_KIT.a5!.delivery as unknown as SummonSpec);
    expect(alive(gutrot)).toHaveLength(1);
    const hp = foe.combatant.hp;
    run(1.2);
    expect(foe.combatant.trapped).toBe(true);
    expect(foe.combatant.hp).toBeLessThan(hp);
    expect(foe.combatant.infectionStacks).toBeGreaterThanOrEqual(1);
    run(5.5);
    expect(alive(gutrot)).toHaveLength(0);
    expect(foe.combatant.trapped).toBe(false);
    scenes.clear();
  });

  it('Half Dead that lands short crawls after the enemy and clings on if it catches it within 3 s', async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 20, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    summons.spawn(gutrot, GUTROT_KIT.a5!.delivery as unknown as SummonSpec);
    const z = alive(gutrot)[0]!;
    run(1);
    expect(z.minionPose).toBe('crawl');
    expect(foe.combatant.trapped).toBe(false);
    run(2.8);
    expect(foe.combatant.trapped).toBe(true);
    scenes.clear();
  });

  it('Half Dead that never catches anyone dies and fades after 3 s of crawling', async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 28, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    summons.spawn(gutrot, GUTROT_KIT.a5!.delivery as unknown as SummonSpec);
    const hp = foe.combatant.hp;
    run(1.5);
    expect(alive(gutrot)).toHaveLength(1);
    run(3);
    expect(alive(gutrot)).toHaveLength(0);
    expect(foe.combatant.hp).toBe(hp);
    expect(foe.combatant.infectionStacks).toBe(0);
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

  it('every bite of Vigorous Infection adds an infection stack, and each stack cuts what the victim deals', async () => {
    const { scene, scenes, run } = await setup({ x: 8, y: 13 }, { x: 9.6, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    expect(foe.combatant.infectionStacks).toBe(0);
    const power0 = finalPower(foe.def, foe.combatant.status);
    expect(scene.abilities!.tryCast(gutrot, 'a4')).toBeNull();
    run(2.5);
    const stacks = foe.combatant.infectionStacks;
    expect(stacks).toBeGreaterThanOrEqual(2);
    const factor = (GUTROT_KIT.a4.payload.infection as { attackFactor: number }).attackFactor;
    expect(finalPower(foe.def, foe.combatant.status)).toBeCloseTo(power0 * factor ** stacks, 6);
    // Infection is not poison: no toxicity, no slow of its own.
    expect(foe.combatant.toxicityStacks).toBe(0);
    expect(foe.combatant.status.speedFactor).toBe(1);
    scenes.clear();
  });

  it("a zombie's claw infects the one it hits", async () => {
    const { scene, scenes, summons, alive, run } = await setup({ x: 8, y: 13 }, { x: 24, y: 13 });
    const gutrot = scene.playerFighter;
    const foe = scene.dummyFighter;
    summons.spawn(gutrot, { ...spec('ult'), count: 1 });
    const zombie = alive(gutrot)[0]!;
    foe.placeAt({ x: 24, y: 13 });
    zombie.placeAt({ x: 23, y: 13 });
    run(4);
    expect(foe.combatant.infectionStacks).toBeGreaterThanOrEqual(1);
    scenes.clear();
  });

  it('while biting, Gutrot rears his head back and snaps it forward as each bite lands', () => {
    const zero = { root: 0, bend: 0 };
    const base = { lean: 0, head: 0, armFront: zero, armBack: zero, legFront: zero, legBack: zero };
    const biter = (k: number) => infectionPose(base, { role: 'biter', k, sinceS: k * 0.8 });
    expect(biter(0.7).head).not.toBeCloseTo(biter(1).head, 2);
    expect(biter(0.7).head).toBeGreaterThan(biter(1).head);
    expect(biter(1).head).toBeCloseTo(biter(0).head, 5);
  });

  it('a minion hops over furniture in its way, but leaves a piece taller than its jump to the route round it', async () => {
    const { scene, scenes, run } = await setup({ x: 8, y: 13 }, { x: 24, y: 13 });
    const f = scene.playerFighter;
    run(0.2);
    // Gutrot himself is too heavy to hop anything; give him a minion's jump (6.5 m/s up, 22 m/s² down: about 0.96 m).
    (f.def.movement as { jumpSpeedMps: number }).jumpSpeedMps = 6.5;
    const climbing = (
      scene as unknown as {
        climbing: {
          solids: { x0: number; y0: number; x1: number; y1: number; topM: number }[];
          hurdleAhead(f: FighterEntity, m: { x: number; y: number }): boolean;
        };
      }
    ).climbing;
    const ahead = { x0: f.x + 0.8, y0: f.y - 0.6, x1: f.x + 1.6, y1: f.y + 0.6 };
    climbing.solids.push({ ...ahead, topM: 0.6 });
    expect(climbing.hurdleAhead(f, { x: 1, y: 0 })).toBe(true);
    expect(climbing.hurdleAhead(f, { x: -1, y: 0 })).toBe(false);
    climbing.solids.pop();
    climbing.solids.push({ ...ahead, topM: 6 });
    expect(climbing.hurdleAhead(f, { x: 1, y: 0 })).toBe(false);
    scenes.clear();
  });
});
