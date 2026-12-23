import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** One Cut (owner brief 22/12/2026 section 10): a one second charge, a short step in without passing through, one damage event. */
const STEP = 1 / 60;

async function setup(gap: number) {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 9, y: 13 }, dummyStart: { x: 9 + gap, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'kenshiro', opponent: 'training-dummy', fightBack: false },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.3);
  const me = scene.playerFighter;
  me.combatant.stamina = 100;
  const foe = scene.dummyFighter;
  me.faceToward(1, 0);
  return { scene, run, me, foe, lost: () => foe.combatant.stats.maxHp - foe.combatant.hp };
}

describe('One Cut', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('charges for a second with the sword sheathed, then cuts once without passing through', async () => {
    const t = await setup(3.2);
    expect(t.me.view!.sheathed).toBe(true);
    expect(t.scene.abilities!.tryCast(t.me, 'a1')).toBeNull();
    t.run(0.9);
    expect(t.lost()).toBe(0);
    expect(t.me.view!.sheathed).toBe(true);
    expect(t.scene.abilities!.tryCast(t.me, 'a1')).not.toBeNull();
    t.run(0.3);
    const once = t.lost();
    expect(once).toBeGreaterThan(0);
    expect(t.me.view!.sheathed).toBe(false);
    expect(t.me.x).toBeLessThan(t.foe.x);
    t.run(1.2);
    expect(t.lost()).toBeCloseTo(once, 5);
    expect(t.me.view!.sheathed).toBe(true);
  }, 60_000);

  it('steps only a short way when nobody is near', async () => {
    const t = await setup(9);
    const from = t.me.x;
    t.scene.abilities!.tryCast(t.me, 'a1');
    t.run(2.5);
    expect(t.me.x - from).toBeGreaterThan(1);
    expect(t.me.x - from).toBeLessThan(2.4);
    expect(t.lost()).toBe(0);
  }, 60_000);
});

/** Owner, 23/12/2026: the scabbard must never vanish, whichever attack, combo, heavy or ultimate he is using. */
describe("Kenshiro's scabbard in a fight", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const MOUTH_FITTING = 0xc9ced8;
  const worn = (view: object) =>
    (
      view as { body: { context: { instructions: { data: { style?: { color?: number } } }[] } } }
    ).body.context.instructions.some((i) => i.data.style?.color === MOUTH_FITTING);

  it.each(['a1', 'a2', 'a3', 'a4', 'ult', 'melee', 'heavy', 'jump'] as const)(
    'stays drawn on every frame of %s',
    async (what) => {
      const t = await setup(2.2);
      t.scene.abilities!.freeFighter = t.me.name;
      t.run(0.1);
      const intents = (t.scene as unknown as { intents: PlayerIntents }).intents;
      if (what === 'melee') intents.pressMelee();
      else if (what === 'heavy') intents.pressHeavy();
      else if (what === 'jump') intents.pressJump();
      else expect(t.scene.abilities!.tryCast(t.me, what)).toBeNull(); // null = it was cast
      let missing = 0;
      for (let i = 0; i < 360; i++) {
        if (what === 'melee' && i % 12 === 0 && i < 120) intents.pressMelee();
        t.run(STEP);
        if (!worn(t.me.view!)) missing++;
      }
      expect(missing).toBe(0);
    },
    60_000,
  );

  /** Owner, 23/12/2026: "why is it moving back when swinging?" The draw and all three tap cuts stay in front of him. */
  it('never takes the sword behind him while drawing and cutting the three-hit combo', async () => {
    const t = await setup(1.4);
    const view = t.me.view!;
    view.clockOverrideS = 0;
    const seen = view as unknown as {
      bladeTip: { tip: { x: number; y: number } } | null;
      last: { s: { armFront: { x: number }[] } };
    };
    const intents = (t.scene as unknown as { intents: PlayerIntents }).intents;
    let hindmostHand = 1;
    let hindmostTip = 1;
    for (let i = 0; i < 110; i++) {
      if (i % 14 === 0 && i < 60) intents.pressMelee();
      view.clockOverrideS += STEP;
      t.run(STEP);
      const hand = seen.last.s.armFront[2]!;
      hindmostHand = Math.min(hindmostHand, hand.x);
      if (seen.bladeTip) hindmostTip = Math.min(hindmostTip, seen.bladeTip.tip.x - hand.x);
    }
    expect(hindmostHand).toBeGreaterThan(0); // the lead hand never goes back past the body
    expect(hindmostTip).toBeGreaterThan(-0.15); // the blade stands up at most, it never points back
  }, 60_000);
});
