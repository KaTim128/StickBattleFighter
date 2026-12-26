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

  it('is a modern open-plan home (rebuilt from an empty floor, owner 26/12/2026): furniture as props, full-height inner walls, four doors', async () => {
    expect(HOUSE_FIGHT.props.length).toBeGreaterThan(40);
    // Four doors: the bedroom, the bath from both sides, and the study.
    expect(HOUSE_FIGHT.doors!.length).toBe(4);
    // The new plan (owner, 26/12/2026) has three rooms along the north and everything else open: eight wall pieces (the flat before it had eleven).
    expect(HOUSE_FIGHT.interiorWalls!.length).toBeGreaterThanOrEqual(8);
    for (const w of HOUSE_FIGHT.interiorWalls!) expect(w.heightM!).toBeGreaterThanOrEqual(2.4); // full-height walls, taller than every door
    expect(HOUSE_FIGHT.look.cutawayM).toBeLessThanOrEqual(1);
    expect(HOUSE_FIGHT.props.filter((p) => p.kind === 'plant').length).toBeGreaterThanOrEqual(10);
    // Every piece is the modern home's own art (owner, 26/12/2026: recreated, not the old furniture dressed up), and none is the Hide and Seek house's.
    expect(HOUSE_FIGHT.props.every((p) => p.home && !p.house)).toBe(true);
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
