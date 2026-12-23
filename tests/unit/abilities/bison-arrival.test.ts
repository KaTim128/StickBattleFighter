import { describe, expect, it } from 'vitest';
import { type AbilityHost, AbilityWorld } from '../../../src/abilities/ability-world';
import { type FloorShape, onFloor } from '../../../src/abilities/beast-arrival';
import { KAHROK_KIT } from '../../../src/data/abilities/kahrok';
import { CHAIN_CAGE } from '../../../src/data/arenas/chain-cage';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';

/**
 * Owner (23/12/2026): the bison spawns and moves entirely on the arena floor: never on, over or beyond the walls, and never up out of the ground.
 * (Supersedes the 22/12/2026 entrance from beyond the map, which put it on the Chain Cage's fence and the Colosseum's stands.)
 */
const delivery = KAHROK_KIT.ult.delivery;
if (delivery.type !== 'bull' || !delivery.arrive) throw new Error('the Ancient Bison arrives at the floor edge');
const { edgeM, runM } = delivery.arrive;

const shapeOf = (a: typeof CHAIN_CAGE): FloorShape => ({ w: a.widthM, h: a.heightM, round: a.round });
const FLOORS: [string, FloorShape][] = [
  ['square Chain Cage', shapeOf(CHAIN_CAGE)],
  ['round Colosseum', shapeOf(COLOSSEUM)],
];

function cast(floor: FloorShape, at: { x: number; y: number }, foeAt: { x: number; y: number }) {
  const me = { id: 'me', ...at, radiusM: 0.3, hittable: true, team: 'a' };
  const foe = { id: 'foe', ...foeAt, radiusM: 0.3, hittable: true, team: 'b' };
  const hits: number[] = [];
  const effects: string[] = [];
  const host: AbilityHost = {
    fighters: () => [me, foe],
    hitFighter: () => hits.push(1) > 0,
    hitEnvironment: () => {},
    blocked: () => null,
    bounds: () => floor,
    position: () => ({ x: me.x, y: me.y }),
    drive: () => {},
    burnFighter: () => {},
    buff: () => {},
    emit: (e) => effects.push(e.vfx),
    nudge: () => {},
    bind: () => {},
    summon: () => {},
  };
  const world = new AbilityWorld();
  world.release('me', KAHROK_KIT.ult, foeAt, host);
  const step = () => world.update(1 / 60, host);
  return { world, step, hits, effects, foe, bull: () => world.ink.bulls[0]! };
}

describe.each(FLOORS)('Ancient Bison on the %s floor', (_name, floor) => {
  const cx = floor.w / 2;
  const cy = floor.h / 2;
  it.each([
    ['west', -1, 0],
    ['east', 1, 0],
    ['north', 0, -1],
    ['south', 0, 1],
  ])('arrives at the %s side already on the floor and runs in', (_side, dx, dy) => {
    const at = { x: cx + dx * (floor.w / 2 - 2.5), y: cy + dy * (floor.h / 2 - 2.5) };
    const a = cast(floor, at, { x: cx, y: cy });
    const b = a.bull();
    expect(onFloor(floor, b, edgeM - 1e-6)).toBe(true);
    expect(b.shown).toBe(0);
    const start = { x: b.x, y: b.y };
    let last = 0;
    while (b.phase === 'form') {
      a.step();
      expect(onFloor(floor, b, edgeM - 1e-6)).toBe(true);
      expect(b.shown).toBeGreaterThanOrEqual(last);
      last = b.shown;
    }
    expect(b.phase).toBe('paw');
    expect(b.shown).toBe(1);
    expect(Math.hypot(b.x - start.x, b.y - start.y)).toBeCloseTo(runM, 1);
    expect(a.effects).not.toContain('ink-bull-rise'); // nothing bursts up from the floor
    expect(a.hits).toHaveLength(0); // harmless while arriving
  });

  it('never leaves the floor over a whole rampage, even hunting someone against the wall', () => {
    const a = cast(floor, { x: cx - 2, y: cy }, { x: cx + 2, y: cy });
    // Against each side, and as deep into a corner as a body can stand (round floors have none): nowhere is out of its reach.
    const reach = floor.round ? floor.round.radiusM - 0.3 : 0;
    const spots = floor.round
      ? [
          { x: cx + reach, y: cy },
          { x: cx, y: cy - reach },
          { x: cx - reach, y: cy },
          { x: cx, y: cy + reach },
        ]
      : [
          { x: floor.w - 0.3, y: cy },
          { x: cx, y: 0.3 },
          { x: 0.3, y: 0.3 },
          { x: cx, y: floor.h - 0.3 },
        ];
    let steps = 0;
    while (a.world.ink.bulls.length > 0 && a.bull().phase !== 'fade' && steps < 16 * 60) {
      // Long enough at each spot for a whole charge: it commits to a curve and no longer follows (owner, 23/12/2026).
      Object.assign(a.foe, spots[Math.floor(steps / 330) % spots.length]!);
      a.step();
      if (a.world.ink.bulls.length > 0) expect(onFloor(floor, a.bull(), edgeM - 1e-6)).toBe(true);
      steps++;
    }
    expect(steps).toBeGreaterThan(8 * 60); // it charged on; meeting the edge did not end it
    expect(a.hits.length).toBeGreaterThan(0);
  });
});
