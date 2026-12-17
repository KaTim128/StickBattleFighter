import { describe, expect, it } from 'vitest';
import { DEFAULT_FRAMING, frameTargets, TOUCH_FRAMING } from '../../../src/camera/framing';

describe('touch framing (owner, 17/12/2026: wide Colosseum starts)', () => {
  it('pulls back further than the desktop framing for a far opponent, and leaves close fights alone', () => {
    const far = [{ x: 18, y: 0 }];
    const desk = frameTargets({ x: 0, y: 0 }, far, 2265, 945, DEFAULT_FRAMING);
    const touch = frameTargets({ x: 0, y: 0 }, far, 2265, 945, TOUCH_FRAMING);
    expect(touch.shortSideM).toBeGreaterThan(desk.shortSideM);
    expect(touch.framed).toBe(1);
    const near = [{ x: 3, y: 0 }];
    expect(frameTargets({ x: 0, y: 0 }, near, 2265, 945, TOUCH_FRAMING).shortSideM).toBe(
      frameTargets({ x: 0, y: 0 }, near, 2265, 945, DEFAULT_FRAMING).shortSideM,
    );
  });
});
