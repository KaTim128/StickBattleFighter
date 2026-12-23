import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { figureTurn, imageAt } from '../../../src/abilities/illusion';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import type { OnlineView } from '../../../src/online/online-session';
import { initPhysics } from '../../../src/physics/physics-world';

/** Illusion Surgery, his ultimate (owner briefs 23/12/2026, TD-374 and TD-377): three of him round the injected fighter, one real, seen and fought only by that fighter. */
const STEP = 1 / 60;

/** A seeded dice roll, so each run places him the same way. */
function dice(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

/** `me` against `foe`, 2 m apart on open floor; the computer does not fight back. */
async function setup(me = 'puncture', foe = 'inferno', gapM = 2) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 13, y: 13 }, dummyStart: { x: 13 + gapM, y: 13 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: me, opponent: foe, fightBack: false },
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
  const abilities = scene.abilities!;
  const world = abilities.world;
  (world as unknown as { rng: () => number }).rng = dice();
  const caster = me === 'puncture' ? scene.playerFighter : scene.dummyFighter;
  const victim = me === 'puncture' ? scene.dummyFighter : scene.playerFighter;
  caster.faceToward(victim.x - caster.x, victim.y - caster.y);
  caster.combatant.stamina = 100;
  caster.caster?.fillMeter();
  /** The injection lands, he steps back, and the illusion is up. */
  const cast = () => {
    abilities.tryCast(caster, 'ult');
    for (let i = 0; i < 180 && !world.illusionOf(caster.name); i++) run(STEP);
    return world.illusionOf(caster.name)!;
  };
  /** The same, with the opening attack run over too, so the figures stand still. */
  const inject = () => {
    const ill = cast();
    for (let i = 0; i < 180 && abilities.world.driving(caster.name); i++) run(STEP);
    return ill;
  };
  const fakes = () => abilities.fighters().filter((f) => f.id.startsWith('illusion:'));
  /** The three places, rounded, in a fixed order. */
  const places = () => {
    const ill = world.illusionOf(caster.name)!;
    return [0, 1, 2]
      .map((k) => imageAt(ill, caster, k))
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .sort();
  };
  return { scene, scenes, run, intents, abilities, world, caster, victim, cast, inject, fakes, places };
}

