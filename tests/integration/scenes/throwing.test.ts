import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { OFFICE } from '../../../src/data/arenas/office';
import { THROWING } from '../../../src/data/combat/throwing';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** A plain room: an office chair just ahead of the player, a desk with a monitor further on, the dummy beyond. */
const ROOM: ArenaLayout = {
  ...OFFICE,
  id: 'throw-room',
  widthM: 14,
  heightM: 8,
  windows: [],
  floorZones: [],
  interiorWalls: [],
  doors: [],
  props: [
    { kind: 'office-chair', x: 4.2, y: 4 },
    { kind: 'desk', x: 4, y: 6.6 },
    { kind: 'computer', x: 4, y: 6.45, elevationM: 0.75, sortY: 7.01 },
  ],
  playerStart: { x: 3.4, y: 4 },
  dummyStart: { x: 8.5, y: 4 },
};

async function setup(arena: ArenaLayout = ROOM, player = 'base-stickman') {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(arena, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
    player,
  });
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 6) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
  };
  const tap = () => {
    intents.interactPress();
    run(STEP * 2);
    intents.interactRelease();
    run(STEP * 2);
  };
  const chair = () => scene.propStates.find((p) => p.kind === 'office-chair')!;
  /** Grab it, then wait while it is heaved up overhead (heavier takes longer, owner 12/11/2026). */
  const pickUp = () => {
    tap();
    runUntil(() => !scene.player.lifting, 2);
  };
  return { intents, scene, scenes, run, runUntil, tap, pickUp, chair };
}

