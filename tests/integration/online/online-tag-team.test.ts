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
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Online Tag Team (Phase 3): each player brings a team of three. The server's fight decides every tag and KO replacement; both phones follow it, so both
 * screens always show the same fighters in the arena and the same team strips.
 */
const STEP = 1 / 60;
const CREW_A = ['inferno', 'shroud', 'voltar'];
const CREW_B = ['magix', 'kenshiro', 'necro'];

async function phone(seat: 0 | 1) {
  const me = new PlayerIntents();
  const foe = new PlayerIntents();
  const mine = seat === 0 ? CREW_A : CREW_B;
  const theirs = seat === 0 ? CREW_B : CREW_A;
  const starts = seat === 1 ? { playerStart: COLOSSEUM.dummyStart, dummyStart: COLOSSEUM.playerStart } : {};
  const scene = new FightArenaScene(
    { ...COLOSSEUM, props: [], ...starts },
    new Container(),
    me,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: mine[0],
      opponent: theirs[0],
      match: { spectate: false },
      humanOpponent: foe,
      library: publishedLibrary(), // the public config, as the server and every phone use it
      teams: { player: mine, opponent: theirs },
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  return { me, foe, scene, scenes };
}

async function rig() {
  const sim = await FightSim.create({
    arena: 'colosseum',
    mode: 'tag',
    seats: [
      { fighter: CREW_A[0]!, crew: CREW_A },
      { fighter: CREW_B[0]!, crew: CREW_B },
    ],
  });
  const server = (sim as unknown as { scene: FightArenaScene }).scene;
  const A = await phone(0);
  const B = await phone(1);
  const up: InputFrame[][] = [[], []];
  const sessionA = new OnlineSession(A.scene, A.me, [A.foe], 0, (f) => up[0]!.push(f));
  const sessionB = new OnlineSession(B.scene, B.me, [B.foe], 1, (f) => up[1]!.push(f));
  const run = (steps: number) => {
    for (let i = 0; i < steps; i++) {
      A.scenes.update(STEP);
      sessionA.step(STEP);
      B.scenes.update(STEP);
      sessionB.step(STEP);
      for (const f of up[0]!.splice(0)) sim.input(0, f);
      for (const f of up[1]!.splice(0)) sim.input(1, f);
      const snap = sim.advance(STEP).at(-1);
      if (snap) {
        sessionA.onSnapshot(snap, sim.takeRelay(1));
        sessionB.onSnapshot(snap, sim.takeRelay(0));
      }
    }
  };
  return { sim, server, A, B, run };
}

describe('online Tag Team', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('starts with each lead in the arena on every screen and shows the same team strips', async () => {
    const { sim, server, A, B, run } = await rig();
    run(120);
    expect(server.playerFighter.def.id).toBe('inferno');
    expect(server.dummyFighter.def.id).toBe('magix');
    expect(A.scene.playerFighter.def.id).toBe('inferno');
    expect(A.scene.dummyFighter.def.id).toBe('magix');
    expect(B.scene.playerFighter.def.id).toBe('magix');
    expect(B.scene.dummyFighter.def.id).toBe('inferno');
    expect(A.scene.teamHud?.player.map((m) => m.id)).toEqual(CREW_A);
    expect(B.scene.teamHud?.opponent.map((m) => m.id)).toEqual(CREW_A);
    sim.dispose();
    A.scenes.clear();
    B.scenes.clear();
  }, 120_000);

  it("a player's Tag press swaps their teammate in on the server and on both phones, once per press, and never changes the other side", async () => {
    const { sim, server, A, B, run } = await rig();
    run(120);
    A.me.pressTag();
    run(90);
    expect(server.playerFighter.def.id).toBe('shroud');
    expect(A.scene.playerFighter.def.id).toBe('shroud');
    expect(B.scene.dummyFighter.def.id).toBe('shroud');
    expect(server.dummyFighter.def.id).toBe('magix'); // the other side is untouched
    expect(B.scene.playerFighter.def.id).toBe('magix');
    // The Tag button has a cooldown: an immediate second press does nothing.
    A.me.pressTag();
    run(30);
    expect(server.playerFighter.def.id).toBe('shroud');
    // After it, the other player tags too, and each screen follows its own seat.
    run(300);
    B.me.pressTag();
    run(90);
    expect(server.dummyFighter.def.id).toBe('kenshiro');
    expect(A.scene.dummyFighter.def.id).toBe('kenshiro');
    expect(B.scene.playerFighter.def.id).toBe('kenshiro');
    expect(A.scene.playerFighter.def.id).toBe('shroud');
    sim.dispose();
    A.scenes.clear();
    B.scenes.clear();
  }, 120_000);

  it('a knocked-out fighter is replaced by the server and the bench health matches on every screen', async () => {
    const { sim, server, A, B, run } = await rig();
    run(120);
    // Hurt the first teammate on the bench; it must show on both phones' team strips.
    const bench = server.teams!.membersOf('player')[1]!;
    bench.combatant.setHealthFraction(0.4);
    server.playerFighter.combatant.eliminate();
    run(60 * 4);
    expect(server.playerFighter.def.id).toBe('shroud');
    expect(A.scene.playerFighter.def.id).toBe('shroud');
    expect(B.scene.dummyFighter.def.id).toBe('shroud');
    const hud = (s: FightArenaScene, side: 'player' | 'opponent') =>
      s.teamHud![side].map((m) => [m.ko, Math.round(m.hpFrac * 10) / 10]);
    expect(hud(A.scene, 'player')).toEqual(hud(server, 'player'));
    expect(hud(B.scene, 'opponent')).toEqual(hud(server, 'player'));
    expect(hud(A.scene, 'player')[0]![0]).toBe(true);
    expect(sim.result).toBeNull();
    sim.dispose();
    A.scenes.clear();
    B.scenes.clear();
  }, 120_000);

  it('the match ends only when a whole team is down, and that team loses', async () => {
    const { sim, server, run } = await rig();
    run(60);
    for (const m of server.teams!.membersOf('player').slice(0, 2)) m.combatant.eliminate();
    run(60 * 5);
    expect(sim.result).toBeNull(); // one fighter is still standing
    for (const m of server.teams!.membersOf('player')) m.combatant.eliminate();
    run(60 * 5);
    expect(sim.result?.winner).toBe('p2');
    sim.dispose();
  }, 120_000);
});
