import { Graphics } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { drawInkBeam, drawInkMark, INK_MARK_S, type InkMark, type InkMarkKind } from '../../../src/vfx/ink-strokes';

const project = (x: number, y: number, z = 0) => ({ x, y: y - z });
const mark = (kind: InkMarkKind, ageS: number): InkMark => ({
  kind,
  x: 0,
  y: 0,
  dirX: 1,
  dirY: 0,
  r: 3,
  side: 1,
  ageS,
});

describe('ink blows are clean brush strokes (owner, 25/12/2026)', () => {
  it('every blow is made of a few shapes, keeps to its own reach and is the same every time it is drawn', () => {
    for (const kind of Object.keys(INK_MARK_S) as InkMarkKind[])
      for (const k of [0.1, 0.4, 0.8]) {
        const once = [new Graphics(), new Graphics()] as const;
        const again = [new Graphics(), new Graphics()] as const;
        drawInkMark(...once, project, mark(kind, INK_MARK_S[kind] * k));
        drawInkMark(...again, project, mark(kind, INK_MARK_S[kind] * k));
        for (const i of [0, 1] as const) {
          expect(once[i].context.instructions.length, kind).toBeLessThan(110);
          const [a, b] = [once[i].getLocalBounds(), again[i].getLocalBounds()];
          expect([a.x, a.y, a.width, a.height], kind).toEqual([b.x, b.y, b.width, b.height]);
          expect(Number.isFinite(a.width + a.height), kind).toBe(true);
          expect(a.width, `${kind} stays inside its reach`).toBeLessThan(3 * 2 * 1.75);
        }
      }
  });

  it('thorns stand where their own feet are, so the far side of the ring is behind the fighters and the near side before them', () => {
    for (const kind of ['slam', 'wake'] as const) {
      const feet: { x: number; y: number }[] = [];
      const air = new Graphics();
      drawInkMark(new Graphics(), air, project, mark(kind, INK_MARK_S[kind] * 0.45), (x, y) => {
        feet.push({ x, y });
        return new Graphics();
      });
      expect(air.context.instructions.length, 'nothing is drawn flat over everyone').toBe(0);
      expect(
        feet.some((f) => f.x + f.y < -1),
        `${kind}: some behind`,
      ).toBe(true);
      expect(
        feet.some((f) => f.x + f.y > 1),
        `${kind}: some in front`,
      ).toBe(true);
    }
  });

  it('the breath is one tight beam: no wider than its own width except where it strikes', () => {
    const g = new Graphics();
    const inside = new Graphics();
    drawInkBeam(g, inside, { x: 0, y: 0 }, 0.5, { x: 6, y: 0 }, 0.7, 1, 1.3);
    const b = g.getLocalBounds();
    expect(b.height).toBeLessThan(0.7 * 4.2);
    // It leaves the throat behind the beast's head and only comes in front of it at the lips.
    expect(b.x).toBeGreaterThan(0.4);
    const deep = inside.getLocalBounds();
    expect(deep.x).toBeGreaterThan(-0.1);
    expect(deep.x + deep.width).toBeLessThan(0.75);
    expect(deep.height, 'narrow enough to pass between the jaws').toBeLessThan(0.7 * 0.75);
  });
});
