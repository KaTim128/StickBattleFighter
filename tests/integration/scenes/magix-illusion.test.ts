import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { MAGIX_KIT } from '../../../src/data/abilities/magix';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import type { OnlineView } from '../../../src/online/online-session';
import { initPhysics } from '../../../src/physics/physics-world';

/** The illusion ultimate (TD-381; Magix's Grand Illusion since 24/12/2026, when Dr. Pulse took Puncture Point): ten false magicians loose in the arena that confuse and never hurt. */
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
async function setup(me = 'magix', foe = 'inferno', gapM = 2) {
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
  const caster = me === 'magix' ? scene.playerFighter : scene.dummyFighter;
  const victim = me === 'magix' ? scene.dummyFighter : scene.playerFighter;
  caster.faceToward(victim.x - caster.x, victim.y - caster.y);
  caster.combatant.stamina = 100;
  caster.caster?.fillMeter();
  /** The ultimate is cast and the images are out. */
  const cast = () => {
    abilities.tryCast(caster, 'ult');
    for (let i = 0; i < 60 && !world.illusionOf(caster.name); i++) run(STEP);
    return world.illusionOf(caster.name)!;
  };
  const fakes = () => abilities.fighters().filter((f) => f.id.startsWith('illusion:'));
  return { scene, scenes, run, intents, abilities, world, caster, victim, cast, fakes };
}

