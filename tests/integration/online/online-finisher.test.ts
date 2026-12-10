import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** Finishers online (owner, 10/12/2026): the server decides who finished whom and every phone shows that same finisher, once. */
const STEP = 1 / 60;
const frame = (seq: number): InputFrame => ({ seq, mx: 0, my: 0, melee: false, sprint: false, press: [] });

async function connect() {
  const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
  const server = (sim as unknown as { scene: FightArenaScene }).scene;
  const mine = new PlayerIntents();
  const foe = new PlayerIntents();
  const phone = new FightArenaScene(
    layoutForSeat(COLOSSEUM, 1, 2),
    new Container(),
    mine,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'shroud', opponent: 'inferno', match: { spectate: false }, humanOpponent: foe },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => phone);
  const session = new OnlineSession(phone, mine, [foe], 1, () => {});
  let seq = 0;
  const tick = () => {
    sim.input(0, frame(++seq));
    sim.input(1, frame(seq));
    for (const s of sim.advance(STEP)) {
      session.onSnapshot(s, sim.takeRelay(0));
      sim.takeRelay(1);
    }
    scenes.update(STEP);
    session.step(STEP);
  };
  for (let i = 0; i < 60 * 6; i++) tick(); // through the countdown
  return { server, phone, tick, scenes };
}

describe('online finishers', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the winner finisher the server picks plays on the loser phone too, and the winner phone shows none on its own fighter', async () => {
    const { server, phone, tick, scenes } = await connect();
    // Seat 0 (Inferno) knocks seat 1 (Shroud, this phone) out.
    server.dummyFighter.lastDamager = server.playerFighter;
    server.dummyFighter.combatant.takeUnguardedDamage(999999);
    for (let i = 0; i < 90; i++) tick();
    expect(server.dummyFighter.finisher).toBe('inferno');
    expect(phone.playerFighter.combatant.isKo).toBe(true);
    expect(phone.playerFighter.finisher).toBe('inferno'); // adopted from the server snapshot
    expect(phone.dummyFighter.finisher).toBeUndefined();
    expect(server.playerFighter.finisher).toBeUndefined();
    scenes.clear();
  }, 60_000);

  it('when the winner was already down the server says no finisher and the phone just fades', async () => {
    const { server, phone, tick, scenes } = await connect();
    server.playerFighter.combatant.takeUnguardedDamage(999999); // Inferno falls first
    for (let i = 0; i < 90; i++) tick();
    server.dummyFighter.lastDamager = server.playerFighter;
    server.dummyFighter.combatant.takeUnguardedDamage(999999); // then Shroud falls after
    for (let i = 0; i < 90; i++) tick();
    expect(server.dummyFighter.finisher).toBeNull();
    expect(phone.playerFighter.finisher).toBeNull();
    scenes.clear();
  }, 60_000);
});
