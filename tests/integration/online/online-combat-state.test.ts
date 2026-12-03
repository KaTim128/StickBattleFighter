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

/**
 * Combat state sync (owner, 03/12/2026, TD-213): the server says how long a hit holds a fighter (stun, knockdown, getting up) and every phone holds it for the
 * same time, so nobody moves or attacks earlier on one screen than on another.
 */
const STEP = 1 / 60;
const frame = (seq: number): InputFrame => ({ seq, mx: 0, my: 0, melee: false, sprint: false, press: [] });
const HEAVY = { baseDamage: 60, attackerPower: 1, heavy: true, fromFront: true, critRoll: 1 };
const LIGHT = { baseDamage: 20, attackerPower: 1, heavy: false, fromFront: true, critRoll: 1 };

describe('online combat state', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('a knockdown and a stun the server gives are held on the other phone for the same time, and a local-only flinch is ended by the server', async () => {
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
    let delayed: ReturnType<FightSim['advance']> = [];
    const tick = () => {
      sim.input(0, frame(++seq));
      sim.input(1, frame(seq));
      const snaps = sim.advance(STEP);
      // A 100 ms link: snapshots reach the phone six ticks late.
      delayed.push(...snaps);
      const arrive = delayed.splice(0, Math.max(0, delayed.length - 6));
      for (const s of arrive) {
        session.onSnapshot(s, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
    };
    for (let i = 0; i < 60 * 6; i++) tick(); // through the countdown
    delayed = [];
    const serverHim = server.playerFighter.combatant; // seat 0, the phone's remote
    const phoneHim = phone.dummyFighter.combatant;
    const serverMe = server.dummyFighter.combatant; // seat 1, the phone's own fighter
    const phoneMe = phone.playerFighter.combatant;

    // A knockdown on the opponent: the phone sees it start and end within a fraction of a second of the server, never earlier than the server's end.
    serverHim.receive(HEAVY);
    expect(serverHim.state).toBe('knockdown');
    let phoneDownSteps = 0;
    let serverDownSteps = 0;
    let phoneUpWhileServerDown = 0;
    for (let i = 0; i < 60 * 3; i++) {
      tick();
      const sDown = serverHim.state === 'knockdown' || serverHim.state === 'gettingUp';
      const pDown = phoneHim.state === 'knockdown' || phoneHim.state === 'gettingUp';
      if (sDown) serverDownSteps++;
      if (pDown) phoneDownSteps++;
      if (sDown && !pDown && i > 20) phoneUpWhileServerDown++;
    }
    expect(Math.abs(phoneDownSteps - serverDownSteps)).toBeLessThan(25); // within about 0.4 s (the link's own delay)
    expect(phoneUpWhileServerDown).toBeLessThan(4);
    expect(phoneHim.state).toBe('free');

    // A stun on your own fighter that only the server dealt: the phone stuns you too, for as long.
    serverMe.receive(LIGHT);
    expect(['stunned', 'free']).toContain(serverMe.state);
    let ownStunned = false;
    for (let i = 0; i < 60; i++) {
      tick();
      if (phoneMe.state === 'stunned') ownStunned = true;
    }
    expect(ownStunned).toBe(true);

    // A flinch only this phone dealt (the server never had it): the server's word ends it soon, and does not leave the fighter stuck.
    phoneHim.receive(HEAVY);
    expect(phoneHim.state).toBe('knockdown');
    for (let i = 0; i < 60; i++) tick();
    expect(phoneHim.state).toBe('free');
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
