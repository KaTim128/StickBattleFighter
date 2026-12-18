import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { parseClientMessage } from '../../../src/online/protocol';
import { Room } from '../../../src/online/room';
import { layoutForSeat, remoteSeats } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** Online Boss Battle (owner, 18/12/2026): one or two players against one boss the host picks; the fourth seat stays empty. */
const FIGHTERS = new Set(['inferno', 'vesper', 'rawa', 'necro', 'shroud', 'voltar', 'rampage', 'aerion']);

const bossRoom = (players: number) => {
  const r = new Room('ABCDE', FIGHTERS, 0);
  r.join('a', 'Alice', 0);
  if (players > 1) r.join('b', 'Bob', 0);
  r.setMode('a', '2v2');
  expect(r.setBots('a', 'boss', 'hard', 'rampage').ok).toBe(true);
  r.pick('a', 'inferno');
  r.setReady('a', true);
  if (players > 1) {
    r.pick('b', 'vesper');
    r.setReady('b', true);
  }
  return r;
};

describe('online Boss Battle room', () => {
  it('is a setting a client can send, with the boss fighter', () => {
    const m = parseClientMessage(JSON.stringify({ t: 'bots', fill: 'boss', difficulty: 'normal', boss: 'rampage' }));
    expect(m).toEqual({ ok: true, value: { t: 'bots', fill: 'boss', difficulty: 'normal', boss: 'rampage' } });
  });

  it('refuses a boss that is not a fighter', () => {
    const r = new Room('ABCDE', FIGHTERS, 0);
    r.join('a', 'Alice', 0);
    r.setMode('a', '2v2');
    expect(r.setBots('a', 'boss', 'normal', 'not-a-fighter').ok).toBe(false);
  });

  it('puts both players on one side and starts a lone player with an AI partner against the boss', () => {
    const r = bossRoom(1);
    expect(r.start('a').ok).toBe(true);
    const s = r.setup();
    expect(s.boss).toBe(true);
    expect(s.players).toHaveLength(4);
    expect(s.players[0]).toMatchObject({ fighter: 'inferno' });
    expect(s.players[1]).toMatchObject({ bot: true });
    expect(s.players[1]!.fighter).not.toBe('rampage'); // the partner is not the boss
    expect(s.players[1]!.fighter).not.toBe('inferno');
    expect(s.players[2]).toMatchObject({ bot: true, fighter: 'rampage' }); // the boss
    expect(s.players[3]).toMatchObject({ bot: true, fighter: '' }); // the empty seat
  });

  it('seats two players side by side, on team A', () => {
    const r = bossRoom(2);
    expect(r.view('a').members.map((m) => m.team)).toEqual([0, 0]);
    expect(r.start('a').ok).toBe(true);
    const s = r.setup();
    expect(s.players.map((p) => p.bot === true)).toEqual([false, false, true, true]);
    expect(s.players[2]!.fighter).toBe('rampage');
  });

  it('holds only two players and shows the boss in the lobby view', () => {
    const r = bossRoom(2);
    expect(r.join('c', 'Cy', 0).ok).toBe(false);
    expect(r.view('a').boss).toBe('rampage');
  });

  it('survives a restore (a sleeping room) with the boss kept', () => {
    const r = bossRoom(1);
    const back = Room.restore(r.snapshot(), FIGHTERS);
    expect(back.bossFighter).toBe('rampage');
    expect(back.bots).toBe('boss');
  });
});

describe('online Boss Battle fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  const seats = (humans: number) => [
    { fighter: 'inferno' },
    humans > 1 ? { fighter: 'vesper' } : { fighter: 'necro', bot: true },
    { fighter: 'rampage', bot: true },
    { fighter: '', bot: true },
  ];

  it('the server fights the boss with three fighters, the boss cannot be knocked down, and snapshots them in seat order', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      mode: '2v2',
      boss: true,
      seats: seats(2),
      difficulty: 'hard',
    });
    const snaps = sim.advance(3);
    expect(snaps.length).toBeGreaterThan(0);
    const s = snaps.at(-1)!;
    expect(s.fighters).toHaveLength(3); // you, your partner, the boss: no fourth fighter
    // Team A on the left, the boss on the right.
    expect(s.fighters[0]!.x).toBeLessThan(16);
    expect(s.fighters[2]!.x).toBeGreaterThan(16);
    sim.dispose();
  }, 60_000);

  it('plays on for a long stretch without the boss ever falling over, and a lone player gets an AI partner', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      mode: '2v2',
      boss: true,
      seats: seats(1),
      difficulty: 'hard',
    });
    let fell = false;
    let partnerMoved = false;
    const first = sim.advance(1).at(-1)!;
    for (let i = 0; i < 60; i++) {
      for (const s of sim.advance(0.5)) {
        const st = s.fighters[2]!.state;
        // A boss is never floored (owner, 18/12/2026). It may be briefly stunned now: a stun ability, or its own missed heavy blow.
        if (st === 'knockdown' || st === 'gettingUp') fell = true;
        if (Math.hypot(s.fighters[1]!.x - first.fighters[1]!.x, s.fighters[1]!.y - first.fighters[1]!.y) > 0.5)
          partnerMoved = true;
      }
    }
    expect(fell).toBe(false);
    expect(partnerMoved).toBe(true);
    sim.dispose();
  }, 120_000);

  it('each phone stands you, your partner and the boss where the server does, and the boss copy is a boss', async () => {
    const server = (await FightSim.create({ arena: 'colosseum', mode: '2v2', boss: true, seats: seats(2) }))
      .advance(1 / 20)
      .at(-1)!;
    const ids = ['inferno', 'vesper', 'rampage'];
    for (const seat of [0, 1]) {
      const [mate, boss] = remoteSeats(seat, 4) as [number, number, number];
      const scene = new FightArenaScene(
        layoutForSeat(COLOSSEUM, seat, 4),
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: ids[seat], opponent: ids[2], match: { spectate: false }, squad: { ally: ids[mate]! }, boss: true },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
      expect(near(scene.playerFighter, server.fighters[seat]!), `seat ${seat} itself`).toBeLessThan(0.6);
      expect(near(scene.squad[0]!, server.fighters[mate]!), `seat ${seat} sees its partner`).toBeLessThan(0.6);
      expect(near(scene.dummyFighter, server.fighters[boss]!), `seat ${seat} sees the boss`).toBeLessThan(0.6);
      expect(scene.squad).toHaveLength(1); // no second foe
      expect(scene.dummyFighter.combatant.bossGuard).not.toBeNull();
      scenes.clear();
    }
  }, 120_000);
});
