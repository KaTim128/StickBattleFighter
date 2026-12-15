import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { AbilityCaster } from '../../../src/abilities/ability-caster';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { INFERNO_KIT } from '../../../src/data/abilities/inferno';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import type { PropPlacement } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';
import { tunedKit } from '../../support/tuned-kit';

const STEP = 1 / 60;
const K = tunedKit('inferno', INFERNO_KIT);

/**
 * A fixture, not shipped: the engine's aimed leap ultimate (K to aim, WASD to slide the spot, Escape to
 * cancel, the range clamp) was provided by Inferno's Eruption ultimate until TD-080 made Blue Inferno
 * his ultimate. The mechanic is general, so these tests keep it covered with the old Eruption numbers.
 */
const LEAP_ULT: AbilityDef = {
  ...K.a5!,
  slot: 'ult',
  label: 'ULT',
  staminaCost: 0,
  cooldownS: 1,
  interruptible: false,
  aimRangeM: 8,
  payload: { ...K.a5!.payload, damage: 300, knockbackMps: 10 },
  delivery: { type: 'leap', maxRangeM: 8, airS: 0.75, peakM: 2.4, radiusM: 3.2, aimSpeedMps: 7 },
};

/** `setup`, but with the fixture leap ultimate in Inferno's ultimate slot. */
async function setupLeap(playerAt: { x: number; y: number }) {
  const r = await setup(playerAt);
  (r.scene.playerFighter as { caster: AbilityCaster | null }).caster = new AbilityCaster({ ...K, ult: LEAP_ULT });
  return r;
}

/** Training yard (dummy at 19, 13) with the player placed where a test needs it. */
async function setup(playerAt: { x: number; y: number }, arena: ArenaLayout = TRAINING_YARD) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene({ ...arena, playerStart: playerAt }, new Container(), intents, () => ({
    width: 1280,
    height: 720,
  }));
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
  };
  run(0.1);
  scene.drainEvents();
  return { intents, scene, scenes, run, runUntil };
}

