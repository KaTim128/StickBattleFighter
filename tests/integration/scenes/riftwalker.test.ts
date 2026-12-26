import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilityDef, RiftMirrorDelivery } from '../../../src/abilities/ability-def';
import {
  type DropRift,
  MIRROR_SECOND,
  MIRROR_TALL_M,
  mirrorWidth,
  renameRifts,
} from '../../../src/abilities/rift-world';
import { idlePose, relaxedPose, runPose, walkPose } from '../../../src/animation/greybox-motion';
import { riftBlockPose, riftDodgePose } from '../../../src/animation/rift-motion';
import {
  isRiftCast,
  riftArrivePose,
  riftBackPunchPose,
  riftBackpedalPose,
  riftCastPose,
  riftUppercutPose,
} from '../../../src/animation/rift-poses';
import type { Pose } from '../../../src/animation/skeleton';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { SceneManager } from '../../../src/core/scene';
import { RIFTWALKER_KIT } from '../../../src/data/abilities/riftwalker';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { iso } from '../../../src/rendering/projection';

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

  const drop = (t: Awaited<ReturnType<typeof setup>>) =>
    t.world.rift.list.find((x): x is DropRift => x.kind === 'drop');
  const dive = kit.ult.delivery as { loops: number; landing: { damage: number } };

  /** Run the whole ultimate, noting when each loop registered and how far the body moved between steps. */
  async function loopThrough(opponent = 'training-dummy') {
    const t = await setup(5, opponent);
    const loops: number[] = [];
    const times: number[] = [];
    const hurt: number[] = [];
    const heights: number[] = [];
    let hp = t.foe.combatant.hp;
    let began = 0;
    /** How high the body was on the first step after the slam (its own jumps later are its own business). */
    let landedAt = Number.NaN;
    // A computer opponent walks: keep it standing on the spot until the portals have taken it.
    const spot = { x: t.foe.x, y: t.foe.y };
    t.cast('ult');
    for (let i = 0; i < 400; i++) {
      if (i < 90 && !drop(t)?.targets.length) t.move(t.foe, spot.x, spot.y);
      t.run(STEP);
      const r = drop(t);
      if (r?.phase === 'fall' && began === 0) began = i * STEP;
      if (r && (r.phase === 'fall' || r.phase === 'slam') && r.loops > (loops.at(-1) ?? 0)) {
        loops.push(r.loops);
        times.push(i * STEP);
      }
      if (r?.targets.length) heights.push(t.foe.abilityLift);
      if (r?.phase === 'close' && loops.length > 0 && Number.isNaN(landedAt)) landedAt = t.foe.abilityLift;
      if (t.foe.combatant.hp < hp) hurt.push(hp - t.foe.combatant.hp);
      hp = t.foe.combatant.hp;
    }
    return { t, loops, times: [began, ...times], hurt, heights, landedAt };
  }

  it('Infinite Drop loops a target who stays put exactly eight times, each faster than the last, then slams them', async () => {
    const { t, loops, times, hurt, heights } = await loopThrough();
    expect(dive.loops).toBe(8);
    expect(loops).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); // every one registered once, none skipped or repeated
    const gaps = times.slice(1).map((at, i) => at - times[i]!);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeLessThanOrEqual(gaps[i - 1]! + 1e-9);
    expect(gaps).toHaveLength(8);
    expect(gaps.at(-1)!).toBeLessThan(gaps[0]! / 3.5); // the last loops are far quicker than the first
    expect(hurt).toHaveLength(9); // eight loops and the floor
    expect(hurt.at(-1)!).toBeGreaterThan(hurt[0]! * 4);
    // They sink into the floor portal from where they stood: no jump to the top before the first fall.
    expect(heights[0]!).toBeLessThanOrEqual(0);
    expect(heights[0]!).toBeGreaterThan(-0.2);
    expect(t.world.rift.list).toHaveLength(0);
    expect(t.foe.abilityLift).toBe(0);
  });

  it('Infinite Drop does the same to a heavy fighter', async () => {
    for (const heavy of ['gutrot', 'bohemeth', 'rampage']) {
      const { loops, landedAt } = await loopThrough(heavy);
      expect(loops, heavy).toHaveLength(8);
      expect(landedAt, heavy).toBe(0);
    }
  });

  it('Infinite Drop opens under the middle of a body that is down, not its feet, and takes all of it (owner, 26/12/2026)', async () => {
    for (const face of ['up', 'down'] as const) {
      const t = await setup(5);
      t.foe.combatant.receive({ baseDamage: 5, attackerPower: 50, heavy: true, fromFront: true, critRoll: 0.9 });
      t.run(0.2);
      t.foe.combatant.downFacing = face;
      t.run(0.6);
      expect(t.foe.combatant.state).toBe('knockdown');
      const feet = { x: t.foe.x, y: t.foe.y };
      t.cast('ult');
      for (let i = 0; i < 90 && !drop(t); i++) t.run(STEP);
      const r = drop(t)!;
      const body = t.scene.abilities!.fighters().find((f) => f.id === t.foe.name)!;
      // Head at one end, feet at the other: both inside the rim.
      const half = body.bodyHalfM!;
      expect(half).toBeGreaterThan(0.6);
      expect(Math.hypot(r.x - feet.x, r.y - feet.y)).toBeCloseTo(half, 1);
      expect(r.radiusM).toBeGreaterThanOrEqual(half + 0.2);
      // On its back the head lies away from the way it faces, on its face toward it (across the screen).
      const acrossScreen = r.x - r.y - (feet.x - feet.y);
      expect(Math.sign(acrossScreen)).toBe(t.foe.facing * (face === 'up' ? -1 : 1));
      // It goes under where it lies: it is not dragged along so that its feet sit in the middle.
      t.run(kit.ult.delivery.type === 'riftDrop' ? kit.ult.delivery.openS : 0);
      expect(drop(t)!.targets).toContain(t.foe.name);
      expect(Math.hypot(t.foe.x - feet.x, t.foe.y - feet.y)).toBeLessThan(0.15);
    }
  });

  it('Infinite Drop misses someone who leaves the floor portal in time', async () => {
    const t = await setup(5);
    t.cast('ult');
    t.run(kit.ult.castS + 0.1);
    t.move(t.foe, 14, 16);
    t.run(1.5);
    expect(t.lost()).toBe(0);
    expect(t.world.rift.list).toHaveLength(0);
  });

  it('Infinite Drop keeps its meter when nobody is near enough to open it under', async () => {
    const t = await setup(5);
    t.move(t.foe, 22, 13);
    t.move(t.me, 4, 13);
    t.cast('ult');
    t.run(0.5);
    expect(t.me.caster!.meterFull).toBe(true);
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

  /** Dimensional Reflect held up against `opponent`, `gap` metres off; `fire` sends one of their shots straight at him. */
  async function mirror(gap: number, opponent = 'inferno') {
    const t = await setup(gap, opponent);
    // The opponent only does what the test has it do.
    (t.scene as unknown as { controlAi: () => void }).controlAi = () => {};
    t.world.rift.release(t.me.name, kit.a5!, { x: t.foe.x, y: t.foe.y }, t.scene.abilities!);
    const spot = { x: t.foe.x, y: t.foe.y };
    return {
      ...t,
      rift: () => t.world.rift.mirrorOf(t.me.name),
      fire: (id: AbilityDef) => t.world.release(t.foe.name, id, { x: t.me.x, y: t.me.y }, t.scene.abilities!),
      /** The shooter is held where it stands: a returned shot flies straight and can be walked out of. */
      wait: (s: number, each?: () => void) => {
        for (let i = 0; i < Math.round(s / STEP); i++) {
          t.move(t.foe, spot.x, spot.y);
          t.run(STEP);
          each?.();
        }
      },
    };
  }

  it('Dimensional Reflect swallows shots, holds them, and a second portal fires each back as it was', async () => {
    const t = await mirror(6);
    const fireball = t.foe.caster!.def('a1');
    expect(fireball.delivery.type).toBe('projectile');
    t.fire(fireball);
    t.wait(0.5);
    t.fire(fireball);
    t.wait(0.9);
    // Both are inside: nothing in the air, nobody hurt, the second portal not there yet.
    expect(t.world.projectiles).toHaveLength(0);
    expect(t.rift()?.held).toHaveLength(2);
    expect(t.rift()?.openedS).toBe(-1);
    const seen = new Set<object>();
    const leftAt: number[] = [];
    let now = 0;
    t.wait(2.2, () => {
      now += STEP;
      for (const p of t.world.projectiles) {
        if (seen.has(p)) continue;
        seen.add(p);
        leftAt.push(now);
        expect(p.def.id).toBe(fireball.id);
        expect(p.def.payload).toEqual(fireball.payload);
        expect(p.casterId).toBe(t.me.name);
      }
    });
    expect(seen.size).toBe(2);
    expect(leftAt[1]! - leftAt[0]!).toBeGreaterThan(0.1);
    expect(t.lost()).toBeGreaterThan(fireball.payload.damage);
    expect(t.me.combatant.hp).toBe(t.me.combatant.stats.maxHp);
    t.wait(1);
    expect(t.rift()).toBeNull();
  });

  it('the second portal of Dimensional Reflect never overlaps the first on the screen, whichever way he faces', async () => {
    const { widthM } = kit.a5!.delivery as RiftMirrorDelivery;
    for (let i = 0; i < 8; i++) {
      const t = await setup(6, 'inferno');
      (t.scene as unknown as { controlAi: () => void }).controlAi = () => {};
      const [cx, cy, a] = [18, 11, (i * Math.PI) / 4];
      t.move(t.me, cx - Math.cos(a) * 3, cy - Math.sin(a) * 3);
      t.move(t.foe, cx + Math.cos(a) * 3, cy + Math.sin(a) * 3);
      t.world.rift.release(t.me.name, kit.a5!, { x: t.foe.x, y: t.foe.y }, t.scene.abilities!);
      t.world.release(t.foe.name, t.foe.caster!.def('a1'), { x: t.me.x, y: t.me.y }, t.scene.abilities!);
      let r = t.world.rift.mirrorOf(t.me.name)!;
      for (let n = 0; n < 200 && r.openedS < 0; n++) {
        t.run(STEP);
        r = t.world.rift.mirrorOf(t.me.name)!;
        expect(r, `facing ${i * 45}°`).not.toBeNull();
      }
      expect(r.openedS, `facing ${i * 45}°`).toBeGreaterThan(0);
      const [first, second] = [iso(r.ax, r.ay), iso(r.bx, r.by)];
      const wide = (widthM / 2) * (mirrorWidth(r.dx, r.dy) + MIRROR_SECOND * mirrorWidth(r.ex, r.ey)) * 1.15;
      const tall = MIRROR_TALL_M * (1 + MIRROR_SECOND) * 1.15;
      expect(Math.hypot((second.x - first.x) / wide, (second.y - first.y) / tall)).toBeGreaterThan(1);
    }
  });

  it('a returned shot that would carry off its thrower leaves Riftwalker at his portals', async () => {
    const t = await mirror(5, 'voltar');
    const orb = [1, 2, 3, 4]
      .map((n) => t.foe.caster!.def(`a${n}` as 'a1'))
      .find((d) => d.delivery.type === 'projectile' && d.delivery.passThrough)!;
    t.fire(orb);
    t.wait(2.2);
    const at = { x: t.me.x, y: t.me.y };
    t.wait(0.8);
    expect(t.lost()).toBeGreaterThan(0);
    expect(Math.hypot(t.me.x - at.x, t.me.y - at.y)).toBeLessThan(0.1);
  });

  it('Dimensional Reflect waits its two seconds before the second portal opens, and just shuts when it caught nothing', async () => {
    const t = await mirror(6);
    const d = kit.a5!.delivery;
    if (d.type !== 'riftMirror') throw new Error('not the mirror');
    t.fire(t.foe.caster!.def('a1'));
    t.wait(d.holdS - 0.1);
    expect(t.rift()?.openedS).toBe(-1);
    t.wait(0.3);
    expect(t.rift()?.openedS).toBeGreaterThanOrEqual(d.holdS);

    const empty = await mirror(6);
    empty.wait(d.durationS - 0.1);
    expect(empty.rift()?.shutS).toBe(-1);
    empty.wait(0.6);
    expect(empty.rift()).toBeNull();
    expect(empty.lost()).toBe(0);
  });

  it('a blow that staggers him shuts the portals, and what they held is gone', async () => {
    const t = await mirror(6);
    t.fire(t.foe.caster!.def('a1'));
    t.wait(1);
    expect(t.rift()?.held).toHaveLength(1);
    t.me.combatant.receive({ baseDamage: 5, attackerPower: 50, heavy: true, fromFront: true, critRoll: 0.9 });
    t.wait(1.5);
    expect(t.rift()).toBeNull();
    expect(t.lost()).toBe(0);
    expect(t.world.projectiles).toHaveLength(0);
  });

  it('Dimensional Reflect swallows a beam and pours the same length of it out of the second portal', async () => {
    const t = await mirror(5);
    const beam = [1, 2, 3, 4].map((n) => t.foe.caster!.def(`a${n}` as 'a1')).find((d) => d.delivery.type === 'beam')!;
    t.fire(beam);
    let inS = 0;
    let outS = 0;
    t.wait(8, () => {
      inS += t.world.beams.length > 0 ? STEP : 0;
      outS += t.world.pours.length > 0 ? STEP : 0;
      for (const b of t.world.pours) expect(b.def.id).toBe(beam.id);
      // It pours by itself: he is not seen as the one breathing it.
      expect(t.world.beams.some((b) => b.casterId === t.me.name)).toBe(false);
    });
    expect(outS).toBeGreaterThan(inS * 0.6);
    expect(outS).toBeLessThanOrEqual(inS + 0.1);
    expect(t.lost()).toBeGreaterThan(0);
    expect(t.me.combatant.hp).toBe(t.me.combatant.stats.maxHp);
  });

  it('in 4 against 4 the second portal shares its shots among the enemies, and an ally’s shots pass the first one by', async () => {
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'riftwalker',
        opponent: 'inferno',
        match: { spectate: false },
        squad: {
          ally: 'inferno',
          foe: 'magix',
          more: { allies: ['necro', 'aerion'], foes: ['voltar', 'rampage'] },
        },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    (scene as unknown as { controlAi: () => void }).controlAi = () => {};
    const me = scene.playerFighter;
    const all = [me, scene.dummyFighter, ...scene.squad];
    const foes = all.filter((f) => f.team !== me.team);
    const ally = scene.squad.find((f) => f.team === me.team)!;
    const spots = new Map(all.map((f, i) => [f, { x: 5 + i, y: 27 }]));
    spots.set(me, { x: 12, y: 16 });
    for (const [i, f] of foes.entries()) spots.set(f, { x: 18, y: 13 + i * 2 });
    spots.set(ally, { x: 17, y: 16 });
    const step = (s: number, each?: () => void) => {
      for (let i = 0; i < Math.round(s / STEP); i++) {
        for (const [f, at] of spots) f.placeAt(at);
        scenes.update(STEP);
        each?.();
      }
    };
    step(0.2);
    const world = scene.abilities!.world;
    const fireball = scene.dummyFighter.caster!.def('a1');
    const shoot = (by: typeof me) => world.release(by.name, fireball, { x: me.x, y: me.y }, scene.abilities!);
    world.rift.release(me.name, kit.a5!, { x: 18, y: 16 }, scene.abilities!);
    step(0.4);
    shoot(ally);
    step(0.8);
    expect(world.rift.mirrorOf(me.name)?.held).toHaveLength(0);
    for (const f of foes) shoot(f);
    const hurt = () => foes.filter((f) => f.combatant.hp < f.combatant.stats.maxHp).length;
    step(3);
    expect(hurt()).toBeGreaterThanOrEqual(3);
    for (const f of all) if (f.team === me.team) expect(f.combatant.hp).toBe(f.combatant.stats.maxHp);
  });

  it('on an online screen the held shots vanish and come back out as the server’s list says', async () => {
    const server = await mirror(6);
    const client = await mirror(6);
    client.world.rift.remote = true;
    client.world.rift.list = [];
    client.world.rift.release(client.me.name, kit.a5!, { x: client.foe.x, y: client.foe.y }, client.scene.abilities!);
    const fireball = server.foe.caster!.def('a1');
    server.fire(fireball);
    client.fire(fireball);
    let inside = false;
    let back = false;
    for (let i = 0; i < 220; i++) {
      server.wait(STEP);
      client.world.rift.list = JSON.parse(JSON.stringify(server.world.rift.list));
      client.wait(STEP);
      inside ||= client.world.projectiles.length === 0 && client.rift()?.held.length === 1;
      back ||= client.world.projectiles.some((p) => p.casterId === client.me.name && p.def.id === fireball.id);
    }
    expect(inside).toBe(true);
    expect(back).toBe(true);
    expect(client.rift()).toBeNull();
  });

  it('the portals travel to the other screen by seat and come back as that screen’s fighters', async () => {
    const t = await setup(6);
    t.cast('ult');
    t.run(2);
    const snap = t.scene.onlineSnapshot(1, [0, 0]);
    expect(snap.rift?.[0]).toMatchObject({ kind: 'drop', casterId: '0', targets: ['1'] });
    const back = renameRifts(JSON.parse(JSON.stringify(snap.rift)), (n) => [t.me.name, t.foe.name][Number(n)]!);
    expect(back[0]).toMatchObject({ casterId: t.me.name, targets: [t.foe.name] });
  });
});

