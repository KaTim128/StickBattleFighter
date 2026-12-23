import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { renameRifts, strikeReach } from '../../../src/abilities/rift-world';
import { idlePose, relaxedPose, runPose, walkPose } from '../../../src/animation/greybox-motion';
import { riftBlockPose, riftDodgePose } from '../../../src/animation/rift-motion';
import {
  isRiftCast,
  riftArrivePose,
  riftBackPunchPose,
  riftBackpedalPose,
  riftCastPose,
  riftLimbEntries,
} from '../../../src/animation/rift-poses';
import type { Pose } from '../../../src/animation/skeleton';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { SceneManager } from '../../../src/core/scene';
import { RIFTWALKER_KIT } from '../../../src/data/abilities/riftwalker';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Riftwalker in the real fight scene, the training dummy (or `opponent`) `gap` metres to his right. */
async function setup(gap: number, opponent = 'training-dummy') {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 9, y: 13 }, dummyStart: { x: 9 + gap, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'riftwalker', opponent },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  run(0.2);
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  const world = scene.abilities!.world;
  const lost = () => foe.combatant.stats.maxHp - foe.combatant.hp;
  const move = (f: typeof me, x: number, y: number) => {
    f.body?.setTranslation({ x, y }, true);
    Object.assign(f.curr, { x, y });
    Object.assign(f.prev, { x, y });
  };
  const cast = (slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult') => {
    if (slot === 'ult') me.caster!.fillMeter();
    intents.pressAbility(slot);
    run(STEP);
  };
  return { intents, scene, run, me, foe, world, lost, move, cast };
}

const kit = RIFTWALKER_KIT;

