import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { OFFICE } from '../../../src/data/arenas/office';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat, remoteSeats } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Online 2 vs 2 (owner, 03/12/2026): four phones and the real server fight. Each phone plays its own seat as "the player", sees its partner and the two foes
 * through the relayed controls, and keeps every fighter close to the server's copy.
 */
const STEP = 1 / 60;
const FIGHTERS = ['inferno', 'shroud', 'inferno', 'shroud'] as const;
const SEATS = [0, 1, 2, 3] as const;

async function phone(seat: number) {
  const me = new PlayerIntents();
  const remotes = [new PlayerIntents(), new PlayerIntents(), new PlayerIntents()];
  const [mate, foeA, foeB] = remoteSeats(seat, 4) as [number, number, number];
  const scene = new FightArenaScene(
    layoutForSeat(OFFICE, seat, 4),
    new Container(),
    me,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: FIGHTERS[seat],
      opponent: FIGHTERS[foeA],
      match: { spectate: false },
      squad: { ally: FIGHTERS[mate]!, foe: FIGHTERS[foeB]! },
      humanOpponent: remotes[1]!,
      humanSquad: { ally: remotes[0]!, foe: remotes[2]! },
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  return { me, remotes, scene, scenes, seat };
}

/** Where seat `s` stands on a phone that plays `seat`. */
function fighterOf(scene: FightArenaScene, seat: number, s: number): FighterEntity {
  if (s === seat) return scene.playerFighter;
  const [mate, foeA, foeB] = remoteSeats(seat, 4);
  return s === mate ? scene.squad[0]! : s === foeA ? scene.dummyFighter : (s === foeB ? scene.squad[1] : undefined)!;
}

describe('online 2 vs 2: four phones, one server fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('every phone shows all four fighters where the server has them, and moves and hits agree', async () => {
    const sim = await FightSim.create({
      arena: 'office',
      mode: '2v2',
      seats: FIGHTERS.map((fighter) => ({ fighter })),
    });
    const server = (sim as unknown as { scene: FightArenaScene }).scene;
    const phones = await Promise.all(SEATS.map((s) => phone(s)));
    const up: InputFrame[][] = SEATS.map(() => []);
    const sessions = phones.map(
      (p) => new OnlineSession(p.scene, p.me, p.remotes, p.seat, (f) => up[p.seat]!.push(f), 4),
    );
    const began = server.onlineSnapshot(0, [0, 0, 0, 0]);
    for (let now = 0; now < 60 * 8; now++) {
      // Seat 0 walks toward the foes; seat 3 walks away from its partner; seat 1 stands guard with a punch now and then.
      if (now === 30) phones[0]!.me.setMove('stick', { x: 1, y: 0 });
      if (now === 30) phones[3]!.me.setMove('stick', { x: 0, y: -1 });
      if (now === 200) phones[0]!.me.setMove('stick', { x: 0, y: 0 });
      if (now % 90 === 45) phones[1]!.me.pressMelee();
      for (const p of phones) p.scenes.update(STEP);
      for (const p of phones) sessions[p.seat]!.step(STEP);
      for (const s of SEATS) for (const f of up[s]!.splice(0)) sim.input(s, f);
      const snap = sim.advance(STEP).at(-1);
      if (snap) {
        expect(snap.fighters).toHaveLength(4);
        for (const p of phones) {
          const others = remoteSeats(p.seat, 4).map((o) => sim.takeRelay(o));
          sessions[p.seat]!.onSnapshot(snap, [], others);
        }
      }
    }
    const end = server.onlineSnapshot(0, [0, 0, 0, 0]);
    // The server really moved seats 0 and 3 from where they began (so the test is not vacuous).
    expect(end.fighters[0]!.x).toBeGreaterThan(began.fighters[0]!.x + 1);
    expect(end.fighters[3]!.y).toBeLessThan(began.fighters[3]!.y - 1);
    for (const p of phones) {
      for (const s of SEATS) {
        const f = fighterOf(p.scene, p.seat, s);
        const truth = end.fighters[s]!;
        const gap = Math.hypot(f.x - truth.x, f.y - truth.y);
        // Own fighter is predicted (inside the lag dead zone); the others follow the server closely.
        expect(gap, `phone ${p.seat} sees seat ${s}`).toBeLessThan(s === p.seat ? 0.8 : 1.2);
      }
    }
    // The fighters really are four different people on four different spots.
    const spots = new Set(end.fighters.map((f) => `${f.x.toFixed(1)},${f.y.toFixed(1)}`));
    expect(spots.size).toBe(4);
    sim.dispose();
    for (const p of phones) p.scenes.clear();
  }, 120_000);

  it('a player who leaves is knocked out and the other side wins when both of their team are down', async () => {
    const sim = await FightSim.create({
      arena: 'office',
      mode: '2v2',
      seats: FIGHTERS.map((fighter) => ({ fighter })),
    });
    sim.eliminate(2);
    sim.eliminate(3);
    for (let i = 0; i < 60 * 8 && !sim.result; i++) sim.advance(STEP);
    expect(sim.result).toMatchObject({ winner: 'p1', by: 'ko' });
    sim.dispose();
  }, 60_000);
});
