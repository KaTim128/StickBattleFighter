import { describe, expect, it } from 'vitest';
import type { ClimbSurface } from '../../../src/physics/climbing';
import { COYOTE_S, canStartJump, type HopState, stepHop } from '../../../src/physics/movement';
import { ledgeVaultTop, PARKOUR_MOVEMENT, stepJumpBuffer } from '../../../src/physics/parkour-movement';

const STEP = 1 / 60;
const TUNING = { jumpSpeedMps: 6.5, hopGravityMps2: 20 };

/** Jump from the ground and fly until landing; returns the apex and the airtime. */
function flight(fallFactor: number): { apexM: number; airS: number } {
  let hop: HopState = { heightM: 0, verticalSpeedMps: 0 };
  let apexM = 0;
  let airS = 0;
  hop = stepHop(hop, true, TUNING, STEP, fallFactor);
  for (let i = 0; i < 600; i++) {
    airS += STEP;
    apexM = Math.max(apexM, hop.heightM);
    hop = stepHop(hop, false, TUNING, STEP, fallFactor);
    if (hop.heightM === 0 && hop.verticalSpeedMps === 0) break;
  }
  return { apexM, airS };
}

describe('parkour jump physics', () => {
  it('uses the shared 0.12 s coyote time', () => {
    expect(COYOTE_S).toBe(0.12);
    // Stepping off an edge: still able to jump 0.1 s later, not 0.2 s later.
    let hop: HopState = { heightM: 2, verticalSpeedMps: 0 }; // the floor under the feet just ended
    hop = stepHop(hop, false, TUNING, STEP);
    expect(canStartJump(hop)).toBe(true);
    for (let i = 0; i < 6; i++) hop = stepHop(hop, false, TUNING, STEP);
    expect(canStartJump(hop)).toBe(true);
    for (let i = 0; i < 6; i++) hop = stepHop(hop, false, TUNING, STEP);
    expect(canStartJump(hop)).toBe(false);
  });

  it('falls 1.35x faster after the apex without changing the jump height', () => {
    expect(PARKOUR_MOVEMENT.fallGravityFactor).toBe(1.35);
    const normal = flight(1);
    const snappy = flight(PARKOUR_MOVEMENT.fallGravityFactor);
    expect(snappy.apexM).toBeCloseTo(normal.apexM, 1);
    expect(snappy.airS).toBeLessThan(normal.airS);
    // Rise time is the same; the fall takes 1/sqrt(1.35) as long.
    const rise = TUNING.jumpSpeedMps / TUNING.hopGravityMps2;
    const fallNormal = normal.airS - rise;
    const fallSnappy = snappy.airS - rise;
    expect(fallSnappy / fallNormal).toBeCloseTo(1 / Math.sqrt(1.35), 1);
  });
});

describe('jump buffer (0.10 s)', () => {
  it('remembers a press made while a jump is impossible and fires when it becomes possible', () => {
    expect(PARKOUR_MOVEMENT.jumpBufferS).toBe(0.1);
    let b = stepJumpBuffer(0, true, false, STEP);
    expect(b.fire).toBe(false);
    for (let i = 0; i < 4; i++) b = stepJumpBuffer(b.bufferS, false, false, STEP);
    b = stepJumpBuffer(b.bufferS, false, true, STEP); // lands ~0.08 s after the press
    expect(b.fire).toBe(true);
    expect(b.bufferS).toBe(0);
  });

  it('forgets a press older than 0.10 s', () => {
    let b = stepJumpBuffer(0, true, false, STEP);
    for (let i = 0; i < 8; i++) b = stepJumpBuffer(b.bufferS, false, false, STEP); // 0.133 s
    expect(stepJumpBuffer(b.bufferS, false, true, STEP).fire).toBe(false);
  });

  it('fires at once when the jump is possible', () => {
    expect(stepJumpBuffer(0, true, true, STEP).fire).toBe(true);
  });
});

describe('forgiving ledge vault', () => {
  const pad = (topM: number): ClimbSurface => ({ x0: 0, y0: -2, x1: 4, y1: 2, topM });
  const toward = { x: 3, y: 0 };

  it('lifts feet that reach the upper part of the edge, moving into it', () => {
    // A 1 m platform: the upper 18% is 0.82–1.0 m.
    expect(ledgeVaultTop([pad(1)], { x: -0.4, y: 0, heightM: 0.9 }, toward, 0.3)).toBe(1);
    expect(ledgeVaultTop([pad(1)], { x: -0.4, y: 0, heightM: 0.7 }, toward, 0.3)).toBeNull();
  });

  it('keeps a minimum window on low platforms', () => {
    expect(ledgeVaultTop([pad(0.4)], { x: -0.4, y: 0, heightM: 0.3 }, toward, 0.3)).toBe(0.4);
    expect(ledgeVaultTop([pad(0.4)], { x: -0.4, y: 0, heightM: 0.2 }, toward, 0.3)).toBeNull();
  });

  it('needs the fighter to be at the edge and moving into it', () => {
    expect(ledgeVaultTop([pad(1)], { x: -1.5, y: 0, heightM: 0.9 }, toward, 0.3)).toBeNull();
    expect(ledgeVaultTop([pad(1)], { x: -0.4, y: 0, heightM: 0.9 }, { x: -3, y: 0 }, 0.3)).toBeNull();
    expect(ledgeVaultTop([pad(1)], { x: -0.4, y: 0, heightM: 0.9 }, { x: 0.2, y: 0 }, 0.3)).toBeNull();
    // Already above the top, or already over it: nothing to do.
    expect(ledgeVaultTop([pad(1)], { x: -0.4, y: 0, heightM: 1.1 }, toward, 0.3)).toBeNull();
    expect(ledgeVaultTop([pad(1)], { x: 1, y: 0, heightM: 0.9 }, toward, 0.3)).toBeNull();
  });
});
