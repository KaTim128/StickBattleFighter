import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene, ULT_HOLD_MAX_S } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/**
 * Combination audit (owner, 03/12/2026): every fighter against every fighter (and itself), both sides driven by seeded random controls that spam melee,
 * heavy, dodge, jump and every ability (ultimates too), in the real fight scene. After each step nothing may be non-finite or out of range, and nobody may be
 * held down, stunned or stuck in one cast for longer than a hit or an ability can ever last. Catches stuck casts, infinite stun, permanent knockdown and
 * broken numbers across any two abilities meeting.
 */
const STEP = 1 / 60;
const SLOTS = ['a1', 'a2', 'a3', 'a4', 'ult'] as const;
const FIGHT_S = Number(process.env.FUZZ_FIGHT_S ?? 14);
const MAX_HELD_S = 6; // longest a fighter may stay stunned, down or getting up without a break in a row
// Needle paralysis alone adds up by design (a full fan is 7.5 s), so it has its own limit: it must run out before the next fan can be thrown, or it could be
// chained for ever. Its seconds do not count against MAX_HELD_S.
const MAX_PARALYSED_S = PUNCTURE_KIT.a3.cooldownS;
const MAX_CAST_S = 16; // the longest cast (an eight-second ultimate with its windup and recovery) plus slack

const ids = Object.values(BUILT_IN_LIBRARY.characters)
  .filter((c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter')
  .map((c) => c.id);

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drive(
  intents: PlayerIntents,
  source: string,
  r: () => number,
  step: number,
  caster: { fillMeter(): void } | null | undefined,
): void {
  if (step % 20 === 0) {
    const a = r() * Math.PI * 2;
    const still = r() < 0.2;
    intents.setMove(source, still ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) });
  }
  const roll = r();
  if (roll < 0.06) intents.pressAbility(SLOTS[Math.floor(r() * SLOTS.length)]!);
  else if (roll < 0.1) intents.pressMelee();
  else if (roll < 0.115) intents.pressDodge();
  else if (roll < 0.125) intents.pressJump();
  else if (roll < 0.135) intents.pressHeavy();
  if (step % 240 === 0) caster?.fillMeter();
}

async function fight(a: string, b: string, seed: number): Promise<string[]> {
  const pa = new PlayerIntents();
  const pb = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: { x: 15, y: 13 } },
    new Container(),
    pa,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: a, opponent: b, match: { spectate: false }, humanOpponent: pb },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  // The abilities' own dice (needle spread, the illusion's places) are unseeded in a real match, so the audit seeds them or its runs would differ.
  (scene.abilities!.world as unknown as { rng: () => number }).rng = rng(seed * 31 + 7);
  const ra = rng(seed);
  const rb = rng(seed * 7919 + 13);
  const problems: string[] = [];
  const held = new Map<string, number>();
  // Seconds of the current hold that an enemy's ultimate caused: staying down for it is by design, so the limit allows for them.
  const heldByUlt = new Map<string, number>();
  const paralysed = new Map<string, number>();
  const casting = new Map<string, { id: string; s: number }>();
  const total = Math.round(FIGHT_S / STEP);
  for (let i = 0; i < total && problems.length < 3; i++) {
    // Read them afresh: a swap (Mirror Act) replaces a fighter's entity mid-fight.
    const fighters = [scene.playerFighter, scene.dummyFighter];
    drive(pa, 'a', ra, i, scene.playerFighter.caster);
    drive(pb, 'b', rb, i, scene.dummyFighter.caster);
    try {
      scenes.update(STEP);
      scenes.render(1, STEP);
    } catch (e) {
      problems.push(`${a} v ${b}: threw at ${(i * STEP).toFixed(2)}s: ${(e as Error).message}`);
      break;
    }
    fighters.forEach((f, k) => {
      const who = `${k === 0 ? a : b} (${a} v ${b})`;
      const c = f.combatant;
      if (![f.x, f.y, c.hp, c.stamina, f.hop.heightM].every(Number.isFinite))
        problems.push(`${who}: non-finite state at ${(i * STEP).toFixed(2)}s`);
      if (c.hp < 0 || c.hp > c.stats.maxHp + 1e-6) problems.push(`${who}: hp ${c.hp} out of range`);
      const affected = ['stunned', 'knockdown', 'gettingUp'].includes(c.state);
      const key = `${k}`;
      // Time Stop freezes everyone else for its whole length by design: that is not a stun that failed to end, so those seconds pause the count.
      const frozenByTime = scene.timeStopView.active;
      const byNeedles = c.paralysedLeftS > 0;
      if (!frozenByTime) paralysed.set(key, byNeedles ? (paralysed.get(key) ?? 0) + STEP : 0);
      if ((paralysed.get(key) ?? 0) > MAX_PARALYSED_S)
        problems.push(`${who}: paralysed for over ${MAX_PARALYSED_S}s at ${(i * STEP).toFixed(1)}s`);
      const underUlt = fighters[1 - k]!.ultAttackS > 0 && c.state !== 'stunned';
      if (!affected) heldByUlt.set(key, 0);
      else if (underUlt) heldByUlt.set(key, Math.min(ULT_HOLD_MAX_S, (heldByUlt.get(key) ?? 0) + STEP));
      if (!affected) held.set(key, 0);
      else if (!frozenByTime && !byNeedles) held.set(key, (held.get(key) ?? 0) + STEP);
      if ((held.get(key) ?? 0) > MAX_HELD_S + (heldByUlt.get(key) ?? 0))
        problems.push(`${who}: held ${c.state} for over ${MAX_HELD_S}s at ${(i * STEP).toFixed(1)}s`);
      const cast = f.caster?.cast;
      const prev = casting.get(key);
      if (cast) {
        casting.set(
          key,
          prev && prev.id === cast.def.id ? { id: prev.id, s: prev.s + STEP } : { id: cast.def.id, s: 0 },
        );
        if ((casting.get(key)?.s ?? 0) > MAX_CAST_S && !c.isKo)
          problems.push(`${who}: ${cast.def.id} stuck in ${cast.phase} for over ${MAX_CAST_S}s`);
      } else casting.delete(key);
    });
    // Nobody is knocked out: a KO would end the exchange, and the point is to keep abilities meeting.
    for (const f of fighters)
      if (f.combatant.hp < f.combatant.stats.maxHp * 0.3) f.combatant.hp = f.combatant.stats.maxHp;
  }
  scenes.clear();
  return problems;
}

describe('ability combination audit', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  // Every pair takes about eight minutes, so a normal run covers each fighter against itself and against the next one in the roster (every fighter meets
  // two others and every ability gets used); `FUZZ_ALL=1` runs all pairs (the release audit).
  const pairs: [string, string][] = [];
  for (let i = 0; i < ids.length; i++)
    for (let j = i; j < ids.length; j++) if (process.env.FUZZ_ALL || j - i <= 1) pairs.push([ids[i]!, ids[j]!]);

  it.each(pairs)(
    '%s vs %s: no stuck cast, stun or knockdown, no broken numbers',
    async (a, b) => {
      const seed = (a.length * 131 + b.length * 17 + a.charCodeAt(0) * 3 + b.charCodeAt(1)) | 0;
      expect(await fight(a, b, seed)).toEqual([]);
    },
    120_000,
  );
});
