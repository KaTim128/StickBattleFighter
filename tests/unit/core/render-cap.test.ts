import { describe, expect, it } from 'vitest';
import { type FrameScheduler, GameLoop } from '../../../src/core/game-loop';

/** One second of display frames at `refreshHz`: how many are drawn and how many simulation steps run. */
function oneSecond(refreshHz: number, maxRenderHz: number): { frames: number; steps: number } {
  let next: ((t: number) => void) | null = null;
  const scheduler: FrameScheduler = {
    request: (cb) => {
      next = cb;
      return 1;
    },
    cancel: () => {},
  };
  let frames = 0;
  let steps = 0;
  const loop = new GameLoop({ update: () => steps++, render: () => frames++ }, undefined, scheduler);
  loop.maxRenderHz = maxRenderHz;
  loop.start();
  for (let i = 0; i < refreshHz; i++) (next as unknown as (t: number) => void)((i * 1000) / refreshHz);
  return { frames, steps };
}

describe('frame cap (TD-370)', () => {
  it('draws about 60 frames a second on 90 and 120 Hz screens, and every frame on 60 Hz', () => {
    expect(oneSecond(120, 60).frames).toBe(60);
    expect(oneSecond(90, 60).frames).toBeGreaterThanOrEqual(58);
    expect(oneSecond(90, 60).frames).toBeLessThanOrEqual(62);
    expect(oneSecond(60, 60).frames).toBe(60);
  });

  it('leaves the simulation alone, and draws every frame when uncapped', () => {
    expect(Math.abs(oneSecond(120, 60).steps - oneSecond(120, Number.POSITIVE_INFINITY).steps)).toBe(0);
    expect(oneSecond(120, Number.POSITIVE_INFINITY).frames).toBe(120);
  });

  it('a slow pace behind a menu ends with the menu: the next display frame is drawn', () => {
    let next: ((t: number) => void) | null = null;
    let frames = 0;
    const loop = new GameLoop({ update: () => {}, render: () => frames++ }, undefined, {
      request: (cb) => {
        next = cb;
        return 1;
      },
      cancel: () => {},
    });
    const tick = (t: number) => (next as unknown as (t: number) => void)(t);
    loop.maxRenderHz = 8;
    loop.start();
    for (let t = 0; t <= 96; t += 16) tick(t);
    expect(frames).toBe(1);
    loop.maxRenderHz = 60;
    tick(112);
    expect(frames).toBe(2);
  });
});
