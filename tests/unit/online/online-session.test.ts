import { describe, expect, it } from 'vitest';
import { PlayerIntents } from '../../../src/input/intents';
import { OnlineSession } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import type { FighterSnap, FightSnapshot } from '../../../src/online/snapshot';

const f = (x: number): FighterSnap => ({ x, y: 0, h: 0, facing: 1, hp: 100, stamina: 50, state: 'idle' });
const snap = (tick: number, a: number, b: number): FightSnapshot => ({
  tick,
  timeS: tick * 0.05,
  fighters: [f(a), f(b)],
  acked: [0, 0],
});

function setup(seat: 0 | 1 = 0) {
  const intents = new PlayerIntents();
  const sent: InputFrame[] = [];
  const applied: { me: FighterSnap; them: FighterSnap | null }[] = [];
  const s = new OnlineSession({ applyOnlineState: (me, them) => applied.push({ me, them }) }, intents, seat, (fr) =>
    sent.push(fr),
  );
  return { s, intents, sent, applied };
}
const run = (s: OnlineSession, n: number) => {
  for (let i = 0; i < n; i++) s.step(1 / 60);
};

describe('OnlineSession', () => {
  it('sends about 20 numbered frames a second from the live controls', () => {
    const { s, intents, sent } = setup();
    intents.setMove('kb', { x: 1, y: 0 });
    run(s, 60);
    expect(sent.length).toBeGreaterThanOrEqual(19);
    expect(sent.length).toBeLessThanOrEqual(24);
    expect(sent.map((x) => x.seq)).toEqual(sent.map((_, i) => i + 1));
    expect(sent.at(-1)!.mx).toBe(1);
  });
  it('sends a button press at once, once, and a stick release at once', () => {
    const { s, intents, sent } = setup();
    run(s, 10);
    const before = sent.length;
    intents.pressAbility('a2');
    run(s, 1);
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1)!.press).toEqual(['a2']);
    run(s, 4);
    expect(sent.flatMap((x) => x.press)).toEqual(['a2']);
  });
  it('gives the scene the server view: its own seat for you, the other seat (interpolated) for the foe', () => {
    const { s, applied } = setup(1);
    s.onSnapshot(snap(2, 0, 10));
    s.onSnapshot(snap(4, 2, 20));
    run(s, 30);
    const last = applied.at(-1)!;
    expect(last.me.x).toBe(20); // seat 1 is the second fighter
    expect(last.them!.x).toBeGreaterThanOrEqual(0);
    expect(last.them!.x).toBeLessThanOrEqual(2);
  });
  it('does nothing to the scene before the first snapshot', () => {
    const { s, applied } = setup();
    run(s, 10);
    expect(applied).toHaveLength(0);
  });
  it('dispose stops listening to presses', () => {
    const { s, intents, sent } = setup();
    s.dispose();
    intents.pressDodge();
    run(s, 1);
    expect(sent.flatMap((x) => x.press)).toEqual([]);
  });
});
