import { appendFileSync, writeFileSync } from 'node:fs';
import { Container } from 'pixi.js';
import { it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { FightSim } from '../../../src/online/fight-sim';
import type { OnlineArena } from '../../../src/online/protocol';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * 4 vs 4 performance probe (owner, 18/12/2026): the server's real fight with eight AI fighters on the Colosseum (or `CROWD_PERF_ARENA`), timed per 60 Hz step, plus the snapshot size.
 * Runs only when CROWD_PERF_OUT names a file for the results.
 */
const OUT = process.env.CROWD_PERF_OUT ?? '';
const ROSTER = ['inferno', 'voltar', 'necro', 'geargrind', 'aquaris', 'psion', 'rampage', 'vesper'];

it.skipIf(!OUT)(
  'crowd perf',
  async () => {
    const sim = await FightSim.create({
      arena: (process.env.CROWD_PERF_ARENA ?? 'colosseum') as OnlineArena,
      mode: '4v4',
      seats: ROSTER.map((fighter) => ({ fighter, bot: true })),
      difficulty: 'hard',
    });
    const times: number[] = [];
    let bytes = 0;
    let snaps = 0;
    const seconds = Number(process.env.CROWD_PERF_S ?? 60);
    for (let i = 0; i < seconds * 20 && !sim.result; i++) {
      const t0 = performance.now();
      const out = sim.advance(1 / 20);
      times.push(performance.now() - t0);
      for (const s of out) {
        bytes += JSON.stringify(s).length;
        snaps++;
      }
    }
    const sorted = [...times].sort((a, b) => a - b);
    const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))]!.toFixed(2);
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    writeFileSync(
      OUT,
      `ticks ${times.length} (3 steps each); ms per tick mean ${mean.toFixed(2)} p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} max ${q(1)}\n` +
        `snapshot bytes mean ${(bytes / Math.max(1, snaps)).toFixed(0)}; result ${JSON.stringify(sim.result)}\n`,
    );
    sim.dispose();
  },
  600_000,
);

/** The phone's side: the same 4 vs 4 scene with all eight AI, timing the simulation step and the drawing (Pixi geometry built on the CPU) separately. */
it.skipIf(!OUT)(
  'crowd client perf',
  async () => {
    await initPhysics();
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: ROSTER[0]!,
        opponent: ROSTER[4]!,
        match: { spectate: true },
        difficulty: 'hard',
        squad: {
          ally: ROSTER[1]!,
          foe: ROSTER[5]!,
          more: { allies: [ROSTER[2]!, ROSTER[3]!], foes: [ROSTER[6]!, ROSTER[7]!] },
        },
      },
    );
    const scenes = new SceneManager({
      onError: (_n, e) => {
        throw e;
      },
    });
    await scenes.switchTo(() => scene);
    const up: number[] = [];
    const draw: number[] = [];
    const seconds = Number(process.env.CROWD_PERF_S ?? 60);
    // Heap after a full collection every 30 s (run node with --expose-gc): steady figures mean a long match does not keep piling up memory.
    const gc = (globalThis as { gc?: () => void }).gc;
    const heaps: string[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      if (gc && i % 1800 === 0) {
        gc();
        heaps.push((process.memoryUsage().heapUsed / 1e6).toFixed(0));
      }
      const t0 = performance.now();
      scenes.update(1 / 60);
      const t1 = performance.now();
      scenes.render(1, 1 / 60);
      draw.push(performance.now() - t1);
      up.push(t1 - t0);
    }
    const stats = (xs: number[]) => {
      const s = [...xs].sort((a, b) => a - b);
      const q = (p: number) => s[Math.floor(p * (s.length - 1))]!.toFixed(2);
      return `mean ${(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)} p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} max ${q(1)}`;
    };
    appendFileSync(
      OUT,
      `client update ms ${stats(up)}\nclient render ms ${stats(draw)}\nheap MB after GC every 30 s ${heaps.join(' ') || 'n/a (no --expose-gc)'}\n`,
    );
    scenes.clear();
  },
  600_000,
);