describe('pick up, carry and throw (Phase 7, REQ-PHY-8..10)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('near a throwable object the utility action is "pick up"; pressing lifts it overhead and it follows the fighter', async () => {
    const { intents, scene, scenes, run, tap, chair } = await setup();
    run(0.1);
    expect(scene.player.utility).toBe('pickup');
    tap();
    expect(scene.player.carrying).toBe('office-chair');
    expect(scene.player.utility).toBe('throw');
    intents.setMove('t', { x: 0, y: 1 });
    run(0.5);
    intents.setMove('t', { x: 0, y: 0 });
    expect(Math.abs(chair().y - scene.player.y)).toBeLessThan(0.1); // carried along
    scenes.clear();
  });

  it('hands full: melee and abilities do nothing while carrying, and carrying a chair slows walking', async () => {
    const { intents, scene, scenes, run, tap } = await setup();
    run(0.1);
    tap();
    intents.pressMelee();
    run(0.2);
    expect(scene.player.attack).toBeNull();
    intents.setMove('t', { x: 0, y: -1 });
    run(1);
    const carrying = scene.player.speed;
    expect(carrying).toBeLessThan(5 * THROWING.carrySpeedFactor(12) + 0.05);
    intents.setMove('t', { x: 0, y: 0 });
    scenes.clear();
  });

  it('a thrown chair flies a steady arc (owner, 12/11/2026): no random spin, at most a quarter turn over, and it rests on a face', async () => {
    const { scene, scenes, run, tap, pickUp } = await setup();
    run(0.1);
    pickUp();
    tap(); // throw
    const prop = scene.props!.props.find((p) => p.kind.label && p.placement.kind === 'office-chair')!;
    expect(Math.abs(prop.body!.angvel())).toBeLessThan(1e-6); // no spin round the vertical
    expect(Math.abs(prop.rollVel)).toBeGreaterThan(0.3); // pitching forward with the throw
    let most = 0;
    for (let i = 0; i < 30 && prop.looseFall && prop.looseFall.heightM > 0; i++) {
      run(1 / 60);
      most = Math.max(most, Math.abs(prop.roll));
    }
    expect(most).toBeGreaterThan(0.2); // it does turn in the air
    expect(most).toBeLessThanOrEqual(Math.PI / 2 + 1e-6); // but never tumbles freely
    run(3);
    expect(prop.awake).toBe(false); // at rest and planted again
    const q = prop.roll / (Math.PI / 2);
    expect(Math.abs(q - Math.round(q))).toBeLessThan(1e-6); // lying on a face
    const rest = prop.roll;
    run(2);
    expect(prop.roll).toBe(rest); // kept: no scripted upright reset
    scenes.clear();
  });

  it('a piece lifted again after it fell on its side is upright overhead, not tilted on the floor (owner, 12/12/2026)', async () => {
    const { scene, scenes, run, tap, pickUp } = await setup();
    run(0.1);
    pickUp();
    tap(); // throw
    run(3);
    const prop = scene.props!.props.find((p) => p.placement.kind === 'office-chair')!;
    expect(Math.abs(prop.roll)).toBeGreaterThan(0.5); // it lies on its side
    scene.props!.pickUp(prop, 0, { x: prop.pose.x, y: prop.pose.y, heightM: 1.8 });
    expect(prop.roll).toBe(0);
    expect(prop.rollVel).toBe(0);
    scenes.clear();
  });

  it('the same throw turns the same way every time: the pitch comes from the throw, not chance', async () => {
    const { throwRollRadPs } = await import('../../../src/environment/arena-props');
    const a = throwRollRadPs({ x: 6, y: 0 }, 1.6, 3, 12);
    expect(throwRollRadPs({ x: 6, y: 0 }, 1.6, 3, 12)).toBe(a);
    expect(Math.sign(throwRollRadPs({ x: -6, y: 0 }, 1.6, 3, 12))).toBe(-Math.sign(a)); // toward the throw's side
    expect(Math.abs(throwRollRadPs({ x: 6, y: 0 }, 1.6, 3, 60))).toBeLessThan(Math.abs(a)); // heavy: less
  });

  it('a chair put down (not thrown) stays upright', async () => {
    const { scene, scenes, run, runUntil, pickUp, intents } = await setup();
    run(0.1);
    pickUp();
    intents.interactPress();
    run(1.2); // hold: put it down
    intents.interactRelease();
    runUntil(() => scene.player.carrying === null, 2);
    run(2);
    const prop = scene.props!.props.find((p) => p.placement.kind === 'office-chair')!;
    expect(prop.roll).toBe(0);
    scenes.clear();
  });

  it('a short press throws it at the target: it flies, hits and hurts the dummy, then breaks where it lands (owner, 13/11/2026)', async () => {
    const { scene, scenes, run, runUntil, tap, pickUp, chair } = await setup();
    run(0.1);
    pickUp();
    tap(); // throw
    expect(scene.player.carrying).toBeNull();
    runUntil(() => scene.dummy.hp < 1000, 2);
    expect(scene.dummy.hp).toBeLessThan(1000);
    runUntil(() => chair().broken, 3);
    expect(chair().broken).toBe(true); // a thrown piece breaks on landing
    // ...out where it came down, toward the dummy (its pieces lie there).
    expect(scene.props!.debris.pieces.some((d) => d.body.translation().x > 5)).toBe(true);
    scenes.clear();
  });

  it('a chair thrown with a desk right in front of the thrower flies over it and hurts the dummy for a medium-object amount (owner, 08/12/2026)', async () => {
    const wall = {
      ...ROOM,
      props: [
        { kind: 'office-chair', x: 3.0, y: 4.7 },
        { kind: 'desk', x: 4.6, y: 4 }, // its near edge is half a metre from the thrower
      ],
      playerStart: { x: 3.0, y: 4 },
    } as ArenaLayout;
    const { scene, scenes, run, runUntil, tap, pickUp } = await setup(wall);
    run(0.1);
    pickUp();
    tap(); // throw
    runUntil(() => scene.dummy.hp < 1000, 2);
    const lost = 1000 - scene.dummy.hp;
    expect(lost).toBeGreaterThanOrEqual(100); // medium: 100-150, and a chair sits at the bottom of it
    expect(lost).toBeLessThanOrEqual(150);
    scenes.clear();
  });

  it('holding the button while carrying puts the object down instead of throwing it', async () => {
    const { intents, scene, scenes, run, pickUp, chair } = await setup();
    run(0.1);
    pickUp();
    intents.interactPress();
    run(THROWING.dropHoldS + 0.1);
    expect(scene.player.carrying).toBeNull();
    intents.interactRelease();
    run(2);
    expect(scene.dummy.hp).toBe(1000);
    expect(Math.abs(chair().x - scene.player.x)).toBeLessThan(1.5); // set down nearby
    scenes.clear();
  });

  it('a monitor grabbed off a desk and thrown into a wall shatters (glass)', async () => {
    const { intents, scene, scenes, run, runUntil, tap } = await setup();
    scene.respawnDummy({ x: 1, y: 1 }); // out of the way
    // Walk down to the desk and grab the monitor from it.
    intents.setMove('t', { x: 0, y: 1 });
    runUntil(() => scene.player.y > 5.75, 3);
    intents.setMove('t', { x: 0, y: 0 });
    run(0.2);
    expect(scene.player.utility).toBe('pickup');
    tap();
    expect(scene.player.carrying).toBe('computer');
    // Throw it hard to the right, into the far wall (the dummy is behind, so it goes where we face).
    intents.setMove('t', { x: 1, y: 0 });
    run(0.15);
    intents.interactPress();
    run(STEP * 2);
    intents.interactRelease();
    intents.setMove('t', { x: 0, y: 0 });
    run(3);
    expect(scene.propStates.find((p) => p.kind === 'computer')!.broken).toBe(true);
    scenes.clear();
  });

  it('heavier objects take longer to lift (owner, 12/11/2026): rooted while heaving it up, no throw until it is overhead', async () => {
    expect(THROWING.liftTimeFor(0.3)).toBe(0); // a mug comes up at once
    expect(THROWING.liftTimeFor(12)).toBeLessThan(THROWING.liftTimeFor(40));
    expect(THROWING.liftTimeFor(40)).toBeLessThan(THROWING.liftTimeFor(60));
    const { intents, scene, scenes, run, tap } = await setup();
    run(0.1);
    tap();
    expect(scene.player.carrying).toBe('office-chair');
    expect(scene.player.lifting).toBe(true);
    const x0 = scene.player.x;
    intents.setMove('t', { x: 0, y: 1 });
    run(0.1);
    expect(Math.abs(scene.player.x - x0) + Math.abs(scene.player.y - 4)).toBeLessThan(0.02); // rooted
    tap(); // a press while lifting does not throw
    expect(scene.player.carrying).toBe('office-chair');
    intents.setMove('t', { x: 0, y: 0 });
    let liftedAfterS = 0.17 + STEP * 2; // time already spent lifting above: the taps and the 0.1 s rooted check
    while (scene.player.lifting && liftedAfterS < 2) {
      run(STEP);
      liftedAfterS += STEP;
    }
    expect(scene.player.lifting).toBe(false);
    expect(liftedAfterS).toBeGreaterThan(THROWING.liftTimeFor(12) - 0.1);
    scenes.clear();
  });

  it('the touch utility button still jumps when there is nothing to grab', async () => {
    const { intents, scene, scenes, run } = await setup({ ...ROOM, props: [] });
    run(0.1);
    expect(scene.player.utility).toBe('jump');
    intents.interactPress(true);
    run(0.15);
    intents.interactRelease();
    expect(scene.player.airborne).toBe(true);
    scenes.clear();
  });

  it('each fighter lifts up to its own limit (Stats Profile objects.maxLiftKg, Phase 7 slice 2)', async () => {
    const { scene, scenes, run } = await setup();
    run(0.1);
    expect(scene.player.utility).toBe('pickup'); // a 12 kg chair: fine for the default 15 kg limit
    Object.assign(scene.playerFighter.def.objects, { maxLiftKg: 5 });
    expect(scene.player.utility).toBe('jump'); // too heavy now
    scenes.clear();
  });

  it('while carrying, the aim indicator points at the target and lands within the throw range', async () => {
    const { scene, scenes, run, tap } = await setup();
    run(0.1);
    tap();
    const aim = scene.throwAim!;
    expect(aim).not.toBeNull();
    const toDummy = Math.atan2(scene.dummy.y - aim.from.y, scene.dummy.x - aim.from.x);
    const toLanding = Math.atan2(aim.to.y - aim.from.y, aim.to.x - aim.from.x);
    expect(Math.abs(toDummy - toLanding)).toBeLessThan(0.05);
    const reach = Math.hypot(aim.to.x - aim.from.x, aim.to.y - aim.from.y);
    expect(reach).toBeGreaterThan(3);
    expect(reach).toBeLessThan(12);
    scenes.clear();
  });

  it("Inferno's throws catch fire: the chair hits the dummy and sets it alight", async () => {
    const { scene, scenes, run, runUntil, tap, pickUp } = await setup(ROOM, 'inferno');
    run(0.1);
    pickUp();
    tap();
    runUntil(() => scene.dummy.hp < 1000, 2);
    expect(scene.dummy.hp).toBeLessThan(1000);
    expect(scene.dummy.burning).toBe(true);
    scenes.clear();
  });

  it('a fire extinguisher bursts into foam when it breaks', async () => {
    const { scene, scenes, run, tap, pickUp, runUntil } = await setup({
      ...ROOM,
      props: [{ kind: 'fire-extinguisher', x: 4.0, y: 4 }],
      dummyStart: { x: 1, y: 1 },
    });
    run(0.1);
    pickUp(); // pick it up
    expect(scene.player.carrying).toBe('fire-extinguisher');
    scene.drainSounds();
    tap(); // throw it into the far wall (it is metal: it may need more than one landing)
    const broke = () => scene.propStates.find((p) => p.kind === 'fire-extinguisher')!.broken;
    runUntil(broke, 3);
    // Not every throw breaks steel; hit it until it does.
    for (let i = 0; i < 12 && !broke(); i++) {
      scene.props!.hitWhere(() => true, { blow: 'kick', damage: 60, strength: 200, direction: { x: 1, y: 0 } });
      run(0.05);
    }
    expect(broke()).toBe(true);
    run(0.1);
    expect(scene.drainSounds()).toContain('foam-burst');
    scenes.clear();
  });
});
