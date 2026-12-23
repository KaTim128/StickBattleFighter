import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { imageAt, quarterTurn } from '../../../src/abilities/illusion';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import type { OnlineView } from '../../../src/online/online-session';
import { initPhysics } from '../../../src/physics/physics-world';

/** Critical Point's illusion (owner brief 23/12/2026, TD-374): four of him round the injected fighter, one real, seen and fought only by that fighter. */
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
  /** Critical Point lands, he steps back, and the illusion is up. */
  const inject = () => {
    abilities.tryCast(caster, 'a4');
    for (let i = 0; i < 180 && !world.illusionOf(caster.name); i++) run(STEP);
    return world.illusionOf(caster.name)!;
  };
  const fakes = () => abilities.fighters().filter((f) => f.id.startsWith('illusion:'));
  /** The four places, rounded, in a fixed order. */
  const places = () => {
    const ill = world.illusionOf(caster.name)!;
    return [0, 1, 2, 3]
      .map((k) => imageAt(ill, caster, k))
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .sort();
  };
  return { scene, scenes, run, intents, abilities, world, caster, victim, inject, fakes, places };
}

describe("Critical Point's illusion", () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('puts four of him a quarter turn apart round the injected fighter for five seconds', async () => {
    const t = await setup();
    const hp = t.victim.combatant.hp;
    const ill = t.inject();
    expect(hp - t.victim.combatant.hp).toBeGreaterThan(60); // the injection's own damage is untouched
    expect(ill.victimId).toBe(t.victim.name);
    expect(ill.durationS).toBe(5);
    expect(t.fakes()).toHaveLength(3);
    const radii = [t.caster, ...t.fakes()].map((f) => Math.hypot(f.x - ill.x, f.y - ill.y));
    for (const r of radii) expect(r).toBeCloseTo(radii[0]!, 1);
    expect(radii[0]).toBeGreaterThan(2);
    // Up, right, down and left on screen.
    const screen = [t.caster, ...t.fakes()].map((f) => {
      const x = f.x - ill.x - (f.y - ill.y);
      const y = f.x - ill.x + (f.y - ill.y);
      return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'E' : 'W') : y > 0 ? 'S' : 'N';
    });
    expect(screen.sort()).toEqual(['E', 'N', 'S', 'W']);
    t.run(4.6);
    expect(t.world.illusions).toHaveLength(1);
    t.run(0.6);
    expect(t.world.illusions).toHaveLength(0);
    expect(t.fakes()).toHaveLength(0);
    t.scenes.clear();
  }, 60_000);

  it('the images move with him: walking turns all four about the same centre', async () => {
    const t = await setup();
    const ill = t.inject();
    t.intents.setMove('t', { x: 1, y: 0 });
    t.run(0.3);
    const rel = { x: t.caster.x - ill.x, y: t.caster.y - ill.y };
    t.fakes().forEach((f, i) => {
      const want = quarterTurn(rel, ill.fakes[i]!);
      expect(f.x - ill.x).toBeCloseTo(want.x, 5);
      expect(f.y - ill.y).toBeCloseTo(want.y, 5);
    });
    t.scenes.clear();
  }, 60_000);

  it('the button swaps him with a fake and no figure moves; it waits a moment between swaps', async () => {
    const t = await setup();
    const ill = t.inject();
    expect(t.abilities.hud(t.caster)!.slots[3]!.cooldownS).toBeGreaterThan(0); // the swap is not ready at once
    t.run(0.7);
    expect(t.abilities.hud(t.caster)!.slots[3]).toMatchObject({ label: 'SWAP', block: null, cooldownS: 0 });
    const before = t.places();
    const from = { x: t.caster.x, y: t.caster.y };
    const stamina = t.caster.combatant.stamina;
    expect(t.abilities.tryCast(t.caster, 'a4')).toBeNull();
    t.run(STEP);
    expect(Math.hypot(t.caster.x - from.x, t.caster.y - from.y)).toBeGreaterThan(2);
    expect(t.places()).toEqual(before);
    expect(t.fakes()).toHaveLength(3);
    expect(t.caster.combatant.stamina).toBeGreaterThanOrEqual(stamina);
    const held = { x: t.caster.x, y: t.caster.y };
    t.abilities.tryCast(t.caster, 'a4'); // too soon
    t.run(STEP);
    expect(t.caster.x).toBeCloseTo(held.x, 1);
    expect(ill.swaps).toBe(1);
    t.scenes.clear();
  }, 60_000);

  it("the injected fighter's tap on a fake dispels that one and hurts nobody", async () => {
    const t = await setup();
    const ill = t.inject();
    t.run(1.2); // the finishing stun passes
    const fake = t.fakes()[0]!;
    const k = ill.fakes[0]!;
    const out = { x: fake.x - ill.x, y: fake.y - ill.y };
    const d = Math.hypot(out.x, out.y);
    t.victim.placeAt({ x: fake.x - (out.x / d) * 0.8, y: fake.y - (out.y / d) * 0.8 });
    t.victim.faceToward(out.x, out.y);
    const hp = t.caster.combatant.hp;
    t.victim.combo.press({ airborne: false, falling: false, forward: false });
    t.run(0.5);
    expect(ill.fakes).not.toContain(k);
    expect(ill.fakes).toHaveLength(2);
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
    expect(ill.fakes).toHaveLength(3);
    world.blast(t.victim.name, def, fake, 0.3, t.abilities);
    expect(ill.fakes).toHaveLength(2);
    expect(t.caster.combatant.hp).toBe(hp);
    t.scenes.clear();
  }, 60_000);

  it('no illusion when the injection misses', async () => {
    const t = await setup('puncture', 'inferno', 9);
    t.abilities.tryCast(t.caster, 'a4');
    t.run(1.5);
    expect(t.world.illusions).toHaveLength(0);
    t.scenes.clear();
  }, 60_000);

  it('only the injected player sees it: the doubles are drawn and the sight is distorted on that screen alone', async () => {
    const fooled = await setup('inferno', 'puncture');
    fooled.inject();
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
    server.inject();
    const snap = server.scene.onlineSnapshot(1, [0, 0]);
    expect(snap.ill).toHaveLength(1);
    expect(snap.ill![0]).toMatchObject({ c: 1, v: 0, dur: 5, fakes: [1, 2, 3] });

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
    client.abilities.tryCast(client.caster, 'a4');
    client.run(1.5);
    expect(client.world.illusions).toHaveLength(0);
    server.scenes.clear();
    client.scenes.clear();
  }, 60_000);
});