describe('Riftwalker in the fight scene (TD-383)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Infinite Drop takes a target who stays put through exactly four falls, then lets them go on the ground', async () => {
    const t = await setup(5);
    const spy: number[] = [];
    t.cast('a1');
    for (let i = 0; i < 300; i++) {
      t.run(STEP);
      const r = t.world.rift.list.find((x) => x.kind === 'drop');
      if (r?.kind === 'drop' && r.phase === 'fall' && spy.at(-1) !== r.loops) spy.push(r.loops);
    }
    expect(spy).toEqual([0, 1, 2, 3, 4]); // four trips through, then the last fall out
    const d = kit.a1.delivery as { loops: number; landing: { damage: number } };
    expect(d.loops).toBe(4);
    expect(t.lost()).toBeGreaterThan(d.landing.damage + 3 * kit.a1.payload.damage * 0.5);
    expect(t.world.rift.list).toHaveLength(0);
    expect(t.foe.abilityLift).toBe(0);
  });

  it('Infinite Drop misses someone who leaves the floor portal in time', async () => {
    const t = await setup(5);
    t.cast('a1');
    t.run(kit.a1.castS + 0.1);
    t.move(t.foe, 14, 16);
    t.run(1.2);
    expect(t.lost()).toBe(0);
    expect(t.world.rift.list).toHaveLength(0);
  });

  it('Dimensional Return places once, steps back on the second press, and only then starts its cooldown', async () => {
    const t = await setup(6);
    const home = { x: t.me.x, y: t.me.y };
    t.cast('a2');
    t.run(0.6);
    expect(t.world.rift.homeOf(t.me.name)).not.toBeNull();
    const hud = () => t.scene.abilities!.hud(t.me)!.slots[1]!;
    expect(hud()).toMatchObject({ label: 'USE', name: 'Use Portal', swap: true });
    t.move(t.me, 14, 16);
    t.run(3);
    expect(t.me.caster!.executing('a2')).toBe(true);
    t.cast('a2');
    expect(t.world.rift.list.some((r) => r.kind === 'arrive')).toBe(true);
    t.run(0.6);
    expect(t.world.rift.list).toHaveLength(0);
    expect(Math.hypot(t.me.x - home.x, t.me.y - home.y)).toBeLessThan(0.3);
    expect(t.world.rift.homeOf(t.me.name)).toBeNull();
    expect(t.me.caster!.executing('a2')).toBe(false);
    expect(t.me.caster!.cooldown('a2')).toBeGreaterThan(kit.a2.cooldownS - 1);
  });

  it('a computer Riftwalker hurt at close quarters steps back through his portal', async () => {
    const spectate = await setup(9, 'riftwalker');
    const cpu = spectate.foe;
    const rift = spectate.world.rift;
    rift.release(cpu.name, kit.a2, { x: cpu.x, y: cpu.y }, spectate.scene.abilities!);
    const home = rift.homeOf(cpu.name)!;
    spectate.move(spectate.me, 11, 16);
    spectate.move(cpu, 12, 16);
    spectate.run(STEP * 30);
    cpu.combatant.ignite(40, 2);
    for (let i = 0; i < 120 && rift.homeOf(cpu.name); i++) {
      spectate.move(spectate.me, cpu.x - 1, cpu.y);
      spectate.run(STEP);
    }
    expect(rift.homeOf(cpu.name)).toBeNull();
    expect(Math.hypot(cpu.x - home.x, cpu.y - home.y)).toBeLessThan(1);
  });

  it('the personal portal closes by itself after twenty seconds', async () => {
    const t = await setup(6);
    t.cast('a2');
    t.run(19.5);
    expect(t.world.rift.homeOf(t.me.name)).not.toBeNull();
    t.run(1.5);
    expect(t.world.rift.homeOf(t.me.name)).toBeNull();
    expect(t.me.caster!.cooldown('a2')).toBeGreaterThan(0);
  });

  it('Reverse Dimension hides him, brings him out behind, and the back punch lands on a target who stays', async () => {
    const t = await setup(4);
    let hidden = false;
    t.cast('a3');
    for (let i = 0; i < 150; i++) {
      t.run(STEP);
      hidden ||= t.me.riftVeiled;
    }
    expect(hidden).toBe(true);
    expect(t.me.riftVeiled).toBe(false);
    expect(t.lost()).toBeGreaterThan(40);
    expect(t.world.rift.list).toHaveLength(0);
  });

  it('the back punch misses a target who moves once he has vanished', async () => {
    const t = await setup(4);
    t.cast('a3');
    for (let i = 0; i < 90 && !t.me.riftVeiled; i++) t.run(STEP);
    t.move(t.foe, t.foe.x, t.foe.y + 3.5);
    t.run(1.5);
    expect(t.lost()).toBe(0);
  });

  it('Dimensional Kick sends whoever it meets out of the second portal, and does nothing on a miss', async () => {
    const near = await setup(1.3);
    const from = { x: near.foe.x, y: near.foe.y };
    near.cast('a4');
    near.run(1.6);
    expect(near.lost()).toBeGreaterThan(40);
    expect(Math.hypot(near.foe.x - from.x, near.foe.y - from.y)).toBeGreaterThan(3);
    expect(near.foe.riftVeiled).toBe(false);

    const far = await setup(4);
    far.cast('a4');
    far.run(1.2);
    expect(far.lost()).toBe(0);
    expect(far.world.rift.list).toHaveLength(0);
  });

  it('Dimensional Reflect sends one shot back for one shot in, and it hurts the shooter', async () => {
    const t = await setup(7, 'inferno');
    t.world.rift.release(t.me.name, kit.a5!, { x: t.foe.x, y: t.foe.y }, t.scene.abilities!);
    const fireball = t.foe.caster!.def('a1');
    expect(fireball.delivery.type).toBe('projectile');
    t.world.release(t.foe.name, fireball, { x: t.me.x, y: t.me.y }, t.scene.abilities!);
    const mine = () => t.me.combatant.stats.maxHp - t.me.combatant.hp;
    let shots = 0;
    // Held where it fired from: the returned shot flies straight and can be walked out of.
    const spot = { x: t.foe.x, y: t.foe.y };
    for (let i = 0; i < 120 && t.lost() === 0; i++) {
      t.move(t.foe, spot.x, spot.y);
      t.run(STEP);
      shots = Math.max(shots, t.world.projectiles.length);
    }
    expect(shots).toBe(1);
    expect(t.lost()).toBeGreaterThan(0);
    expect(mine()).toBe(0);
  });

  it('Dimensional Reflect turns a beam: it stops at the entrance and pours out of the exit', async () => {
    const t = await setup(6, 'inferno');
    t.world.rift.release(t.me.name, kit.a5!, { x: t.foe.x, y: t.foe.y }, t.scene.abilities!);
    const beam = [1, 2, 3, 4].map((n) => t.foe.caster!.def(`a${n}` as 'a1')).find((d) => d.delivery.type === 'beam')!;
    t.world.release(t.foe.name, beam, { x: t.me.x, y: t.me.y }, t.scene.abilities!);
    const before = t.me.combatant.hp;
    t.run(1);
    expect(t.world.beams[0]?.bounce).toBeDefined();
    expect(t.me.combatant.hp).toBe(before);
    expect(t.lost()).toBeGreaterThan(0);
  });

  it('Dimensional Onslaught is refused up close and keeps its meter', async () => {
    const t = await setup(2);
    t.cast('ult');
    t.run(0.5);
    expect(t.me.caster!.meterFull).toBe(true);
    expect(t.world.rift.list).toHaveLength(0);
    expect(t.lost()).toBe(0);
  });

  it('Dimensional Onslaught strikes a target who stands still ten times over six seconds while he stays put', async () => {
    const t = await setup(6);
    const at = { x: t.me.x, y: t.me.y };
    let hits = 0;
    let hp = t.foe.combatant.hp;
    let stunned = 0;
    t.cast('ult');
    for (let i = 0; i < 60 * 8; i++) {
      t.run(STEP);
      if (t.foe.combatant.hp < hp) hits++;
      hp = t.foe.combatant.hp;
      if (t.foe.combatant.state === 'stunned') stunned++;
      expect(Math.hypot(t.me.x - at.x, t.me.y - at.y)).toBeLessThan(0.2);
    }
    expect(hits).toBe(10);
    expect(stunned).toBe(0); // never pinned between the blows
    expect(t.world.rift.list).toHaveLength(0);
  });

  it('a blow is aimed where the target stood when its portal opened: moving off avoids it', async () => {
    const t = await setup(6);
    t.cast('ult');
    let seen = 0;
    for (let i = 0; i < 60 * 8; i++) {
      t.run(STEP);
      const storm = t.world.rift.stormOf(t.me.name);
      if (storm && storm.next > seen) {
        seen = storm.next;
        // Step to the other of two spots as each portal opens.
        t.move(t.foe, 15, seen % 2 === 0 ? 13 : 16);
      }
    }
    expect(seen).toBe(10);
    expect(t.lost()).toBe(0);
  });

  it('a knockdown on him shuts every portal of the Onslaught', async () => {
    const t = await setup(6);
    t.cast('ult');
    t.run(1.5);
    expect(t.world.rift.stormOf(t.me.name)).not.toBeNull();
    t.scene.abilities!.punishGuess(t.me.name, 10, 1);
    t.run(0.1);
    expect(t.world.rift.list).toHaveLength(0);
    const hp = t.foe.combatant.hp;
    t.run(5);
    expect(t.foe.combatant.hp).toBe(hp);
  });

  it('the portals travel to the other screen by seat and come back as that screen’s fighters', async () => {
    const t = await setup(6);
    t.cast('ult');
    t.run(1.5);
    const snap = t.scene.onlineSnapshot(1, [0, 0]);
    expect(snap.rift?.[0]).toMatchObject({ kind: 'storm', casterId: '0', target: '1' });
    const back = renameRifts(JSON.parse(JSON.stringify(snap.rift)), (n) => [t.me.name, t.foe.name][Number(n)]!);
    expect(back[0]).toMatchObject({ casterId: t.me.name, target: t.foe.name });
  });
});

