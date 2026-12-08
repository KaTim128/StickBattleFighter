import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '../../../src/input/bindings';
import { beamHintText } from '../../../src/interface/aim-hint';

/** Beam steering instructions (owner, 08/12/2026): the Tutorial only, named after the real ability, and worded for the platform. */
describe('beam steering hint text', () => {
  it('names the ability that is pouring, not a fixed "Fire Beam"', () => {
    expect(beamHintText('Thunder Circuit', false, DEFAULT_BINDINGS)).toMatch(/^Thunder Circuit: /);
    expect(beamHintText('Thunder Circuit', true, DEFAULT_BINDINGS)).toMatch(/^Thunder Circuit: /);
  });
  it('desktop names the player’s own keys; touch talks about the joystick and a swipe, never keys', () => {
    const desktop = beamHintText('Fire Beam', false, DEFAULT_BINDINGS);
    expect(desktop).toContain('sweep left');
    expect(desktop).toContain('sweep right');
    const touch = beamHintText('Fire Beam', true, DEFAULT_BINDINGS);
    expect(touch).toContain('joystick');
    expect(touch).not.toContain('sweep');
  });
});
