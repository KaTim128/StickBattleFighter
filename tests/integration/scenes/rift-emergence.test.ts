import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EmergeRift } from '../../../src/abilities/rift-world';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { riftBody } from '../../../src/app/scenes/rift-view';
import { SceneManager } from '../../../src/core/scene';
import { RIFTWALKER_KIT } from '../../../src/data/abilities/riftwalker';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import type { PropPlacement } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const move = RIFTWALKER_KIT.a1;
const d = move.delivery;
if (d.type !== 'riftEmerge') throw new Error('Rift Emergence is in the first slot');

/** An open floor with `props` on it: Riftwalker at (9, 13), the opponent `gap` metres to his right. */
async function setup({ gap = 5, opponent = 'training-dummy', props = [] as PropPlacement[] } = {}) {
  const intents = new PlayerIntents();
  const arena: ArenaLayout = {
    ...TRAINING_YARD,
    props,
    playerStart: { x: 9, y: 13 },
    dummyStart: { x: 9 + gap, y: 13 },
  };
  const scene = new FightArenaScene(arena, new Container(), intents, () => ({ width: 1280, height: 720 }), false, {
    player: 'riftwalker',
    opponent,
  });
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
  const mine = () => me.combatant.stats.maxHp - me.combatant.hp;
  const put = (f: typeof me, x: number, y: number) => {
    f.body?.setTranslation({ x, y }, true);
    Object.assign(f.curr, { x, y });
    Object.assign(f.prev, { x, y });
  };
  const exit = (): EmergeRift | undefined => world.rift.list.find((r): r is EmergeRift => r.kind === 'emerge');
  const dive = () => {
    intents.pressAbility('a1');
    run(0.1);
  };
  /** Steer until the exit cursor is over `to` (or the time runs out), then let go. */
  const steer = (to: { x: number; y: number }) => {
    for (let i = 0; i < 200; i++) {
      const r = exit();
      if (!r || r.phase === 'strike' || r.phase === 'air') break;
      const dx = to.x - r.cx;
      const dy = to.y - r.cy;
      const far = Math.hypot(dx, dy);
      if (r.phase === 'inside' && far < 0.05) break;
      const k = far < 0.01 ? 0 : Math.min(1, far / (d.type === 'riftEmerge' ? d.portalMps * STEP : 1)) / far;
      intents.setMove('test', { x: dx * k, y: dy * k });
      run(STEP);
    }
    intents.setMove('test', { x: 0, y: 0 });
  };
  const untilOut = () => {
    for (let i = 0; i < 400 && exit() && exit()!.phase !== 'air'; i++) run(STEP);
  };
  return { intents, scene, run, me, foe, world, lost, mine, put, exit, dive, steer, untilOut };
}