describe('Inferno abilities in the arena (Phase 6)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('Fireball: costs stamina, flies to the soft-locked dummy, damages and burns it, firing every hook', async () => {
    const { intents, scene, scenes, run, runUntil } = await setup({ x: 14, y: 13 });
    intents.pressAbility('a1');
    run(STEP);
    expect(scene.player.ability).toBe('fireball');
    expect(scene.player.stamina).toBeCloseTo(100 - K.a1.staminaCost, 0);
    runUntil(() => scene.dummy.hp < 1000, 1.5);
    expect(1000 - scene.dummy.hp).toBeGreaterThanOrEqual(K.a1.payload.damage);
    expect(scene.dummy.burning).toBe(true);
    run(K.a1.payload.burn!.durationS + 0.2);
    expect(scene.dummy.burning).toBe(false);
    expect(scene.drainEvents().some((e) => e.kind === 'burn')).toBe(true);
    expect(scene.abilities!.sfxLog).toEqual(
      expect.arrayContaining(['fireball-charge', 'fireball-cast', 'fireball-boom']),
    );
    scenes.clear();
  });

  it('Fireball is stopped by a pillar in the way (real hit detection, REQ-CMB-2)', async () => {
    // Facing right at a pillar (8, 6); the dummy is out of lock range, so the bolt flies straight ahead.
    const { intents, scene, scenes, run } = await setup({ x: 5, y: 6 });
    intents.pressAbility('a1');
    run(1);
    expect(scene.abilities!.world.projectiles).toHaveLength(0);
    expect(scene.dummy.hp).toBe(1000);
    const impact = scene.abilities!.recentFx.find((f) => f.kind === 'impact' && f.ability === 'fireball');
    expect(impact).toBeDefined();
    expect(impact!.x).toBeGreaterThan(7);
    expect(impact!.x).toBeLessThan(8);
    scenes.clear();
  });

  it('cooldown and stamina gate casting', async () => {
    const { intents, scene, scenes, run } = await setup({ x: 5, y: 6 });
    intents.pressAbility('a1');
    run(K.a1.castS + K.a1.recoveryS + 0.05); // the cast is over, the cooldown is not
    intents.pressAbility('a1');
    run(STEP);
    expect(scene.lastAbilityBlock).toBe('cooldown');
    scene.playerFighter.combatant.stamina = 10;
    intents.pressAbility('a3');
    run(STEP);
    expect(scene.lastAbilityBlock).toBe('stamina');
    expect(scene.player.ability).toBeNull();
    scenes.clear();
  });

  it('Flame Dash: rushes about 4.5 m, hits the dummy in the way, and leaves a burning trail that fades', async () => {
    const { intents, scene, scenes, run } = await setup({ x: 14, y: 13 }); // 5 m from the dummy: within the dash's reach
    const x0 = scene.player.x;
    intents.pressAbility('a2');
    run(0.6);
    expect(scene.player.x - x0).toBeGreaterThan(3.5); // stopped at the dummy or after the full dash
    expect(scene.dummy.hp).toBeLessThan(1000);
    expect(scene.abilities!.world.zones.length).toBeGreaterThan(3);
    run(K.a2.delivery.type === 'dash' ? K.a2.delivery.trail!.lifeS + 0.2 : 0);
    expect(scene.abilities!.world.zones).toHaveLength(0);
    scenes.clear();
  });

  it('Fire Beam (owner, 11/11/2026): a 1 s charge with no damage, then a continuous beam that hits again and again, burns and pushes', async () => {
    const { intents, scene, scenes, run, runUntil } = await setup({ x: 17.4, y: 13 });
    intents.pressAbility('a3');
    run(STEP);
    expect(scene.player.ability).toBe('fireBeam');
    run(K.a3.castS - 0.1);
    expect(scene.dummy.hp).toBe(1000); // still charging
    expect(scene.abilities!.world.beams).toHaveLength(0);
    const x0 = scene.dummy.x;
    let hits = 0;
    let last = 1000;
    runUntil(() => {
      if (scene.dummy.hp < last) hits++;
      last = scene.dummy.hp;
      return scene.abilities!.world.beams.length === 0 && scene.player.ability === null;
    }, 4);
    expect(hits).toBeGreaterThanOrEqual(5); // a continuous beam, not one blast
    expect(scene.dummy.burning || scene.dummy.hp < 1000 - 5 * 15).toBe(true);
    expect(scene.dummy.x).toBeGreaterThan(x0 + 0.3); // pushed back along the beam
    expect(scene.abilities!.sfxLog).toEqual(expect.arrayContaining(['beam-charge', 'beam-roar', 'beam-sear']));
    scenes.clear();
  });

  it('Fire Beam on touch (owner, 12/11/2026): while it pours the joystick aims it, not moves; afterwards it moves again', async () => {
    const { intents, scene, scenes, run, runUntil } = await setup({ x: 15, y: 13 });
    intents.pressAbility('a3');
    runUntil(() => scene.abilities!.world.beams.length > 0, 2);
    expect(scene.player.beamAiming).toBe(true);
    const start = { x: scene.player.x, y: scene.player.y };
    intents.setMove('touch', { x: 0, y: 1 }); // stick held "down" (world +y)
    run(1.0); // the beam now turns at 1.8 rad per second;
    const beam = scene.abilities!.world.beams[0]!;
    expect(beam.dir.y).toBeGreaterThan(0.9); // the beam swung to where the stick points
    expect(Math.hypot(scene.player.x - start.x, scene.player.y - start.y)).toBeLessThan(0.05); // he did not walk
    runUntil(() => scene.player.ability === null, 4);
    expect(scene.player.beamAiming).toBe(false);
    run(0.6); // movement is back
    expect(scene.player.y - start.y).toBeGreaterThan(0.5);
    intents.setMove('touch', { x: 0, y: 0 });
    scenes.clear();
  });

  it('Fire Beam: closer hurts more (distance falloff), and it does not reach past its medium range', async () => {
    const dealt = async (x: number) => {
      const { intents, scene, scenes, run } = await setup({ x, y: 13 });
      intents.pressAbility('a3');
      run(K.a3.castS + K.a3.recoveryS + 0.1);
      const d = 1000 - scene.dummy.hp;
      scenes.clear();
      return d;
    };
    const close = await dealt(17.6); // about 1.4 m away
    const far = await dealt(11.8); // about 7.2 m away (the beam reaches 8 m since 04/12/2026)
    const beam = K.a3.delivery;
    const reach = beam.type === 'beam' ? beam.rangeM : 8;
    const outOfRange = await dealt(19 - (reach + 1.5)); // 1.5 m past the beam's reach
    expect(close).toBeGreaterThan(far * 1.5);
    expect(far).toBeGreaterThan(0);
    expect(outOfRange).toBe(0);
  });

  it('the ultimate needs a full meter; Eruption then leaps (untouchable), lands on the dummy and empties the meter', async () => {
    const { intents, scene, scenes, run, runUntil } = await setupLeap({ x: 14, y: 13 });
    intents.pressAbility('ult');
    run(STEP);
    expect(scene.lastAbilityBlock).toBe('meter');
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult'); // aim (the soft lock puts the spot on the dummy)…
    run(STEP);
    intents.pressAbility('ult'); // …and launch
    run(STEP);
    expect(scene.player.ability).toBe('eruption');
    expect(scene.player.meter).toBe(0);
    runUntil(() => scene.playerFighter.abilityLift > 1, 1);
    expect(scene.playerFighter.abilityLift).toBeGreaterThan(1); // in the air
    expect(scene.abilities!.world.telegraphs).toHaveLength(1); // landing spot shown
    runUntil(() => scene.dummy.hp < 1000, 1.5);
    expect(1000 - scene.dummy.hp).toBeGreaterThanOrEqual(LEAP_ULT.payload.damage);
    expect(Math.hypot(scene.player.x - 19, scene.player.y - 13)).toBeLessThan(2.5);
    expect(scene.abilities!.sfxLog).toContain('meteor-impact');
    scenes.clear();
  });

  it('keyboard targeting (owner): K aims, WASD slides the spot at 7 m/s, K again launches; J meanwhile does not punch', async () => {
    const { intents, scene, scenes, run, runUntil } = await setupLeap({ x: 14, y: 13 });
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult');
    run(STEP);
    const start = scene.ultAim!;
    expect(start).not.toBeNull();
    expect(scene.targeting?.slot).toBe('ult');
    intents.setMove('t', { x: 0, y: -1 });
    run(0.5);
    intents.setMove('t', { x: 0, y: 0 });
    const aim = scene.ultAim!;
    expect(start.to.y - aim.to.y).toBeGreaterThan(3.2); // 7 m/s for 0.5 s, Inferno's speed kept
    expect(start.to.y - aim.to.y).toBeLessThan(3.8);
    intents.meleePress(); // an attack press while aiming is dropped
    run(STEP);
    intents.meleeRelease();
    run(STEP);
    expect(scene.player.attack).toBeNull();
    expect(scene.ultAim).not.toBeNull();
    intents.pressAbility('ult'); // the same key launches
    run(STEP);
    expect(scene.ultAim).toBeNull();
    expect(scene.player.ability).toBe('eruption');
    runUntil(() => scene.player.ability === null, 3);
    expect(Math.hypot(scene.player.x - aim.to.x, scene.player.y - aim.to.y)).toBeLessThan(0.8);
    scenes.clear();
  });

  it('Escape (or the touch ✕) cancels targeting without casting and keeps the meter; other ability keys are ignored', async () => {
    const { intents, scene, scenes, run } = await setupLeap({ x: 14, y: 13 });
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult');
    run(STEP);
    intents.pressAbility('a1'); // not the aimed ability: ignored
    run(STEP);
    expect(scene.ultAim).not.toBeNull();
    expect(scene.player.ability).toBeNull();
    intents.pressAimCancel();
    run(STEP);
    expect(scene.ultAim).toBeNull();
    expect(scene.targeting).toBeNull();
    expect(scene.player.ability).toBeNull();
    expect(scene.player.meter).toBeGreaterThanOrEqual(100);
    // Movement is back at once.
    const x0 = scene.player.x;
    intents.setMove('t', { x: 1, y: 0 });
    run(0.3);
    intents.setMove('t', { x: 0, y: 0 });
    expect(scene.player.x).toBeGreaterThan(x0 + 0.3);
    // A stray cancel with nothing aimed does nothing.
    intents.pressAimCancel();
    run(STEP);
    expect(scene.player.ability).toBeNull();
    scenes.clear();
  });

  it('sprint (hold Shift): runs about 45% faster, not while attacking', async () => {
    const { intents, scene, scenes, run } = await setup({ x: 5, y: 5 });
    const speedAfter = (sprint: boolean) => {
      intents.sprint = sprint;
      intents.setMove('t', { x: 1, y: 0 });
      run(0.6);
      const v = scene.player.speed;
      intents.setMove('t', { x: 0, y: 0 });
      intents.sprint = false;
      run(0.6);
      return v;
    };
    const walk = speedAfter(false);
    const sprint = speedAfter(true);
    expect(sprint / walk).toBeGreaterThan(1.35);
    expect(sprint / walk).toBeLessThan(1.55);
    scenes.clear();
  });

  it('aiming the ultimate (owner): K enters aim mode in a jump-prep crouch; WASD moves the spot, not the fighter', async () => {
    const { intents, scene, scenes, run, runUntil } = await setupLeap({ x: 14, y: 13 });
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult');
    run(STEP);
    const aim0 = scene.ultAim!;
    expect(aim0).not.toBeNull();
    expect(Math.hypot(aim0.to.x - 19, aim0.to.y - 13)).toBeLessThan(0.6); // starts on the soft-locked dummy
    expect(scene.player.meter).toBeGreaterThanOrEqual(100); // nothing spent yet
    const x0 = scene.player.x;
    intents.setMove('t', { x: 0, y: -1 });
    run(0.9); // well away from the dummy (outside the 3 m blast)
    intents.setMove('t', { x: 0, y: 0 });
    expect(Math.abs(scene.player.x - x0)).toBeLessThan(0.05); // the fighter stays put
    const aim1 = scene.ultAim!;
    expect(aim1.to.y).toBeLessThan(aim0.to.y - 2); // the spot moved up
    intents.pressAbility('ult'); // launch
    run(STEP);
    expect(scene.ultAim).toBeNull();
    expect(scene.player.ability).toBe('eruption');
    runUntil(() => scene.player.ability === null, 3);
    expect(Math.hypot(scene.player.x - aim1.to.x, scene.player.y - aim1.to.y)).toBeLessThan(0.8); // landed on the spot
    expect(scene.dummy.hp).toBe(1000); // away from the dummy: untouched
    scenes.clear();
  });

  it('the aimed spot never goes beyond the maximum jump range', async () => {
    const { intents, scene, scenes, run } = await setupLeap({ x: 14, y: 10 });
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult');
    run(STEP);
    intents.setMove('t', { x: -1, y: 0 });
    run(3);
    intents.setMove('t', { x: 0, y: 0 });
    const a = scene.ultAim!;
    expect(Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y)).toBeLessThanOrEqual(a.maxRangeM + 1e-6);
    scenes.clear();
  });

  it('getting hit while aiming calls the jump off and keeps the meter', async () => {
    const { intents, scene, scenes, run } = await setupLeap({ x: 17.95, y: 13 });
    scene.playerFighter.caster!.fillMeter();
    intents.pressAbility('ult');
    run(STEP);
    expect(scene.ultAim).not.toBeNull();
    scene.dummyFighter.combo.press({ airborne: false, falling: false, forward: false });
    run(0.4);
    expect(scene.ultAim).toBeNull();
    expect(scene.player.meter).toBeGreaterThanOrEqual(100);
    scenes.clear();
  });

  it('melee and abilities charge the ultimate meter', async () => {
    const { intents, scene, scenes, run } = await setup({ x: 14, y: 13 });
    intents.pressAbility('a1');
    run(1);
    // 70 damage dealt at 0.25 per point, plus about 1 per second.
    expect(scene.player.meter).toBeGreaterThan(70 * K.charge.perDamageDealt);
    scenes.clear();
  });

  it('a hit during the wind-up interrupts the cast: no bolt is fired', async () => {
    const { intents, scene, scenes, run } = await setup({ x: 17.95, y: 13 });
    scene.dummyFighter.combo.press({ airborne: false, falling: false, forward: false }); // the dummy jabs (wind-up 0.06 s)…
    intents.pressAbility('a1'); // …while the bolt winds up for 0.18 s
    run(0.5);
    expect(scene.player.ability).toBeNull();
    expect(scene.abilities!.sfxLog).not.toContain('fireball-cast');
    expect(scene.dummy.hp).toBe(1000);
    scenes.clear();
  });

  it('fire sets wooden furniture alight; it keeps losing durability while it burns', async () => {
    const desk: PropPlacement = { kind: 'desk', x: 8, y: 5 };
    const room: ArenaLayout = { ...TRAINING_YARD, props: [desk], dummyStart: { x: 25, y: 17 } };
    const { intents, scene, scenes, runUntil } = await setup({ x: 5, y: 5 }, room);
    intents.pressAbility('a1');
    runUntil(() => scene.propStates[0]!.burning, 1.5);
    const d = scene.propStates[0]!;
    expect(d.burning).toBe(true);
    expect(d.hp).toBeLessThan(320); // the bolt's 70 damage
    const afterBolt = scene.propStates[0]!.hp!;
    runUntil(() => !scene.propStates[0]!.burning, 6);
    expect(scene.propStates[0]!.hp!).toBeLessThan(afterBolt - 50); // about 14 per second for 5 s
    scenes.clear();
  });
});
