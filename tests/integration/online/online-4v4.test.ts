import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { layoutForSeat, remoteSeats } from '../../../src/online/seats';
import { initPhysics } from '../../../src/physics/physics-world';

/** Online 4 vs 4 (owner, 17/12/2026): the real server fight with eight seats, and a phone's own copy of it. */
const IDS = ['inferno', 'shroud', 'necro', 'voltar', 'rampage', 'aerion', 'magix', 'kurojin'] as const;
const seats = (humans: readonly number[]) =>
  IDS.map((fighter, i) => ({ fighter, ...(humans.includes(i) ? {} : { bot: true }) }));

describe('online 4 vs 4', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the server fights eight seats, humans and AI, and snapshots all eight in seat order', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', mode: '4v4', seats: seats([0, 5]), difficulty: 'normal' });
    const snaps = sim.advance(2);
    expect(snaps.length).toBeGreaterThan(0);
    const s = snaps.at(-1)!;
    expect(s.fighters).toHaveLength(8);
    // Seats 0 to 3 start on the left of the Colosseum, 4 to 7 on the right.
    for (let i = 0; i < 4; i++) expect(s.fighters[i]!.x).toBeLessThan(16);
    for (let i = 4; i < 8; i++) expect(s.fighters[i]!.x).toBeGreaterThan(16);
    sim.dispose();
  }, 60_000);

  it('the AI plays the empty seats and the human seats obey their own controls', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', mode: '4v4', seats: seats([0, 5]), difficulty: 'normal' });
    const first = sim.advance(0.5).at(-1)!;
    sim.input(5, { seq: 1, mx: 0, my: 0, melee: false, sprint: false, press: [] }); // seat 5 stands still
    let last = first;
    for (let i = 0; i < 20; i++) last = sim.advance(0.5).at(-1) ?? last;
    const moved = (seat: number) =>
      Math.hypot(last.fighters[seat]!.x - first.fighters[seat]!.x, last.fighters[seat]!.y - first.fighters[seat]!.y);
    expect(moved(1)).toBeGreaterThan(0.5); // an AI seat fights
    expect(moved(5)).toBeLessThan(moved(1)); // the idle human stands where they are, unlike the AI
    sim.dispose();
  }, 120_000);

  it('a player who leaves is out and the others play on', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', mode: '4v4', seats: seats([0, 5]), difficulty: 'normal' });
    sim.advance(1);
    sim.eliminate(5);
    const s = sim.advance(0.5).at(-1)!;
    expect(s.fighters[5]!.hp).toBe(0);
    expect(sim.result).toBeNull(); // the other seven fight on
    sim.dispose();
  }, 60_000);

  it('the top of the screen has only your own bar while you play, and the two weakest of each team while you watch', async () => {
    for (const spectate of [false, true]) {
      const scene = new FightArenaScene(
        COLOSSEUM,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        {
          player: IDS[0],
          opponent: IDS[4],
          match: { spectate },
          squad: { ally: IDS[1], foe: IDS[5], more: { allies: [IDS[2], IDS[3]], foes: [IDS[6], IDS[7]] } },
        },
      );
      await new SceneManager().switchTo(() => scene);
      expect(scene.topHud.crowd).toBe(spectate ? 'weakest' : 'own');
      expect(scene.teamRoster).toHaveLength(8);
      if (!spectate) continue;
      // Owner, 26/12/2026: the two with the least health, the next one up when one falls, one bar when one is left.
      const reds = [scene.dummyFighter, ...scene.squad.filter((f) => f.team === 'opponent')];
      const names = () => [scene.topHud.right.name, scene.topHud.rightMate?.name].filter(Boolean).sort();
      const nameOf = (...at: number[]) => at.map((i) => reds[i]!.def.displayName).sort();
      const hp = [400, 90, 300, 200];
      reds.forEach((f, i) => {
        f.combatant.hp = hp[i]!;
      });
      expect(names()).toEqual(nameOf(1, 3));
      reds[1]!.combatant.hp = 0;
      expect(names()).toEqual(nameOf(2, 3));
      expect(scene.teamRoster!.filter((r) => r.team === 'opponent').map((r) => r.hpLeft)).toEqual([400, 0, 300, 200]);
      reds[3]!.combatant.hp = 0;
      reds[2]!.combatant.hp = 0;
      expect(names()).toEqual(nameOf(0));
    }
  }, 60_000);

  it('each phone stands every fighter where the server does, whichever seat it plays', async () => {
    const server = (await FightSim.create({ arena: 'colosseum', mode: '4v4', seats: seats([0]) }))
      .advance(1 / 20)
      .at(-1)!;
    for (const seat of [0, 3, 4, 7]) {
      const others = remoteSeats(seat, 8);
      const scene = new FightArenaScene(
        layoutForSeat(COLOSSEUM, seat, 8),
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        {
          player: IDS[seat],
          opponent: IDS[others[3]!],
          match: { spectate: false },
          squad: {
            ally: IDS[others[0]!]!,
            foe: IDS[others[4]!]!,
            more: { allies: [IDS[others[1]!]!, IDS[others[2]!]!], foes: [IDS[others[5]!]!, IDS[others[6]!]!] },
          },
        },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      const mine = [
        scene.playerFighter,
        scene.squad[0]!,
        scene.squad[2]!,
        scene.squad[3]!,
        scene.dummyFighter,
        scene.squad[1]!,
        scene.squad[4]!,
        scene.squad[5]!,
      ];
      const order = [seat, ...others];
      order.forEach((s, i) => {
        // The intro's start places are the same everywhere; the countdown has not moved anyone.
        expect(
          Math.hypot(mine[i]!.x - server.fighters[s]!.x, mine[i]!.y - server.fighters[s]!.y),
          `seat ${seat} sees seat ${s}`,
        ).toBeLessThan(0.6);
      });
      scenes.clear();
    }
  }, 120_000);
});
