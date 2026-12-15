import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
const GROUND = { airborne: false, falling: false, forward: false } as const;

async function setup() {
  const scene = new FightArenaScene(
    { ...TRAINING_YARD, playerStart: { x: 12, y: 13 }, dummyStart: { x: 14.2, y: 13 } },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'prismor' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (s: number, each?: () => void) => {
    for (let i = 0; i < Math.round(s / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
      each?.();
    }
  };
  run(3.5);
  return { scene, scenes, run, p: scene.playerFighter, d: scene.dummyFighter };
}

function blow(scene: FightArenaScene, from: 'dummy' | 'player', extra: Record<string, unknown> = {}) {
  const a = from === 'dummy' ? scene.dummyFighter : scene.playerFighter;
  const t = from === 'dummy' ? scene.playerFighter : scene.dummyFighter;
  const apply = (scene as unknown as Record<string, (...x: unknown[]) => boolean>).applyStrike!.bind(scene);
  t.combatant.clearInvulnerability();
  return apply(a, t, {
    damage: 20,
    heavy: true,
    knockbackMps: 8,
    dir: { x: t.x > a.x ? 1 : -1, y: 0 },
    melee: true,
    impact: 'knuckle-heavy',
    sure: false,
    ...extra,
  });
}

/** Owner 15/12/2026: Prismor's Crystal Shield. */
describe('Crystal Shield in the real scene', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('lasts as long as Shard Blade and stops a heavy blow from the front completely', async () => {
    const { scene, scenes, run, p, d } = await setup();
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a4')).toBeNull();
    run(0.7);
    expect(p.heldWeapon).toBe('shield');
    expect(p.weaponLeftS).toBeGreaterThan(8.5);
    expect(p.weaponLeftS).toBeLessThanOrEqual(10);
    const hp = p.combatant.hp;
    blow(scene, 'dummy');
    expect(p.combatant.hp).toBe(hp);
    expect(p.combatant.state).not.toBe('knockdown');
    run(10.5);
    expect(p.heldWeapon).toBeNull(); // it ends after Shard Blade's duration
    blow(scene, 'dummy');
    expect(p.combatant.hp).toBeLessThan(hp);
    scenes.clear();
  }, 60_000);

  it('the tap is a quick bash that hurts', async () => {
    const { scene, scenes, run, p, d } = await setup();
    d.combatant.knockdownImmune = true;
    expect(scene.abilities?.tryCast(p, 'a4')).toBeNull();
    run(0.7);
    d.placeAt({ x: p.x + 1.2, y: p.y });
    const hp = d.combatant.hp;
    p.combo.press(GROUND);
    expect(p.combo.attack?.id).toBe('shield-bash');
    run(0.6);
    expect(d.combatant.hp).toBeLessThan(hp);
    scenes.clear();
  }, 60_000);

  const charge = async (massKg: number) => {
    const { scene, scenes, run, p, d } = await setup();
    (d.def.body as { massKg: number }).massKg = massKg;
    d.combatant.clearInvulnerability();
    expect(scene.abilities?.tryCast(p, 'a4')).toBeNull();
    run(0.7);
    d.placeAt({ x: p.x + 2.2, y: p.y });
    expect(p.combo.pressHeavy(GROUND)).toBe(true);
    expect(p.combo.attack?.id).toBe('shield-charge');
    let down = false;
    const x0 = d.x;
    run(1.2, () => {
      d.combatant.clearInvulnerability();
      if (d.combatant.state === 'knockdown') down = true;
    });
    const pushed = d.x - x0;
    scenes.clear();
    return { down, pushed, own: p.def.body.massKg };
  };

  it('the charge floors and shoves a lighter or slightly heavier opponent, but a much heavier one stays up and moves less', async () => {
    const light = await charge(70);
    expect(light.down).toBe(true);
    expect(light.pushed).toBeGreaterThan(1);
    const slightlyHeavier = await charge(light.own * 1.3);
    expect(slightlyHeavier.down).toBe(true);
    const muchHeavier = await charge(light.own * 2);
    expect(muchHeavier.down).toBe(false);
    expect(muchHeavier.pushed).toBeLessThan(light.pushed);
  }, 120_000);
});
