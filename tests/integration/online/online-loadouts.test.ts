import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { VOLTAR_KIT } from '../../../src/data/abilities/voltar';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { Room } from '../../../src/online/room';
import { layoutForSeat } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 04/12/2026: Voltar's Thunder Circuit (his swapped-in fifth ability) showed as another attack on the opponent's screen: the loadout never left the owner's phone. */
const STEP = 1 / 60;
const frame = (seq: number, press: InputFrame['press'] = []): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press,
});
const THUNDER = [VOLTAR_KIT.a1.id, VOLTAR_KIT.a2.id, 'thunderCircuit', VOLTAR_KIT.a4.id];
const sceneOf = (sim: FightSim): FightArenaScene => (sim as unknown as { scene: FightArenaScene }).scene;

describe('online ability loadouts', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the room carries each player’s equipped four to the fight set-up and the room view', () => {
    const room = new Room('ABCDE', new Set(['voltar', 'inferno']), 0);
    room.join('a', 'ANA', 0);
    room.join('b', 'BEN', 0);
    expect(room.pick('a', 'voltar', THUNDER).ok).toBe(true);
    expect(room.pick('b', 'inferno').ok).toBe(true);
    const view = room.view('a');
    expect(view.members.find((m) => m.fighter === 'voltar')?.equipped).toEqual(THUNDER);
    room.setReady('a', true);
    room.setReady('b', true);
    expect(room.start('a').ok).toBe(true);
    const players = room.setup().players;
    expect(players[0]!.equipped).toEqual(THUNDER);
    expect(players[1]!.equipped).toBeUndefined();
  });

  it('Thunder Circuit is on the same button on the server and on the other phone, and casts as Thunder Circuit on both', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      seats: [{ fighter: 'voltar', equipped: THUNDER }, { fighter: 'inferno' }],
    });
    const server = sceneOf(sim);
    expect(server.playerFighter.caster!.def('a3').id).toBe('thunderCircuit');

    // Seat 1's phone: it plays Inferno and sees Voltar as its opponent, built from the same loadouts the server announced.
    const mine = new PlayerIntents();
    const foe = new PlayerIntents();
    const phone = new FightArenaScene(
      layoutForSeat(COLOSSEUM, 1, 2),
      new Container(),
      mine,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'inferno',
        opponent: 'voltar',
        match: { spectate: false },
        humanOpponent: foe,
        loadouts: { opponent: { equipped: THUNDER } },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => phone);
    const session = new OnlineSession(phone, mine, [foe], 1, (f) => sim.input(1, f));
    expect(phone.dummyFighter.caster!.def('a3').id).toBe('thunderCircuit');

    // Voltar casts it; both copies are casting the same ability.
    let seq = 0;
    sim.input(0, frame(++seq));
    sim.input(1, frame(1));
    let serverCast = '';
    let phoneCast = '';
    for (let i = 0; i < 60 * 12; i++) {
      if (i === 60 * 5) sim.input(0, frame(++seq, ['a3']));
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      serverCast ||= server.playerFighter.caster?.cast?.def.id ?? '';
      phoneCast ||= phone.dummyFighter.caster?.cast?.def.id ?? '';
    }
    expect(serverCast).toBe('thunderCircuit');
    expect(phoneCast).toBe('thunderCircuit');
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
