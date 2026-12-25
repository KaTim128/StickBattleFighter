import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { OFFICE } from '../../../src/data/arenas/office';
import { RUINED_CITY } from '../../../src/data/arenas/ruined-city';
import { TOKYO_STREETS } from '../../../src/data/arenas/tokyo-streets';
import { PROP_KINDS, type PropKind } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** The dummy comes to a player standing still: how long it took, how many hops, and its longest stand against something. */
async function chase(arena: ArenaLayout, from: { x: number; y: number }, to: { x: number; y: number }, maxS = 25) {
  const scene = new FightArenaScene(
    { ...arena, dummyStart: from, playerStart: to },
    new Container(),
    new PlayerIntents(),
    () => ({ width: 1280, height: 720 }),
    false,
    { player: 'inferno', dummyActive: true },
  );
  const scenes = new SceneManager({
    onError: (_n, e) => {
      throw e;
    },
  });
  await scenes.switchTo(() => scene);
  const [d, p] = [scene.dummyFighter, scene.playerFighter];
  let [hops, stood, longest, wasUp, t] = [0, 0, 0, false, 0];
  for (; t < maxS && Math.hypot(d.x - p.x, d.y - p.y) > 1.6; t += STEP) {
    const at = { x: d.x, y: d.y };
    scenes.update(STEP);
    if (d.airborne && !wasUp) hops++;
    wasUp = d.airborne;
    stood = Math.hypot(d.x - at.x, d.y - at.y) < 0.15 * STEP ? stood + STEP : 0;
    longest = Math.max(longest, stood);
  }
  scenes.clear();
  return { reached: t < maxS, hops, longest, t };
}

/** Owner, 25/12/2026: the training dummy finds its way round furniture, hops over what it can, and never stands pushing at something. */
describe('the training dummy and obstacles', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  for (const [name, arena] of [
    ['Colosseum', COLOSSEUM],
    ['Office', OFFICE],
    ['Ruined City', RUINED_CITY],
    ['Tokyo Streets', TOKYO_STREETS],
  ] as const)
    it(`reaches the player from both ends of the ${name}`, async () => {
      const [a, b] = [arena.dummyStart, arena.playerStart];
      for (const [from, to] of [
        [a, b],
        [b, a],
      ] as const) {
        const r = await chase(arena, from, to);
        expect(r.reached, `${name} ${JSON.stringify(r)}`).toBe(true);
        expect(r.longest, 'never held up for long').toBeLessThan(1.2);
      }
    }, 60_000);

  it('hops over or onto something low in its way, and walks round something tall', async () => {
    const mid = { x: COLOSSEUM.widthM / 2, y: COLOSSEUM.heightM / 2 };
    const from = { x: mid.x - 3, y: mid.y };
    const to = { x: mid.x + 3, y: mid.y };
    const block = (kind: string): ArenaLayout => ({ ...COLOSSEUM, props: [{ kind, ...mid }] }) as ArenaLayout;
    const kinds = (Object.entries(PROP_KINDS) as [string, PropKind][]).filter(
      ([, k]) => k.solid && k.w > 0.5 && k.d > 0.5 && k.w < 2.5 && k.d < 2.5,
    );
    const low = kinds.find(([, k]) => k.climbable && k.h > 0.4 && k.h < 0.9)![0];
    const tall = kinds.find(([, k]) => k.h > 2)![0];
    const over = await chase(block(low), from, to);
    expect(over.reached, `${low} ${JSON.stringify(over)}`).toBe(true);
    expect(over.hops, low).toBeGreaterThan(0);
    const round = await chase(block(tall), from, to);
    expect(round.reached, `${tall} ${JSON.stringify(round)}`).toBe(true);
    expect(round.hops, tall).toBe(0);
    expect(round.longest).toBeLessThan(1.2);
  }, 30_000);
});
