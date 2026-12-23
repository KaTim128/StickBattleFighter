import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import type { PropPlacement } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Owner, 23/12/2026: the Ancient Bison charges through fragile things, leaps the low ones and is turned by furniture and tall things. */
const STEP = 1 / 60;

async function charge(kind: PropPlacement['kind'], rotated = false) {
  const arena: ArenaLayout = { ...TRAINING_YARD, props: [{ kind, x: 16, y: 13, rotated }] };
  const scene = new FightArenaScene(
    arena,
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'kahrok', opponent: 'training-dummy' },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const p = scene.playerFighter;
  const o = scene.dummyFighter;
  p.placeAt({ x: 8, y: 13 });
  o.placeAt({ x: 23, y: 13 });
  const abilities = (
    scene as unknown as {
      abilities: {
        world: {
          release(by: string, def: unknown, at: { x: number; y: number }, host: unknown): void;
          ink: { bulls: { x: number; y: number; leapM: number; speed: number; heading: number }[] };
        };
      };
    }
  ).abilities;
  abilities.world.release(p.name, p.caster!.def('ult'), { x: 23, y: 13 }, abilities);
  const prop = (scene as unknown as { props: { props: { broken: boolean }[] } }).props.props[0]!;
  let leapt = false;
  let passed = false;
  let lined = false;
  for (let i = 0; i < 420 && !passed; i++) {
    scenes.update(STEP);
    const bull = abilities.world.ink.bulls[0];
    if (!bull) continue;
    // Once it is charging, line it up to run straight at the object.
    if (!lined) {
      if (i < 130 || bull.speed < 3) continue; // past its gallop in and the pawing
      Object.assign(bull, { x: 10, y: 13, heading: 0 });
      lined = true;
    }
    leapt ||= bull.leapM > 0;
    passed = bull.x > 19 && Math.abs(bull.y - 13) < 1.5;
  }
  const broken = prop.broken;
  scenes.clear();
  return { leapt, passed, broken };
}

describe('the Ancient Bison and arena objects', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const kind of ['crate', 'amphora', 'bin', 'plant'] as const)
    it(`charges straight through a ${kind}, breaking it, without leaping`, async () => {
      const r = await charge(kind);
      expect(r).toEqual({ leapt: false, passed: true, broken: true });
    }, 30_000);

  for (const [kind, rotated] of [
    ['road-barrier', true],
    ['rubble-pile', true],
    ['wrecked-car', true],
    ['parked-car', true],
    ['wrecked-car', false], // end-on: a longer leap
    ['parked-car', false],
  ] as const)
    it(`leaps a ${kind} ${rotated ? 'side on' : 'end on'} and leaves it standing`, async () => {
      const r = await charge(kind, rotated);
      expect(r).toEqual({ leapt: true, passed: true, broken: false });
    }, 30_000);

  for (const kind of ['sofa', 'cabinet', 'pillar'] as const)
    it(`does not leap a ${kind}`, async () => {
      const r = await charge(kind);
      expect(r.leapt).toBe(false);
      expect(r.broken).toBe(false);
    }, 30_000);
});
