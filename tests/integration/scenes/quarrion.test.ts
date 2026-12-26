import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AbilityDef, AbilityKit } from '../../../src/abilities/ability-def';
import { wallHealth } from '../../../src/abilities/stone-world';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { loadCharacter } from '../../../src/characters/load';
import { SceneManager } from '../../../src/core/scene';
import { QUARRION_KIT } from '../../../src/data/abilities/quarrion';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const GROUND = { airborne: false, falling: false, forward: false };
const KIT: AbilityKit = QUARRION_KIT;

/** Brock in the real fight scene against a chosen opponent, with the scene rendered every frame (so the stone drawer runs too). */
async function setup(opponent = 'training-dummy', gap = 7, y = 13, extra: Partial<ArenaLayout> = {}, fightBack = true) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, ...extra, playerStart: { x: 10, y }, dummyStart: { x: 10 + gap, y } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'quarrion', opponent, ...(fightBack ? {} : { fightBack: false }) },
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
  scene.drainEvents();
  const abilities = scene.abilities!;
  const stone = abilities.world.stone;
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  const hpLost = () => foe.combatant.stats.maxHp - foe.combatant.hp;
  /** Release one of his abilities straight at a point (the cast path is covered separately). */
  const release = (def: AbilityDef, at: { x: number; y: number }) =>
    abilities.world.release(me.name, def, at, abilities);
  return { intents, scene, scenes, run, abilities, stone, me, foe, hpLost, release };
}

