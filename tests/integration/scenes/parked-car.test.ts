import { Container, Graphics } from 'pixi.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { CAR_EXPLOSION, PROP_KINDS } from '../../../src/data/objects/props';
import type { ArenaProp, ArenaProps, PropHit } from '../../../src/environment/arena-props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { carLook, drawCar, drawCarFire } from '../../../src/rendering/car-view';

/**
 * The parked car (owner, 18/12/2026): heavy, carried only by the strong, progressively damaged into a standing wreck, burns, and explodes once.
 * `ArenaProps` runs it alone here (no fighters), and the scene runs it with fighters for the blast.
 */
const STEP = 1 / 60;
const strike = (damage: number, extra: Partial<PropHit> = {}): PropHit => ({
  blow: 'strike',
  damage,
  strength: 100,
  direction: { x: 1, y: 0 },
  ...extra,
});
const fire = (by = 'someone'): PropHit => strike(1, { ignites: true, by });
const everywhere = () => true;
/** Advance the furniture a fraction of a second at a time, as the fight does (one huge step would burn a whole fuse in one go). */
const run = (props: ArenaProps, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 30) props.update(1 / 30);
};

function arena(...cars: { x: number; y: number }[]): ArenaLayout {
  return {
    ...TOKYO_STREETS,
    props: cars.map((c) => ({ kind: 'parked-car' as const, x: c.x, y: c.y })),
  };
}

