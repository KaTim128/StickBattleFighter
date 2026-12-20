import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { CLASH } from '../../../src/data/combat/clash';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** A watched 2 vs 2 (the AI plays every fighter, so the AI mashes both sides of any clash). */
async function setup() {
  const scene = new FightArenaScene(
    TRAINING_YARD,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: 'inferno',
      opponent: 'rampage',
      match: { spectate: true },
      squad: { ally: 'necro', foe: 'shroud' },
      difficulty: 'normal',
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const step = () => {
    scenes.update(STEP);
    scenes.render(1, STEP);
  };
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      each?.();
      step();
    }
  };
  return { scene, scenes, run };
}

/** Two foes standing toe to toe with a long streak of blows between them, ready to lock up. */
function streak(scene: FightArenaScene, a: FighterEntity, b: FighterEntity, at: { x: number; y: number }, t: number) {
  a.placeAt({ x: at.x, y: at.y });
  b.placeAt({ x: at.x + 1.2, y: at.y });
  for (let i = 0; i < 4; i++) {
    scene.clashes.contact(a, b, t + i * 0.1);
    scene.clashes.contact(b, a, t + i * 0.1 + 0.05);
  }
}

describe('one clash at a time, in slow motion (owner, 20/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('two pairs trading blows at once: only one clash runs, nobody is ever in two, and the other pair has to start afresh', async () => {
    const { scene, scenes, run } = await setup();
    run(0.3);
    const [ally, foe2] = scene.squad as [FighterEntity, FighterEntity];
    const p1 = [scene.playerFighter, scene.dummyFighter] as const;
    const p2 = [ally, foe2] as const;
    // Park the pairs far apart so neither can be pulled into the other.
    streak(scene, p1[0], p1[1], { x: 8, y: 6 }, 100);
    streak(scene, p2[0], p2[1], { x: 30, y: 20 }, 100);
    expect(scene.clashes.maybeStart(101)).toBe(true);
    const first = scene.clashes.pair!;
    expect(scene.clashes.maybeStart(101)).toBe(false); // a second ready pair is refused while one runs
    scene.clashes.start(p2[0], p2[1]); // even a direct request is ignored
    expect(scene.clashes.pair).toBe(first);
    const held = (f: FighterEntity) => scene.clashes.holds(f);
    for (let i = 0; i < Math.round((CLASH.introS + CLASH.mashS + 1) / STEP) && scene.clashes.active; i++) {
      run(STEP);
      const inClash = [...p1, ...p2].filter(held);
      expect(inClash.length).toBeLessThanOrEqual(2);
      scene.clashes.maybeStart(101);
    }
    expect(scene.clashes.lastResult).not.toBeNull();
    // The streaks reset when it ended: the other pair cannot start straight away.
    expect(scene.clashes.maybeStart(104)).toBe(false);
    expect([...p1, ...p2].some(held)).toBe(false);
    scenes.clear();
  }, 60_000);

  it('the whole scene slows while a clash plays, the mash window keeps its real length, and normal speed returns smoothly', async () => {
    const { scene, scenes, run } = await setup();
    run(0.3);
    const [ally] = scene.squad as [FighterEntity];
    // Someone outside the clash is on a cooldown: it should tick down slowly during the clash.
    scene.startClash();
    expect(scene.clashes.timeScale).toBe(1);
    run(CLASH.introS + 0.8);
    const mash = scene.clashes.timeScale;
    expect(mash).toBeLessThan(CLASH.slowMo.mashScale + 0.05);
    expect(mash).toBeGreaterThan(CLASH.slowMo.finalScale - 0.02);
    ally.attackCooldownS = 10;
    run(1);
    const slowed = 10 - ally.attackCooldownS;
    expect(slowed).toBeLessThan(0.45); // a real second passed, but everything outside the clash crawled
    expect(slowed).toBeGreaterThan(0.08);
    // The real mash window: the clash ends on time, whatever the slow motion.
    run(CLASH.mashS - 0.8 - 1 + 0.15);
    expect(scene.clashes.lastResult).not.toBeNull();
    // Back to normal speed, eased (never a jump).
    const scales: number[] = [];
    run(3, () => scales.push(scene.clashes.timeScale));
    for (let i = 1; i < scales.length; i++) expect(Math.abs(scales[i]! - scales[i - 1]!)).toBeLessThan(0.05);
    expect(scene.clashes.timeScale).toBe(1);
    const clock = () => (scene as unknown as { simTimeS: number }).simTimeS;
    const frozen = () => (scene as unknown as { hitstopS: number }).hitstopS > 0;
    const t0 = clock();
    let live = 0;
    run(1, () => {
      if (!frozen()) live += STEP;
    });
    // Normal pace again: every frame that is not an impact freeze advances the simulation by a whole step.
    expect(clock() - t0).toBeGreaterThan(live * 0.95);
    scenes.clear();
  }, 60_000);

  it('the two clashers stay in real time: punches keep their full cadence while the rest of the scene crawls', async () => {
    const { scene, scenes, run } = await setup();
    run(0.3);
    scene.startClash();
    run(CLASH.introS + 0.6);
    expect(scene.clashes.timeScale).toBeLessThan(0.4); // the scene is slow...
    const index = () => scene.clashes.beat?.index ?? 0;
    const before = index();
    run(1);
    // ...yet the exchanges still come at the clash's own rate (never divided by the slow motion).
    expect(index() - before).toBeGreaterThanOrEqual(Math.floor(CLASH.exchangeRateStart * 0.8));
    scenes.clear();
  }, 60_000);

  it('the two fighters glide into the lock-up, face each other and stay at one distance: no snap, no sliding', async () => {
    const { scene, scenes, run } = await setup();
    run(0.3);
    const a = scene.playerFighter;
    const b = scene.dummyFighter;
    a.placeAt({ x: 10, y: 8 });
    b.placeAt({ x: 11.6, y: 8 });
    scene.startClash();
    let prev = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
    let worst = 0;
    run(CLASH.introS + 1, () => {
      worst = Math.max(worst, Math.hypot(a.x - prev.ax, a.y - prev.ay), Math.hypot(b.x - prev.bx, b.y - prev.by));
      prev = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
    });
    expect(worst).toBeLessThan(0.25); // a glide (about 0.05 m a step), never a teleport (the old snap moved them the whole way in one)
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(CLASH.gapM, 1);
    const toB = { x: b.x - a.x, y: b.y - a.y };
    expect(a.aim.x * toB.x + a.aim.y * toB.y).toBeGreaterThan(0); // facing its opponent
    const still = { ax: a.x, ay: a.y };
    run(0.5);
    expect(Math.hypot(a.x - still.ax, a.y - still.ay)).toBeLessThan(0.02); // held in place while locked
    scenes.clear();
  }, 60_000);

  it('after the clash both fighters can move again (nobody is stuck locked)', async () => {
    const { scene, scenes, run } = await setup();
    run(0.3);
    scene.startClash();
    run(CLASH.introS + CLASH.mashS + 0.3);
    expect(scene.clashes.active).toBe(false);
    for (const f of [scene.playerFighter, scene.dummyFighter]) expect(scene.clashes.holds(f)).toBe(false);
    run(2.5);
    const moved = [scene.playerFighter, scene.dummyFighter].some(
      (f) => f.combatant.canAct || f.combatant.state === 'free',
    );
    expect(moved).toBe(true);
    scenes.clear();
  }, 60_000);
});