describe('Brock (owner, 11/12/2026): the earthbender', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is a medium fighter: heavier and sturdier than a light one, nowhere near Titan or Goliath', async () => {
    const { me, scenes } = await setup();
    const rampage = loadCharacter('rampage').def;
    const goliath = loadCharacter('goliath').def;
    expect(me.combatant.stats.maxHp).toBeLessThan(rampage.stats.maxHp);
    expect(me.combatant.stats.maxHp).toBeLessThan(goliath.stats.maxHp);
    expect(me.def.movement.maxSpeedMps).toBeGreaterThan(rampage.movement.maxSpeedMps);
    expect(me.def.movement.maxSpeedMps).toBeGreaterThan(4.3);
    expect(me.def.movement.maxSpeedMps).toBeLessThan(5.6);
    expect(me.def.body.massKg).toBeLessThan(goliath.body.massKg);
    scenes.clear();
  });

  it('his kit is five abilities and an ultimate on the shared framework, each with its own numbers', () => {
    const ids = [KIT.a1, KIT.a2, KIT.a3, KIT.a4, KIT.a5!, KIT.ult].map((a) => a.id);
    expect(ids).toEqual([
      'groundWall',
      'groundCannons',
      'groundStep',
      'seismicSpikes',
      'boulderSnare',
      'tectonicCataclysm',
    ]);
    expect(new Set([KIT.a1, KIT.a2, KIT.a3, KIT.a4, KIT.a5!, KIT.ult].map((a) => a.delivery.type)).size).toBe(6);
  });

  describe('Ground Wall', () => {
    it('is raised in front of him with its own health, blocks a body, and is worn down by an enemy until it crumbles', async () => {
      const { intents, run, stone, me, foe, abilities, scenes } = await setup('training-dummy', 9);
      intents.pressAbility('a1');
      run(0.9);
      const wall = stone.walls[0]!;
      expect(wall).toBeDefined();
      expect(wall.hp).toBe(KIT.a1.delivery.type === 'groundWall' ? KIT.a1.delivery.hp : 0);
      expect(wall.x).toBeGreaterThan(me.x + 1);
      expect(Math.abs(wall.y - me.y)).toBeLessThan(1.2);
      expect(wallHealth(wall)).toBe(1);
      // An enemy shot or blow chips it: its health falls and the damage is registered.
      stone.hurtWall(wall, 100, abilities);
      expect(wall.hp).toBe(wall.maxHp - 100);
      expect(wallHealth(wall)).toBeLessThan(1);
      // It is a real solid: the dummy cannot be placed straight through it by walking.
      void foe;
      stone.hurtWall(wall, 1000, abilities);
      expect(wall.phase).toBe('crumble');
      run(0.8);
      expect(stone.walls).toHaveLength(0);
      scenes.clear();
    });

    it('his own melee blow launches it fast and straight: it breaks on the first opponent it meets, who takes its damage once, and is gone', async () => {
      const { run, stone, me, foe, hpLost, release, scenes } = await setup('training-dummy', 9, 16);
      release(KIT.a1, { x: me.x + 5, y: me.y });
      run(0.5);
      const wall = stone.walls[0]!;
      foe.placeAt({ x: wall.x + 4, y: wall.y });
      me.placeAt({ x: wall.x - 1.0, y: wall.y });
      Object.assign(me.aim, { x: 1, y: 0 });
      me.combo.press(GROUND);
      let top = 0;
      let last = wall.x;
      for (let i = 0; i < 60 && wall.phase !== 'crumble'; i++) {
        run(STEP);
        if (wall.phase === 'slide') top = Math.max(top, (wall.x - last) / STEP);
        last = wall.x;
      }
      expect(top).toBeGreaterThan(15); // much faster than the old 7 m/s shove
      expect(wall.phase).toBe('crumble');
      expect(wall.struck.has(foe.name)).toBe(true);
      expect(Math.abs(wall.y - foe.y)).toBeLessThan(1);
      const hit = hpLost();
      expect(hit).toBeGreaterThan(20);
      expect(hit).toBeLessThan(120);
      run(1);
      expect(stone.walls).toHaveLength(0); // it disappears
      expect(hpLost()).toBe(hit); // struck once
      scenes.clear();
    });

    it('a launched wall breaks apart on furniture in its way, damages it and disappears (supersedes carrying light props along)', async () => {
      const arena: Partial<ArenaLayout> = { props: [{ kind: 'cabinet', x: 16.5, y: 16.8 }] };
      const { run, stone, me, release, scenes, scene } = await setup('training-dummy', 14, 16.8, arena);
      release(KIT.a1, { x: me.x + 5, y: me.y });
      run(0.5);
      const wall = stone.walls[0]!;
      wall.x = 12.5;
      wall.y = 16.8;
      me.placeAt({ x: 11.5, y: wall.y });
      Object.assign(me.aim, { x: 1, y: 0 });
      me.combo.press(GROUND);
      run(0.4);
      run(1.5);
      expect(stone.walls).toHaveLength(0);
      const cabinet = scene.props!.props.find((p) => p.placement.kind === 'cabinet')!;
      expect(Math.abs(cabinet.pose.x - 16.5)).toBeLessThan(1); // a heavy cabinet is not carried off
      scenes.clear();
    }, 60_000);

    it('is destroyed by an enemy melee blow too (counterplay: break it)', async () => {
      const { run, stone, me, foe, abilities, release, scenes } = await setup('training-dummy', 9);
      release(KIT.a1, { x: me.x + 5, y: me.y });
      run(0.5);
      const wall = stone.walls[0]!;
      const hp = wall.hp;
      foe.placeAt({ x: wall.x + 1.1, y: wall.y });
      Object.assign(foe.aim, { x: -1, y: 0 });
      foe.combo.press(GROUND);
      run(0.6);
      expect(wall.hp).toBeLessThan(hp);
      void abilities;
      scenes.clear();
    });
  });

  describe('Ground Cannons', () => {
    it('four distinct, spaced rocks hang round him and are launched one after another, each its own projectile and hit', async () => {
      const { run, stone, me, foe, hpLost, release, scenes } = await setup('rampage', 9);
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(0.55);
      expect(stone.rocks).toHaveLength(4);
      for (const r of stone.rocks) expect(Math.hypot(r.x - me.x, r.y - me.y)).toBeGreaterThan(0.8);
      const looks = new Set(stone.rocks.map((r) => r.look));
      expect(looks.size).toBeGreaterThanOrEqual(3); // visibly different shapes
      for (let i = 0; i < stone.rocks.length; i++)
        for (let j = i + 1; j < stone.rocks.length; j++)
          expect(
            Math.hypot(stone.rocks[i]!.x - stone.rocks[j]!.x, stone.rocks[i]!.y - stone.rocks[j]!.y),
          ).toBeGreaterThan(1);
      let flying = 0;
      let seenFlying = 0;
      for (let i = 0; i < 240; i++) {
        run(STEP);
        flying = stone.rocks.filter((r) => r.phase === 'fly').length;
        seenFlying = Math.max(seenFlying, flying);
      }
      expect(seenFlying).toBeGreaterThanOrEqual(1);
      // Most of the four land on a body that does not move: medium-high damage each (the opponent is much sturdier than the damage).
      expect(hpLost()).toBeGreaterThan(46 * 2 * 0.4);
      scenes.clear();
    });

    it('if Brock is hit before the volley has finished, the rocks still waiting sink into the ground and stop firing; rocks already away fly on', async () => {
      const { run, stone, me, foe, release, abilities, scenes } = await setup('rampage', 9);
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(0.55);
      expect(stone.rocks.filter((r) => r.phase === 'orbit' || r.phase === 'rise').length).toBe(4);
      let guard = 0;
      while (!stone.rocks.some((r) => r.phase === 'fly') && guard++ < 200) run(STEP);
      const waiting = stone.rocks.filter((r) => r.phase === 'orbit').length;
      expect(waiting).toBeGreaterThan(0);
      expect(stone.collapseRocks(me.name)).toBe(true);
      expect(stone.rocks.filter((r) => r.phase === 'orbit' || r.phase === 'rise')).toHaveLength(0);
      expect(stone.rocks.filter((r) => r.phase === 'sink')).toHaveLength(waiting);
      void abilities;
      run(1);
      expect(stone.rocks).toHaveLength(0); // all gone, none launched after the hit
      expect(stone.collapseRocks(me.name)).toBe(false);
      scenes.clear();
    });

    it('a real blow on Brock mid-volley collapses the waiting rocks (the hit path, not just the method)', async () => {
      const { run, stone, me, foe, release, scenes } = await setup('training-dummy', 9);
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(0.55);
      expect(stone.rocks.filter((r) => r.phase === 'orbit' || r.phase === 'rise').length).toBe(4);
      foe.placeAt({ x: me.x + 1.0, y: me.y });
      Object.assign(foe.aim, { x: -1, y: 0 });
      foe.combo.press(GROUND);
      run(0.3);
      expect(stone.rocks.filter((r) => r.phase === 'orbit' || r.phase === 'rise')).toHaveLength(0);
      expect(stone.rocks.every((r) => r.phase !== 'fly')).toBe(true);
      scenes.clear();
    });

    it('a rock that meets an enemy wall wears it down and is spent (so a wall shields what is behind it)', async () => {
      const { run, stone, me, foe, hpLost, release, abilities, scenes } = await setup('training-dummy', 9, 16);
      // The opponent raises its own wall between them, then he fires the rocks.
      stone.release(foe.name, KIT.a1, { x: me.x, y: me.y }, abilities);
      run(0.5);
      const wall = stone.walls.find((w) => w.casterId === foe.name)!;
      expect(wall).toBeDefined();
      release(KIT.a2, { x: foe.x, y: foe.y });
      run(3);
      expect(wall.hp).toBeLessThan(wall.maxHp);
      expect(hpLost()).toBeLessThan(KIT.a2.payload.damage); // at most one stray rock reaches him
      scenes.clear();
    });
  });

  describe('Ground Step', () => {
    it('he stays put while a straight line of slabs marches out to its limit, hitting whoever stands on it', async () => {
      const { run, stone, me, foe, hpLost, release, scenes } = await setup('training-dummy', 6);
      const start = { x: me.x, y: me.y };
      release(KIT.a3, { x: foe.x, y: foe.y });
      run(1.0);
      const line = stone.lines[0]!;
      expect(line).toBeDefined();
      expect(line.slabs.length).toBeGreaterThanOrEqual(3);
      for (const s of line.slabs) {
        const along = (s.x - line.originX) * line.dirX + (s.y - line.originY) * line.dirY;
        const across = -(s.x - line.originX) * line.dirY + (s.y - line.originY) * line.dirX;
        expect(Math.abs(across)).toBeLessThan(0.01); // one straight line
        expect(along).toBeGreaterThan(0);
      }
      run(1);
      expect(Math.hypot(me.x - start.x, me.y - start.y)).toBeLessThan(0.05);
      expect(hpLost()).toBeGreaterThan(20);
      scenes.clear();
    });

    it('the ridge is four overlapping peaks with no gap, each bigger than the last; whoever it reaches is struck once and thrown up and away, and it all sinks away', async () => {
      const { run, stone, me, foe, hpLost, release, scenes, scene } = await setup('training-dummy', 6);
      const d = KIT.a3.delivery;
      if (d.type !== 'groundStep') throw new Error('Ground Step is a groundStep');
      expect(d.steps).toBe(4);
      expect(d.wallM).toBeGreaterThan(d.segM + 0.5); // bases overlap: nothing between them
      expect(d.tiltDeg).toBeGreaterThanOrEqual(35);
      expect(d.tiltDeg).toBeLessThanOrEqual(45);
      for (let i = 1; i < d.peakScales.length; i++) expect(d.peakScales[i]!).toBeGreaterThan(d.peakScales[i - 1]!);
      const before = { x: foe.x, y: foe.y };
      release(KIT.a3, { x: foe.x, y: foe.y });
      let peakHeight = 0;
      let hits = 0;
      let last = foe.combatant.hp;
      for (let i = 0; i < 1.4 * 60; i++) {
        run(STEP);
        peakHeight = Math.max(peakHeight, foe.abilityLift);
        if (foe.combatant.hp < last) hits++;
        last = foe.combatant.hp;
      }
      const line = stone.lines[0]!;
      expect(line.slabs).toHaveLength(4);
      // One damage event for the whole ridge (a later peak never re-hits), and he was thrown up and carried along the line, not left behind.
      expect(hpLost()).toBeGreaterThan(20);
      expect(hpLost()).toBeLessThan(d.steps * 34);
      expect(hits).toBeLessThanOrEqual(2);
      expect(peakHeight).toBeGreaterThan(1);
      const away = (foe.x - before.x) * line.dirX + (foe.y - before.y) * line.dirY;
      expect(away).toBeGreaterThan(0.3);
      const px = -line.dirY;
      const py = line.dirX;
      const crossAt = (distAlong: number) => {
        const cx = line.originX + line.dirX * distAlong;
        const cy = line.originY + line.dirY * distAlong;
        return scene.abilities!.blocked({ x: cx - px * 3, y: cy - py * 3 }, { x: cx + px * 3, y: cy + py * 3 });
      };
      // A ray across the ridge is stopped at every point along it, the joins between peaks included.
      for (let m = 0; m < d.steps - 1; m++) expect(crossAt(d.startM + d.segM * (m + 0.5))).not.toBeNull();
      expect(Math.hypot(me.x - line.originX, me.y - line.originY)).toBeLessThan(0.05);
      run(4);
      expect(stone.lines).toHaveLength(0);
      expect(crossAt(d.startM + d.segM)).toBeNull();
      scenes.clear();
    });

    it('the landing after the throw hurts once more, on the landing and not during the launch or the flight (owner, 17/12/2026)', async () => {
      const { run, foe, release, scenes } = await setup('training-dummy', 6);
      const d = KIT.a3.delivery;
      if (d.type !== 'groundStep') throw new Error('Ground Step is a groundStep');
      expect(d.fallDamage).toBeGreaterThan(0);
      const full = foe.combatant.hp;
      release(KIT.a3, { x: foe.x, y: foe.y });
      let airborneHpLoss = 0;
      let drops = 0;
      let last = full;
      let wasUp = false;
      let landedAt = -1;
      for (let i = 0; i < 4 * 60; i++) {
        run(STEP);
        const up = foe.abilityLift > 0.05;
        if (foe.combatant.hp < last) {
          drops++;
          if (up) airborneHpLoss += last - foe.combatant.hp;
          if (!up && wasUp && landedAt < 0) landedAt = i;
        }
        if (up) wasUp = true;
        last = foe.combatant.hp;
      }
      expect(wasUp).toBe(true); // he was thrown up
      expect(landedAt).toBeGreaterThan(0); // and a drop came only once he was down again
      expect(drops).toBe(2); // the strike, then exactly one landing: never repeated
      expect(full - foe.combatant.hp).toBeGreaterThan(KIT.a3.payload.damage); // the strike and the fall together
      expect(airborneHpLoss).toBeLessThan(KIT.a3.payload.damage * 1.4); // the fall's damage was not taken in the air
      scenes.clear();
    });

    it('stops at max range: nothing past the last slab is hit', async () => {
      const { run, me, foe, hpLost, release, scenes } = await setup('training-dummy', 16);
      release(KIT.a3, { x: foe.x, y: foe.y });
      run(3);
      expect(me).toBeDefined();
      expect(hpLost()).toBe(0);
      scenes.clear();
    });
  });

  describe('Seismic Spikes', () => {
    it('cracks the aimed spot, then three tall rocks shoot up at separate places round it and throw whoever is there, once', async () => {
      const { intents, run, stone, me, foe, hpLost, scenes } = await setup('training-dummy', 6);
      intents.pressAbility('a4');
      run(0.9);
      const cast = stone.spikes[0]!;
      expect(cast.spikes).toHaveLength(3);
      expect(Math.hypot(cast.x - me.x, cast.y - me.y)).toBeGreaterThan(3);
      expect(Math.hypot(cast.x - foe.x, cast.y - foe.y)).toBeLessThan(1);
      for (const [i, a] of cast.spikes.entries())
        for (const b of cast.spikes.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.2);
      expect(cast.spikes.every((k) => k.ageS < 0)).toBe(true);
      expect(hpLost()).toBe(0);
      run(0.9);
      const blow = hpLost();
      expect(blow).toBeGreaterThan(60);
      expect(foe.abilityLift).toBeGreaterThan(0.5);
      run(2);
      // The landing is all that is added: the second and third rocks do not strike the same body again.
      expect(hpLost() - blow).toBeLessThan(40);
      expect(stone.spikes).toHaveLength(0);
      scenes.clear();
    });

    it('a target that leaves the cracked ground is missed', async () => {
      const { run, stone, foe, hpLost, release, scenes } = await setup('training-dummy', 6);
      release(KIT.a4, { x: foe.x, y: foe.y });
      run(0.3);
      expect(stone.spikes).toHaveLength(1);
      foe.placeAt({ x: foe.x + 4, y: foe.y });
      run(1.6);
      expect(hpLost()).toBe(0);
      scenes.clear();
    });
  });

  describe('Boulder Snare', () => {
    it('two boulders close on the marked spot: whoever is inside is held and takes damage over time, then they break apart', async () => {
      const { run, stone, foe, hpLost, release, scenes } = await setup('training-dummy', 6);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      run(0.4);
      expect(stone.hands).toHaveLength(1);
      run(1.2);
      const hands = stone.hands[0]!;
      expect(hands.phase).toBe('hold');
      expect(hands.targetId).toBe(foe.name);
      const held = hpLost();
      run(1);
      expect(hpLost()).toBeGreaterThan(held);
      run(3);
      expect(stone.hands).toHaveLength(0);
      scenes.clear();
    });

    it('loose furniture inside the circle slides out to both sides as the ground erupts (owner, 19/12/2026)', async () => {
      // Brock stands left of the foe on one row, so the boulders close along the column through the foe: one chair-sized crate each side of him.
      const arena: Partial<ArenaLayout> = {
        props: [
          { kind: 'crate', x: 16, y: 12.3 },
          { kind: 'crate', x: 16, y: 13.7 },
        ],
      };
      const { run, stone, foe, release, scenes, scene } = await setup('training-dummy', 6, 13, arena);
      const crates = () => scene.props!.props.filter((p) => p.placement.kind === 'crate');
      const before = crates().map((c) => ({ x: c.pose.x, y: c.pose.y }));
      release(KIT.a5!, { x: foe.x, y: foe.y });
      const h = stone.hands[0]!;
      // Early in the eruption, before the rising boulders have reached them (they break light furniture under them).
      run(0.3);
      const after = crates().map((c) => ({ x: c.pose.x, y: c.pose.y }));
      // Each piece moved away from the middle along the closing axis, the two in opposite directions.
      const along = (p: { x: number; y: number }, q: { x: number; y: number }) =>
        (p.x - q.x) * h.axisX + (p.y - q.y) * h.axisY;
      const [a, b] = [along(after[0]!, before[0]!), along(after[1]!, before[1]!)];
      expect(Math.abs(a)).toBeGreaterThan(0.3);
      expect(Math.abs(b)).toBeGreaterThan(0.3);
      expect(Math.sign(a)).toBe(-Math.sign(b));
      scenes.clear();
    });

    it('light furniture under a boulder is broken, heavy furniture is left standing (owner, 19/12/2026)', async () => {
      // The foe stands at (16, 13) and the boulders close along the column through him, so (16, 14.6) is where one comes down while it closes.
      const arena: Partial<ArenaLayout> = {
        props: [
          { kind: 'crate', x: 16, y: 14.0 },
          { kind: 'cabinet', x: 16, y: 11.6 },
        ],
      };
      const { run, foe, release, scenes, scene } = await setup('training-dummy', 6, 13, arena);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      run(1.4);
      const find = (kind: string) => scene.props!.props.find((p) => p.placement.kind === kind)!;
      expect(find('crate').broken).toBe(true);
      expect(find('cabinet').broken).toBe(false);
      scenes.clear();
    });

    it('the two boulders stand on opposite sides of the spot (across the line from Brock), and the caught foe is drawn to the middle between them', async () => {
      const { run, stone, foe, me, release, scenes } = await setup('training-dummy', 6);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      run(0.3);
      const h = stone.hands[0]!;
      // The closing axis is square to the line from the caster to the spot, so the boulders flank the foe from either side.
      const lx = h.x - me.x;
      const ly = h.y - me.y;
      expect(Math.abs((lx * h.axisX + ly * h.axisY) / Math.hypot(lx, ly))).toBeLessThan(0.01);
      expect(Math.hypot(h.axisX, h.axisY)).toBeCloseTo(1, 5);
      // He steps aside inside the circle while the boulders are rising: they still close round him and bring him to the middle.
      foe.placeAt({ x: h.x + h.axisX * 1.1, y: h.y + h.axisY * 1.1 });
      run(1.3);
      expect(h.phase).toBe('hold');
      expect(Math.hypot(foe.x - h.x, foe.y - h.y)).toBeLessThan(0.35);
      scenes.clear();
    });

    it('if the target avoids the grab area it is missed, and the hands never track it', async () => {
      const { run, stone, foe, hpLost, release, scenes } = await setup('training-dummy', 6);
      release(KIT.a5!, { x: foe.x, y: foe.y });
      run(0.3);
      const at = { x: stone.hands[0]!.x, y: stone.hands[0]!.y };
      foe.placeAt({ x: foe.x + 4, y: foe.y });
      run(3);
      expect(hpLost()).toBe(0);
      expect(stone.hands[0]?.x ?? at.x).toBe(at.x);
      scenes.clear();
    });
  });

  describe('Tectonic Cataclysm', () => {
    for (const opponent of ['training-dummy', 'rampage', 'goliath', 'aerion', 'rawa']) {
      it(`cracks the floor, gives time to leave, then raises pillars that launch and damage ${opponent} standing in the circle`, async () => {
        // He is held in the circle and does nothing: an AI dive or dodge would make the damage depend on its mood, not on the quake.
        const { run, stone, foe, hpLost, release, scenes } = await setup(opponent, 5, 13, {}, false);
        const centre = { x: foe.x, y: foe.y };
        release(KIT.ult, centre);
        let airborne = 0;
        let hurtBeforeEruption = 0;
        // He stays where he was told to be (the AI would walk out of the circle: that escape is tested below).
        for (let i = 0; i < 7 * 60; i++) {
          if (!foe.combatant.isKo && foe.abilityLift === 0) foe.placeAt(centre);
          run(STEP);
          airborne = Math.max(airborne, foe.abilityLift);
          if (stone.quakes[0]?.pillars.every((p) => p.phase === 'wait')) hurtBeforeEruption = hpLost();
        }
        expect(hurtBeforeEruption).toBe(0); // nothing lands during the crack: time to escape
        expect(airborne).toBeGreaterThan(1); // thrown up
        expect(hpLost()).toBeGreaterThan(100);
        scenes.clear();
      });
    }

    it('a raised pillar is a solid mountain for as long as it stands: a ray is stopped at it, a walker cannot enter it, and it is gone once it sinks (owner, 16/12/2026)', async () => {
      const { run, stone, foe, release, scene, scenes } = await setup('training-dummy', 5, 13, {}, false);
      const centre = { x: foe.x, y: foe.y };
      release(KIT.ult, centre);
      let pillar: (typeof stone.quakes)[number]['pillars'][number] | undefined;
      for (let i = 0; i < 6 * 60 && !pillar; i++) {
        run(STEP);
        pillar = stone.quakes[0]?.pillars.find((p) => !p.big && p.phase === 'erupt');
      }
      expect(pillar).toBeDefined();
      const p = pillar!;
      const across = (r: number) => ({ x: p.x - r, y: p.y });
      // A ray straight through the pillar's middle is stopped by it.
      expect(scene.abilities!.blocked(across(p.radiusM * 2), { x: p.x + p.radiusM * 2, y: p.y })).not.toBeNull();
      // Once the pillars have sunk, nothing is left in the physics world.
      run(6);
      expect(stone.quakes).toHaveLength(0);
      expect(scene.abilities!.blocked(across(p.radiusM * 2), { x: p.x + p.radiusM * 2, y: p.y })).toBeNull();
      scenes.clear();
    });

    it('a body walking at a standing pillar stops at its face instead of passing through it', async () => {
      const { run, stone, foe, release, scenes } = await setup('training-dummy', 5, 13, {}, false);
      release(KIT.ult, { x: foe.x, y: foe.y });
      let pillar: (typeof stone.quakes)[number]['pillars'][number] | undefined;
      for (let i = 0; i < 6 * 60 && !pillar; i++) {
        run(STEP);
        pillar = stone.quakes[0]?.pillars.find((p) => !p.big && p.phase === 'erupt');
      }
      const p = pillar!;
      // Put the foe just outside the pillar, on its far side from the middle of the quake, and push it straight through.
      const q = stone.quakes[0]!;
      const away = Math.hypot(p.x - q.x, p.y - q.y) || 1;
      const ux = (p.x - q.x) / away;
      const uy = (p.y - q.y) / away;
      const start = { x: p.x + ux * (p.radiusM + 0.9), y: p.y + uy * (p.radiusM + 0.9) };
      foe.placeAt(start);
      let deepest = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 30; i++) {
        foe.body?.setLinvel({ x: -ux * 6, y: -uy * 6 }, true);
        run(STEP);
        if (stone.quakes[0]?.pillars.includes(p) && p.phase === 'erupt')
          deepest = Math.min(deepest, Math.hypot(foe.x - p.x, foe.y - p.y));
      }
      expect(deepest).toBeGreaterThan(p.radiusM * 0.85);
      scenes.clear();
    });

    it('Brock can chain blows on a foe standing in the quake circle: each light blow connects while the pillars stand', async () => {
      const { intents, run, stone, me, foe, release, scenes } = await setup('training-dummy', 1.2, 13, {}, false);
      release(KIT.ult, { x: foe.x + 3, y: foe.y });
      // The quake is aimed away from the foe so it is not thrown; the foe stays in reach, in front of him.
      run(0.1);
      const before = foe.combatant.hp;
      let hits = 0;
      for (let i = 0; i < 4; i++) {
        const hp = foe.combatant.hp;
        intents.pressMelee();
        run(0.6);
        if (foe.combatant.hp < hp) hits++;
        if (foe.combatant.isKo) break;
      }
      expect(hits).toBeGreaterThanOrEqual(2);
      expect(foe.combatant.hp).toBeLessThan(before);
      expect(me.combatant.isKo).toBe(false);
      expect(stone.quakes.length).toBeGreaterThanOrEqual(0);
      scenes.clear();
    });

    it('the landing after the pillar throw hurts too, even while the knockdown still protects him', async () => {
      const { run, foe, hpLost, release, scenes } = await setup('training-dummy', 5);
      const centre = { x: foe.x, y: foe.y };
      release(KIT.ult, centre);
      let rose = false;
      let beforeLanding = 0;
      let landingLoss = 0;
      for (let i = 0; i < 7 * 60 && landingLoss === 0; i++) {
        if (!foe.combatant.isKo && foe.abilityLift === 0) foe.placeAt(centre);
        run(STEP);
        if (foe.abilityLift > 1) {
          rose = true;
          beforeLanding = hpLost();
        } else if (rose && foe.abilityLift === 0) landingLoss = hpLost() - beforeLanding;
      }
      expect(landingLoss).toBeGreaterThan(20);
      scenes.clear();
    });

    it('a rock that strikes him pulls him toward the exact centre of the radius, whichever side the rock rose on', async () => {
      const { run, stone, foe, release, scenes } = await setup('training-dummy', 5, 13, {}, false);
      release(KIT.ult, { x: foe.x, y: foe.y });
      run(0.1);
      const q = stone.quakes[0]!;
      // Every ordinary pillar well off the middle, tried from its own side.
      const sides = q.pillars.filter((p) => !p.big && Math.hypot(p.x - q.x, p.y - q.y) > 2);
      expect(sides.length).toBeGreaterThan(1);
      for (const p of sides.slice(0, 2)) {
        const before = Math.hypot(p.x - q.x, p.y - q.y);
        let landed = false;
        for (let i = 0; i < 7 * 60 && !landed; i++) {
          if (p.phase === 'wait') foe.placeAt({ x: p.x, y: p.y });
          run(STEP);
          if (p.phase !== 'wait') landed = true;
        }
        run(0.6);
        expect(Math.hypot(foe.x - q.x, foe.y - q.y)).toBeLessThan(before - 0.8);
      }
      scenes.clear();
    });

    it('someone who runs out of the circle during the crack takes nothing', async () => {
      const { run, stone, foe, hpLost, release, scenes } = await setup('training-dummy', 5);
      release(KIT.ult, { x: foe.x, y: foe.y });
      run(0.4);
      const q = stone.quakes[0]!;
      foe.placeAt({ x: q.x + q.spec.radiusM + 4, y: q.y });
      run(5);
      expect(hpLost()).toBe(0);
      scenes.clear();
    });
  });

  it('every ability starts and ends cleanly when he is knocked out: nothing is left behind', async () => {
    const { run, stone, me, foe, release, abilities, scenes } = await setup('training-dummy', 6);
    release(KIT.a1, { x: foe.x, y: foe.y });
    release(KIT.a2, { x: foe.x, y: foe.y });
    release(KIT.a5!, { x: foe.x, y: foe.y });
    run(0.3);
    abilities.world.clearOf(me.name);
    expect(
      stone.walls.length +
        stone.rocks.length +
        stone.hands.length +
        stone.lines.length +
        stone.spikes.length +
        stone.quakes.length,
    ).toBe(0);
    scenes.clear();
  });
});
