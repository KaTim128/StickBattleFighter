import { describe, expect, it } from 'vitest';
import { TUTORIAL_ZONE } from '../../../src/data/arenas/tutorial-zone';
import { footprint, PROP_KINDS } from '../../../src/data/objects/props';
import { THROW_PROPS } from '../../../src/data/objects/throw-damage';
import { TUTORIAL_YARD } from '../../../src/data/tutorial-fighter';

const box = (p: (typeof TUTORIAL_ZONE.props)[number]) => {
  const f = footprint(p);
  return { x0: p.x - f.w / 2, x1: p.x + f.w / 2, y0: p.y - f.d / 2, y1: p.y + f.d / 2 };
};

describe('the Tutorial Zone (owner, 18/12/2026)', () => {
  it('keeps the training yard id and size, so the menu, the tutorial and saved choices still find it, and is no longer greybox', () => {
    expect(TUTORIAL_ZONE.id).toBe('training-yard');
    expect(TUTORIAL_ZONE.name).toBe('Tutorial Zone');
    expect([TUTORIAL_ZONE.widthM, TUTORIAL_ZONE.heightM]).toEqual([30, 20]);
    expect(TUTORIAL_ZONE.greybox).toBe(false);
    expect(TUTORIAL_ZONE.music).toBeUndefined(); // SUP-22: the testing area stays silent
    expect(TUTORIAL_YARD.props.slice(0, TUTORIAL_ZONE.props.length)).toEqual(TUTORIAL_ZONE.props);
  });

  it('has themed pillars and blocks for cover and climbing, and light kit anyone can throw, each with throw damage', () => {
    const kinds = TUTORIAL_ZONE.props.map((p) => p.kind);
    expect(kinds.filter((k) => k === 'training-pillar').length).toBeGreaterThanOrEqual(4);
    expect(kinds.filter((k) => k === 'training-block').length).toBeGreaterThanOrEqual(4);
    const throwable = TUTORIAL_ZONE.props.filter((p) => PROP_KINDS[p.kind].throwable);
    expect(throwable.length).toBeGreaterThanOrEqual(10);
    for (const k of new Set(kinds)) expect(THROW_PROPS[k], k).toBeDefined();
    expect(PROP_KINDS['training-pillar'].carriable).toBe(true);
    expect(PROP_KINDS['training-block'].climbable).toBe(true);
  });

  it('every prop stands inside the walls, none overlaps another, and the sparring mat round the starts stays open', () => {
    const boxes = TUTORIAL_ZONE.props.map((p) => ({ p, b: box(p) }));
    for (const { p, b } of boxes) {
      expect(b.x0, p.kind).toBeGreaterThan(0.3);
      expect(b.y0, p.kind).toBeGreaterThan(0.3);
      expect(b.x1, p.kind).toBeLessThan(TUTORIAL_ZONE.widthM - 0.3);
      expect(b.y1, p.kind).toBeLessThan(TUTORIAL_ZONE.heightM - 0.3);
      const onMat = b.x1 > 9 && b.x0 < 21 && b.y1 > 5 && b.y0 < 15;
      expect(onMat, `${p.kind} at ${p.x},${p.y} is on the mat`).toBe(false);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!.b;
        const c = boxes[j]!.b;
        expect(
          a.x0 < c.x1 && c.x0 < a.x1 && a.y0 < c.y1 && c.y0 < a.y1,
          `${boxes[i]!.p.kind} overlaps ${boxes[j]!.p.kind}`,
        ).toBe(false);
      }
  });
});
