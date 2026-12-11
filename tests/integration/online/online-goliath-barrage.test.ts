import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { publishedLibrary } from '../../../src/config/published-library';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 04/12/2026: Goliath's ultimate hits an enemy standing behind him, and both players see the same thing. */
const STEP = 1 / 60;
const frame = (seq: number, press: InputFrame['press'] = []): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press,
});
const sceneOf = (sim: FightSim): FightArenaScene => (sim as unknown as { scene: FightArenaScene }).scene;

describe("Goliath's ultimate online", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('hits an enemy behind him and turns to them on the server and on the enemy’s phone', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'goliath' }, { fighter: 'inferno' }] });
    const server = sceneOf(sim);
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
        opponent: 'goliath',
        match: { spectate: false },
        humanOpponent: foe,
        library: publishedLibrary(), // the public config, as the server and every phone use it
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => phone);
    const session = new OnlineSession(phone, mine, [foe], 1, (f) => sim.input(1, f));
    let seq = 0;
    sim.input(0, frame(++seq));
    sim.input(1, frame(1));
    const goliath = server.playerFighter;
    const inferno = server.dummyFighter;
    let hpMin = Number.POSITIVE_INFINITY;
    let phoneHpMin = Number.POSITIVE_INFINITY;
    let faced = -1;
    let phoneCast = '';
    for (let i = 0; i < 60 * 9; i++) {
      if (i === 60 * 4) {
        goliath.faceToward(1, 0);
        inferno.placeAt({ x: goliath.x - 1.2, y: goliath.y }); // directly behind him
        goliath.caster!.fillMeter();
      }
      if (i === 60 * 4 + 5) sim.input(0, frame(++seq, ['ult']));
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      hpMin = Math.min(hpMin, inferno.combatant.hp);
      phoneHpMin = Math.min(phoneHpMin, phone.playerFighter.combatant.hp);
      phoneCast ||= phone.dummyFighter.caster?.cast?.def.id ?? '';
      if (i === 60 * 4 + 90) {
        const dx = inferno.x - goliath.x;
        const dy = inferno.y - goliath.y;
        faced = (goliath.aim.x * dx + goliath.aim.y * dy) / (Math.hypot(dx, dy) || 1);
      }
    }
    expect(hpMin, 'the enemy behind him is hurt on the server').toBeLessThan(inferno.combatant.stats.maxHp);
    expect(phoneHpMin, 'and on their own phone').toBeLessThan(phone.playerFighter.combatant.stats.maxHp);
    expect(phoneCast).toBe('relentlessBarrage');
    expect(faced).toBeGreaterThan(0.8);
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
