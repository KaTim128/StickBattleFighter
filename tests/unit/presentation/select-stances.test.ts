import { describe, expect, it } from 'vitest';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { actPose, stancePose } from '../../../src/animation/stance';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';
import { gunsAt } from '../../../src/data/presentation/select-acts';
import { SELECT_STANCES } from '../../../src/data/presentation/select-stances';

const playable = Object.values(BUILT_IN_LIBRARY.characters).filter(
  (c) => c.template !== undefined && c.capabilities.isPlayable && c.characterType === 'fighter',
);

/** Fighter select stances (owner, 13/11/2026: a unique 2.5D stance for every fighter). */
describe('select stances', () => {
  it('every playable fighter has its own stance, title and style', () => {
    expect(playable.length).toBeGreaterThanOrEqual(4);
    for (const c of playable) {
      const s = SELECT_STANCES[c.id];
      expect(s, c.id).toBeDefined();
      expect(s!.title.length).toBeGreaterThan(3);
      expect(s!.style.length).toBeGreaterThan(10);
    }
  });

  it('no two fighters share a stance or a silhouette', () => {
    const keys = playable.map((c) => {
      const s = SELECT_STANCES[c.id]!;
      return JSON.stringify([s.pelvis, s.leadFoot, s.rearFoot, s.lean, s.front, s.back]);
    });
    expect(new Set(keys).size).toBe(keys.length);
    // Distinct heights: the stalker crouches lowest, the mage stands tallest.
    const pelvis = (id: string) => SELECT_STANCES[id]!.pelvis;
    expect(pelvis('shroud')).toBeLessThan(pelvis('inferno'));
    expect(pelvis('necro')).toBeGreaterThan(pelvis('inferno'));
    expect(SELECT_STANCES.shroud!.lean).toBeLessThan(-25); // hunched
  });

  it("each stance fits its fighter's own rig: both feet on the floor, every limb within reach, breathing", () => {
    for (const c of playable) {
      const def = resolveCharacter(c.id, BUILT_IN_LIBRARY);
      const s = SELECT_STANCES[c.id]!;
      const leg = def.bones.thigh + def.bones.shin;
      for (const foot of [s.leadFoot, s.rearFoot])
        expect(Math.hypot(foot, s.pelvis + s.breath.pelvis), c.id).toBeLessThan(1);
      for (const k of [0, 0.5, 1]) {
        const sk = solveSkeleton(stancePose(s, def.bones, k), def.bones);
        for (const p of [sk.head, ...sk.armFront, ...sk.armBack, ...sk.legFront, ...sk.legBack])
          expect(Number.isFinite(p.x) && Number.isFinite(p.y), c.id).toBe(true);
        expect(Math.abs(sk.legFront[2].y - sk.legBack[2].y), `${c.id} feet level`).toBeLessThan(0.02 * leg);
      }
      const still = solveSkeleton(stancePose(s, def.bones, 0), def.bones).head.y;
      const breath = solveSkeleton(stancePose(s, def.bones, 1), def.bones).head.y;
      expect(Math.abs(breath - still), `${c.id} breathes`).toBeGreaterThan(0.002);
    }
  });

  it('every fighter turns 30-45 degrees towards the camera; Titan is larger with his hands on his hips', () => {
    for (const c of playable) {
      const t = SELECT_STANCES[c.id]!.turn;
      expect(Math.asin(t) * (180 / Math.PI), c.id).toBeGreaterThanOrEqual(29.9);
      expect(Math.asin(t) * (180 / Math.PI), c.id).toBeLessThanOrEqual(45.1);
    }
    const titan = SELECT_STANCES.rampage!;
    // Goliath and Gutrot stand as large as he does (owner, 26/12/2026, on Gutrot: "its not big enough in ratio").
    for (const c of playable)
      if (!['rampage', 'goliath', 'gutrot'].includes(c.id))
        expect(titan.scale).toBeGreaterThan(SELECT_STANCES[c.id]!.scale * 1.2);
    const def = resolveCharacter('rampage', BUILT_IN_LIBRARY);
    const sk = solveSkeleton(stancePose(titan, def.bones, 0), def.bones);
    for (const arm of [sk.armFront, sk.armBack]) {
      const hand = arm[2]!;
      const waistY = sk.pelvis.y + (sk.chest.y - sk.pelvis.y) * 0.15;
      expect(Math.abs(hand.y - waistY), 'hand at the waist').toBeLessThan(0.15);
      expect(Math.abs(hand.x - sk.pelvis.x), 'hand at the hip').toBeLessThan(0.2);
    }
    // Elbows thrown out to both sides of the body (owner preferred this look, 13/11/2026).
    expect(Math.sign(sk.armFront[1]!.x - sk.chest.x)).not.toBe(Math.sign(sk.armBack[1]!.x - sk.chest.x));
  });

  /** Owner, 25/12/2026: "they all look stiff ... some could have aura, some look cool, based on their character personality". */
  it('every playable fighter has a routine and an aura of its own, and it loops without a jump', () => {
    const routines = new Set<string>();
    for (const c of playable) {
      const def = resolveCharacter(c.id, BUILT_IN_LIBRARY);
      const s = SELECT_STANCES[c.id]!;
      expect(s.beats?.length ?? 0, c.id).toBeGreaterThanOrEqual(2);
      expect(s.fx?.length ?? 0, c.id).toBeGreaterThanOrEqual(1);
      routines.add(JSON.stringify([s.beats, s.fx]));
      const at = s.beats!.map((b) => b.at);
      expect(at, c.id).toEqual([...at].sort((a, b) => a - b));
      expect(Math.min(...at), c.id).toBeGreaterThan(0);
      expect(Math.max(...at), c.id).toBeLessThan(1);

      const flat = (phase: number): number[] => {
        const k = solveSkeleton(actPose(s, def.bones, 0, phase), def.bones);
        return [k.head, ...k.armFront, ...k.armBack, ...k.legFront, ...k.legBack].flatMap((q) => [q.x, q.y]);
      };
      let last = flat(0);
      for (let i = 1; i <= 120; i++) {
        const now = flat(i / 120);
        for (const [n, v] of now.entries()) {
          expect(Number.isFinite(v), c.id).toBe(true);
          // 40 ms of a loop: quicker than this is a jump, not a move.
          expect(Math.abs(v - last[n]!), `${c.id} jumps at ${i / 120}`).toBeLessThan(0.3);
        }
        last = now;
      }
      for (const [n, v] of flat(0).entries()) expect(v, `${c.id} ends where it began`).toBeCloseTo(last[n]!, 5);
    }
    expect(routines.size).toBe(playable.length);
  });

  /** Owner, 25/12/2026: "the back arm ... hands are spinning wrongly, make sure they are naturally positioned and moved". */
  it('no arm swings round behind the body or whips about: a hand raised behind has its elbow out', () => {
    const wrong: string[] = [];
    for (const c of playable) {
      const def = resolveCharacter(c.id, BUILT_IN_LIBRARY);
      const s = SELECT_STANCES[c.id]!;
      const arm = def.bones.upperArm + def.bones.foreArm;
      let last = actPose(s, def.bones, 0, 0);
      for (let i = 1; i <= 240; i++) {
        const pose = actPose(s, def.bones, 0, i / 240);
        const sk = solveSkeleton(pose, def.bones);
        const [shoulder, , hand] = sk.armBack;
        const raisedBehind = (hand.x - shoulder.x) / arm < -0.2 && (hand.y - shoulder.y) / arm < 0.4;
        // Raised behind him is right only with the elbow out and the forearm going up, never folded back down.
        if (raisedBehind && pose.armBack.bend > 0) wrong.push(`${c.id} behind ${i}`);
        for (const side of ['armFront', 'armBack'] as const) {
          // 20 ms of the loop: a forearm turning faster than 700 degrees a second is a spin, not a move.
          const turned = pose[side].root + pose[side].bend - last[side].root - last[side].bend;
          if (Math.abs(turned) > (14 * Math.PI) / 180) wrong.push(`${c.id} ${side} whips ${i}`);
        }
        last = pose;
      }
    }
    expect(wrong).toEqual([]);
  });

  it("DX07's pistols spin whole turns, so they end as they began, and flash only while a shot goes off", () => {
    const play = SELECT_STANCES.gunsmith!.guns!;
    for (const phase of [0, 1])
      expect(gunsAt(play, phase)).toEqual({ spin: { near: 0, far: 0 }, flash: { near: 0, far: 0 } });
    for (const s of play.spins) {
      expect(Number.isInteger(s.near) && Number.isInteger(s.far)).toBe(true);
      expect(Math.abs(gunsAt(play, (s.from + s.to) / 2).spin.near)).toBeGreaterThan(1);
    }
    for (const s of play.shots) {
      const { flash } = gunsAt(play, s.at);
      expect(flash.near > 0).toBe(s.near === true);
      expect(flash.far > 0).toBe(s.far === true);
    }
  });
});
