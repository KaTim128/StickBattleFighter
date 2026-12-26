import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { renameWitch, type WitchPhase, type WitchView } from '../../../src/abilities/witch-world';
import { idlePose } from '../../../src/animation/greybox-motion';
import { witchCasterPose } from '../../../src/animation/witch-poses';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TWIN_REAPER_MOVESET } from '../../../src/data/abilities/twin-reapers';
import { WRAITHWITCH_KIT as K } from '../../../src/data/abilities/wraithwitch';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup(foeAt: { x: number; y: number }, opponent?: string, difficulty = 'easy') {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: foeAt },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'wraithwitch', ...(opponent ? { opponent, difficulty } : {}) },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 4) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
    return done();
  };
  run(0.2);
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  me.combatant.stamina = 100;
  const world = scene.abilities!.world;
  const phase = (): WitchPhase | undefined => world.witch.list[0]?.phase;
  const gap = () => Math.hypot(me.x - foe.x, me.y - foe.y);
  return { intents, scene, scenes, run, runUntil, me, foe, world, phase, gap };
}

describe('Hexon (owner, 26/12/2026): the chain witch', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Hexbreaker rushes the branded enemy, lands three blows and the last one is the heaviest', async () => {
    const { intents, scenes, run, runUntil, me, foe, gap } = await setup({ x: 17, y: 13 });
    const hp = [foe.combatant.hp];
    intents.pressAbility('a1');
    run(STEP * 2);
    runUntil(() => {
      if (foe.combatant.hp < hp.at(-1)!) hp.push(foe.combatant.hp);
      return hp.length === 4;
    }, 2);
    const blows = hp.slice(1).map((h, i) => hp[i]! - h);
    expect(blows).toHaveLength(3);
    expect(blows[2]).toBeGreaterThan(55); // the first two are worth about 27 each, or 46 on a critical hit
    expect(gap()).toBeLessThan(3);
    runUntil(() => me.caster!.cast === null, 2);
    expect(me.combatant.canAct).toBe(true);
    scenes.clear();
  });

  it('Soul Snatcher hauls the hooked enemy to him and kicks it away', async () => {
    const { intents, scenes, run, runUntil, foe, phase, gap } = await setup({ x: 19, y: 13 });
    intents.pressAbility('a2');
    run(STEP * 2);
    expect(runUntil(() => phase() === 'reel')).toBe(true);
    run(STEP * 2);
    expect(foe.combatant.canAct).toBe(false);
    expect(runUntil(() => phase() === 'strike')).toBe(true);
    expect(gap()).toBeLessThan(1.8);
    run(0.8);
    expect(gap()).toBeGreaterThan(2);
    scenes.clear();
  });

  it('the chain pulls whoever is lighter, and either way the last blow is his', async () => {
    for (const [opponent, mover] of [
      ['kenshiro', 'foe'],
      ['rampage', 'witch'],
      ['bohemeth', 'witch'],
    ] as const) {
      const { intents, scenes, run, runUntil, me, foe, phase, gap } = await setup({ x: 19, y: 13 }, opponent);
      expect(foe.def.body.massKg > me.def.body.massKg).toBe(mover === 'witch');
      intents.pressAbility('a2');
      run(STEP * 2);
      expect(
        runUntil(() => phase() === 'reel'),
        opponent,
      ).toBe(true);
      const [mx, fx, hp] = [me.x, foe.x, foe.combatant.hp];
      expect(
        runUntil(() => phase() === 'strike'),
        opponent,
      ).toBe(true);
      const [his, theirs] = [Math.abs(me.x - mx), Math.abs(foe.x - fx)];
      expect(mover === 'witch' ? his : theirs, opponent).toBeGreaterThan(1);
      expect(mover === 'witch' ? theirs : his, opponent).toBeLessThan(0.3);
      expect(gap(), opponent).toBeLessThan(2.2);
      expect(foe.combatant.hp, opponent).toBeLessThan(hp - 40);
      run(0.6);
      expect(me.combatant.canAct, opponent).toBe(true);
      scenes.clear();
    }
  });

  it('a guard toward him turns the hook aside, and a missed hook comes back empty', async () => {
    const { intents, scenes, run, runUntil, foe, phase } = await setup({ x: 17, y: 13 });
    foe.faceToward(-1, 0);
    foe.combatant.setGuard(true);
    const x = foe.x;
    intents.pressAbility('a2');
    run(STEP * 2);
    expect(runUntil(() => phase() === 'retract' || phase() === 'reel')).toBe(true);
    expect(phase()).toBe('retract');
    run(0.5);
    expect(Math.abs(foe.x - x)).toBeLessThan(0.6);
    expect(phase()).toBeUndefined();
    scenes.clear();
  });

  it('Gravebound Chains hold whoever stands on the spot for four seconds, and let go of someone who walked out', async () => {
    const d = K.a3.delivery;
    if (d.type !== 'graveChains') throw new Error('graveChains');
    const { scene, scenes, run, runUntil, me, foe, world, phase } = await setup({ x: 17, y: 13 });
    const open = () => world.witch.burrow(me.name, K.a3, d, { x: foe.x, y: foe.y }, foe.name, scene.abilities!);
    open();
    expect(runUntil(() => phase() === 'hold', 2)).toBe(true);
    run(d.holdS - 0.3);
    expect(foe.combatant.canAct).toBe(false);
    run(0.5);
    expect(phase()).not.toBe('hold');
    expect(runUntil(() => foe.combatant.canAct, 1)).toBe(true);
    run(1);
    open();
    run(d.trackS + 0.1); // the spot is set now
    foe.body!.setTranslation({ x: foe.x + 3, y: foe.y }, true);
    run(d.warnS);
    expect(phase()).toBe('release');
    expect(foe.combatant.canAct).toBe(true);
    scenes.clear();
  });

  it('Twin Chain Reapers: four taps are four different swings, and his fists come back when the time is up', async () => {
    const { intents, scenes, run, runUntil, me } = await setup({ x: 20, y: 13 });
    intents.pressAbility('a4');
    expect(runUntil(() => me.heldWeapon === 'reapers', 2)).toBe(true);
    runUntil(() => me.caster!.cast === null, 2);
    const seen: string[] = [];
    runUntil(() => {
      const id = me.combo.attack?.id;
      if (id && seen.at(-1) !== id) seen.push(id);
      intents.pressMelee();
      return seen.length === 4;
    }, 6);
    expect(new Set(seen)).toEqual(new Set(Object.keys(TWIN_REAPER_MOVESET.moves)));
    run(8);
    expect(me.heldWeapon).toBeNull();
    scenes.clear();
  });

  it('Hexbound Pursuit takes him to the enemy, never the enemy to him', async () => {
    const d = K.a5!.delivery;
    if (d.type !== 'chainHook') throw new Error('chainHook');
    const { scene, scenes, run, runUntil, me, foe, world, phase } = await setup({ x: 19, y: 13 });
    const [hp, x] = [foe.combatant.hp, foe.x];
    world.witch.throwHook(me.name, K.a5!, { x: 1, y: 0 }, scene.abilities!);
    expect(runUntil(() => phase() === 'reel')).toBe(true);
    expect(runUntil(() => phase() === 'strike')).toBe(true);
    expect(me.x).toBeGreaterThan(16.5);
    expect(Math.abs(foe.x - x)).toBeLessThan(1);
    expect(foe.combatant.hp).toBeLessThan(hp - 60);
    run(0.6);
    expect(me.combatant.canAct).toBe(true);
    scenes.clear();
  });

  it('Eclipse of the Damned: whoever stays is lifted and hit once; whoever leaves in time is untouched; he is free afterwards', async () => {
    const d = K.ult.delivery;
    if (d.type !== 'eclipse') throw new Error('eclipse');
    for (const leaves of [false, true]) {
      const { scene, scenes, run, runUntil, me, foe, world, phase } = await setup({ x: 16, y: 13 });
      world.witch.eclipse(me.name, K.ult, d, scene.abilities!);
      runUntil(() => phase() === 'warn', 2);
      expect(world.witch.list[0]!.ids).toEqual([foe.name]);
      const hp = foe.combatant.hp;
      if (leaves) foe.body!.setTranslation({ x: 13 + d.radiusM + 1.5, y: 13 }, true);
      let [high, blows, last] = [0, 0, hp];
      runUntil(() => {
        high = Math.max(high, foe.hop.heightM + foe.abilityLift);
        if (foe.combatant.hp < last) blows++;
        last = foe.combatant.hp;
        return phase() === undefined;
      }, 8);
      expect(blows).toBe(leaves ? 0 : 1);
      if (leaves) expect(high).toBeLessThan(0.1);
      else expect(high).toBeGreaterThan(d.liftM * 0.85);
      run(0.3);
      expect(me.combatant.canAct).toBe(true);
      scenes.clear();
    }
  });

  it('an expert opponent walks out of the seal before the count ends', async () => {
    const d = K.ult.delivery;
    if (d.type !== 'eclipse') throw new Error('eclipse');
    const { scene, scenes, runUntil, me, foe, world, phase } = await setup({ x: 16, y: 13 }, 'kenshiro', 'expert');
    world.witch.eclipse(me.name, K.ult, d, scene.abilities!);
    runUntil(() => phase() === 'warn', 2);
    const inside = () => Math.hypot(foe.x - me.x, foe.y - me.y) < d.radiusM;
    expect(inside()).toBe(true);
    expect(runUntil(() => phase() !== 'warn', 8)).toBe(true);
    expect(inside()).toBe(false);
    scenes.clear();
  });

  it('a knockdown or his own KO lets every captive go', async () => {
    const d = K.a3.delivery;
    if (d.type !== 'graveChains') throw new Error('graveChains');
    const { scene, scenes, run, runUntil, me, foe, world, phase } = await setup({ x: 17, y: 13 });
    world.witch.burrow(me.name, K.a3, d, { x: foe.x, y: foe.y }, foe.name, scene.abilities!);
    expect(runUntil(() => phase() === 'hold', 2)).toBe(true);
    me.combatant.takeUnguardedDamage(99999);
    run(0.2);
    expect(world.witch.list).toHaveLength(0);
    expect(runUntil(() => foe.combatant.canAct, 1)).toBe(true);
    scenes.clear();
  });

  it('online: his chains cross the wire as plain data under seat numbers, and a client never steps them', async () => {
    const { scene, scenes, me, foe, world } = await setup({ x: 17, y: 13 });
    const d = K.a3.delivery;
    if (d.type !== 'graveChains') throw new Error('graveChains');
    world.witch.burrow(me.name, K.a3, d, { x: foe.x, y: foe.y }, foe.name, scene.abilities!);
    const seats = [me.name, foe.name];
    const sent = JSON.parse(JSON.stringify(renameWitch(world.witch.view(), (id) => String(seats.indexOf(id)))));
    expect(sent[0]).toMatchObject({ kind: 'grave', casterId: '0', ids: ['1'], phase: 'burrow' });
    world.witch.remote = true;
    world.witch.list = renameWitch(sent, (n) => seats[Number(n)]!);
    world.witch.update(1, scene.abilities!);
    expect(world.witch.list[0]!.t).toBe(sent[0].t);
    scenes.clear();
  });

  it('his body works the chains: hauling, kicking and the rite are different poses, and nobody else is moved', async () => {
    const { scenes, me } = await setup({ x: 17, y: 13 });
    const base = idlePose(0, me.def.bones);
    const view = (phase: WitchPhase, kind: 'hook' | 'eclipse'): WitchView[] => [
      {
        kind,
        casterId: me.name,
        ability: 'soulSnatcher',
        phase,
        t: 0.1,
        dur: 0.3,
        x: 0,
        y: 0,
        radiusM: 1,
        ids: ['x'],
      },
    ];
    const leans = [view('reel', 'hook'), view('wind', 'hook'), view('strike', 'hook'), view('hang', 'eclipse')].map(
      (v) => witchCasterPose(v, me.name, base, 0).lean,
    );
    expect(new Set(leans).size).toBe(4);
    expect(witchCasterPose(view('reel', 'hook'), 'someone-else', base, 0)).toBe(base);
    scenes.clear();
  });
});