describe('Riftwalker’s animations are his own', () => {
  const stance: Pose = {
    lean: 0,
    head: 0,
    armFront: { root: 0, bend: 0 },
    armBack: { root: 0, bend: 0 },
    legFront: { root: 0, bend: 0 },
    legBack: { root: 0, bend: 0 },
  };

  it('every ability has its own sequence, different from all his others through wind-up and release', () => {
    const ids = [kit.a1, kit.a2, kit.a3, kit.a4, kit.a5!, kit.ult].map((a) => a.id);
    const shapes = ids.map((id) =>
      JSON.stringify(
        (['windup', 'recovery'] as const).map((ph) => [0.2, 0.5, 0.8].map((k) => riftCastPose(stance, id, ph, k))),
      ),
    );
    expect(ids.every(isRiftCast)).toBe(true);
    expect(new Set(shapes).size).toBe(ids.length);
  });

  it('he steps backwards, lunges out of the exit and lands low from his own portal', () => {
    expect(riftBackpedalPose(stance, 0.05).legFront.root).not.toBe(riftBackpedalPose(stance, 0.25).legFront.root);
    expect(riftBackPunchPose(stance, 0).armBack.root).toBeGreaterThan(1.5);
    expect(riftArrivePose(stance, 0).lean).toBeLessThan(-0.4);
    expect(riftArrivePose(stance, 1)).toEqual(stance);
  });
});

