import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { initPhysics } from '../../../src/physics/physics-world';

/** The multiplayer Open Zone (owner, 03/12/2026): no winner, free respawn, any fighter at any time, on the server and on a client's copy. */
const STEP = 1 / 60;

describe('online Open Zone', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('never ends, gets a knocked-out player back up by itself, and changes either player to any fighter', async () => {
    const sim = await FightSim.create({
      arena: 'colosseum',
      mode: 'open',
      seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }],
    });
    const server = (sim as unknown as { scene: FightArenaScene }).scene;
    for (let i = 0; i < 60 * 12; i++) sim.advance(STEP);
    expect(sim.result).toBeNull(); // there is no match to win
    // A player who is knocked out gets back up by themselves at full health (nobody has to ask).
    const full = server.playerFighter.combatant.stats.maxHp;
    server.playerFighter.combatant.eliminate();
    expect(server.playerFighter.combatant.isKo).toBe(true);
    for (let i = 0; i < 60 * 10; i++) sim.advance(STEP);
    expect(server.playerFighter.combatant.isKo).toBe(false);
    expect(server.playerFighter.combatant.hp).toBe(full);
    // Either seat can change fighter, as often as wanted, never to the one they already are.
    expect(sim.swap(0, 'shroud')).toBe(true);
    expect(server.playerFighter.def.id).toBe('shroud');
    expect(sim.swap(1, 'inferno')).toBe(true);
    expect(server.dummyFighter.def.id).toBe('inferno');
    expect(sim.swap(1, 'inferno')).toBe(false);
    // The fight carries on with the new fighters and still reports both in each snapshot.
    let last = null;
    for (let i = 0; i < 60 * 3; i++) for (const s of sim.advance(STEP)) last = s;
    expect(last!.fighters).toHaveLength(2);
    expect(sim.result).toBeNull();
    sim.dispose();
  }, 120_000);

  it('a client copy follows: its own fighter and the other one swap and respawn the same way', async () => {
    const me = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...COLOSSEUM, props: [] },
      new Container(),
      me,
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'shroud', humanOpponent: new PlayerIntents() },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 30; i++) scenes.update(STEP);
    expect(scene.replaceFighter('opponent', 'inferno')).toBe(true);
    expect(scene.dummyFighter.def.id).toBe('inferno');
    expect(scene.dummyFighter.team).toBe('opponent');
    expect(scene.characters.opponent.def.id).toBe('inferno');
    scene.dummyFighter.combatant.eliminate();
    for (let i = 0; i < 60 * 10; i++) scenes.update(STEP);
    expect(scene.dummyFighter.combatant.isKo).toBe(false); // the client's copy gets back up on its own too
    expect(scene.dummyFighter.combatant.hp).toBe(scene.dummyFighter.combatant.stats.maxHp);
    scenes.clear();
  }, 60_000);
});
