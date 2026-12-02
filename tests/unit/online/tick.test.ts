import { describe, expect, it } from 'vitest';
import { FrameBatcher, MAX_CATCH_UP_STEPS, SERVER_TICK_HZ, SERVER_TICK_S, TickClock } from '../../../src/online/tick';

describe('server tick pacing', () => {
  it('runs between 20 and 30 ticks per second', () => {
    expect(SERVER_TICK_HZ).toBeGreaterThanOrEqual(20);
    expect(SERVER_TICK_HZ).toBeLessThanOrEqual(30);
  });
  it('turns one second into exactly the tick rate, however the time is sliced', () => {
    const c = new TickClock();
    let steps = 0;
    for (let i = 0; i < 100; i++) steps += c.advance(0.01);
    expect(steps).toBe(SERVER_TICK_HZ);
  });
  it('never replays a long stall as a burst', () => {
    expect(new TickClock().advance(10)).toBe(MAX_CATCH_UP_STEPS);
    expect(new TickClock().advance(SERVER_TICK_S * 0.5)).toBe(0);
  });
});

describe('FrameBatcher', () => {
  it('sends one frame per recipient per flush, and nothing when idle', () => {
    const b = new FrameBatcher<number>();
    b.add('a', 1);
    b.add('a', 2);
    b.add('b', 3);
    const out = b.flush();
    expect(out.size).toBe(2);
    expect(JSON.parse(out.get('a')!)).toEqual({ t: 'batch', events: [1, 2] });
    expect(b.flush().size).toBe(0);
  });
});
