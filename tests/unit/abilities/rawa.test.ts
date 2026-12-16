import { describe, expect, it } from 'vitest';
import type { AbilityPayload } from '../../../src/abilities/ability-def';
import { type AbilityHost, AbilityWorld, type Vec2 } from '../../../src/abilities/ability-world';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { hasSound } from '../../../src/audio/sound-board';

const kit = ABILITY_KITS['rawa-kit']!;

/** Rawa at the origin facing +x and one foe; records every hit, drive and fog call. */
function setup(foeX: number | null) {
  const me = { x: 0, y: 0 };
  const hits: { target: string; payload: AbilityPayload }[] = [];
  const fog: { id: string; speedFactor: number }[] = [];
  const h: AbilityHost = {
    fighters: () => [
      { id: 'me', x: me.x, y: me.y, radiusM: 0.3, hittable: true },
      ...(foeX === null ? [] : [{ id: 'foe', x: foeX, y: 0, radiusM: 0.3, hittable: true }]),
    ],
    hitFighter: (_c, t, payload) => {
      hits.push({ target: t, payload });
      return true;
    },
    hitEnvironment: () => {},
    blocked: () => null,
    position: () => ({ x: me.x, y: me.y }),
    drive: (_id, v) => {
      me.x += (v?.x ?? 0) / 60;
      me.y += (v?.y ?? 0) / 60;
    },
    burnFighter: () => {},
    buff: () => {},
    emit: () => {},
    fogFighter: (id, f) => fog.push({ id, speedFactor: f.speedFactor }),
  };
  return { me, hits, fog, h };
}
const run = (w: AbilityWorld, h: AbilityHost, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) w.update(1 / 60, h);
};
const aim: Vec2 = { x: 6, y: 0 };