/** Owner, 24/12/2026: whoever is between the portals falls through the loop, however many opponents there are. */
describe('Infinite Drop against more than one opponent', { timeout: 60_000 }, () => {
  beforeAll(async () => {
    await initPhysics();
  });

  /** A 2 vs 2 with both foes (and his ally) held where they are put, so only the portals decide who is taken. */
  async function twoFoes(lateAtStep = 0) {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      { ...TRAINING_YARD, playerStart: { x: 9, y: 13 }, dummyStart: { x: 14, y: 13 } },
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'riftwalker',
        opponent: 'training-dummy',
        match: { spectate: false },
        squad: { ally: 'training-dummy', foe: 'training-dummy' },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = () => {
      scenes.update(STEP);
      scenes.render(1, STEP);
    };
    scene.startIntro();
    for (let i = 0; i < 600; i++) run();
    const me = scene.playerFighter;
    const all = [scene.dummyFighter, ...scene.squad];
    const foes = all.filter((f) => f.team !== me.team);
    const ally = all.find((f) => f.team === me.team)!;
    const put = (f: typeof me, x: number, y: number) => {
      f.body?.setTranslation({ x, y }, true);
      Object.assign(f.curr, { x, y });
      Object.assign(f.prev, { x, y });
    };
    const drop = () => scene.abilities!.world.rift.list.find((r): r is DropRift => r.kind === 'drop');
    for (const f of [me, ...all]) f.combatant.reset();
    put(me, 9, 13);
    me.caster!.fillMeter();
    intents.pressAbility('ult');
    const most = new Set<string>();
    /** Loops already fallen when each was taken, and their HP then: the computer fighters' own punches before and after are not the portals'. */
    const taken = new Map<string, { loops: number; hp: number }>();
    const fell = new Map<string, number>();
    for (let i = 0; i < 700; i++) {
      if (!drop()?.targets.length) {
        put(foes[0]!, 14, 13);
        put(ally, 14.2, 13);
        put(foes[1]!, i < lateAtStep ? 14 : 14.4, i < lateAtStep ? 17 : 13);
      } else if (i === lateAtStep) put(foes[1]!, drop()!.x, drop()!.y);
      else if (i < lateAtStep) put(foes[1]!, 14, 17);
      const was = new Map(foes.map((f) => [f.name, f.combatant.hp]));
      const falling = drop()?.targets ?? [];
      run();
      for (const id of drop()?.targets ?? []) {
        most.add(id);
        if (!taken.has(id)) taken.set(id, { loops: drop()!.loops, hp: was.get(id)! });
      }
      for (const id of falling)
        if (!drop()?.targets.includes(id))
          fell.set(id, taken.get(id)!.hp - foes.find((f) => f.name === id)!.combatant.hp);
    }
    return { most, foes, taken, fell, list: scene.abilities!.world.rift.list, scenes };
  }

  it('takes both opponents standing on the portal, loops and slams each, and leaves his ally', async () => {
    const t = await twoFoes();
    expect([...t.most].sort()).toEqual(t.foes.map((f) => f.name).sort());
    // Eight loops and the floor, each: his ally stood on the same portal and was never taken.
    for (const f of t.foes) expect(t.fell.get(f.name)).toBeGreaterThan(200);
    expect(t.list.filter((r) => r.kind === 'drop')).toEqual([]);
    for (const f of t.foes) expect(f.abilityLift).toBe(0);
    t.scenes.clear();
  });

  it('takes someone who steps between the portals while the loop is running, for the loops that are left', async () => {
    const t = await twoFoes(180);
    expect(t.most.size).toBe(2);
    const [first, late] = t.foes.map((f) => f.name) as [string, string];
    expect(t.taken.get(first)!.loops).toBe(0);
    expect(t.taken.get(late)!.loops).toBeGreaterThan(0);
    expect(t.taken.get(late)!.loops).toBeLessThan(8);
    expect(t.fell.get(late)!).toBeGreaterThan(0);
    expect(t.fell.get(late)!).toBeLessThan(t.fell.get(first)!);
    for (const f of t.foes) expect(f.abilityLift).toBe(0);
    t.scenes.clear();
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
    expect(riftUppercutPose(stance, 0).armFront.root).toBeGreaterThan(2.8); // fist straight up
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
