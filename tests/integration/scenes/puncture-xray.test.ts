import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { onWeakPoint, weakPointAngle } from '../../../src/combat/weak-point';
import { SceneManager } from '../../../src/core/scene';
import { PUNCTURE_KIT } from '../../../src/data/abilities/puncture';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** X-Ray Precision (owner brief 22/12/2026 section 3): only a tap that strikes from the lit side does more damage, and it all goes when the time ends. */
const STEP = 1 / 60;
const DELIVERY = PUNCTURE_KIT.ult.delivery;
if (DELIVERY.type !== 'buff' || !DELIVERY.xray) throw new Error('the ultimate is the X-ray buff');
const XRAY = DELIVERY.xray;

async function tap(side: number | null, heavy = false): Promise<{ dealt: number; notice: string | undefined }> {
  const intents = new PlayerIntents();
  const angle = weakPointAngle(0, XRAY.shiftS);
  // The attacker stands on the side `side` radians away from the lit one (null: no X-ray at all).
  const from = angle + (side ?? 0);
  const scene = new FightArenaScene(
    {
      ...TRAINING_YARD,
      dummyStart: { x: 13, y: 13 },
      playerStart: { x: 13 + Math.cos(from) * 0.8, y: 13 + Math.sin(from) * 0.8 },
    },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'puncture', opponent: 'inferno', fightBack: false },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  for (let i = 0; i < 12; i++) scenes.update(STEP);
  const me = scene.playerFighter;
  const foe = scene.dummyFighter;
  if (side !== null) scene.abilities!.buff('player', DELIVERY as never, 'xrayPrecision');
  me.faceToward(foe.x - me.x, foe.y - me.y);
  const before = foe.combatant.hp;
  if (heavy) me.combo.pressHeavy({ airborne: false, falling: false, forward: false });
  else me.combo.press({ airborne: false, falling: false, forward: false });
  let notice: string | undefined;
  for (let i = 0; i < 90 && foe.combatant.hp === before; i++) scenes.update(STEP);
  notice = foe.notice?.text;
  const dealt = before - foe.combatant.hp;
  scenes.clear();
  return { dealt, notice };
}

describe('X-Ray Precision', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('lights one side at a time and moves it on', () => {
    expect(weakPointAngle(0, 1.6)).not.toBe(weakPointAngle(1.7, 1.6));
    expect(onWeakPoint(1, 0, 0, 0.5)).toBe(true);
    expect(onWeakPoint(-1, 0, 0, 0.5)).toBe(false);
  });

  it('a tap from the lit side does more damage; from elsewhere, or a heavy, does not', async () => {
    const plain = await tap(null);
    const weak = await tap(0);
    const other = await tap(Math.PI);
    expect(plain.dealt).toBeGreaterThan(0);
    expect(weak.dealt).toBeGreaterThan(plain.dealt * 1.7);
    expect(weak.notice).toBe('WEAK POINT!');
    expect(other.dealt).toBeCloseTo((await tap(null)).dealt, 5);
    expect(other.notice).toBeUndefined();
    const heavy = await tap(0, true);
    expect(heavy.notice).toBeUndefined();
  }, 120_000);

  it('the effect ends with its time and at a knockout', async () => {
    const intents = new PlayerIntents();
    const scene = new FightArenaScene(
      TRAINING_YARD,
      new Container(),
      intents,
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: 'puncture',
        opponent: 'inferno',
        fightBack: false,
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const run = (s: number) => {
      for (let i = 0; i < Math.round(s / STEP); i++) scenes.update(STEP);
    };
    scene.abilities!.buff('player', DELIVERY as never, 'xrayPrecision');
    run(DELIVERY.durationS + 0.2);
    expect(scene.playerFighter.buff).toBeNull();
    scene.abilities!.buff('player', DELIVERY as never, 'xrayPrecision');
    scene.playerFighter.combatant.takeUnguardedDamage(1e9);
    run(0.1);
    expect(scene.playerFighter.buff).toBeNull();
    scenes.clear();
  }, 60_000);
});
