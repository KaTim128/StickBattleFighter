import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { CAR_EXPLOSION } from '../../../src/data/objects/props';
import type { ArenaProps } from '../../../src/environment/arena-props';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** The parked car online (owner, 18/12/2026): the server alone decides damage, fire and the explosion; every phone is told and draws the same car. */
const STEP = 1 / 60;
const frame = (seq: number): InputFrame => ({ seq, mx: 0, my: 0, melee: false, sprint: false, press: [] });
const propsOf = (s: FightArenaScene): ArenaProps => (s as unknown as { props: ArenaProps }).props;

describe('the parked car online', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('burns, wrecks and explodes on the server once, and the phone shows each of those without running its own explosion', async () => {
    const sim = await FightSim.create({
      arena: 'tokyo-streets',
      seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }],
    });
    const serverScene = (sim as unknown as { scene: FightArenaScene }).scene;
    const server = propsOf(serverScene);
    const mine = new PlayerIntents();
    const foe = new PlayerIntents();
    const scene = new FightArenaScene(
      layoutForSeat(TOKYO_STREETS, 1, 2),
      new Container(),
      mine,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'shroud', opponent: 'inferno', match: { spectate: false }, humanOpponent: foe },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const session = new OnlineSession(scene, mine, [foe], 1, () => {});
    const phone = propsOf(scene);
    let seq = 0;
    const run = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) {
        sim.input(0, frame(++seq));
        sim.input(1, frame(seq));
        const last = sim.advance(STEP).at(-1);
        if (last) {
          session.onSnapshot(last, sim.takeRelay(0));
          sim.takeRelay(1);
        }
        scenes.update(STEP);
        session.step(STEP);
      }
    };
    run(5); // through the countdown
    const car = server.props.find((p) => p.placement.kind === 'parked-car')!;
    const copy = phone.props.find((p) => p.index === car.index)!;
    expect(phone.replica).toBe(true);
    // Hits chip it on both; the server's durability is the one that counts, and the phone never wrecks it on its own.
    server.hitWhere((r) => r.x0 <= car.pose.x && r.x1 >= car.pose.x, {
      blow: 'strike',
      damage: 300,
      strength: 100,
      direction: { x: 1, y: 0 },
    });
    run(1);
    expect(car.hp).toBeLessThan(car.kind.durability!);
    expect(copy.hp).toBeLessThanOrEqual(car.hp! + 1);
    // The server sets it alight: the phone shows the fire, and the fuse runs there only to grow the flames.
    server.hitWhere((r) => r.x0 <= car.pose.x && r.x1 >= car.pose.x, {
      blow: 'strike',
      damage: 1,
      strength: 1,
      direction: { x: 1, y: 0 },
      ignites: true,
      by: serverScene.playerFighter.name,
    });
    run(2);
    expect(copy.burnS).toBeGreaterThan(0);
    expect(copy.exploded).toBe(false);
    run(CAR_EXPLOSION.fuseS);
    expect(car.exploded).toBe(true);
    expect(copy.exploded).toBe(true);
    expect(copy.wrecked).toBe(true);
    expect(copy.burnS).toBe(0);
    // Long after, nothing repeats on either side.
    run(20);
    expect(propsOf(serverScene).drainBlasts()).toHaveLength(0);
    expect(phone.drainBlasts()).toHaveLength(0);
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