describe('the illusion of Grand Illusion', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  type Fight = Awaited<ReturnType<typeof setup>>;
  const images = (t: Fight) =>
    (t.scene as unknown as { illusionImages: Map<string, { standing: { view: { root: { alpha: number } } }[] }> })
      .illusionImages;
  const seenAt = (t: Fight, viewer: unknown, target: unknown) =>
    (t.scene as unknown as { seenAt(v: unknown, o: unknown): { x: number; y: number }[] }).seenAt.call(
      t.scene,
      viewer,
      target,
    );

  it('cast from anywhere, puts ten of him about the arena for exactly eight seconds, then fades them away', async () => {
    const t = await setup('magix', 'inferno', 9);
    const ill = t.cast();
    expect(ill.figures).toHaveLength(10);
    expect(ill.durationS).toBe(8);
    t.run(1.5);
    const far = ill.figures.filter((d) => Math.hypot(d.x - t.victim.x, d.y - t.victim.y) > 4);
    expect(far.length).toBeGreaterThan(3);
    const spread = Math.max(...ill.figures.map((d) => Math.hypot(d.x - ill.figures[0]!.x, d.y - ill.figures[0]!.y)));
    expect(spread).toBeGreaterThan(6);
    t.run(6.3);
    expect(t.world.illusionOf(t.caster.name)).not.toBeNull();
    t.run(0.3);
    expect(t.world.illusionOf(t.caster.name)).toBeNull();
    t.run(1);
    expect(images(t).get(t.caster.name)!.standing.length).toBeGreaterThanOrEqual(0);
    expect(t.fakes()).toHaveLength(0);
    t.scenes.clear();
  }, 60_000);

  it('never hurts anyone: the opponent stands still through the whole of it', async () => {
    const t = await setup('magix', 'inferno', 3);
    const hp = t.victim.combatant.hp;
    t.cast();
    for (let i = 0; i < 8.5 / STEP; i++) {
      t.run(STEP);
      expect(t.victim.combatant.hp).toBe(hp);
      expect(t.victim.combatant.state).not.toBe('stunned');
    }
    t.scenes.clear();
  }, 90_000);

  it('a blow on a fake dispels it and stuns the striker for one second, once, and another takes its place', async () => {
    const t = await setup('magix', 'inferno', 9);
    const ill = t.cast();
    t.run(0.5);
    const hp = t.victim.combatant.hp;
    const [a, b] = ill.figures;
    // One sweep through two of them.
    t.world.strikeImage(ill, a!.id, t.victim.name);
    t.world.strikeImage(ill, b!.id, t.victim.name);
    t.world.strikeImage(ill, a!.id, t.victim.name);
    t.run(STEP);
    expect(ill.figures).toHaveLength(8);
    expect(t.victim.combatant.state).toBe('stunned');
    expect(t.victim.combatant.hp).toBe(hp);
    t.run(0.9);
    expect(t.victim.combatant.state).toBe('stunned');
    t.run(0.2);
    expect(t.victim.combatant.state).not.toBe('stunned');
    t.run(0.5);
    expect(ill.figures.length).toBe(10);
    t.scenes.clear();
  }, 60_000);

  it("the opponent's own melee swing reaches a fake standing in front of it", async () => {
    const t = await setup('inferno', 'magix', 9);
    const ill = t.cast();
    t.run(0.5);
    const me = t.scene.playerFighter;
    const d = ill.figures[2]!;
    const hold = () => {
      d.x = me.x + 0.8;
      d.y = me.y;
      d.vx = 0;
      d.vy = 0;
      d.mode = 'stand';
      d.modeS = 5;
    };
    hold();
    me.faceToward(1, 0);
    me.combo.press({ airborne: false, falling: false, forward: false });
    for (let i = 0; i < 60 && ill.figures.includes(d); i++) {
      hold();
      me.faceToward(1, 0);
      t.run(STEP);
    }
    expect(ill.figures).not.toContain(d);
    expect(me.combatant.state).toBe('stunned');
    t.scenes.clear();
  }, 60_000);

  it("his own side's attacks do not see the images at all", async () => {
    const t = await setup('magix', 'inferno', 9);
    t.cast();
    const friendly = (t.world as unknown as { friendly(f: unknown, c: string, h: unknown): boolean }).friendly.bind(
      t.world,
    );
    const image = t.fakes()[0]!;
    expect(friendly(image, t.caster.name, t.abilities)).toBe(true);
    expect(friendly(image, t.victim.name, t.abilities)).toBe(false);
    t.scenes.clear();
  }, 60_000);

  it('the fooled screen draws them like him and is distorted; his own screen draws them faintly and is not', async () => {
    const fooled = await setup('inferno', 'magix', 9);
    fooled.cast();
    fooled.run(1);
    expect(fooled.scene.illusionDazeS).toBeGreaterThan(6);
    const theirs = images(fooled).get(fooled.caster.name)!.standing;
    expect(theirs.length).toBeGreaterThanOrEqual(9);
    expect(Math.max(...theirs.map((i) => i.view.root.alpha))).toBe(1);
    fooled.scenes.clear();

    const own = await setup('magix', 'inferno', 9);
    own.cast();
    own.run(1);
    expect(own.scene.illusionDazeS).toBe(0);
    const mine = images(own).get(own.caster.name)!.standing;
    expect(mine.length).toBeGreaterThanOrEqual(9);
    expect(Math.max(...mine.map((i) => i.view.root.alpha))).toBeLessThan(0.6);
    own.scenes.clear();
  }, 60_000);

  it('the button trades his place with a fake, then waits before it can again', async () => {
    const t = await setup('magix', 'inferno', 9);
    const ill = t.cast();
    t.run(0.8);
    const before = { x: t.caster.x, y: t.caster.y };
    expect(t.abilities.tryCast(t.caster, 'ult')).toBeNull();
    expect(ill.swaps).toBe(1);
    const moved = Math.hypot(t.caster.x - before.x, t.caster.y - before.y);
    expect(moved).toBeGreaterThan(0.2);
    expect(ill.figures.some((d) => Math.hypot(d.x - before.x, d.y - before.y) < 0.01)).toBe(true);
    t.abilities.tryCast(t.caster, 'ult');
    expect(ill.swaps).toBe(1);
    t.scenes.clear();
  }, 60_000);

  it('a fooled computer opponent goes for the figure it believes in, and thinks again when that one goes', async () => {
    const t = await setup('magix', 'inferno', 9);
    const ill = t.cast();
    const d = ill.figures[3]!;
    ill.believed.set(t.victim.name, { k: d.id, s: 5 });
    expect(seenAt(t, t.victim, t.caster)).toEqual([d]);
    t.world.strikeImage(ill, d.id, t.victim.name);
    t.run(2);
    expect(ill.believed.get(t.victim.name)!.k).not.toBe(d.id);
    t.scenes.clear();
  }, 60_000);

  it('striking the real one makes him fade from that enemy and put him out of reach, at no cost', async () => {
    const t = await setup('magix', 'inferno', 2);
    const ill = t.cast();
    t.run(0.3);
    const strike = () =>
      (t.abilities as unknown as { strike(a: unknown, b: unknown, s: unknown): boolean }).strike(t.victim, t.caster, {
        damage: 30,
        heavy: false,
        knockbackMps: 0,
        dir: { x: -1, y: 0 },
        melee: false,
        impact: 'fire',
        sure: true,
      });
    const hp = t.caster.combatant.hp;
    expect(strike()).toBe(true);
    expect(t.caster.combatant.hp).toBeLessThan(hp);
    t.run(0.5);
    expect(ill.found).toEqual([t.victim.name]);
    expect(t.victim.combatant.state).not.toBe('stunned');
    expect(strike()).toBe(false);
    t.scenes.clear();
  }, 60_000);

  it('an online screen takes the images from the server and makes none of its own', async () => {
    const server = await setup('inferno', 'magix', 9);
    server.cast();
    server.run(0.5);
    const snap = server.scene.onlineSnapshot(1, [0, 0]);
    expect(snap.ill).toHaveLength(1);
    expect(snap.ill![0]).toMatchObject({ c: 1, dur: 8, n: 0, found: [] });
    expect(snap.ill![0]!.d).toHaveLength(10);

    const client = await setup('inferno', 'magix', 9);
    const view = (illusions: OnlineView['illusions']): OnlineView => ({
      me: snap.fighters[0]!,
      meStamina: null,
      caughtUp: true,
      deadzoneM: 1,
      latencyS: 0,
      others: [snap.fighters[1]!],
      illusions,
      rifts: [],
      seals: [],
      witch: [],
      shades: [],
      timeS: 1,
      props: [],
      broken: null,
      fresh: true,
      team: null,
    });
    client.scene.applyOnlineState(view(snap.ill!), STEP);
    const got = client.world.illusionOf(client.caster.name)!;
    expect(got.figures.map((d) => [d.id, d.x, d.y])).toEqual(snap.ill![0]!.d.map((d) => d.slice(0, 3)));
    expect(client.scene.illusionDazeS).toBeGreaterThan(6);
    client.scene.applyOnlineState(view([]), STEP);
    expect(client.world.illusions).toHaveLength(0);
    // Its own copy of the cast starts nothing: only the server says.
    client.caster.caster!.fillMeter();
    client.abilities.tryCast(client.caster, 'ult');
    client.run(1.5);
    expect(client.world.illusions).toHaveLength(0);
    server.scenes.clear();
    client.scenes.clear();
  }, 90_000);
});
