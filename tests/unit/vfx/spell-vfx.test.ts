import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { AbilityDef } from '../../../src/abilities/ability-def';
import type { Projectile } from '../../../src/abilities/ability-world';
import { abilityPose } from '../../../src/animation/ability-poses';
import type { Pose } from '../../../src/animation/skeleton';
import { SORCERER_KIT } from '../../../src/data/abilities/sorcerer';
import { iso } from '../../../src/rendering/projection';
import { SpellFx } from '../../../src/vfx/spell-vfx';

const SLOTS = ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const;
const spells = SLOTS.map((s) => (SORCERER_KIT as unknown as Record<string, AbilityDef>)[s]!);
const REST: Pose = {
  lean: 0,
  head: 0,
  armFront: { root: 0.8, bend: 1.2 },
  armBack: { root: 0, bend: 0.2 },
  legFront: { root: 0.2, bend: -0.2 },
  legBack: { root: -0.2, bend: -0.2 },
};

const box = (g: Graphics) => {
  const b = g.getLocalBounds();
  return { w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
};

describe('the Sorcerer’s spells (owner, 24/12/2026)', () => {
  it('gives every spell a drawing of its own', () => {
    const names = spells.map((a) => a.look?.spell);
    expect(names.every(Boolean)).toBe(true);
    expect(new Set(names).size).toBe(spells.length);
  });

  it('gives every spell its own gathering and its own release', () => {
    for (const [phase, k] of [
      ['windup', 0.5],
      ['windup', 1],
      ['recovery', 0.15],
    ] as const) {
      const poses = spells.map((a) => {
        const p = abilityPose(REST, a.id, phase, k, false);
        return [p.lean, p.armFront.root, p.armFront.bend, p.armBack.root, p.armBack.bend]
          .map((v) => v.toFixed(2))
          .join();
      });
      expect(new Set(poses).size, `${phase} ${k}`).toBe(spells.length);
    }
  });

  it('moves a hand for every shot of a volley, and comes back to the stance', () => {
    for (const a of spells) {
      const d = a.delivery;
      if (d.type !== 'projectile' || !d.burst) continue;
      const { count, gapS } = d.burst;
      for (let i = 0; i < count; i++) {
        const at = (s: number) => abilityPose(REST, a.id, 'recovery', Math.min(1, (i * gapS + s) / a.recoveryS), false);
        const [before, after] = [at(0), at(gapS * 0.3)];
        const moved =
          Math.abs(after.armFront.root - before.armFront.root) + Math.abs(after.armBack.root - before.armBack.root);
        expect(moved, `${a.id} shot ${i + 1}`).toBeGreaterThan(0.12);
      }
      const end = abilityPose(REST, a.id, 'recovery', 1, false);
      expect(end.armFront.root).toBeCloseTo(REST.armFront.root, 3);
    }
  });

  it('draws a shot where the world says it is once it has left the hand', () => {
    for (const a of spells) {
      if (a.delivery.type !== 'projectile') continue;
      const fx = new SpellFx();
      const [f, g] = [new Graphics(), new Graphics()];
      const p = {
        casterId: 'x',
        def: a,
        x: 5,
        y: 3,
        dir: { x: 1, y: 0 },
        travelledM: 6,
        trail: [],
      } as unknown as Projectile;
      fx.shot(f, g, iso, p, a.look!, 1.7);
      const at = iso(5, 3, 1);
      const b = g.getLocalBounds();
      // The body leads: it reaches past the true place, and the rest trails behind along the path.
      expect(b.x + b.width, a.id).toBeGreaterThan(at.x);
      expect(b.x, a.id).toBeLessThan(at.x - 0.3);
      expect(at.y, a.id).toBeGreaterThan(b.y);
      expect(at.y, a.id).toBeLessThan(b.y + b.height);
    }
  });

  it('keeps each great burst inside its true blast and clears it away', () => {
    for (const a of spells) {
      const ring = a.look?.impact?.ringM;
      if (!ring) continue;
      const fx = new SpellFx();
      fx.land(a.look!.spell!, 0, 0, ring, a.look!.palette);
      for (let i = 0; i < 12; i++) {
        fx.step(0.05);
        const [f, g] = [new Graphics(), new Graphics()];
        fx.draw(f, g, iso);
        expect(box(f).w / 2, a.id).toBeLessThanOrEqual(ring + 0.25);
      }
      fx.step(6);
      const [f, g] = [new Graphics(), new Graphics()];
      fx.draw(f, g, iso);
      expect(box(f).w + box(g).w, a.id).toBe(0);
    }
  });

  it('bends the air only for the great spells', () => {
    for (const a of spells) {
      const fx = new SpellFx();
      fx.land(a.look!.spell!, 0, 0, 2, a.look!.palette);
      fx.step(0.1);
      fx.draw(new Graphics(), new Graphics(), iso);
      const great = a.look!.spell === 'cataclysm' || a.look!.spell === 'celestial';
      expect(fx.airBends.length > 0, a.id).toBe(great);
    }
  });
});