describe('Rawa (owner redesign, 02/12/2026): a chained-sabit Silat kit', () => {
  it('has five new normal abilities and an ultimate, each with its own id, delivery, sounds and no leftover old ability', () => {
    const all = [kit.a1, kit.a2, kit.a3, kit.a4, kit.a5!, kit.ult];
    expect(all.map((a) => a.id)).toEqual([
      'belatiRantai',
      'pusaranSabit',
      'jeratRawa',
      'belitAkar',
      'empatTetak',
      'rajaPaya',
    ]);
    expect(all.map((a) => a.delivery.type)).toEqual([
      'projectile',
      'flurry',
      'projectile',
      'legTrap',
      'flurry',
      'nova',
    ]);
    const sounds = all.flatMap((a) => [a.sfx.cast, a.sfx.release, a.sfx.impact]);
    expect(new Set(sounds).size).toBe(sounds.length);
    for (const s of sounds) expect(hasSound(s), s).toBe(true);
    expect(kit.a5!.slot).toBe('a4');
  });

  it('Belati Rantai: a hit hauls him onto the target and lands a finishing slash that bleeds for 3 s', () => {
    const { me, hits, h } = setup(4);
    const w = new AbilityWorld();
    w.release('me', kit.a1, aim, h);
    run(w, h, 2.4);
    const swing = hits[0]!;
    expect(swing.target).toBe('foe');
    expect(swing.payload.hookLeap).toBeDefined();
    const slash = hits.find((x) => x.payload.bleed);
    expect(slash, 'the landing slash').toBeDefined();
    expect(slash!.payload.bleedS).toBe(3);
    expect(slash!.payload.damage).toBeGreaterThan(swing.payload.damage);
    expect(me.x).toBeGreaterThan(2.5); // he really travelled to the target (a leap, not a teleport: it took frames)
  });

  it('Belati Rantai: a miss only retrieves the weapon: no leap, no finishing slash', () => {
    const { me, hits, h } = setup(null);
    const w = new AbilityWorld();
    w.release('me', kit.a1, aim, h);
    run(w, h, 1.4);
    expect(hits).toHaveLength(0);
    expect(me.x).toBe(0);
    expect(w.projectiles).toHaveLength(0);
  });

  it('Pusaran Sabit: three close turns, then a hard horizontal slash that throws them back', () => {
    const { hits, h } = setup(1.2);
    const w = new AbilityWorld();
    w.release('me', kit.a2, { x: 1, y: 0 }, h);
    run(w, h, 1.6);
    expect(hits).toHaveLength(4);
    const knock = hits.map((x) => x.payload.knockbackMps);
    expect(knock[3]!).toBeGreaterThan(knock[0]! * 5);
    expect(hits[3]!.payload.damage).toBeGreaterThan(hits[0]!.payload.damage * 2);
  });

  it('Jerat Rawa: a low flat throw whose hit stops the target, then drags it in and ends with a heavy knee', () => {
    const { hits, h } = setup(4);
    const w = new AbilityWorld();
    w.release('me', kit.a3, aim, h);
    run(w, h, 0.8);
    expect(hits[0]!.payload.stunS).toBeGreaterThan(0);
    const pull = hits[0]!.payload.pull;
    expect(pull).toBeDefined();
    expect(pull!.stopM).toBeLessThan(1.2); // dragged right up to him
    expect(pull!.followUp!.heavy).toBe(true);
    expect(pull!.followUp!.damage).toBeGreaterThan(hits[0]!.payload.damage);
    const d = kit.a3.delivery;
    expect(d.type === 'projectile' && d.arcRad).toBeFalsy(); // flat along the floor, unlike Belati Rantai's wide circle
  });

  it('Belit Akar: vines wrap the legs like a crystal prison; a jump in the forming window avoids them', () => {
    const d = kit.a4.delivery;
    if (d.type !== 'legTrap') throw new Error('legTrap');
    expect(d.style).toBe('vines');
    expect(d.reactS).toBeGreaterThanOrEqual(0.4); // long enough to jump clear
    expect(d.holdS).toBeGreaterThan(0);
    expect(kit.a4.payload.damage).toBe(0);
    expect(kit.a4.description).not.toMatch(/crystal/i);
  });

  it('Empat Tetak: four swipes in quick succession, each a bleeding cut, the last the widest and hardest', () => {
    const d = kit.a5!.delivery;
    if (d.type !== 'flurry') throw new Error('flurry');
    expect(d.steered).toBe(true);
    expect(d.tracks).toBeDefined(); // he keeps turning to the opponent, so a moving one is followed
    expect(d.hits).toHaveLength(4);
    for (let i = 1; i < 4; i++) expect(d.hits[i]!.atS - d.hits[i - 1]!.atS).toBeLessThan(0.3); // fast
    expect(d.hits[3]!.damageFactor).toBeGreaterThan(d.hits[0]!.damageFactor);
    expect(d.hits[3]!.halfArcRad!).toBeGreaterThan(d.hits[0]!.halfArcRad!);
    expect(kit.a5!.payload.bleed).toBe(true);
    expect(kit.a5!.payload.bleedDps).toBeGreaterThan(0);
    expect(kit.a5!.payload.bleedS).toBeGreaterThan(0);
    expect(d.durationS).toBeLessThan(1.5);
  });

  it('Empat Tetak: every swipe that lands carries the bleed, and the four swipes land one after another on a foe in reach', () => {
    const { hits, h } = setup(1.4);
    const w = new AbilityWorld();
    w.release('me', kit.a5!, { x: 1, y: 0 }, h);
    run(w, h, 1.4);
    const landed = hits.filter((x) => x.target === 'foe');
    expect(landed).toHaveLength(4);
    for (const l of landed) expect(l.payload.bleed).toBe(true);
    expect(landed[3]!.payload.damage).toBeGreaterThan(landed[0]!.payload.damage);
  });

  it('Raja Paya: the root front spreads from the planted centre, so a foe is gripped only once the front reaches him', () => {
    const d = kit.ult.delivery;
    if (d.type !== 'nova' || !d.roots) throw new Error('nova with roots');
    expect(d.radiusM).toBeLessThanOrEqual(6); // smaller and faster again (owner, 15/12/2026)
    expect(d.telegraphS).toBeLessThanOrEqual(2);
    const { hits, fog, h } = setup(3); // the front reaches 3 m at (3 / radius) of the warning
    const w = new AbilityWorld();
    w.release('me', kit.ult, { x: 0, y: 0 }, h);
    const reach = (3 / d.radiusM) * d.telegraphS;
    run(w, h, reach - 0.15);
    expect(fog.filter((f) => f.id === 'foe')).toHaveLength(0); // the roots are still on their way
    run(w, h, 0.4);
    expect(fog.filter((f) => f.id === 'foe' && f.speedFactor < 0.2).length).toBeGreaterThan(5);
    expect(hits).toHaveLength(0); // nothing lands until the sweep
    run(w, h, d.telegraphS);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.payload.poison).toBeGreaterThanOrEqual(2);
    expect(hits[0]!.payload.damage).toBeGreaterThanOrEqual(60);
  });

  it('Raja Paya: someone beyond the radius is never gripped or hit, however long the roots run', () => {
    const d = kit.ult.delivery;
    if (d.type !== 'nova') throw new Error('nova');
    const { hits, fog, h } = setup(d.radiusM + 0.5); // his body overlaps the edge, his centre does not
    const w = new AbilityWorld();
    w.release('me', kit.ult, { x: 0, y: 0 }, h);
    run(w, h, d.telegraphS + 0.5);
    expect(fog).toHaveLength(0);
    expect(hits).toHaveLength(0);
  });

  it('Raja Paya: a foe at the far edge is gripped last, and one who was never reached is not hit by the sweep', () => {
    const d = kit.ult.delivery;
    if (d.type !== 'nova') throw new Error('nova');
    const { hits, fog, h } = setup(d.radiusM - 0.2);
    const w = new AbilityWorld();
    w.release('me', kit.ult, { x: 0, y: 0 }, h);
    run(w, h, d.telegraphS * 0.8);
    expect(fog).toHaveLength(0); // the front is still short of him
    run(w, h, d.telegraphS * 0.2 + 0.05);
    expect(hits).toHaveLength(1); // reached just before the sweep: held, then swept
  });

  it('Raja Paya: the ring stays where it was cast even if its caster is moved', () => {
    const { me, h } = setup(3);
    const w = new AbilityWorld();
    w.release('me', kit.ult, { x: 0, y: 0 }, h);
    me.x = 4;
    run(w, h, 0.5);
    expect(w.telegraphs[0]!.x).toBe(0);
    expect(w.telegraphs[0]!.y).toBe(0);
  });
});
