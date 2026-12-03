import { describe, expect, it } from 'vitest';
import { PlayerIntents } from '../../../src/input/intents';
import { OnlineSession, type OnlineView } from '../../../src/online/online-session';
import type { InputFrame } from '../../../src/online/protocol';
import type { FighterSnap, FightSnapshot } from '../../../src/online/snapshot';

const f = (x: number, stamina = 50): FighterSnap => ({ x, y: 0, h: 0, facing: 1, hp: 100, stamina, state: 'idle' });
const snap = (tick: number, a: number, b: number, acked: [number, number] = [0, 0]): FightSnapshot => ({
  tick,
  timeS: tick * 0.05,
  fighters: [f(a, 40), f(b, 60)],
  acked,
});
const frame = (seq: number, extra: Partial<InputFrame> = {}): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press: [],
  ...extra,
});

function setup(seat: 0 | 1 = 0) {
  const intents = new PlayerIntents();
  const foe = new PlayerIntents();
  const sent: InputFrame[] = [];
  const applied: OnlineView[] = [];
  const s = new OnlineSession({ applyOnlineState: (v) => applied.push(v) }, intents, [foe], seat, (fr) =>
    sent.push(fr),
  );
  return { s, intents, foe, sent, applied };
}
const run = (s: OnlineSession, n: number) => {
  for (let i = 0; i < n; i++) s.step(1 / 60);
};

describe('OnlineSession', () => {
  it('sends numbered frames: a change at once, then only a 4 per second heartbeat while nothing changes (was a steady 20)', () => {
    const { s, intents, sent } = setup();
    intents.setMove('kb', { x: 1, y: 0 });
    run(s, 60);
    expect(sent.length).toBeGreaterThanOrEqual(4);
    expect(sent.length).toBeLessThanOrEqual(6);
    expect(sent.map((x) => x.seq)).toEqual(sent.map((_, i) => i + 1));
    expect(sent.at(-1)!.mx).toBe(1);
  });
  it('a moving thumb sends at most 20 frames a second, and tiny wobble sends nothing', () => {
    const { s, intents, sent } = setup();
    run(s, 15);
    const before = sent.length;
    for (let i = 0; i < 60; i++) {
      intents.setMove('stick', { x: Math.cos(i / 10), y: Math.sin(i / 10) });
      s.step(1 / 60);
    }
    expect(sent.length - before).toBeLessThanOrEqual(21);
    const still = sent.length;
    for (let i = 0; i < 14; i++) {
      intents.setMove('stick', { x: 0.5 + (i % 2) * 0.004, y: 0 });
      s.step(1 / 60);
    }
    expect(sent.length - still).toBeLessThanOrEqual(1); // one frame for the move to 0.5, none for the wobble
  });
  it('sends a button press at once, once', () => {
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
  it('a melee tap shorter than one frame is still sent (as a melee press), and a held melee is sent at once', () => {
    const { s, intents, sent } = setup();
    run(s, 10);
    intents.pressMelee(); // down and up before the next step
    run(s, 1);
    expect(sent.at(-1)!.press).toEqual(['melee']);
    intents.meleePress();
    run(s, 1);
    expect(sent.at(-1)!.melee).toBe(true);
    expect(sent.at(-1)!.press).toEqual([]);
  });
  it("plays the opponent's relayed frames through its controls, each once", () => {
    const { s, foe } = setup();
    s.onSnapshot(snap(1, 0, 5), [frame(1, { mx: 1 }), frame(2, { mx: 1, press: ['a1'] })]);
    expect(foe.move.x).toBe(1);
    expect(foe.consumeAbility()).toBe('a1');
    s.onSnapshot(snap(1, 0, 5), [frame(2, { press: ['a1'] })]); // duplicate snapshot
    s.onSnapshot(snap(2, 0, 5), [frame(2, { press: ['a1'] })]); // a repeated frame in a new snapshot
    expect(foe.consumeAbility()).toBeNull();
  });
  it('gives the scene its own seat for you and the other seat for the foe, flagging a fresh snapshot once', () => {
    const { s, applied } = setup(1);
    s.onSnapshot(snap(2, 0, 10));
    run(s, 2);
    expect(applied[0]!.me.x).toBe(10); // seat 1 is the second fighter
    expect(applied[0]!.others[0]!.x).toBe(0);
    expect(applied.map((v) => v.fresh)).toEqual([true, false]);
  });
  it('takes your stamina from the server only once it has applied every frame you sent', () => {
    const { s, intents, applied } = setup(0);
    intents.pressDodge();
    run(s, 1); // frame 1 sent
    s.onSnapshot(snap(1, 0, 0, [0, 0]));
    run(s, 1);
    expect(applied.at(-1)!.meStamina).toBeNull();
    s.onSnapshot(snap(2, 0, 0, [1, 0]));
    run(s, 1);
    expect(applied.at(-1)!.meStamina).toBe(40);
  });
  it('does nothing to the scene before the first snapshot', () => {
    const { s, applied } = setup();
    run(s, 10);
    expect(applied).toHaveLength(0);
  });
  it('dispose stops listening to presses and lets go of the opponent', () => {
    const { s, intents, foe, sent } = setup();
    s.onSnapshot(snap(1, 0, 0), [frame(1, { mx: 1 })]);
    s.dispose();
    intents.pressDodge();
    run(s, 1);
    expect(sent.flatMap((x) => x.press)).toEqual([]);
    expect(foe.move.x).toBe(0);
  });

  it('measures the round trip from when a frame was sent to when the server acknowledged it, and widens the lag zone to match', () => {
    const { s, intents, sent, applied } = setup();
    intents.setMove('kb', { x: 1, y: 0 });
    run(s, 6); // a frame goes out at once
    const first = sent[0]!.seq;
    run(s, 24); // 0.4 s pass before the server's answer to it arrives
    s.onSnapshot(snap(1, 0, 5, [first, 0]));
    run(s, 1);
    expect(applied.at(-1)!.deadzoneM).toBeGreaterThan(1.8);
    expect(applied.at(-1)!.deadzoneM).toBeLessThanOrEqual(2.4);
  });
});
