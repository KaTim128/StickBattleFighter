import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FIGHT_INTRO, FightArenaScene, WARMUP_RADIUS_M } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { SHAOLIN_GARDEN } from '../../../src/data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame, OnlineArena } from '../../../src/online/protocol';
import { layoutForSeat, ONLINE_START_GAP_M } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Multiplayer countdown and starts (owner, 03/12/2026): both players are frozen until the countdown ends, on the server and on every phone, the countdown
 * starts only once every phone has loaded the arena, and the two sides start about 12 m apart.
 */
const STEP = 1 / 60;
const frame = (seq: number, over: Partial<InputFrame> = {}): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press: [],
  ...over,
});
const LAYOUTS = {
  colosseum: COLOSSEUM,
  office: OFFICE,
  house: HOUSE_FIGHT,
  'tokyo-streets': TOKYO_STREETS,
  'chain-cage': CHAIN_CAGE,
  'shaolin-garden': SHAOLIN_GARDEN,
} as const;

const sceneOf = (sim: FightSim): FightArenaScene => (sim as unknown as { scene: FightArenaScene }).scene;

describe('online countdown and starts', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the server waits for every phone before the countdown starts, then both fighters may only warm up (walk within a small radius) until FIGHT', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      holdForPlayers: true,
      seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }],
    });
    const server = sceneOf(sim);
    // Nobody has arrived: the clock does not run, however long the server waits.
    for (let i = 0; i < 120; i++) expect(sim.advance(STEP)).toEqual([]);
    expect(server.introState?.t ?? 0).toBe(0);
    sim.input(0, frame(1));
    for (let i = 0; i < 60; i++) expect(sim.advance(STEP)).toEqual([]); // one of two phones is not enough
    sim.input(1, frame(1));
    const a0 = { x: server.playerFighter.x, y: server.playerFighter.y };
    const b0 = { x: server.dummyFighter.x, y: server.dummyFighter.y };
    // Both walk toward each other and press everything during the countdown (owner, 17/12/2026: they may walk within a small radius, nothing else works).
    let seq = 1;
    let frozenSteps = 0;
    while (server.introState) {
      sim.input(0, frame(++seq, { mx: 1, my: 0, melee: true, press: ['a1', 'dodge', 'jump'] }));
      sim.input(1, frame(++seq, { mx: -1, my: 0, melee: true, press: ['a1', 'dodge', 'jump'] }));
      sim.advance(STEP);
      frozenSteps++;
      expect(Math.hypot(server.playerFighter.x - a0.x, server.playerFighter.y - a0.y)).toBeLessThan(
        WARMUP_RADIUS_M + 0.2,
      );
      expect(Math.hypot(server.dummyFighter.x - b0.x, server.dummyFighter.y - b0.y)).toBeLessThan(
        WARMUP_RADIUS_M + 0.2,
      );
      expect(server.playerFighter.caster?.cast).toBeFalsy();
      expect(frozenSteps).toBeLessThan(60 * 8);
    }
    expect(frozenSteps * STEP).toBeGreaterThanOrEqual(FIGHT_INTRO.combatAtS - 0.1);
    // Once FIGHT is said, the controls work.
    for (let i = 0; i < 60; i++) {
      sim.input(0, frame(++seq, { mx: 1, my: 0 }));
      sim.advance(STEP);
    }
    expect(server.playerFighter.x).toBeGreaterThan(a0.x + 1);
    sim.dispose();
  }, 60_000);

  it('a phone stays frozen on the server clock and unlocks with the server, not before', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      holdForPlayers: true,
      seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }],
    });
    const server = sceneOf(sim);
    const mine = new PlayerIntents();
    const foe = new PlayerIntents();
    const client = new FightArenaScene(
      layoutForSeat(COLOSSEUM, 1, 2),
      new Container(),
      mine,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'shroud', opponent: 'inferno', match: { spectate: false }, humanOpponent: foe },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => client);
    client.startIntro({ fixedStarts: true, serverClock: true });
    const session = new OnlineSession(client, mine, [foe], 1, (f) => sim.input(1, f));
    sim.input(0, frame(1));
    let lockedTogether = 0;
    let clientUnlockedFirst = false;
    for (let i = 0; i < 60 * 8; i++) {
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      if (client.introState === null && server.introState !== null) clientUnlockedFirst = true;
      if (client.introState && server.introState) lockedTogether++;
    }
    expect(clientUnlockedFirst).toBe(false);
    expect(lockedTogether).toBeGreaterThan(150);
    expect(client.introState).toBeNull();
    sim.dispose();
    scenes.clear();
  }, 60_000);

  it.each(['colosseum', 'office', 'house', 'tokyo-streets'] as OnlineArena[])(
    '%s: the sides start about 12 m apart, for a Duel and a 2 vs 2, the same on every phone',
    async (arena) => {
      for (const count of [2, 4] as const) {
        const seats = Array.from({ length: count }, () => ({ fighter: 'inferno' }));
        const sim = await FightSim.create({ arena, mode: count === 4 ? '2v2' : 'duel', seats });
        const s = sceneOf(sim);
        const all =
          count === 4 ? [s.playerFighter, s.squad[0]!, s.dummyFighter, s.squad[1]!] : [s.playerFighter, s.dummyFighter];
        const near = all.slice(0, count / 2);
        const far = all.slice(count / 2);
        for (const a of near)
          for (const b of far) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(ONLINE_START_GAP_M - 1);
        // Everyone stands on clear floor (furniture is in the arena now): nothing is inside a wall, a desk or a column.
        const physics = (s as unknown as { physics: { isFree(at: { x: number; y: number }, r: number): boolean } })
          .physics;
        for (const f of all)
          expect(physics.isFree({ x: f.x, y: f.y }, f.def.body.footRadiusM), `${arena} ${f.name}`).toBe(true);
        // Seat 1's phone plays seat 1 from the very spot the server put it on.
        const layout = layoutForSeat(LAYOUTS[arena], 1, count);
        expect(layout.playerStart.x).toBeCloseTo(all[1]!.x, 6);
        expect(layout.playerStart.y).toBeCloseTo(all[1]!.y, 6);
        sim.dispose();
      }
    },
    60_000,
  );
});
