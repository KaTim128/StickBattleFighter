import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaProps } from '../../../src/environment/arena-props';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat } from '../../../src/online/seats';
import { PROP_KEYFRAME_TICKS } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Online arenas are the real arenas, furniture included (owner, 03/12/2026: "multiplayer arenas identical to single player"). The server decides what the
 * furniture does; every phone starts from the same layout and is told what changed.
 */
const STEP = 1 / 60;
const frame = (seq: number): InputFrame => ({ seq, mx: 0, my: 0, melee: false, sprint: false, press: [] });
const propsOf = (s: FightArenaScene): ArenaProps => (s as unknown as { props: ArenaProps }).props;

async function phone(seat: number) {
  const mine = new PlayerIntents();
  const foe = new PlayerIntents();
  const scene = new FightArenaScene(
    layoutForSeat(HOUSE_FIGHT, seat, 2),
    new Container(),
    mine,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: seat === 0 ? 'inferno' : 'shroud',
      opponent: seat === 0 ? 'shroud' : 'inferno',
      match: { spectate: false },
      humanOpponent: foe,
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  return { scene, scenes, mine, foe };
}

describe('online furniture', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the server, and every phone, start with the same furniture the solo arena has', async () => {
    const sim = await FightSim.create({ arena: 'house', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const server = propsOf((sim as unknown as { scene: FightArenaScene }).scene);
    const one = await phone(1);
    expect(HOUSE_FIGHT.props.length).toBeGreaterThan(20);
    expect(layoutForSeat(HOUSE_FIGHT, 1, 2).props).toBe(HOUSE_FIGHT.props);
    expect(server.props.length).toBe(propsOf(one.scene).props.length);
    expect(server.props.length).toBeGreaterThan(20);
    sim.dispose();
    one.scenes.clear();
  }, 60_000);

  it('what the server does to the furniture (a shove, a break) happens on the other phone too, and a late phone catches up', async () => {
    const sim = await FightSim.create({ arena: 'house', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const serverScene = (sim as unknown as { scene: FightArenaScene }).scene;
    const server = propsOf(serverScene);
    const p = await phone(1);
    const session = new OnlineSession(p.scene, p.mine, [p.foe], 1, () => {});
    const client = propsOf(p.scene).props;
    const shove = server.props.find((x) => x.kind.movable && x.body && x.hp !== null && !x.broken)!;
    const smash = server.props.find(
      (x) => x !== shove && x.hp !== null && x.body && !x.broken && x.kind.durability !== null,
    )!;
    const start = { ...shove.pose };
    let seq = 0;
    const run = (steps: number, target: FightArenaScene, ses: OnlineSession | null) => {
      for (let i = 0; i < steps; i++) {
        sim.input(0, frame(++seq));
        sim.input(1, frame(seq));
        const last = sim.advance(STEP).at(-1);
        if (last && ses) {
          ses.onSnapshot(last, sim.takeRelay(0));
          sim.takeRelay(1);
        }
        p.scenes.update(STEP);
        ses?.step(STEP);
        void target;
      }
    };
    run(60 * 5, p.scene, session); // through the countdown
    // The server alone shoves one piece and smashes another (as a fighter's blows would).
    server.hitWhere((r) => r.x0 <= start.x && r.x1 >= start.x && r.y0 <= start.y && r.y1 >= start.y, {
      blow: 'strike',
      damage: 1,
      strength: 1800,
      direction: { x: 1, y: 0 },
    });
    const sp = smash.pose;
    server.hitWhere((r) => r.x0 <= sp.x && r.x1 >= sp.x && r.y0 <= sp.y && r.y1 >= sp.y && true, {
      blow: 'strike',
      damage: 9999,
      strength: 900,
      direction: { x: 0, y: 1 },
    });
    expect(smash.broken).toBe(true);
    run(60 * 4, p.scene, session);
    const c = client.find((x) => x.index === shove.index)!;
    expect(Math.hypot(shove.pose.x - start.x, shove.pose.y - start.y)).toBeGreaterThan(0.2); // it really moved on the server
    expect(Math.hypot(c.pose.x - shove.pose.x, c.pose.y - shove.pose.y)).toBeLessThan(0.08);
    expect(client.find((x) => x.index === smash.index)!.broken).toBe(true);
    // A door the server broke is down on the phone too (and the walls likewise, by section).
    const serverDoors = (
      serverScene as unknown as { doors: { spec: { id: string }; broken: boolean; applyImpact(i: unknown): boolean }[] }
    ).doors;
    expect(serverDoors.length).toBeGreaterThan(0);
    serverDoors[0]!.applyImpact({ kind: 'strike', strength: 1e9, direction: { x: 0, y: 1 } });
    run(60, p.scene, session);
    const phoneDoors = (p.scene as unknown as { doors: { spec: { id: string }; broken: boolean }[] }).doors;
    expect(phoneDoors.find((d) => d.spec.id === serverDoors[0]!.spec.id)!.broken).toBe(true);

    // A phone that arrives later (a refreshed page) is brought up to date by the next keyframe.
    const late = await phone(1);
    const lateSession = new OnlineSession(late.scene, late.mine, [late.foe], 1, () => {});
    for (let i = 0; i < PROP_KEYFRAME_TICKS * 4; i++) {
      sim.input(0, frame(++seq));
      sim.input(1, frame(seq));
      const last = sim.advance(STEP).at(-1);
      if (last) {
        lateSession.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      late.scenes.update(STEP);
      lateSession.step(STEP);
    }
    const l = propsOf(late.scene).props;
    expect(l.find((x) => x.index === smash.index)!.broken).toBe(true);
    const lp = l.find((x) => x.index === shove.index)!.pose;
    expect(Math.hypot(lp.x - shove.pose.x, lp.y - shove.pose.y)).toBeLessThan(0.08);
    sim.dispose();
    p.scenes.clear();
    late.scenes.clear();
  }, 120_000);
});
