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

/** Owner, 04/12/2026: Spin Cycle on Goliath (who was on the ground) sent both fighters swinging round the map. Played online: server plus the grabbed player's phone. */
const STEP = 1 / 60;
const frame = (seq: number, press: InputFrame['press'] = [], mx = 0, my = 0): InputFrame => ({
  seq,
  mx,
  my,
  melee: false,
  sprint: false,
  press,
});
const sceneOf = (sim: FightSim): FightArenaScene => (sim as unknown as { scene: FightArenaScene }).scene;

describe('Spin Cycle online', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Bohemeth spinning Goliath stays tidy on the server and on the grabbed player’s phone', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'bohemeth' }, { fighter: 'goliath' }] });
    const server = sceneOf(sim);
    const mine = new PlayerIntents();
    const foe = new PlayerIntents();
    const phone = new FightArenaScene(
      layoutForSeat(COLOSSEUM, 1, 2),
      new Container(),
      mine,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'goliath', opponent: 'bohemeth', match: { spectate: false }, humanOpponent: foe },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => phone);
    const session = new OnlineSession(phone, mine, [foe], 1, (f) => sim.input(1, f));
    let seq = 0;
    let seq1 = 0;
    // Walk Bohemeth up to Goliath, then cast Spin Cycle (button a1).
    let cast = false;
    let maxSpeedServer = 0;
    let maxSpeedPhone = 0;
    let maxGap = 0;
    let spun = false;
    let minWorldBound = 1e9;
    let maxWorldBound = -1e9;
    const prev = { sx: 0, sy: 0, px: 0, py: 0 };
    for (let i = 0; i < 60 * 25; i++) {
      const dx = server.dummyFighter.x - server.playerFighter.x;
      const dy = server.dummyFighter.y - server.playerFighter.y;
      const d = Math.hypot(dx, dy);
      if (!cast && d > 1.3 && i > 60 * 5) sim.input(0, frame(++seq, [], dx / d, dy / d));
      else if (!cast && i > 60 * 5) {
        sim.input(0, frame(++seq, ['a1']));
        cast = true;
      } else sim.input(0, frame(++seq));
      sim.input(1, frame(++seq1));
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      if (i > 60 * 5) {
        maxSpeedServer = Math.max(
          maxSpeedServer,
          Math.hypot(server.playerFighter.x - prev.sx, server.playerFighter.y - prev.sy) / STEP,
        );
        maxSpeedPhone = Math.max(
          maxSpeedPhone,
          Math.hypot(phone.dummyFighter.x - prev.px, phone.dummyFighter.y - prev.py) / STEP,
        );
      }
      prev.sx = server.playerFighter.x;
      prev.sy = server.playerFighter.y;
      prev.px = phone.dummyFighter.x;
      prev.py = phone.dummyFighter.y;
      if (server.abilities!.world.spunBy(server.dummyFighter.name, server.abilities!)) spun = true;
      if (cast) {
        maxGap = Math.max(
          maxGap,
          Math.hypot(phone.dummyFighter.x - server.playerFighter.x, phone.dummyFighter.y - server.playerFighter.y),
        );
        minWorldBound = Math.min(minWorldBound, server.playerFighter.x);
        maxWorldBound = Math.max(maxWorldBound, server.playerFighter.x);
      }
    }
    console.log('SPIN', JSON.stringify({ spun, maxSpeedServer, maxSpeedPhone, maxGap, minWorldBound, maxWorldBound }));
    expect(spun).toBe(true);
    expect(maxGap).toBeLessThan(1.5);
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
