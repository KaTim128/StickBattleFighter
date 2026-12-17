import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Every movement on both screens (TD-193; owner 03/12/2026: "Make sure all movements are animated in both screens"). Phone A is driven through its
 * real controls exactly as the touch buttons and keyboard drive them, its online session sends the frames, the real server fight applies them, and
 * phone B's real scene plays them. Each kind of movement A makes on its own screen (walk, sprint, both jumps, dodge, block, punches) must also happen
 * on the server and on B's screen. The touch jump (the utility button, "jump when there is nothing to pick up") used to jump only on A's own screen.
 */
const STEP = 1 / 60;
const DELAY_STEPS = 4; // about 67 ms each way

class Link<T> {
  private q: { at: number; v: T }[] = [];
  send(now: number, v: T): void {
    this.q.push({ at: now + DELAY_STEPS, v });
  }
  take(now: number): T[] {
    const out = this.q.filter((m) => m.at <= now).map((m) => m.v);
    this.q = this.q.filter((m) => m.at > now);
    return out;
  }
}

async function phone(seat: 0 | 1, mine: string, theirs: string) {
  const me = new PlayerIntents();
  const foe = new PlayerIntents();
  const starts = seat === 1 ? { playerStart: COLOSSEUM.dummyStart, dummyStart: COLOSSEUM.playerStart } : {};
  const scene = new FightArenaScene(
    { ...COLOSSEUM, props: [], ...starts },
    new Container(),
    me,
    () => ({ width: 1280, height: 720 }),
    false,
    {
      player: mine,
      opponent: theirs,
      match: { spectate: false },
      humanOpponent: foe,
    },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  return { me, foe, scene, scenes };
}

/** What a fighter is visibly doing this step. */
function tags(f: FighterEntity, prev: { x: number; y: number }): string[] {
  const out: string[] = [];
  const speed = Math.hypot(f.x - prev.x, f.y - prev.y) / STEP;
  if (f.hop.heightM > 0.05) out.push('jump');
  if (f.combatant.state !== 'free') out.push(f.combatant.state);
  if (f.sprinting && speed > 0.5) out.push('sprint');
  else if (speed > 0.5 && f.combatant.state === 'free' && f.hop.heightM <= 0.05) out.push('walk');
  if (f.combo.attack) out.push(`attack:${f.combo.attack.id}`);
  return out;
}

describe('online movement: everything phone A does shows on the server and on phone B', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('walk, sprint, touch jump, key jump, dodge, block, punches and heavy all play on all three', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const server = (sim as unknown as { scene: FightArenaScene }).scene;
    const A = await phone(0, 'inferno', 'shroud');
    const B = await phone(1, 'shroud', 'inferno');
    const up = new Link<InputFrame>();
    const downA = new Link<{ s: FightSnapshot; relay: InputFrame[] }>();
    const downB = new Link<{ s: FightSnapshot; relay: InputFrame[] }>();
    let now = 0;
    const sessionA = new OnlineSession(A.scene, A.me, [A.foe], 0, (f) => up.send(now, f));
    const sessionB = new OnlineSession(B.scene, B.me, [B.foe], 1, () => {});

    // A's script, by step: what a player does with the stick and buttons.
    const script: [number, () => void][] = [
      [60, () => A.me.setMove('stick', { x: 1, y: 0 })], // walk toward the middle of the floor (free space; the Colosseum start is now 18 m wide, with the wall behind A)
      [140, () => (A.me.sprint = true)], // sprint
      [200, () => (A.me.sprint = false)],
      [220, () => A.me.setMove('stick', { x: 0, y: 0 })],
      [260, () => A.me.interactPress(true)], // touch utility button: jump
      [262, () => A.me.interactRelease()],
      [340, () => A.me.pressJump()], // keyboard jump
      [420, () => A.me.pressDodge()],
      [500, () => A.me.meleePress()], // hold melee: block
      [560, () => A.me.meleeRelease()],
      [620, () => A.me.pressMelee()],
      [700, () => A.me.pressHeavy()],
    ];
    const seen = { a: new Set<string>(), server: new Set<string>(), b: new Set<string>() };
    // Each start of a move (a takeoff, a dodge, a block, a punch) is counted, so one missing among several of a kind still shows.
    const starts = { a: [] as string[], server: [] as string[], b: [] as string[] };
    const last = { a: new Set<string>(), server: new Set<string>(), b: new Set<string>() };
    const note = (k: 'a' | 'server' | 'b', now: Set<string>) => {
      for (const t of now) if (!last[k].has(t) && t !== 'walk' && t !== 'sprint') starts[k].push(t);
      last[k] = now;
    };
    const prev = {
      a: { x: A.scene.playerFighter.x, y: A.scene.playerFighter.y },
      server: { x: server.playerFighter.x, y: server.playerFighter.y },
      b: { x: B.scene.dummyFighter.x, y: B.scene.dummyFighter.y },
    };
    for (now = 0; now < 60 * 14; now++) {
      for (const [at, act] of script) if (at === now) act();
      // Phone A steps, then sends; the server applies what arrived and steps; snapshots go back down.
      A.scenes.update(STEP);
      sessionA.step(STEP);
      for (const f of up.take(now)) sim.input(0, f);
      if (now % 15 === 0) sim.input(1, { seq: now + 1, mx: 0, my: 0, melee: false, sprint: false, press: [] });
      const snap = sim.advance(STEP).at(-1);
      if (snap) {
        downA.send(now, { s: snap, relay: sim.takeRelay(1) });
        downB.send(now, { s: snap, relay: sim.takeRelay(0) });
      }
      for (const m of downA.take(now)) sessionA.onSnapshot(m.s, m.relay);
      for (const m of downB.take(now)) sessionB.onSnapshot(m.s, m.relay);
      B.scenes.update(STEP);
      sessionB.step(STEP);

      const fa = A.scene.playerFighter;
      const fs = server.playerFighter;
      const fb = B.scene.dummyFighter;
      const ta = new Set(tags(fa, prev.a));
      const ts = new Set(tags(fs, prev.server));
      const tb = new Set(tags(fb, prev.b));
      for (const t of ta) seen.a.add(t);
      for (const t of ts) seen.server.add(t);
      for (const t of tb) seen.b.add(t);
      note('a', ta);
      note('server', ts);
      note('b', tb);
      prev.a = { x: fa.x, y: fa.y };
      prev.server = { x: fs.x, y: fs.y };
      prev.b = { x: fb.x, y: fb.y };
    }
    const a = [...seen.a].sort();
    // A did every kind of movement on its own screen...
    for (const t of ['walk', 'sprint', 'jump', 'dodging', 'guarding']) expect(a).toContain(t);
    expect(a.filter((t) => t.startsWith('attack:')).length).toBeGreaterThanOrEqual(2);
    // ...and each one also happened on the server and on B's screen, with nothing extra on either.
    expect([...seen.server].sort()).toEqual(a);
    expect([...seen.b].sort()).toEqual(a);
    // The same moves, in the same order, the same number of times (two jumps: the touch one and the key one).
    expect(starts.a.filter((t) => t === 'jump')).toHaveLength(2);
    expect(starts.server).toEqual(starts.a);
    expect(starts.b).toEqual(starts.a);
    sim.dispose();
    A.scenes.clear();
    B.scenes.clear();
  }, 120_000);

  it('a touch jump counts once per press: two quick presses make two jumps on the other screen, not one or three', async () => {
    const sim = await FightSim.create({ arena: 'colosseum', seats: [{ fighter: 'inferno' }, { fighter: 'shroud' }] });
    const A = await phone(0, 'inferno', 'shroud');
    const B = await phone(1, 'shroud', 'inferno');
    const sent: InputFrame[] = [];
    const sessionA = new OnlineSession(A.scene, A.me, [A.foe], 0, (f) => sent.push(f));
    const sessionB = new OnlineSession(B.scene, B.me, [B.foe], 1, () => {});
    const jumps = { a: 0, b: 0 };
    const was = { a: false, b: false };
    for (let now = 0; now < 60 * 6; now++) {
      if (now === 60 || now === 160) A.me.interactPress(true);
      if (now === 61 || now === 161) A.me.interactRelease();
      A.scenes.update(STEP);
      sessionA.step(STEP);
      for (const f of sent.splice(0)) sim.input(0, f);
      const last = sim.advance(STEP).at(-1);
      if (last) sessionB.onSnapshot(last, sim.takeRelay(0));
      B.scenes.update(STEP);
      sessionB.step(STEP);
      const inAirA = A.scene.playerFighter.hop.heightM > 0.05;
      const inAirB = B.scene.dummyFighter.hop.heightM > 0.05;
      if (inAirA && !was.a) jumps.a++;
      if (inAirB && !was.b) jumps.b++;
      was.a = inAirA;
      was.b = inAirB;
    }
    expect(jumps.a).toBe(2);
    expect(jumps.b).toBe(2);
    sim.dispose();
    A.scenes.clear();
    B.scenes.clear();
  }, 120_000);
});
