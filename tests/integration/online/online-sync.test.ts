import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { publishedLibrary } from '../../../src/config/published-library';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Online sync (TD-190): the real server fight and the real client scene of seat 2, joined by a simulated link with a one-way delay. Seat 1 walks in and
 * fights (melee taps, a held combo, abilities, a dodge, a jump); seat 2's screen must show the same moves, the same health and a close position.
 */
const STEP = 1 / 60;
const frame = (seq: number, over: Partial<InputFrame> = {}): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press: [],
  ...over,
});

/** A queue that delivers each message `delaySteps` steps after it was sent. */
class Link<T> {
  private q: { at: number; v: T }[] = [];
  constructor(private readonly delaySteps: number) {}
  send(now: number, v: T): void {
    this.q.push({ at: now + this.delaySteps, v });
  }
  take(now: number): T[] {
    const out = this.q.filter((m) => m.at <= now).map((m) => m.v);
    this.q = this.q.filter((m) => m.at > now);
    return out;
  }
}

const actionOf = (f: FighterEntity): string | null =>
  f.caster?.cast?.def.id ?? (f.combo.attack ? `attack:${f.combo.attack.id}` : null);

async function clientScene(mine: string, theirs: string, foe: PlayerIntents, me: PlayerIntents) {
  const scene = new FightArenaScene(
    { ...COLOSSEUM, props: [] },
    new Container(),
    me,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: mine,
      opponent: theirs,
      match: { spectate: false },
      humanOpponent: foe,
      library: publishedLibrary(), // the public config, as the server and every phone use it
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  return { scene, scenes };
}

describe('online sync: what seat 2 sees of seat 1', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('the opponent walks, attacks and casts on the other screen as on the server; health and position agree', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const server = (sim as unknown as { scene: FightArenaScene }).scene;
    const foeIntents = new PlayerIntents();
    const myIntents = new PlayerIntents();
    const { scene: client, scenes } = await clientScene('shroud', 'inferno', foeIntents, myIntents);
    const down = new Link<{ s: FightSnapshot; relay: InputFrame[] }>(4); // about 67 ms server to client
    const up = new Link<InputFrame>(4);
    let now = 0;
    const session = new OnlineSession(client, myIntents, [foeIntents], 1, (f) => up.send(now, f));

    const serverActions = new Set<string>();
    const clientActions = new Set<string>();
    const gaps: number[] = [];
    let hpMismatchSteps = 0;
    let seq = 0;
    // Seat 1's script: close in, then a melee tap, a held combo, two abilities, a dodge and a jump, spaced out.
    const script = new Map<number, Partial<InputFrame>>([
      [200, { press: ['melee'] }],
      [260, { melee: true }],
      [320, { melee: false }],
      [380, { press: ['a1'] }],
      [520, { press: ['a2'] }],
      [660, { press: ['dodge'] }],
      [720, { press: ['jump'] }],
    ]);
    for (now = 0; now < 60 * 14; now++) {
      // Seat 1 (the server's player) is scripted straight into the server: walk toward seat 2 until close, then stand and act.
      const a = server.playerFighter;
      const b = server.dummyFighter;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const walk =
        d > 1.6 ? { mx: Math.round((dx / d) * 100) / 100, my: Math.round((dy / d) * 100) / 100 } : { mx: 0, my: 0 };
      const extra = script.get(now);
      if (now % 3 === 0 || extra) sim.input(0, frame(++seq, { ...walk, melee: now >= 260 && now < 320, ...extra }));
      for (const f of up.take(now)) sim.input(1, f);
      const snaps = sim.advance(STEP);
      const last = snaps.at(-1);
      if (last) {
        down.send(now, { s: last, relay: sim.takeRelay(0) });
        sim.takeRelay(1);
      }
      for (const m of down.take(now)) session.onSnapshot(m.s, m.relay);
      scenes.update(STEP);
      session.step(STEP);

      const sa = actionOf(server.playerFighter);
      const ca = actionOf(client.dummyFighter);
      if (sa) serverActions.add(sa);
      if (ca) clientActions.add(ca);
      // Compare with the server as it was one link delay ago (that is what seat 2 can know).
      if (last && now > 120) {
        gaps.push(Math.hypot(last.fighters[0]!.x - client.dummyFighter.x, last.fighters[0]!.y - client.dummyFighter.y));
      }
      const newest = session as unknown as { buffer: { latest: FightSnapshot | null } };
      const known = newest.buffer.latest;
      if (known && Math.abs(known.fighters[0]!.hp - client.dummyFighter.combatant.hp) > 1e-6) hpMismatchSteps++;
    }
    // Every attack and ability the server ran for seat 1 also played on seat 2's screen.
    expect(serverActions.size).toBeGreaterThanOrEqual(3);
    expect([...serverActions].filter((x) => !clientActions.has(x))).toEqual([]);
    expect([...clientActions].filter((x) => !serverActions.has(x))).toEqual([]);
    // Seat 2's health bar for seat 1 always shows the newest server value (no local guesses).
    expect(hpMismatchSteps).toBe(0);
    // Seat 1 is drawn close to the server's copy (one link delay apart while moving), never far off.
    gaps.sort((x, y) => x - y);
    expect(gaps[Math.floor(gaps.length * 0.5)]!).toBeLessThan(0.35);
    expect(gaps.at(-1)!).toBeLessThan(2.5);
    sim.dispose();
    scenes.clear();
  }, 120_000);

  // TD-192 (owner report: ultimates did not show): each screen filled the meter from its own hits, so a meter the server had full could be empty on a
  // phone, which then refused the ultimate the server played. The meter now comes from the server.
  it("an ultimate the server allows plays on the other screen, and each phone's own meter follows the server", async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const server = (sim as unknown as { scene: FightArenaScene }).scene;
    const foeIntents = new PlayerIntents();
    const { scene: client, scenes } = await clientScene('shroud', 'inferno', foeIntents, new PlayerIntents());
    const session = new OnlineSession(client, new PlayerIntents(), [foeIntents], 1, () => {});
    const ult = server.playerFighter.caster!.def('ult').id;
    let seq = 0;
    let clientCast = false;
    let ownMeterReady = false;
    for (let now = 0; now < 60 * 6; now++) {
      if (now === 100) {
        server.playerFighter.caster!.fillMeter(); // only the server's copies are full
        server.dummyFighter.caster!.fillMeter();
      }
      if (now >= 160 && now < 220 && now % 10 === 0) sim.input(0, frame(++seq, { press: ['ult'] }));
      else if (now % 15 === 0) sim.input(0, frame(++seq));
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      if (client.dummyFighter.caster?.cast?.def.id === ult) clientCast = true;
      if (now === 150) ownMeterReady = client.playerFighter.caster!.meterFull;
    }
    expect(clientCast).toBe(true);
    expect(ownMeterReady).toBe(true);
    sim.dispose();
    scenes.clear();
  }, 120_000);

  it("a steered beam points the same way on the server and on the other player's screen", async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const server = (sim as unknown as { scene: FightArenaScene }).scene;
    const foeIntents = new PlayerIntents();
    const { scene: client, scenes } = await clientScene('shroud', 'inferno', foeIntents, new PlayerIntents());
    const session = new OnlineSession(client, new PlayerIntents(), [foeIntents], 1, () => {});
    const beamAngle = (scene: FightArenaScene, caster: FighterEntity) => {
      const w = (
        scene as unknown as { abilities: { world: { beams: { casterId: string; dir: { x: number; y: number } }[] } } }
      ).abilities.world;
      const b = w.beams.find((x) => x.casterId === caster.name);
      return b ? Math.atan2(b.dir.y, b.dir.x) : null;
    };
    let seq = 0;
    const seen: { server: number; client: number }[] = [];
    for (let now = 0; now < 60 * 6; now++) {
      if (now === 60) sim.input(0, frame(++seq, { press: ['a3'] }));
      else if (now > 60 && now % 3 === 0) sim.input(0, { ...frame(++seq), aim: 1.2 });
      const last = sim.advance(STEP).at(-1);
      if (last) {
        session.onSnapshot(last, sim.takeRelay(0));
        sim.takeRelay(1);
      }
      scenes.update(STEP);
      session.step(STEP);
      const s = beamAngle(server, server.playerFighter);
      const c = beamAngle(client, client.dummyFighter);
      if (s !== null && c !== null && now > 200) seen.push({ server: s, client: c });
    }
    expect(seen.length).toBeGreaterThan(10);
    const last = seen.at(-1)!;
    expect(Math.abs(last.server - 1.2)).toBeLessThan(0.1);
    expect(Math.abs(last.client - 1.2)).toBeLessThan(0.1);
    sim.dispose();
    scenes.clear();
  }, 120_000);
});