describe('Rift Emergence (TD-390)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  // TD-391: how it looks. The timing, spot and damage are the tests above and below.
  it('goes down with arms crossed, and comes out of a faint exit that grows solid as he rises', async () => {
    const t = await setup({ gap: 8 });
    t.dive();
    const body = () => riftBody(t.world.rift, t.me.name, t.me.x, t.me.y);
    const sinking: number[] = [];
    const rising: { alpha: number; liftM: number; x: number }[] = [];
    for (let i = 0; i < 260; i++) {
      t.run(STEP);
      const r = t.exit();
      if (r?.phase === 'enter') sinking.push(body().liftM);
      // Steered off to the side, so the exit is somewhere he is not standing.
      t.intents.setMove('test', r?.phase === 'inside' && r.cy > 11 ? { x: 0, y: -1 } : { x: 0, y: 0 });
      if (r?.phase === 'rise' || r?.phase === 'strike') {
        const b = body();
        rising.push({ alpha: b.alpha, liftM: b.liftM, x: b.at?.y ?? t.me.y });
        if (r.phase === 'rise') expect(b.at).toEqual({ x: r.bx, y: r.by });
      }
    }
    expect(sinking).toEqual([...sinking].sort((a, b) => b - a));
    expect(rising[0]!.alpha).toBeLessThan(0.45);
    expect(rising[0]!.liftM).toBeLessThan(-1.5);
    for (let i = 1; i < rising.length; i++) {
      expect(rising[i]!.alpha).toBeGreaterThanOrEqual(rising[i - 1]!.alpha);
      expect(rising[i]!.liftM).toBeGreaterThanOrEqual(rising[i - 1]!.liftM);
      // No jump from the portal to where he lands.
      expect(Math.abs(rising[i]!.x - rising[i - 1]!.x)).toBeLessThan(0.5);
    }
    expect(rising.at(-1)).toMatchObject({ alpha: 1, liftM: 0 });
  });

  it('keeps him inside for two and a half seconds, then he comes out where the exit was left', async () => {
    const t = await setup({ gap: 8 });
    t.dive();
    let inside = 0;
    for (let i = 0; i < 260; i++) {
      t.run(STEP);
      if (t.exit()?.phase === 'inside') {
        inside += STEP;
        expect(riftBody(t.world.rift, t.me.name, t.me.x, t.me.y).hidden).toBe(true);
        t.intents.setMove('test', inside < 0.4 ? { x: 0, y: 1 } : { x: 0, y: 0 });
      }
    }
    expect(inside).toBeCloseTo(2.5, 1);
    expect(t.me.x).toBeCloseTo(9, 0);
    expect(t.me.y).toBeGreaterThan(16); // 0.4 s of steering at 10 m/s
    expect(t.me.riftVeiled).toBe(false);
    expect(t.me.combatant.sheltered).toBe(false);
    expect(t.lost()).toBe(0);
  });

  it('can be steered for the whole time inside, not only at the start', async () => {
    const t = await setup({ gap: 8 });
    t.dive();
    for (let i = 0; i < 200 && (t.exit()?.phase !== 'inside' || t.exit()!.t < 2.2); i++) t.run(STEP);
    const from = t.exit()!.by;
    t.intents.setMove('test', { x: 0, y: -1 });
    t.run(0.2);
    expect(from - t.exit()!.by).toBeGreaterThan(1.5);
  });

  it('lets nothing touch him inside: no blow, no sure hit, no damage over time, no body to walk into', async () => {
    const t = await setup({ gap: 8 });
    t.me.combatant.ignite(20, 6);
    t.dive();
    t.run(d.type === 'riftEmerge' ? d.enterS + 0.2 : 0);
    const hp = t.me.combatant.hp;
    const sure = { baseDamage: 200, attackerPower: 1, knockback: 9, heavy: true, strength: 999, sure: true };
    expect(t.me.combatant.receive(sure as never).outcome).toBe('dodged');
    expect(t.world.rift.list.length).toBeGreaterThan(0);
    t.me.combatant.punish(50, 2);
    t.scene.abilities!.punishGuess(t.me.name, 50, 2);
    t.run(1.5);
    expect(t.me.combatant.hp).toBe(hp);
    expect(t.me.combatant.state).toBe('free');
    expect(t.scene.abilities!.fighters().find((f) => f.id === t.me.name)!.hittable).toBe(false);
    // Someone can walk straight over the spot he went in at.
    t.put(t.foe, 9, 13);
    t.run(0.3);
    expect(Math.hypot(t.foe.x - 9, t.foe.y - 13)).toBeLessThan(0.2);
  });

  // Gutrot, Behemoth, Titan and Chronos, and fighters with shots and ground-wide ultimates.
  it.each(['gutrot', 'bohemeth', 'rampage', 'chronos', 'kahrok', 'inferno', 'quarrion', 'vesper'])(
    'nothing %s does reaches him inside: every ability and the ultimate, from on top of the spot',
    async (opponent) => {
      for (const slot of ['a1', 'a2', 'a3', 'a4', 'ult'] as const) {
        const t = await setup({ gap: 1.4, opponent });
        t.dive();
        t.run(d.type === 'riftEmerge' ? d.enterS : 0);
        const hp = t.me.combatant.hp;
        const def = t.foe.caster!.def(slot);
        t.put(t.foe, 9.6, 13);
        t.world.release(t.foe.name, def, { x: 9, y: 13 }, t.scene.abilities!);
        for (let i = 0; i < 100; i++) {
          t.run(STEP);
          if (t.exit()?.phase !== 'inside') break;
          expect(t.me.combatant.hp, def.id).toBe(hp);
          expect(t.me.combatant.state, def.id).toBe('free');
          expect(t.me.abilityLift, def.id).toBe(0);
          expect(Math.hypot(t.me.x - 9, t.me.y - 13), def.id).toBeLessThan(0.05);
        }
      }
    },
    30_000,
  );

  it('can be hurt again as soon as he is out', async () => {
    const t = await setup({ gap: 8 });
    t.dive();
    t.untilOut();
    t.run(0.3);
    const before = t.me.combatant.hp;
    t.me.combatant.receive({ baseDamage: 30, attackerPower: 1, knockback: 0, heavy: false, strength: 100 } as never);
    expect(t.me.combatant.hp).toBeLessThan(before);
    expect(t.scene.abilities!.fighters().find((f) => f.id === t.me.name)!.hittable).toBe(true);
  });

  it('under or beside the opponent he comes up with an uppercut that throws them in the air', async () => {
    const t = await setup({ gap: 5 });
    t.foe.aim.x = -1;
    t.foe.aim.y = 0;
    t.dive();
    t.steer({ x: 13.3, y: 13 });
    let high = 0;
    let blow = '';
    for (let i = 0; i < 300; i++) {
      t.run(STEP);
      blow = t.exit()?.phase === 'strike' ? t.exit()!.blow : blow;
      high = Math.max(high, t.foe.abilityLift);
    }
    expect(blow).toBe('uppercut');
    expect(t.lost()).toBeGreaterThan(30);
    expect(high).toBeGreaterThan(1.4);
    expect(t.foe.abilityLift).toBe(0);
    expect(t.world.rift.list).toHaveLength(0);
  });

  it('behind the opponent he comes out with a punch in the back', async () => {
    const t = await setup({ gap: 5 });
    t.dive();
    let blow = '';
    for (let i = 0; i < 300; i++) {
      // Facing him, so the far side of them is their back.
      t.foe.aim.x = -1;
      t.foe.aim.y = 0;
      const r = t.exit();
      if (r?.phase === 'inside')
        t.intents.setMove('test', { x: Math.sign(15.1 - r.cx) * Math.min(1, Math.abs(15.1 - r.cx)), y: 0 });
      else t.intents.setMove('test', { x: 0, y: 0 });
      t.run(STEP);
      blow = t.exit()?.phase === 'strike' ? t.exit()!.blow : blow;
    }
    expect(blow).toBe('punch');
    expect(t.me.x).toBeGreaterThan(t.scene.dummyFighter.spawn.x);
    expect(t.lost()).toBeGreaterThan(30);
  });

  it('misses when the exit is left away from them: he is never carried to the opponent', async () => {
    const t = await setup({ gap: 6 });
    t.dive();
    t.steer({ x: 9, y: 17 });
    t.untilOut();
    t.run(0.3);
    expect(t.lost()).toBe(0);
    expect(Math.hypot(t.me.x - 9, t.me.y - 17)).toBeLessThan(0.4);
  });

  it('puts the exit beside furniture that is heavy or cannot break, never in it', async () => {
    for (const kind of ['sofa', 'meeting-table', 'vending-machine']) {
      const t = await setup({ gap: 8, props: [{ kind, x: 9, y: 16.5 } as PropPlacement] });
      const prop = t.scene.props!.props[0]!;
      t.dive();
      t.steer({ x: 9, y: 16.5 });
      const r = t.exit()!;
      const gap = Math.hypot(
        Math.max(prop.rect.x0 - r.bx, 0, r.bx - prop.rect.x1),
        Math.max(prop.rect.y0 - r.by, 0, r.by - prop.rect.y1),
      );
      expect(gap, kind).toBeGreaterThanOrEqual(0.45);
      expect(gap, kind).toBeLessThan(1);
      t.untilOut();
      expect(prop.broken, kind).toBe(false);
      expect(prop.hp, kind).toBe(prop.kind.durability);
    }
  });

  it('comes up through weak furniture, breaking it only if the blow takes all its durability', async () => {
    const t = await setup({ gap: 8, props: [{ kind: 'office-chair', x: 9, y: 16.5 } as PropPlacement] });
    const chair = t.scene.props!.props[0]!;
    const full = chair.hp!;
    t.dive();
    t.steer({ x: 9, y: 16.5 });
    expect(Math.hypot(t.exit()!.bx - 9, t.exit()!.by - 16.5)).toBeLessThan(0.1);
    expect(chair.hp).toBe(full); // choosing the spot does nothing to it
    t.untilOut();
    expect(chair.hp!).toBeLessThan(full);
    expect(chair.broken).toBe(chair.hp === 0);
  });

  it('keeps the exit on the floor and off the walls', async () => {
    const t = await setup({ gap: 5 });
    t.dive();
    for (let i = 0; i < 200; i++) {
      t.intents.setMove('test', { x: -0.7, y: -0.7 });
      t.run(STEP);
      const r = t.exit();
      if (!r) break;
      expect(r.bx).toBeGreaterThanOrEqual(0.55);
      expect(r.by).toBeGreaterThanOrEqual(0.55);
    }
    expect(t.me.x).toBeGreaterThan(0.3);
    expect(t.me.y).toBeGreaterThan(0.3);
  });

  it('a computer Riftwalker brings the exit up beside its opponent', async () => {
    const t = await setup({ gap: 6, opponent: 'riftwalker' });
    const cpu = t.foe;
    t.world.release(cpu.name, move, { x: t.me.x, y: t.me.y }, t.scene.abilities!);
    for (let i = 0; i < 300 && t.world.rift.emergeOf(cpu.name)?.phase !== 'strike'; i++) t.run(STEP);
    expect(Math.hypot(cpu.x - t.me.x, cpu.y - t.me.y)).toBeLessThan(2);
    t.run(0.5);
    expect(t.mine()).toBeGreaterThan(20);
  });
});
