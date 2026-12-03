import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { AERION_KIT } from '../../../src/data/abilities/aerion';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 04/12/2026: Blinding Light replaces Feather Guard (Aerion's fifth ability): blind 2.5 s, then slow 1.5 s, abilities, ultimate and charges frozen 3 s. */
const STEP = 1 / 60;
const LOADOUT = [AERION_KIT.a1.id, AERION_KIT.a2.id, AERION_KIT.a3.id, 'blindingLight'];
const frame = (seq: number, press: InputFrame['press'] = []): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press,
});
const sceneOf = (sim: FightSim): FightArenaScene => (sim as unknown as { scene: FightArenaScene }).scene;

describe('Blinding Light', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('replaces Feather Guard: it is Aerion’s fifth ability and Feather Guard is gone', () => {
    expect(AERION_KIT.a5?.id).toBe('blindingLight');
    expect(AERION_KIT.a5?.name).toBe('Blinding Light');
    expect(JSON.stringify(AERION_KIT)).not.toMatch(/feather ?guard/i);
    expect(AERION_KIT.a5?.description).not.toMatch(/alternative|in place of|instead of|replaces/i);
  });

  it('single player: blind 2.5 s, then slow 1.5 s; no abilities and frozen charges for 3 s; moving and blocking stay free', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'aerion',
        opponent: 'inferno',
        fightBack: false,
        loadouts: { player: { equipped: LOADOUT } },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        scenes.update(STEP);
        scenes.render(1, STEP);
      }
    };
    run(0.3);
    const me = scene.playerFighter;
    const foe = scene.dummyFighter;
    expect(me.caster!.def('a4').id).toBe('blindingLight');
    const c = foe.combatant;
    const from = { x: me.x + 5, y: me.y };
    foe.placeAt(from);
    me.faceToward(1, 0);
    run(0.2);
    intents.pressAbility('a4');
    let hitAt = -1;
    for (let i = 0; i < 60 * 2 && hitAt < 0; i++) {
      run(STEP);
      if (c.blinded) hitAt = i * STEP;
    }
    expect(hitAt, 'the flash reaches the opponent').toBeGreaterThan(0);
    const meterAtHit = foe.caster!.meter;
    expect(c.blindLeftS).toBeGreaterThan(2.3);
    expect(c.blindLeftS).toBeLessThanOrEqual(2.5);
    expect(c.glareLeftS).toBeGreaterThan(2.3);
    expect(c.lockedOut).toBe(true);
    expect(c.slowed).toBe(false); // blind first
    expect(c.canAct).toBe(true); // never stunned: it can still move and defend
    run(1);
    expect(c.blinded).toBe(true);
    expect(c.slowed).toBe(false);
    expect(foe.caster!.meter).toBe(meterAtHit); // the charge stands still
    run(1.6); // ~2.6 s after the hit: the blind has ended and the slow has begun
    expect(c.blinded).toBe(false);
    expect(c.slowed).toBe(true);
    expect(c.lockedOut).toBe(true); // 3 s lock still on
    run(0.6); // ~3.2 s: the lock is over
    expect(c.lockedOut).toBe(false);
    run(1.2); // ~4.4 s: the slow is over too
    expect(c.slowed).toBe(false);
    scenes.clear();
  }, 60_000);

  it('multiplayer: the flash, the blindness, the lock and the slow happen on the server and on the hit player’s own phone', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      seats: [{ fighter: 'aerion', equipped: LOADOUT }, { fighter: 'inferno' }],
    });
    const server = sceneOf(sim);
    expect(server.playerFighter.caster!.def('a4').id).toBe('blindingLight');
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
        opponent: 'aerion',
        match: { spectate: false },
        humanOpponent: foe,
        loadouts: { opponent: { equipped: LOADOUT } },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => phone);
    const session = new OnlineSession(phone, mine, [foe], 1, (f) => sim.input(1, f));
    let seq = 0;
    sim.input(0, frame(++seq));
    sim.input(1, frame(1));
    const seen = {
      serverBlind: 0,
      phoneBlind: 0,
      phoneGlare: 0,
      phoneLock: false,
      phoneSlow: false,
      serverCast: '',
      phoneCast: '',
    };
    for (let i = 0; i < 60 * 10; i++) {
      if (i === 60 * 4) {
        // Stand them in the flash's range, facing each other (the arena's own spawn gap is wider than its reach).
        const a = server.playerFighter;
        server.dummyFighter.placeAt({ x: a.x + 5, y: a.y });
        a.faceToward(1, 0);
      }
      if (i === 60 * 5) sim.input(0, frame(++seq, ['a4']));
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      seen.serverCast ||= server.playerFighter.caster?.cast?.def.id ?? '';
      seen.phoneCast ||= phone.dummyFighter.caster?.cast?.def.id ?? '';
      seen.serverBlind = Math.max(seen.serverBlind, server.dummyFighter.combatant.blindLeftS);
      seen.phoneBlind = Math.max(seen.phoneBlind, phone.playerFighter.combatant.blindLeftS);
      seen.phoneGlare = Math.max(seen.phoneGlare, phone.playerFighter.combatant.glareLeftS);
      seen.phoneLock ||= phone.playerFighter.combatant.lockedOut;
      seen.phoneSlow ||= phone.playerFighter.combatant.slowed;
    }
    expect(seen.serverCast).toBe('blindingLight');
    expect(seen.phoneCast).toBe('blindingLight');
    expect(seen.serverBlind).toBeGreaterThan(2.3);
    expect(seen.phoneBlind).toBeGreaterThan(2.3);
    expect(seen.phoneGlare).toBeGreaterThan(2.3);
    expect(seen.phoneLock).toBe(true);
    expect(seen.phoneSlow).toBe(true);
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
