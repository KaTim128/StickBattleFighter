import { describe, expect, it } from 'vitest';
import { PlayerIntents } from '../../../src/input/intents';
import { NetInput } from '../../../src/online/net-input';
import { type InputFrame, parseClientMessage } from '../../../src/online/protocol';

const frame = (seq: number, over: Partial<InputFrame> = {}): InputFrame => ({
  seq,
  mx: 0,
  my: 0,
  melee: false,
  sprint: false,
  press: [],
  ...over,
});

describe('NetInput', () => {
  it('sets held state and fires each press once', () => {
    const i = new PlayerIntents();
    const n = new NetInput(i);
    n.apply(frame(1, { mx: 1, my: 0, press: ['a1', 'dodge'] }));
    expect(i.move.x).toBe(1);
    expect(i.consumeAbility()).toBe('a1');
    expect(i.consumeAbility()).toBeNull();
    expect(i.consumeDodge()).toBe(true);
    expect(i.consumeDodge()).toBe(false);
  });
  it('holds and releases melee from the held flag', () => {
    const i = new PlayerIntents();
    const n = new NetInput(i);
    n.apply(frame(1, { melee: true }));
    expect(i.meleeHeld).toBe(true);
    n.apply(frame(2, { melee: false }));
    expect(i.meleeHeld).toBe(false);
  });
  it('ignores a late or repeated frame', () => {
    const i = new PlayerIntents();
    const n = new NetInput(i);
    expect(n.apply(frame(5, { press: ['a2'] }))).toBe(true);
    i.consumeAbility();
    expect(n.apply(frame(5, { press: ['a2'] }))).toBe(false);
    expect(n.apply(frame(4, { press: ['a3'] }))).toBe(false);
    expect(i.consumeAbility()).toBeNull();
    expect(n.acked).toBe(5);
  });
  it('release lets go of everything', () => {
    const i = new PlayerIntents();
    const n = new NetInput(i);
    n.apply(frame(1, { mx: 1, melee: true }));
    n.release();
    expect(i.move).toEqual({ x: 0, y: 0 });
    expect(i.meleeHeld).toBe(false);
  });
});

describe('input frame validation', () => {
  const send = (f: unknown) => parseClientMessage(JSON.stringify({ t: 'input', frame: f }));
  it('accepts a good frame', () => {
    expect(send(frame(1, { mx: 0.5, press: ['ult'] })).ok).toBe(true);
  });
  it('refuses out-of-range axes, unknown buttons, too many presses, bad numbers', () => {
    expect(send(frame(1, { mx: 2 })).ok).toBe(false);
    expect(send({ ...frame(1), press: ['cheat'] }).ok).toBe(false);
    expect(send({ ...frame(1), press: ['a1', 'a1', 'a1', 'a1', 'a1', 'a1', 'a1'] }).ok).toBe(false);
    expect(send({ ...frame(1), seq: -1 }).ok).toBe(false);
    expect(send({ ...frame(1), mx: Number.NaN }).ok).toBe(false);
    expect(send({ ...frame(1), melee: 'yes' }).ok).toBe(false);
    expect(send({ ...frame(1), aim: 99 }).ok).toBe(false);
    expect(send({ ...frame(1), aim: 'left' }).ok).toBe(false);
  });
  it('accepts a melee tap press and a beam direction (TD-190)', () => {
    const r = send({ ...frame(1), press: ['melee'], aim: 1.23456 });
    expect(r.ok).toBe(true);
    expect(r.ok && r.value.t === 'input' && r.value.frame.aim).toBe(1.23);
  });
});

describe('relayed extras (TD-190)', () => {
  it('a melee press is a whole tap; a beam direction is held until a frame without one', () => {
    const i = new PlayerIntents();
    const n = new NetInput(i);
    n.apply(frame(1, { press: ['melee'] }));
    expect(i.consumeMeleeEdges()).toEqual({ pressed: true, released: true });
    n.apply({ ...frame(2), aim: 0.5 });
    expect(i.netAim).toBe(0.5);
    n.apply(frame(3));
    expect(i.netAim).toBeNull();
  });
});
