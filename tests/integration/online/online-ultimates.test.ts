import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import { OFFICE } from '../../../src/data/arenas/office';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import { layoutForSeat, remoteSeats } from '../../../src/online/seats';
import type { FightSnapshot } from '../../../src/online/snapshot';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Ultimates on every screen at the same time (owner, 03/12/2026). Whoever casts an ultimate, the server and EVERY phone must play it: the cast starts
 * within a fraction of a second of the server's, runs for about as long, (the showcase flash needs the renderer, so it is checked in a real browser: backend/worker/scripts/ultimates-browser-check.mjs). Real server fight, real client
 * scenes, a simulated link with a delay each way, every seat casting in turn (a Duel, and a 2 vs 2 with a partner).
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

async function phone(seat: number, fighters: readonly string[]) {
  const count = fighters.length;
  const me = new PlayerIntents();
  const remotes = Array.from({ length: count - 1 }, () => new PlayerIntents());
  const others = remoteSeats(seat, count);
  const cast =
    count === 2
      ? { opponent: fighters[others[0]!]!, humanOpponent: remotes[0]! }
      : {
          opponent: fighters[others[1]!]!,
          squad: { ally: fighters[others[0]!]!, foe: fighters[others[2]!]! },
          humanOpponent: remotes[1]!,
          humanSquad: { ally: remotes[0]!, foe: remotes[2]! },
        };
  const scene = new FightArenaScene(
    layoutForSeat(OFFICE, seat, count),
    new Container(),
    me,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: fighters[seat]!, match: { spectate: false }, ...cast },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  return { seat, me, remotes, scene, scenes };
}

type Phone = Awaited<ReturnType<typeof phone>>;

/** The fighter of fight-seat `s` as phone `p` shows it. */
function seen(p: Phone, count: number, s: number): FighterEntity {
  if (s === p.seat) return p.scene.playerFighter;
  const o = remoteSeats(p.seat, count);
  if (count === 2) return p.scene.dummyFighter;
  return s === o[0] ? p.scene.squad[0]! : s === o[1] ? p.scene.dummyFighter : p.scene.squad[1]!;
}

async function play(
  fighters: readonly string[],
  casters: readonly { seat: number; at: number; confirm?: boolean }[],
  steps: number,
) {
  const count = fighters.length;
  const sim = await FightSim.create({
    arena: 'office',
    mode: count === 4 ? '2v2' : 'duel',
    seats: fighters.map((fighter) => ({ fighter })),
  });
  const server = (sim as unknown as { scene: FightArenaScene }).scene;
  const phones = await Promise.all(Array.from({ length: count }, (_, s) => phone(s, fighters)));
  const up = phones.map(() => new Link<InputFrame>());
  const down = phones.map(() => new Link<{ s: FightSnapshot; relays: InputFrame[][] }>());
  const sessions = phones.map(
    (p) => new OnlineSession(p.scene, p.me, p.remotes, p.seat, (f) => up[p.seat]!.send(now, f), count),
  );
  let now = 0;
  const serverFighters = (s: number): FighterEntity =>
    s === 0
      ? server.playerFighter
      : count === 2
        ? server.dummyFighter
        : s === 1
          ? server.squad[0]!
          : s === 2
            ? server.dummyFighter
            : server.squad[1]!;
  const ultOf = (f: FighterEntity): string => f.caster!.def('ult').id;
  // For each cast: when the server and each phone's copy of that fighter began the ultimate and how long it ran (steps).
  const start = new Map<string, number>();
  const length = new Map<string, number>();
  const key = (who: string, s: number) => `${who}:${s}`;
  const watch = (who: string, f: FighterEntity, s: number): void => {
    const k = key(who, s);
    const casting = f.caster?.cast?.def.id === ultOf(f);
    if (casting) {
      if (!start.has(k) || (length.get(`${k}:open`) ?? 0) === 0) {
        if (!start.has(k)) start.set(k, now);
      }
      length.set(`${k}:open`, 1);
      length.set(k, (length.get(k) ?? 0) + 1);
    } else length.set(`${k}:open`, 0);
  };
  for (; now < steps; now++) {
    if (now === 100) for (let s = 0; s < count; s++) serverFighters(s).caster!.fillMeter();
    // A leap ultimate (Aerion) aims on the first press and launches on the second.
    for (const c of casters)
      if (now === c.at || (c.confirm && now === c.at + 12)) phones[c.seat]!.me.pressAbility('ult');
    for (const p of phones) p.scenes.update(STEP);
    for (const p of phones) sessions[p.seat]!.step(STEP);
    for (const p of phones) for (const f of up[p.seat]!.take(now)) sim.input(p.seat, f);
    const snap = sim.advance(STEP).at(-1);
    if (snap) {
      const relays = Array.from({ length: count }, (_, s) => sim.takeRelay(s));
      for (const p of phones)
        down[p.seat]!.send(now, { s: snap, relays: remoteSeats(p.seat, count).map((o) => relays[o] ?? []) });
    }
    for (const p of phones)
      for (const m of down[p.seat]!.take(now))
        if (count === 2) sessions[p.seat]!.onSnapshot(m.s, m.relays[0] ?? []);
        else sessions[p.seat]!.onSnapshot(m.s, [], m.relays);
    for (let s = 0; s < count; s++) watch('server', serverFighters(s), s);
    for (const p of phones) {
      for (let s = 0; s < count; s++) watch(`phone${p.seat}`, seen(p, count, s), s);
    }
  }
  const out = { start, length, key };
  sim.dispose();
  for (const p of phones) p.scenes.clear();
  return out;
}

