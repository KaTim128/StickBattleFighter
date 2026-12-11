import { describe, expect, it } from 'vitest';
import { PARKOUR_CAMERA, ParkourCamera, parkourSituation, stepBlend } from '../../../src/camera/parkour-camera';

const PADS = [
  { x: 0, y: 0, w: 4, d: 4 },
  { x: 6, y: 0, w: 2, d: 2 },
];

describe('parkour camera situations', () => {
  it('is normal in the middle of a pad, framed at an edge with a pad across the gap, and in the air or over the pit', () => {
    expect(parkourSituation(PADS, { x: 0, y: 0 }, false)).toBe('none');
    expect(parkourSituation(PADS, { x: 1.6, y: 0 }, false)).toBe('ledge');
    expect(parkourSituation(PADS, { x: 3, y: 0 }, false)).toBe('gap');
    expect(parkourSituation(PADS, { x: 0, y: 0 }, true)).toBe('airborne');
  });

  it('ignores an edge with nothing across it', () => {
    expect(parkourSituation([PADS[0]!], { x: 1.6, y: 0 }, false)).toBe('none');
  });
});

describe('parkour camera blend', () => {
  it('settles in 0.3 to 0.5 s in both directions', () => {
    const run = (target: number, from: number, s: number, settle: number) => {
      let w = from;
      for (let i = 0; i < Math.round(s * 60); i++) w = stepBlend(w, target, 1 / 60, settle);
      return w;
    };
    expect(PARKOUR_CAMERA.blendInS).toBeGreaterThanOrEqual(0.3);
    expect(PARKOUR_CAMERA.blendInS).toBeLessThanOrEqual(0.5);
    expect(PARKOUR_CAMERA.blendOutS).toBeGreaterThanOrEqual(0.3);
    expect(PARKOUR_CAMERA.blendOutS).toBeLessThanOrEqual(0.5);
    expect(run(1, 0, PARKOUR_CAMERA.blendInS, PARKOUR_CAMERA.blendInS)).toBeGreaterThan(0.94);
    expect(run(1, 0, 0.1, PARKOUR_CAMERA.blendInS)).toBeLessThan(0.6); // eased, not a cut
    expect(run(0, 1, PARKOUR_CAMERA.blendOutS, PARKOUR_CAMERA.blendOutS)).toBeLessThan(0.06);
  });

  it('pulls back by 20 to 30 percent and looks ahead by the travel, never beyond the cap', () => {
    expect(PARKOUR_CAMERA.pullback).toBeGreaterThanOrEqual(0.2);
    expect(PARKOUR_CAMERA.pullback).toBeLessThanOrEqual(0.3);
    const cam = new ParkourCamera();
    let adj = cam.update(PADS, { x: 0, y: 0 }, { x: 0, y: 0 }, false, 1 / 60);
    expect(adj.zoomFactor).toBe(1); // nothing to read: the normal camera
    expect(adj.look).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < 90; i++) adj = cam.update(PADS, { x: 1.6, y: 0 }, { x: 12, y: 0 }, true, 1 / 60);
    expect(adj.zoomFactor).toBeCloseTo(1 + PARKOUR_CAMERA.pullback, 2);
    expect(adj.look.x).toBeCloseTo(PARKOUR_CAMERA.lookAheadMaxM, 1); // 12 m/s would be 6 m: capped
    expect(adj.look.y).toBeCloseTo(0, 5);
  });

  it('eases back to normal framing on a pad', () => {
    const cam = new ParkourCamera();
    let adj = cam.update(PADS, { x: 1.6, y: 0 }, { x: 4, y: 0 }, true, 1 / 60);
    for (let i = 0; i < 20; i++) adj = cam.update(PADS, { x: 1.6, y: 0 }, { x: 4, y: 0 }, true, 1 / 60);
    expect(adj.weight).toBeGreaterThan(0.3);
    for (let i = 0; i < 60; i++) adj = cam.update(PADS, { x: 0, y: 0 }, { x: 0, y: 0 }, false, 1 / 60);
    expect(adj.zoomFactor).toBeCloseTo(1, 2);
    expect(Math.hypot(adj.look.x, adj.look.y)).toBeLessThan(0.05);
  });
});
