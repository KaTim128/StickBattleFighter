import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../../../src/arenas/house-fight';
import { SceneManager } from '../../../src/core/scene';
import { PROP_KINDS } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** The House, Fight mode (H1 to H5, renamed and rebuilt 02/12/2026): a single-storey flat as a fighting arena. */
describe('The House Fight', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('is a bright cut-away flat (owner image, 01/12/2026): furniture as props, low partitions, a door, no curtains, no staircase', async () => {
    expect(HOUSE_FIGHT.props.length).toBeGreaterThan(40);
    // Four doors since the owner merged rooms into the living area (02/12/2026): two bedrooms, the master bedroom and the en-suite.
    expect(HOUSE_FIGHT.doors!.length).toBe(4);
    // It was the converted ground floor of the Hide and Seek house (15+ props, 5+ walls, 2+ doors); it is now its own open-plan layout with
    // low partitions (the bedroom's walls) and a glass study built from panes, so the wall and door counts are smaller.
    // Fewer rooms since 02/12/2026 (owner): eleven wall pieces now (was 20 or more with eight doors).
    expect(HOUSE_FIGHT.interiorWalls!.length).toBeGreaterThanOrEqual(10);
    for (const w of HOUSE_FIGHT.interiorWalls!) expect(w.heightM!).toBeGreaterThanOrEqual(2.4); // full-height walls, taller than every door
    expect(HOUSE_FIGHT.look.cutawayM).toBeLessThanOrEqual(1);
    expect(HOUSE_FIGHT.props.filter((p) => p.kind === 'plant').length).toBeGreaterThanOrEqual(10);
    // No staircase and no curtains (owner, 25/11/2026).
    expect(HOUSE_FIGHT.props.some((p) => p.house?.kind === 'curtain' || p.house?.kind === 'stairs')).toBe(false);
    // The furniture is drawn with the house's own art; only the plants are the office's pieces.
    const plain = new Set(['plant']);
    expect(HOUSE_FIGHT.props.filter((p) => !p.house).every((p) => plain.has(p.kind))).toBe(true);
    // Chairs, lamps and small tables can be thrown in a fight; the cupboards stay put.
    const kinds = new Set(HOUSE_FIGHT.props.map((p) => p.kind));
    for (const k of ['house-chair', 'house-lamp', 'house-small-table'] as const) {
      expect(kinds.has(k)).toBe(true);
      expect(PROP_KINDS[k].throwable).toBe(true);
    }
    expect(PROP_KINDS['house-storage'].movable).toBe(false);
    const scene = new FightArenaScene(
      HOUSE_FIGHT,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      { player: 'inferno', opponent: 'necro', match: { spectate: true }, difficulty: 'hard' },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 60 * 40 && !scene.matchResult; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
      for (const f of [scene.playerFighter, scene.dummyFighter]) {
        expect(f.x).toBeGreaterThan(0);
        expect(f.x).toBeLessThan(HOUSE_FIGHT.widthM);
        expect(f.y).toBeGreaterThan(0);
        expect(f.y).toBeLessThan(HOUSE_FIGHT.heightM);
      }
    }
    scenes.clear();
  }, 120_000);
});