describe('Riftwalker the martial artist (TD-383)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is built to Brock’s proportions', () => {
    const rig = (id: string) => resolveCharacter(id, BUILT_IN_LIBRARY);
    expect(rig('riftwalker').bones).toEqual(rig('quarrion').bones);
    expect(rig('riftwalker').look.limbWidthM).toBe(rig('quarrion').look.limbWidthM);
  });

  it('strings jab, backhand, cross and spinning kick; moving in gives the thrust kick and uppercut', () => {
    const def = resolveCharacter('riftwalker', BUILT_IN_LIBRARY);
    const chain = (first: string) => {
      const out: string[] = [];
      for (let id: string | undefined = first; id; id = def.moves[id]!.next.tap)
        out.push(def.moves[id]!.animationState);
      return out;
    };
    expect(chain(def.starters.tap!)).toEqual(['Jab', 'Hook', 'StraightPunch', 'SpinningKick']);
    expect(chain(def.starters['tap-forward']!)).toEqual(['FrontKick', 'Uppercut', 'StraightPunch', 'SpinningKick']);
    const clips = Object.values(def.moves).map((m) => {
      const clip = def.animation.clips[m.animationState][0]!;
      return JSON.stringify(clip);
    });
    expect(new Set(clips).size).toBe(clips.length);
  });

  it('the Doorway strike reaches through a portal without stepping in', async () => {
    const t = await setup(3);
    const at = { x: t.me.x, y: t.me.y };
    t.intents.pressHeavy();
    t.run(0.2);
    expect(t.world.rift.jabOf(t.me.name)).toMatchObject({ x: t.foe.x, y: t.foe.y });
    expect(t.lost()).toBe(0);
    t.run(1);
    expect(t.lost()).toBeGreaterThan(0);
    expect(Math.hypot(t.me.x - at.x, t.me.y - at.y)).toBeLessThan(0.3);
    expect(t.world.rift.list).toHaveLength(0);
  });

  it('the Doorway strike misses someone who steps off the spot', async () => {
    const t = await setup(3);
    t.intents.pressHeavy();
    t.run(0.2);
    t.move(t.foe, t.foe.x, t.foe.y + 1.8);
    t.run(1);
    expect(t.lost()).toBe(0);
  });

  it('stands, walks, runs, guards and dodges in his own way', () => {
    const bones = resolveCharacter('riftwalker', BUILT_IN_LIBRARY).bones;
    for (const pose of [idlePose, relaxedPose]) expect(pose(1, bones, 'rift')).not.toEqual(pose(1, bones, 'boxer'));
    expect(walkPose(0.2, bones, 'rift')).not.toEqual(walkPose(0.2, bones, 'boxer'));
    expect(walkPose(0.2, bones, 'rift', undefined, true)).not.toEqual(walkPose(0.2, bones, 'rift'));
    expect(runPose(0.2, bones, 'rift')).not.toEqual(runPose(0.2, bones, 'boxer'));
    const base = idlePose(0, bones, 'rift');
    const shapes = [riftBlockPose(base), ...[1, 0, -1].map((f) => riftDodgePose(base, f))];
    expect(new Set(shapes.map((s) => JSON.stringify(s))).size).toBe(4);
  });
});

describe('Riftwalker’s limbs go through portals in his ultimate (TD-383)', () => {
  const bones = resolveCharacter('riftwalker', BUILT_IN_LIBRARY).bones;

  it('a punch opens a portal beside his shoulder and a kick one by his legs, forward of him for a straight blow', () => {
    const [punch] = riftLimbEntries('straight', 0, bones);
    expect(punch).toMatchObject({ limb: 'armFront', open: 1, reach: 1 });
    expect(punch!.dx).toBeGreaterThan(0.4);
    expect(riftLimbEntries('sideKick', 0, bones)[0]!.limb).toBe('legFront');
    expect(riftLimbEntries('slam', 0, bones).map((e) => e.limb)).toEqual(['armFront', 'armBack']);
  });

  it('opens just before the limb goes in, moves with the limb beside the target, and shuts after', () => {
    expect(riftLimbEntries('straight', 0.3, bones)).toEqual([]);
    expect(riftLimbEntries('straight', 0.15, bones)[0]).toMatchObject({ reach: 0 });
    for (const untilS of [0.05, -0.05, -0.15])
      expect(riftLimbEntries('straight', untilS, bones)[0]!.reach).toBe(strikeReach(untilS));
    expect(riftLimbEntries('straight', -0.4, bones)).toEqual([]);
  });
});
