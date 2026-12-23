import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { idlePose, idleStyleFor } from '../../../src/animation/greybox-motion';
import { solveSkeleton } from '../../../src/animation/skeleton';
import { loadCharacter } from '../../../src/characters/load';
import { clipToOutline, drawBodyNet, netOutline } from '../../../src/rendering/body-net';

/** Owner (23/12/2026): the net covers the whole body and follows it, not just the feet. */
describe('net over the body', () => {
  const def = loadCharacter('kahrok').def;
  const pose = idlePose(0, def.bones, idleStyleFor(undefined));
  const s = solveSkeleton(pose, def.bones);
  const bounds = (form: number, skeleton = s) => {
    const g = new Graphics();
    drawBodyNet(g, skeleton, def.bones.headRadius, def.look.limbWidthM, form);
    return g.getLocalBounds();
  };

  it('reaches from above the head to below the feet', () => {
    const b = bounds(1);
    expect(b.minY).toBeLessThan(s.head.y - def.bones.headRadius);
    expect(b.maxY).toBeGreaterThan(Math.max(s.legBack[2].y, s.legFront[2].y));
  });

  it('settles from the head downward', () => {
    expect(bounds(0.4).maxY).toBeLessThan(s.legFront[2].y);
  });

  it('moves with the limbs', () => {
    const reaching = solveSkeleton({ ...pose, armFront: { root: Math.PI / 2, bend: 0 } }, def.bones);
    expect(bounds(1, reaching).maxX).toBeGreaterThan(bounds(1).maxX + 0.1);
  });

  it('keeps every cord inside its outline', () => {
    const square = netOutline([{ at: { x: 0, y: 0 }, r: 1 }]);
    const [a, b] = clipToOutline({ x: -5, y: 0 }, { x: 1, y: 0 }, square)!;
    expect(a.x).toBeCloseTo(-1);
    expect(b.x).toBeCloseTo(1);
    expect(clipToOutline({ x: -5, y: 3 }, { x: 1, y: 0 }, square)).toBeNull();
  });
});