describe('the illusion of Illusion Surgery', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('puts three of him a third of a turn apart round the injected fighter for five seconds', async () => {
    const t = await setup();
    const hp = t.victim.combatant.hp;
    const ill = t.cast();
    expect(hp - t.victim.combatant.hp).toBeGreaterThan(60); // the injection's own damage is untouched
    expect(ill.victimId).toBe(t.victim.name);
    expect(ill.durationS).toBe(5);
    expect(t.fakes()).toHaveLength(2);
    expect(t.caster.caster!.meter).toBeLessThan(t.caster.caster!.kit.charge.max); // the ultimate's meter paid for it
    const radii = [t.caster, ...t.fakes()].map((f) => Math.hypot(f.x - ill.x, f.y - ill.y));
    for (const r of radii) expect(r).toBeCloseTo(radii[0]!, 1);
    expect(radii[0]).toBeGreaterThan(1.8);
    // Evenly spread round the spot.
    const angles = [t.caster, ...t.fakes()].map((f) => Math.atan2(f.y - ill.y, f.x - ill.x)).sort((a, b) => a - b);
    expect(angles[1]! - angles[0]!).toBeCloseTo((Math.PI * 2) / 3, 1);
    expect(angles[2]! - angles[1]!).toBeCloseTo((Math.PI * 2) / 3, 1);
    t.run(4.6);
    expect(t.world.illusions).toHaveLength(1);
    t.run(0.6);
    expect(t.world.illusions).toHaveLength(0);
    expect(t.fakes()).toHaveLength(0);
    t.scenes.clear();
  }, 60_000);

  it('the images move with him: walking turns all three about the same centre', async () => {
    const t = await setup();
    const ill = t.inject();
    t.intents.setMove('t', { x: 1, y: 0 });
    t.run(0.3);
    const rel = { x: t.caster.x - ill.x, y: t.caster.y - ill.y };
    t.fakes().forEach((f, i) => {
      const want = figureTurn(rel, ill.fakes[i]!);
      expect(f.x - ill.x).toBeCloseTo(want.x, 5);
      expect(f.y - ill.y).toBeCloseTo(want.y, 5);
    });
    t.scenes.clear();
  }, 60_000);

  it('opens with two dashes in from both sides, all three always equally far from the spot, and only the real one jabs', async () => {
    const t = await setup();
    const ill = t.cast();
    let hp = t.victim.combatant.hp;
    const jabs: number[] = [];
    const start = Math.hypot(t.caster.x - ill.x, t.caster.y - ill.y);
    let closest = start;
    const skews: number[] = [];
    let frames = 0;
    for (; frames < 120 && t.world.driving(t.caster.name); frames++) {
      t.run(STEP);
      if (t.victim.combatant.hp < hp) jabs.push(hp - t.victim.combatant.hp);
      hp = t.victim.combatant.hp;
      const all = [t.caster, ...t.fakes()];
      const radii = all.map((f) => Math.hypot(f.x - ill.x, f.y - ill.y));
      for (const r of radii) expect(r).toBeCloseTo(radii[0]!, 6);
      closest = Math.min(closest, radii[0]!);
      skews.push(ill.skew);
      // Neighbours swing opposite ways, so they are never a third of a turn apart while dashing.
      const angle = (f: { x: number; y: number }) => Math.atan2(f.y - ill.y, f.x - ill.x);
      const gap = Math.abs(
        Math.atan2(Math.sin(angle(all[1]!) - angle(all[0]!)), Math.cos(angle(all[1]!) - angle(all[0]!))),
      );
      if (Math.abs(ill.skew) > 0.3) expect(Math.abs(gap - (Math.PI * 2) / 3)).toBeGreaterThan(0.5);
    }
    expect(frames * STEP).toBeGreaterThan(0.8);
    expect(frames * STEP).toBeLessThan(1.3);
    expect(closest).toBeLessThan(1.5); // in close, with breathing room
    expect(closest).toBeGreaterThan(1.2);
    expect(Math.max(...skews)).toBeGreaterThan(0.4); // one dash swings one way
    expect(Math.min(...skews)).toBeLessThan(-0.4); // and the next the other
    // Two jabs, from the real one alone (the fakes dashing with him add nothing). Each is scaled by his Power and may be a critical hit.
    expect(jabs).toHaveLength(2);
    for (const j of jabs) {
      expect(j).toBeGreaterThanOrEqual(20);
      expect(j).toBeLessThan(60);
    }
    expect(Math.hypot(t.caster.x - ill.x, t.caster.y - ill.y)).toBeCloseTo(start, 0);
    t.scenes.clear();
  }, 60_000);

  it('the injected fighter gets its turn back quickly: the last stun is short', async () => {
    const t = await setup();
    t.cast();
    t.run(0.75);
    expect(t.victim.combatant.canAct).toBe(true);
    t.scenes.clear();
  }, 60_000);

  it('the button swaps him with a fake and no figure moves; it waits a moment between swaps', async () => {
    const t = await setup();
    const ill = t.cast();
    expect(t.abilities.hud(t.caster)!.slots[4]).toMatchObject({ label: 'SWAP', swap: true, block: null });
    const held = { x: t.caster.x, y: t.caster.y };
    t.abilities.tryCast(t.caster, 'ult'); // not during the attack run
    expect(ill.swaps).toBe(0);
    expect(t.caster.x).toBe(held.x);
    for (let i = 0; i < 180 && t.world.driving(t.caster.name); i++) t.run(STEP);
    t.run(0.2);
    const before = t.places();
    const from = { x: t.caster.x, y: t.caster.y };
    expect(t.abilities.tryCast(t.caster, 'ult')).toBeNull();
    t.run(STEP);
    expect(Math.hypot(t.caster.x - from.x, t.caster.y - from.y)).toBeGreaterThan(1.5);
    expect(t.places()).toEqual(before);
    expect(t.fakes()).toHaveLength(2);
    const swapped = { x: t.caster.x, y: t.caster.y };
    t.abilities.tryCast(t.caster, 'ult'); // too soon
    t.run(STEP);
    expect(t.caster.x).toBeCloseTo(swapped.x, 1);
    expect(ill.swaps).toBe(1);
    t.scenes.clear();
  }, 60_000);

  it("the injected fighter's tap on a fake dispels that one and hurts nobody", async () => {
    const t = await setup();
    const ill = t.inject();
    t.run(1.2); // the finishing stun passes
    const k = ill.fakes[0]!;
    // Step up to a fake as a player does: walk at it until the jab will reach, the formation drifting all the while.
    for (let i = 0; i < 120; i++) {
      const to = t.fakes()[0]!;
      const gap = Math.hypot(to.x - t.victim.x, to.y - t.victim.y);
      if (gap <= 1.1) break;
      const go = Math.min(gap - 1.08, 4 * STEP);
      t.victim.placeAt({
        x: t.victim.x + ((to.x - t.victim.x) / gap) * go,
        y: t.victim.y + ((to.y - t.victim.y) / gap) * go,
      });
      t.run(STEP);
    }
    const fake = t.fakes()[0]!;
    t.victim.faceToward(fake.x - t.victim.x, fake.y - t.victim.y);
    const hp = t.caster.combatant.hp;
    t.victim.combo.press({ airborne: false, falling: false, forward: false });
    t.run(0.5);
    expect(ill.fakes).not.toContain(k);
    expect(ill.fakes).toHaveLength(1);
    expect(t.caster.combatant.hp).toBe(hp);
    t.scenes.clear();
  }, 60_000);

  it("an ability hit on a fake dispels it; other fighters' attacks do not see it at all", async () => {
    const t = await setup();
    const ill = t.inject();
    const fake = t.fakes()[0]!;
    const world = t.world as unknown as {
      blast(c: string, def: unknown, at: { x: number; y: number }, r: number, host: unknown): void;
    };
    const def = t.victim.caster!.def('a1');
    const hp = t.caster.combatant.hp;
    // His own blast, or anyone else's, passes the images by.
    world.blast(t.caster.name, def, fake, 0.3, t.abilities);
    expect(ill.fakes).toHaveLength(2);
    world.blast(t.victim.name, def, fake, 0.3, t.abilities);
    expect(ill.fakes).toHaveLength(1);
    expect(t.caster.combatant.hp).toBe(hp);
    t.scenes.clear();
  }, 60_000);

  it('no illusion when the injection misses', async () => {
    const t = await setup('puncture', 'inferno', 9);
    t.caster.caster!.fillMeter();
    t.abilities.tryCast(t.caster, 'ult');
    t.run(1.5);
    expect(t.world.illusions).toHaveLength(0);
    t.scenes.clear();
  }, 60_000);

  it('only the injected player sees it: the doubles are drawn and the sight is distorted on that screen alone', async () => {
    const fooled = await setup('inferno', 'puncture');
    fooled.cast();
    fooled.run(0.1);
    expect(fooled.scene.illusionDazeS).toBeGreaterThan(4);
    const drawn = (fooled.scene as unknown as { illusionImages: Map<string, unknown> }).illusionImages;
    expect(drawn.size).toBe(1);
    fooled.scenes.clear();

    const own = await setup();
    own.inject();
    own.run(0.1);
    expect(own.scene.illusionDazeS).toBe(0);
    expect((own.scene as unknown as { illusionImages: Map<string, unknown> }).illusionImages.size).toBe(0);
    own.scenes.clear();
  }, 60_000);

  it('a fooled computer opponent goes for the figure it believes in', async () => {
    const t = await setup();
    const ill = t.inject();
    ill.believed = ill.fakes[0]!;
    const seenAt = (t.scene as unknown as { seenAt(v: unknown, o: unknown): { x: number; y: number }[] }).seenAt.bind(
      t.scene,
    );
    expect(seenAt(t.victim, t.caster)).toEqual([imageAt(ill, t.caster, ill.believed)]);
    t.world.strikeImage(ill, ill.believed, t.caster);
    expect([0, ...ill.fakes]).toContain(ill.believed);
    t.scenes.clear();
  }, 60_000);

  it('an online screen takes the illusion from the server and makes none of its own', async () => {
    const server = await setup('inferno', 'puncture');
    server.cast();
    const snap = server.scene.onlineSnapshot(1, [0, 0]);
    expect(snap.ill).toHaveLength(1);
    expect(snap.ill![0]).toMatchObject({ c: 1, v: 0, dur: 5, fakes: [1, 2] });

    const client = await setup('inferno', 'puncture');
    const view = (illusions: OnlineView['illusions']): OnlineView => ({
      me: snap.fighters[0]!,
      meStamina: null,
      caughtUp: true,
      deadzoneM: 1,
      latencyS: 0,
      others: [snap.fighters[1]!],
      illusions,
      timeS: 1,
      props: [],
      broken: null,
      fresh: true,
      team: null,
    });
    client.scene.applyOnlineState(view(snap.ill!), STEP);
    expect(client.world.illusionOf(client.caster.name)).toMatchObject({ victimId: client.victim.name });
    expect(client.caster.x).toBeCloseTo(snap.fighters[1]!.x, 1);
    expect(client.scene.illusionDazeS).toBeGreaterThan(4);
    client.scene.applyOnlineState(view([]), STEP);
    expect(client.world.illusions).toHaveLength(0);
    // Its own copy of the cast lands but starts nothing: only the server says.
    client.caster.caster!.fillMeter();
    client.abilities.tryCast(client.caster, 'ult');
    client.run(1.5);
    expect(client.world.illusions).toHaveLength(0);
    server.scenes.clear();
    client.scenes.clear();
  }, 60_000);

  const blow = (t: Awaited<ReturnType<typeof setup>>, target: { x: number; y: number }, payload = {}) => {
    const dir = { x: target.x - t.victim.x, y: target.y - t.victim.y };
    const d = Math.hypot(dir.x, dir.y);
    // The fooled fighter's own blow, through the same door every melee blow and ability hit goes through.
    return (t.abilities as unknown as { strike(a: unknown, b: unknown, s: unknown): boolean }).strike(
      t.victim,
      t.caster,
      {
        damage: 30,
        heavy: false,
        knockbackMps: 0,
        dir: { x: dir.x / d, y: dir.y / d },
        melee: false,
        impact: 'fire',
        sure: true,
        ...payload,
      },
    );
  };

  it('a right guess makes him fade instead of teleporting, costs the guesser nothing, and leaves the rest fighting and the sight distorted', async () => {
    const t = await setup('inferno', 'puncture');
    const ill = t.inject();
    t.run(1.1); // past the injection's own stun
    const hp = t.victim.combatant.hp;
    const swaps = ill.swaps; // a computer Dr. Pulse may already have traded places of its own accord
    const at = { x: t.caster.x, y: t.caster.y };
    expect(blow(t, t.caster)).toBe(true);
    t.run(STEP * 3);
    expect(ill.found).toBe(true);
    expect(ill.swaps).toBe(swaps);
    expect(Math.hypot(t.caster.x - at.x, t.caster.y - at.y)).toBeLessThan(0.5); // no teleport
    expect(t.victim.combatant.hp).toBe(hp);
    expect(t.victim.combatant.canAct).toBe(true);
    expect(t.fakes()).toHaveLength(2);
    expect(t.scene.illusionDazeS).toBeGreaterThan(1);
    t.run(0.6);
    expect((t.caster as unknown as { view: { root: { alpha: number } } }).view.root.alpha).toBe(0);
    // Out of each other's reach while he is faded.
    const mine = t.caster.combatant.hp;
    expect(blow(t, t.caster)).toBe(false);
    expect(t.abilities.hitFighter(t.caster.name, t.victim.name, PUNCTURE_KIT.a1.payload, { x: 1, y: 0 })).toBe(false);
    expect(t.caster.combatant.hp).toBe(mine);
    expect(t.victim.combatant.hp).toBe(hp);
    t.run(5);
    expect(t.world.illusions).toHaveLength(0);
    expect(blow(t, t.caster)).toBe(true); // he is back
    t.scenes.clear();
  }, 60_000);

  it('a wrong guess costs 20 health and a second stunned, once for one sweep through several', async () => {
    const t = await setup();
    const ill = t.inject();
    t.run(1.1);
    const hp = t.victim.combatant.hp;
    const k = [...ill.fakes]; // a copy: striking one takes it out of the list
    t.world.strikeImage(ill, k[0]!, t.caster);
    t.world.strikeImage(ill, k[0]!, t.caster);
    t.run(STEP * 2);
    expect(hp - t.victim.combatant.hp).toBe(20);
    expect(t.victim.combatant.canAct).toBe(false);
    t.run(0.9);
    expect(t.victim.combatant.canAct).toBe(false);
    t.run(0.3);
    expect(t.victim.combatant.canAct).toBe(true);
    expect(hp - t.victim.combatant.hp).toBe(20);
    expect(t.fakes()).toHaveLength(1);
    // The last fakes struck, the illusion has nothing left and ends early.
    for (const left of [...ill.fakes]) t.world.strikeImage(ill, left, t.caster);
    t.run(1);
    expect(t.world.illusions).toHaveLength(0);
    t.scenes.clear();
  }, 60_000);

  it('drifts after the fooled fighter, regroups as far out as the real one, and never lets any figure onto it', async () => {
    const t = await setup();
    const ill = t.inject();
    const radii = () => [t.caster, ...t.fakes()].map((f) => Math.hypot(f.x - t.victim.x, f.y - t.victim.y));
    const was = { x: ill.x, y: ill.y };
    t.victim.body!.setTranslation({ x: t.victim.x + 1.5, y: t.victim.y + 0.8 }, true);
    t.run(0.1);
    expect(Math.hypot(ill.x - was.x, ill.y - was.y)).toBeLessThan(0.5); // slower than a walk, so a figure can be closed on
    t.run(2);
    expect(ill.x).toBeCloseTo(t.victim.x, 1);
    expect(ill.y).toBeCloseTo(t.victim.y, 1);
    for (const r of radii()) expect(r).toBeCloseTo(radii()[0]!, 1);
    // Walking right up to him: he is eased back out, and no figure is ever on top of the fighter.
    t.victim.body!.setTranslation({ x: t.caster.x - 0.5, y: t.caster.y }, true);
    for (let i = 0; i < 40; i++) {
      t.run(STEP);
      for (const f of t.fakes()) expect(Math.hypot(f.x - t.victim.x, f.y - t.victim.y)).toBeGreaterThan(1.0);
    }
    expect(Math.hypot(t.caster.x - t.victim.x, t.caster.y - t.victim.y)).toBeGreaterThan(0.95);
    t.scenes.clear();
  }, 60_000);
});
