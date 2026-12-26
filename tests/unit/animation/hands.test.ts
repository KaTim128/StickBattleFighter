import { describe, expect, it } from 'vitest';
import { ABILITY_KITS } from '../../../src/abilities/kits';
import { abilityPose } from '../../../src/animation/ability-poses';
import { CLIPS } from '../../../src/animation/clips';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { CASTS, castHands, stanceHands } from '../../../src/animation/hands';
import { blendPose, type Pose } from '../../../src/animation/skeleton';
import { BUILT_IN_LIBRARY } from '../../../src/characters/library';
import { resolveCharacter } from '../../../src/characters/resolve';

const bones = resolveCharacter('kenshiro', BUILT_IN_LIBRARY).bones;
const struck = (id: string): Partial<Pose> => {
  const clip = CLIPS[id];
  if (clip?.kind !== 'strike') throw new Error(`${id} is no strike`);
  return clip.strike;
};

describe('what hands do (owner, 26/12/2026: fingers "based on whether they are holding a weapon or punching or karate chopping")', () => {
  it('punches land with a fist, chops with a flat hand, palm strikes with the palm, claws hooked', () => {
    expect(struck('inferno.cross')).toMatchObject({ handBack: 'fist' });
    expect(struck('goliath.jab')).toMatchObject({ handFront: 'fist' });
    expect(Object.values(struck('vexoris.knife-hand'))).toContain('chop');
    expect(Object.values(struck('vesper.claw-swipe'))).toContain('claw');
  });

  it('a hand is a fist only for a punch or in a real guard; everyone else stands with easy or open hands (owner, 26/12/2026)', () => {
    const guards = ['boxer', 'taekwondo', 'heavyweight', 'bruiser', 'fourarm', 'karate', 'shade'];
    const styles = Object.values(BUILT_IN_LIBRARY.animation).map((a) => idleStyleFor([a.states.Idle].flat()[0]));
    for (const style of new Set(styles)) {
      const { handFront, handBack } = stanceHands(style);
      expect([handFront, handBack].includes('fist'), style).toBe(guards.includes(style));
    }
    expect(struck('goliath.jab')).toMatchObject({ handFront: 'fist', handBack: 'fist' });
    // A cast that throws no blow leaves them easy.
    expect(castHands('unshakableStance', 'windup')).toEqual({ handFront: 'loose', handBack: 'loose' });
    expect(castHands('wreckingFist', 'recovery').handFront).toBe('fist');
  });

  it('the shape goes to the hand that reaches the opponent', () => {
    // Aerion throws his far arm back as his near palm lands.
    expect(struck('aerion.palm').handFront).toBe('palm');
    expect(struck('aerion.palm').handBack).toBeUndefined();
  });

  it('every hand in the cast table belongs to an ability of the game', () => {
    const ids = new Set(
      Object.values(ABILITY_KITS).flatMap((kit) =>
        Object.values(kit).flatMap((a) => (a && typeof a === 'object' && 'id' in a ? [a.id] : [])),
      ),
    );
    expect(Object.keys(CASTS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('a stance, a cast and a blend all say what the hands do', () => {
    const idle = idlePose(0, bones, 'boxer');
    expect(idle.handFront).toBe('fist');
    const push = abilityPose(idle, 'waterCannon', 'recovery', 0.2, false);
    expect(push.handFront).toBe('palm');
    expect(blendPose(idle, push, 0.2).handFront).toBe('fist');
    expect(blendPose(idle, push, 0.8).handFront).toBe('palm');
  });

  it('Reson points two fingers at his opponent in his stance (owner, 26/12/2026)', () => {
    expect(stanceHands('sonic')).toEqual({ handFront: 'point', handBack: 'loose' });
  });
});