describe('ultimates on every screen at once', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [name, fighters] of [
    ['a Duel', ['inferno', 'shroud']],
    ['a Duel with Vesper (Bat Tempest, four swarms)', ['vesper', 'inferno']],
    ['a Duel with Aerion (Hailing Light, a raised caster and falling bolts)', ['aerion', 'inferno']],
    ['a Duel with Geargrind (Mechanical Upgrade, shoulder launchers)', ['inferno', 'geargrind']],
    ['a 2 vs 2', ['inferno', 'shroud', 'inferno', 'shroud']],
  ] as const) {
    it(`${name}: every seat's ultimate plays on the server and on every phone, together`, async () => {
      const count = fighters.length;
      const casters = Array.from({ length: count }, (_, s) => ({
        seat: s,
        at: 160 + s * 300,
        confirm: fighters[s] === 'aerion',
      }));
      const r = await play(fighters, casters, 160 + count * 300 + 200);
      for (const c of casters) {
        const sStart = r.start.get(r.key('server', c.seat));
        expect(sStart, `the server plays seat ${c.seat}'s ultimate`).toBeDefined();
        expect(
          sStart! - c.at - (c.confirm ? 12 : 0),
          `seat ${c.seat}: the press reaches the server within a few frames`,
        ).toBeLessThan(DELAY_STEPS + 10);
        const sLen = r.length.get(r.key('server', c.seat))!;
        const starts: number[] = [];
        for (let p = 0; p < count; p++) {
          const k = r.key(`phone${p}`, c.seat);
          const st = r.start.get(k);
          expect(st, `phone ${p} shows seat ${c.seat}'s ultimate`).toBeDefined();
          starts.push(st!);
          // Starts close to the server's (the link's delay plus a little) and runs for about as long.
          expect(Math.abs(st! - sStart!), `phone ${p} start vs server (seat ${c.seat})`).toBeLessThanOrEqual(
            2 * DELAY_STEPS + 12,
          );
          expect(r.length.get(k)!, `phone ${p} duration (seat ${c.seat})`).toBeGreaterThanOrEqual(sLen * 0.6);
        }
        // Every screen plays it at nearly the same moment as every other screen.
        expect(Math.max(...starts) - Math.min(...starts), `seat ${c.seat}: phones start together`).toBeLessThanOrEqual(
          2 * DELAY_STEPS + 12,
        );
      }
    }, 240_000);
  }
});
