import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Container } from 'pixi.js';
import { beforeAll, describe, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { playableFighters } from '../../../src/characters/roster';
import { seededRandom } from '../../../src/combat/combatant';
import { SceneManager } from '../../../src/core/scene';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { BALANCE_ARENA, STEP } from './harness';

/**
 * How well each computer fighter times its abilities: how many wind-ups it starts and how many are broken by a blow before they go off. Writes
 * ability-timing.out into the system temp folder. Run by hand:
 *   TIMING=1 [FIGHTERS=kahrok,necro] [FOES=inferno,rampage] [SEEDS=3] [DIFF=expert] npx vitest run tests/integration/balance/ability-timing.probe.test.ts
 */
const env = process.env;
const list = (name: string, all: readonly string[]) => env[name]?.split(',') ?? all;

/** A wind-up this long or longer is one a foe can answer. */
const LONG_S = 0.45;

interface Tally {
  casts: number;
  broken: number;
  ults: number;
  ultsBroken: number;
  wins: number;
  fights: number;
}

async function fight(a: string, b: string, seed: number, tally: Tally): Promise<void> {
  const scene = new FightArenaScene(
    BALANCE_ARENA,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: a, opponent: b, match: { spectate: true }, difficulty: env.DIFF ?? 'expert' },
  );
  (scene as unknown as { rng: () => number }).rng = seededRandom(seed);
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const f: FighterEntity = scene.playerFighter;
  // OLDFOE=1: the other side weighs no wind-ups, so the wins show what the timing is worth.
  const foe = scene.dummyFighter;
  const plain = (skill: number) => (who: FighterEntity) => {
    const brain = who.brain;
    if (!brain || tamed.has(brain)) return;
    tamed.add(brain);
    const think = brain.think.bind(brain);
    brain.think = (v) => think({ ...v, difficulty: { ...v.difficulty, timingSkill: skill } });
  };
  const tamed = new Set<object>();
  let was: { slot: string; windup: boolean; long: boolean } | null = null;
  for (let i = 0; i < 240 / STEP && !scene.matchResult; i++) {
    if (env.OLDFOE) plain(0)(foe);
    if (env.OLDSELF) plain(0)(f);
    scenes.update(STEP);
    scene.drainEvents();
    const c = f.caster?.cast ?? null;
    if (c && (!was || was.slot !== c.def.slot)) {
      const long = c.def.castS >= LONG_S;
      if (long) tally.casts++;
      if (c.def.slot === 'ult') tally.ults++;
      was = { slot: c.def.slot, windup: true, long };
    } else if (!c && was) {
      if (was.windup && !f.combatant.isKo) {
        if (was.long) tally.broken++;
        if (was.slot === 'ult') tally.ultsBroken++;
      }
      was = null;
    }
    if (c && was) was.windup = c.phase === 'windup';
  }
  tally.fights++;
  if (scene.matchResult?.winner === 'player') tally.wins++;
  scenes.clear();
}

describe.runIf(env.TIMING)('ability timing', () => {
  beforeAll(initPhysics);
  it('counts wind-ups broken before they go off', { timeout: 3_600_000 }, async () => {
    const all = playableFighters(BUILT_IN_LIBRARY).map((p) => p.id);
    const rows: string[] = [];
    const sum: Tally = { casts: 0, broken: 0, ults: 0, ultsBroken: 0, wins: 0, fights: 0 };
    for (const a of list('FIGHTERS', all)) {
      const t: Tally = { casts: 0, broken: 0, ults: 0, ultsBroken: 0, wins: 0, fights: 0 };
      for (const b of list('FOES', ['inferno', 'rampage', 'shroud']))
        if (a !== b) for (let s = 1; s <= Number(env.SEEDS ?? 2); s++) await fight(a, b, s, t);
      for (const k of Object.keys(sum) as (keyof Tally)[]) sum[k] += t[k];
      rows.push(row(a, t));
    }
    writeFileSync(join(tmpdir(), 'ability-timing.out'), `${[...rows, row('ALL', sum)].join('\n')}\n`);
  });
});

const row = (name: string, t: Tally) =>
  `${name.padEnd(16)} long ${t.casts} broken ${t.broken} | ult ${t.ults} broken ${t.ultsBroken} | won ${t.wins}/${t.fights}`;
