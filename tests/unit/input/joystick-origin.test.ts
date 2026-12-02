import { describe, expect, it } from 'vitest';
import { joystickOrigin, STICK_ZONE } from '../../../src/input/touch-controls';

describe('floating joystick placement (owner, 01/12/2026)', () => {
  it('appears under the finger when there is room', () => {
    expect(joystickOrigin(200, 180, 844, 390)).toEqual({ x: 200, y: 180 });
  });

  it('is kept fully on screen for a touch at any edge, so the whole ring and its travel are reachable', () => {
    const r = 56 + 6;
    expect(joystickOrigin(2, 190, 844, 390)).toEqual({ x: r, y: 190 });
    expect(joystickOrigin(100, 1, 844, 390)).toEqual({ x: 100, y: r });
    expect(joystickOrigin(100, 389, 844, 390)).toEqual({ x: 100, y: 390 - r });
    expect(joystickOrigin(843, 389, 844, 390)).toEqual({ x: 844 - r, y: 390 - r });
  });

  it('on a screen too small for the ring it centres instead of leaving the screen', () => {
    expect(joystickOrigin(10, 10, 100, 100)).toEqual({ x: 50, y: 50 });
  });

  it('owns the left half of the screen', () => {
    expect(STICK_ZONE).toBe(0.5);
  });
});

describe('touch stick running (owner, 02/12/2026)', () => {
  it('runs only once the finger is dragged past the ring, with a little hysteresis', async () => {
    const { stickRuns } = await import('../../../src/input/touch-controls');
    expect(stickRuns(50, 56, false)).toBe(false); // inside the ring: walking
    expect(stickRuns(60, 56, false)).toBe(false); // just past the rim: still walking
    expect(stickRuns(80, 56, false)).toBe(true); // well past the ring: running
    expect(stickRuns(60, 56, true)).toBe(true); // stays running near the rim
    expect(stickRuns(50, 56, true)).toBe(false); // back inside: walking again
  });
});

describe('hold-and-drag aiming on an ability button (owner plan D4, 02/12/2026)', () => {
  it('a small wobble is not a drag; a real drag aims in its own direction, full strength at the ring', async () => {
    const { dragAim, DRAG_START_PX } = await import('../../../src/input/touch-controls');
    expect(dragAim(DRAG_START_PX - 1, 0, 56).active).toBe(false);
    const a = dragAim(28, 0, 56);
    expect(a.active).toBe(true);
    expect(a.move.x).toBeCloseTo(0.5, 2);
    expect(a.move.y).toBeCloseTo(0, 5);
    const b = dragAim(0, -200, 56);
    expect(b.move.y).toBeCloseTo(-1, 5); // clamped to the ring
  });
});