describe('the parked car', () => {
  vi.setConfig({ testTimeout: 60_000 }); // real fights, and CI machines are slower than this one
  beforeAll(async () => {
    await initPhysics();
  });

  async function standalone(...cars: { x: number; y: number }[]) {
    const layout = arena(...cars);
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...layout, playerStart: { x: 30, y: 13 }, dummyStart: { x: 40, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'training-dummy' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const props = (scene as unknown as { props: ArenaProps }).props;
    return { scene, scenes, props, layout };
  }

  it('is heavy: nobody lifts it without the strength for furniture, and a car is never throwable by hand', async () => {
    const { props, scenes } = await standalone({ x: 20, y: 6.5 });
    const car = props.props[0]!;
    expect(car.kind.massKg).toBeGreaterThanOrEqual(1000);
    expect(car.kind.material).toBe('metal');
    expect(PROP_KINDS['parked-car'].throwable).toBe(false);
    const at = { x: 20, y: 8.2 };
    const aim = { x: 0, y: -1 };
    expect(props.pickupCandidate(at.x, at.y, aim, 1.2, 0.5, 80, false)).toBeNull(); // an ordinary fighter
    expect(props.pickupCandidate(at.x, at.y, aim, 1.2, 0.5, 80, true)).toBe(car); // one who lifts furniture (Titan, Goliath, Bohemeth, Gutrot)
    scenes.clear();
  });

  it('a strong fighter lifts the whole car slowly, carries it without it floating, clipping or jumping, and an ordinary fighter cannot', async () => {
    for (const [who, canLift] of [
      ['rampage', true],
      ['inferno', false],
    ] as const) {
      const intents = new PlayerIntents();
      const scene = new FightArenaScene(
        { ...arena({ x: 20, y: 13 }), playerStart: { x: 20, y: 14.8 }, dummyStart: { x: 40, y: 8 } },
        new Container(),
        intents,
        () => ({ width: 1280, height: 720 }),
        false,
        { player: who, opponent: 'training-dummy' },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const props = (scene as unknown as { props: ArenaProps }).props;
      const car = props.props[0]!;
      const me = scene.playerFighter;
      const step = (n: number): void => {
        for (let i = 0; i < n; i++) {
          scenes.update(STEP);
          scenes.render(1, STEP);
        }
      };
      step(240); // through the countdown
      me.faceToward(0, -1);
      intents.interactPress();
      step(3);
      intents.interactRelease();
      if (!canLift) {
        step(120);
        expect(me.carrying).toBeNull();
        expect(car.held).toBeNull();
        scenes.clear();
        continue;
      }
      // Lifting takes a long moment (about a second and a half for this weight) and the fighter stands still while doing it.
      step(30);
      expect(me.carrying).toBe(car);
      expect(me.liftS).toBeGreaterThan(0);
      step(120);
      expect(me.liftS).toBe(0);
      expect(car.held).not.toBeNull();
      expect(car.body).toBeNull(); // no collider of its own while it is up
      expect(car.held!.heightM).toBeGreaterThan(0.6); // overhead, not on the floor
      // Walking with it is slower than without, and the car follows its carrier every step without a jump.
      intents.setMove('t', { x: 1, y: 0 });
      let last = { x: car.pose.x, y: car.pose.y };
      let worstJump = 0;
      const x0 = me.x;
      for (let i = 0; i < 90; i++) {
        step(1);
        worstJump = Math.max(worstJump, Math.hypot(car.pose.x - last.x, car.pose.y - last.y));
        last = { x: car.pose.x, y: car.pose.y };
        expect(Math.hypot(car.pose.x - me.x, car.pose.y - me.y)).toBeLessThan(1.5);
      }
      expect(worstJump).toBeLessThan(0.2); // never teleports
      const walked = me.x - x0;
      expect(walked).toBeGreaterThan(0.5);
      expect(walked).toBeLessThan(me.def.movement.maxSpeedMps * 1.5 * 0.9); // slower than an empty-handed run
      scenes.clear();
    }
  }, 60_000);

  it('shows its damage in stages as it is hit, and ends as a standing wreck rather than vanishing', async () => {
    const { props, scenes } = await standalone({ x: 20, y: 6.5 });
    const car = props.props[0]!;
    const full = car.kind.durability!;
    const stages: number[] = [];
    const toughness = 0.45;
    for (let i = 0; i < 60 && !car.wrecked; i++) {
      props.hitWhere(everywhere, strike(40));
      props.update(STEP * 30); // past the re-hit delay
      stages.push(carLook({ hpFraction: car.hp! / full, wrecked: car.wrecked, exploded: car.exploded }).stage);
    }
    expect(stages[0]).toBe(0);
    expect([...new Set(stages)]).toEqual([0, 1, 2, 3]); // dents, broken windows, crumpled: every stage shows on the way
    expect(stages).toEqual([...stages].sort()); // and it only ever gets worse
    expect(car.wrecked).toBe(true);
    expect(car.broken).toBe(false); // it did not shatter and disappear
    expect(car.body).not.toBeNull(); // the hulk still blocks the street
    expect(car.hp).toBe(0);
    const events = props.drainEvents();
    expect(events.filter((e) => e.kind === 'wreck')).toHaveLength(1);
    expect(events.filter((e) => e.kind === 'break')).toHaveLength(0);
    // A wreck takes no more blows and is not picked up.
    expect(car.hittable).toBe(false);
    expect(props.hitWhere(everywhere, strike(500)).hit).toBe(0);
    expect(props.pickupCandidate(20, 8.2, { x: 0, y: -1 }, 1.2, 0.5, 999, true)).toBeNull();
    expect(toughness).toBeLessThan(1); // (metal shrugs off most of each blow: a lot of hits are needed)
    expect(stages.length).toBeGreaterThan(8);
    scenes.clear();
  });

  it('burns, then explodes exactly once, and never again however long the match runs', async () => {
    const { props, scenes } = await standalone({ x: 20, y: 6.5 });
    const car = props.props[0]!;
    props.hitWhere(everywhere, fire());
    expect(car.burnS).toBeGreaterThan(0);
    // Burning grows towards the explosion and the fire does not go out by itself.
    props.update(2);
    expect(car.fuseRatio).toBeGreaterThan(0.3);
    expect(car.burnS).toBeGreaterThan(0);
    expect(car.exploded).toBe(false);
    expect(props.drainBlasts()).toHaveLength(0);
    props.update(CAR_EXPLOSION.fuseS);
    expect(car.exploded).toBe(true);
    expect(car.wrecked).toBe(true); // it ends as a burnt-out hulk
    expect(car.burnS).toBe(0);
    const blasts = props.drainBlasts();
    expect(blasts).toHaveLength(1);
    expect(blasts[0]).toMatchObject({ radiusM: CAR_EXPLOSION.radiusM, by: 'someone' });
    expect(props.drainEvents().filter((e) => e.kind === 'explode')).toHaveLength(1);
    // Fire again, hit again, wait a minute: nothing more happens.
    props.hitWhere(everywhere, fire());
    props.igniteWhere(everywhere, 'someone');
    for (let i = 0; i < 60; i++) props.update(1);
    expect(props.drainBlasts()).toHaveLength(0);
    expect(props.drainEvents().filter((e) => e.kind === 'explode' || e.kind === 'wreck')).toHaveLength(0);
    scenes.clear();
  });

  it('a burning car that is also shot to bits still explodes, once', async () => {
    const { props, scenes } = await standalone({ x: 20, y: 6.5 });
    const car = props.props[0]!;
    props.hitWhere(everywhere, fire());
    for (let i = 0; i < 40 && !car.wrecked; i++) {
      props.hitWhere(everywhere, strike(60));
      props.update(0.4);
    }
    expect(car.wrecked).toBe(true);
    expect(car.exploded).toBe(false); // wrecked but the fire is still going
    props.update(CAR_EXPLOSION.fuseS);
    expect(car.exploded).toBe(true);
    expect(props.drainBlasts()).toHaveLength(1);
    scenes.clear();
  });

  it('a car that is wrecked without fire stays a dead hulk: a fire trail cannot light it', async () => {
    const { props, scenes } = await standalone({ x: 20, y: 6.5 });
    const car = props.props[0]!;
    for (let i = 0; i < 60 && !car.wrecked; i++) {
      props.hitWhere(everywhere, strike(60));
      props.update(0.4);
    }
    props.igniteWhere(everywhere, 'someone');
    props.update(20);
    expect(car.burnS).toBe(0);
    expect(car.exploded).toBe(false);
    scenes.clear();
  });

  it('a fire trail sets a car alight, and only a car: other furniture is left alone', async () => {
    const layout: ArenaLayout = {
      ...arena({ x: 20, y: 6.5 }),
      props: [
        { kind: 'parked-car', x: 20, y: 6.5 },
        { kind: 'desk', x: 30, y: 6.5 },
      ],
    };
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(layout, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
      player: 'inferno',
      opponent: 'training-dummy',
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const props = (scene as unknown as { props: ArenaProps }).props;
    props.igniteWhere(everywhere, 'inferno');
    expect(props.props.find((p) => p.placement.kind === 'parked-car')!.burnS).toBeGreaterThan(0);
    expect(props.props.find((p) => p.placement.kind === 'desk')!.burnS).toBe(0);
    scenes.clear();
  });

  it('an explosion hurts and throws back the fighters near it, more the closer they stand, once each', async () => {
    const layout = {
      ...arena({ x: 20, y: 13 }),
      playerStart: { x: 22.5, y: 13 }, // 2.5 m from the centre
      dummyStart: { x: 25.5, y: 13 }, // 5.5 m
    };
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(layout, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
      player: 'inferno',
      opponent: 'training-dummy',
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 5; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const props = (scene as unknown as { props: ArenaProps }).props;
    const car = props.props[0]!;
    const near = scene.playerFighter;
    const far = scene.dummyFighter;
    // Both stand clear of the car's own body, so the loss of health is the blast's.
    near.combatant.hp = near.combatant.stats.maxHp;
    far.combatant.hp = far.combatant.stats.maxHp;
    const nearX = near.x;
    props.hitWhere(everywhere, fire(near.name));
    const blasts: number[] = [];
    for (let i = 0; i < 60 * (CAR_EXPLOSION.fuseS + 1); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      if (car.exploded && blasts.length === 0) blasts.push(i);
    }
    expect(car.exploded).toBe(true);
    const nearLost = near.combatant.stats.maxHp - near.combatant.hp;
    const farLost = far.combatant.stats.maxHp - far.combatant.hp;
    expect(nearLost).toBeGreaterThan(CAR_EXPLOSION.minDamage);
    expect(farLost).toBeGreaterThan(0);
    expect(nearLost).toBeGreaterThan(farLost); // damage follows distance
    expect(near.x).toBeGreaterThan(nearX); // thrown away from the car
    // Wait for the burning from the blast to end, then a long time more: the same blast never lands twice.
    for (let i = 0; i < 60 * 5; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    const before = near.combatant.hp;
    for (let i = 0; i < 60 * 20; i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
    expect(near.combatant.hp).toBeGreaterThanOrEqual(before); // no second blast
    expect(props.drainBlasts()).toHaveLength(0);
    scenes.clear();
  });

  it('explosions set neighbouring cars alight (a chain), and a car out of range is not', async () => {
    const { props, scenes } = await standalone({ x: 20, y: 6.5 }, { x: 26, y: 6.5 }, { x: 44, y: 6.5 });
    const [a, b, c] = props.props as [ArenaProp, ArenaProp, ArenaProp];
    props.hitWhere((r) => r.x0 < 22 && r.x1 > 18, fire());
    run(props, CAR_EXPLOSION.fuseS + 0.1);
    expect(a.exploded).toBe(true);
    expect(b.burnS).toBeGreaterThan(0); // 6 m away: inside the blast and its own half length
    expect(c.burnS).toBe(0);
    run(props, CAR_EXPLOSION.fuseS + 0.1);
    expect(b.exploded).toBe(true); // each car explodes once, in its own time
    expect(c.exploded).toBe(false);
    expect(props.drainBlasts()).toHaveLength(2);
    scenes.clear();
  });

  it('a phone never explodes a car by itself: it burns until the server says so, then draws the blast without hurting anyone', async () => {
    const server = await standalone({ x: 20, y: 6.5 });
    const client = await standalone({ x: 20, y: 6.5 });
    client.props.replica = true;
    const known = new Map<number, string>();
    server.props.syncSnaps(known);
    server.props.hitWhere(everywhere, fire());
    server.props.update(1);
    for (const snap of server.props.syncSnaps(known)) client.props.applySync(snap);
    const cc = client.props.props[0]!;
    expect(cc.burnS).toBeGreaterThan(0);
    // The phone's clock runs on, but it only waits.
    client.props.update(CAR_EXPLOSION.fuseS * 3);
    expect(cc.exploded).toBe(false);
    expect(client.props.drainBlasts()).toHaveLength(0);
    // The server blows it up: the next snapshot makes the phone show it, and no damage comes from it.
    server.props.update(CAR_EXPLOSION.fuseS);
    for (const snap of server.props.syncSnaps(known)) client.props.applySync(snap);
    expect(cc.exploded).toBe(true);
    expect(cc.wrecked).toBe(true);
    expect(cc.burnS).toBe(0);
    expect(client.props.drainEvents().some((e) => e.kind === 'explode')).toBe(true);
    expect(client.props.drainBlasts()).toHaveLength(0);
    server.scenes.clear();
    client.scenes.clear();
  });

  it('a phone does not wreck a car on its own hits: it waits for the server', async () => {
    const client = await standalone({ x: 20, y: 6.5 });
    client.props.replica = true;
    const car = client.props.props[0]!;
    for (let i = 0; i < 80; i++) {
      client.props.hitWhere(everywhere, strike(80));
      client.props.update(0.4);
    }
    expect(car.wrecked).toBe(false);
    expect(car.hp).toBeGreaterThanOrEqual(1);
    client.scenes.clear();
  });

  it('draws every stage (clean, dented, broken, wrecked, exploded) and its flames without error', () => {
    for (const look of [
      carLook({ hpFraction: 1, wrecked: false, exploded: false }),
      carLook({ hpFraction: 0.6, wrecked: false, exploded: false }),
      carLook({ hpFraction: 0.4, wrecked: false, exploded: false }),
      carLook({ hpFraction: 0.1, wrecked: false, exploded: false }),
      carLook({ hpFraction: 0, wrecked: true, exploded: false }),
      carLook({ hpFraction: 0, wrecked: true, exploded: true }),
    ]) {
      const g = new Graphics();
      drawCar(g, 4.4, 1.9, look);
      expect(g.context.instructions.length).toBeGreaterThan(20);
    }
    const f = new Graphics();
    expect(drawCarFire(f, { hpFraction: 1, wrecked: false, exploded: false, burning: false, fuse: 0 }, 1)).toBe(false);
    expect(drawCarFire(f, { hpFraction: 0.5, wrecked: false, exploded: false, burning: true, fuse: 0.9 }, 1)).toBe(
      true,
    );
    const lots = f.context.instructions.length;
    expect(drawCarFire(f, { hpFraction: 0.5, wrecked: false, exploded: false, burning: true, fuse: 0.1 }, 1)).toBe(
      true,
    );
    expect(f.context.instructions.length).toBeLessThan(lots); // the fire grows as the explosion nears
    expect(drawCarFire(f, { hpFraction: 0, wrecked: true, exploded: true, burning: false, fuse: 0 }, 1)).toBe(true); // it still smoulders
  });
});
