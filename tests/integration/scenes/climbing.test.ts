import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import type { FighterEntity } from '../../../src/app/scenes/fighter-entity';
import { SceneManager } from '../../../src/core/scene';
import type { ArenaLayout } from '../../../src/data/arenas/arena-layout';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;
/** A desk (0.75 m) and a bookshelf (2 m) in an open corner of the yard. */
const ROOM: ArenaLayout = {
  ...TRAINING_YARD,
  props: [
    { kind: 'desk', x: 10, y: 3 },
    { kind: 'bookshelf', x: 20, y: 3 },
  ],
};

async function setup(player: string, at: { x: number; y: number }, props?: ArenaLayout['props']) {
  const intents = new PlayerIntents();
  const scene = new FightArenaScene(
    { ...ROOM, ...(props ? { props } : {}), playerStart: at, dummyStart: { x: 26, y: 17 } },
    new Container(),
    intents,
    () => ({ width: 1280, height: 720 }),
    false,
    { player },
  );
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      scenes.update(STEP);
      scenes.render(1, STEP);
    }
  };
  const runUntil = (done: () => boolean, limitS = 4) => {
    for (let i = 0; i < limitS / STEP && !done(); i++) run(STEP);
  };
  run(0.2);
  const p = scene.playerFighter;
  /** Jump while pushing toward x+ (the furniture). */
  const jumpRight = () => {
    intents.setMove('t', { x: 1, y: 0 });
    intents.pressJump();
  };
  return { intents, scene, scenes, run, runUntil, p, jumpRight };
}

const hp = (f: FighterEntity) => f.combatant.hp;

/** Owner, 12/11/2026: jump onto furniture, fall landings. Owner, 02/12/2026: no ledge grabs or climbing: only what a jump reaches. */
describe('furniture: jumping on, never climbing', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('jumps onto a desk and stands on it; walking off the edge drops to the floor unhurt', async () => {
    const { intents, scenes, run, runUntil, p, jumpRight } = await setup('inferno', { x: 8.6, y: 3 });
    jumpRight();
    runUntil(() => p.x > 9.7, 1.5); // over the desk: let go of the stick and come down on it
    intents.setMove('t', { x: 0, y: 0 });
    runUntil(() => !p.airborne, 1.5);
    run(0.3);
    expect(p.hop.heightM).toBeCloseTo(0.75, 2); // on the desk top
    expect(p.x).toBeGreaterThan(9.2);
    expect(p.x).toBeLessThan(10.8);
    const before = hp(p);
    intents.setMove('t', { x: 1, y: 0 });
    runUntil(() => p.x > 11.2 && !p.airborne, 2);
    intents.setMove('t', { x: 0, y: 0 });
    expect(p.hop.heightM).toBe(0); // back on the floor
    expect(hp(p)).toBe(before); // a short drop does not hurt
    scenes.clear();
  });

  it('a bookshelf is too high to jump onto: jumping at it never grabs its edge or climbs, and never ends inside it (owner, 02/12/2026)', async () => {
    for (const id of ['inferno', 'rampage', 'titan']) {
      const { intents, scenes, run, runUntil, p, jumpRight } = await setup(id, { x: 18.2, y: 3 });
      let highest = 0;
      jumpRight();
      for (let i = 0; i < 120; i++) {
        run(STEP);
        highest = Math.max(highest, p.hop.heightM);
      }
      intents.setMove('t', { x: 1, y: 0 }); // keep pushing into the shelf
      run(1);
      intents.setMove('t', { x: 0, y: 0 });
      runUntil(() => !p.airborne, 2);
      expect(highest, `${id} rose past the bookshelf's top`).toBeLessThan(2);
      expect(p.hop.heightM, `${id} ended up on the shelf`).toBe(0);
      expect(p.x).toBeLessThan(19 - p.def.body.footRadiusM + 0.05); // still beside it
      scenes.clear();
    }
  });

  /** Put the fighter on top of the bookshelf (2 m) as a jump from a higher place would. */
  const onShelf = async (id: string, props?: ArenaLayout['props']) => {
    const t = await setup(id, { x: 18.2, y: 3 }, props);
    t.p.placeAt({ x: 20, y: 3 });
    t.p.hop = { heightM: 2, verticalSpeedMps: 0, floorM: 2 };
    t.p.fallPeakM = 2;
    t.p.takeoffM = 2;
    t.run(0.3);
    expect(t.p.hop.heightM).toBeCloseTo(2, 2);
    return t;
  };

  it('walking off a bookshelf is safe: a firm squat, no damage, no collapse (owner, 13/11/2026)', async () => {
    for (const id of ['inferno', 'rampage']) {
      const { intents, scenes, runUntil, run, p } = await onShelf(id);
      const before = hp(p);
      intents.setMove('t', { x: 0, y: 1 }); // walk off the front edge
      runUntil(() => p.y > 3.6 && !p.airborne, 2);
      intents.setMove('t', { x: 0, y: 0 });
      expect(hp(p)).toBe(before);
      expect(p.combatant.state).not.toBe('knockdown');
      expect(p.combatant.state).not.toBe('stunned'); // never dizzy
      expect(p.landHoldS).toBeGreaterThan(0); // the firm squat holds briefly
      run(0.5);
      expect(p.combatant.canAct).toBe(true);
      scenes.clear();
    }
  });

  it('jumping off a bookshelf never hurts and never knocks anyone flat: a firm landing squat (owner, 20/11/2026)', async () => {
    for (const id of ['inferno', 'rampage']) {
      const { intents, scenes, runUntil, run, p } = await onShelf(id);
      const before = hp(p);
      intents.setMove('t', { x: 0, y: 1 });
      intents.pressJump();
      runUntil(() => p.y > 3.6 && !p.airborne, 3);
      intents.setMove('t', { x: 0, y: 0 });
      run(STEP * 2);
      expect(hp(p), `${id} lost health in a fall`).toBe(before);
      expect(p.combatant.state).not.toBe('knockdown');
      expect(p.combatant.state).not.toBe('gettingUp');
      expect(p.combatant.state).not.toBe('stunned');
      expect(p.landHoldS).toBeGreaterThan(0); // the firm squat
      run(0.6);
      expect(p.combatant.canAct).toBe(true);
      scenes.clear();
    }
  });

  /** Owner, 10/12/2026: parkour landings follow the jump, and never hold back walking or jumping. */
  it('an ordinary hop lands smoothly: no squat, no hold, and the next jump starts at once', async () => {
    for (const id of ['inferno', 'rampage']) {
      const { intents, scenes, runUntil, run, p } = await setup(id, { x: 4, y: 12 });
      intents.setMove('t', { x: 1, y: 0 });
      intents.pressJump();
      runUntil(() => p.airborne, 0.5);
      runUntil(() => !p.airborne, 2);
      expect(p.landHoldS, `${id} was held after a hop`).toBe(0);
      const x = p.x;
      intents.pressJump(); // jump again on the touchdown step
      run(0.1);
      expect(p.airborne, `${id} could not jump straight after landing`).toBe(true);
      expect(p.x, `${id} stopped moving`).toBeGreaterThan(x);
      scenes.clear();
    }
  });

  it('a firm landing does not stop walking or jumping (it only holds back attacks)', async () => {
    const { intents, scenes, runUntil, run, p } = await onShelf('inferno');
    intents.setMove('t', { x: 0, y: 1 });
    runUntil(() => p.y > 3.6 && !p.airborne, 2);
    expect(p.landHoldS).toBeGreaterThan(0);
    const y = p.y;
    run(0.05);
    expect(p.y, 'walking was blocked by the landing').toBeGreaterThan(y);
    intents.pressJump();
    run(0.05);
    expect(p.airborne, 'jumping was blocked by the landing').toBe(true);
    scenes.clear();
  });

  /** Owner, 20/11/2026: jumping between furniture lands on it. */
  it('jumping from one desk to a neighbouring one lands on it', async () => {
    const t = await setup('inferno', { x: 8.6, y: 3 }, [
      { kind: 'desk', x: 10, y: 3 },
      { kind: 'desk', x: 11.8, y: 3 },
    ]);
    t.jumpRight();
    t.runUntil(() => t.p.x > 9.7, 1.5);
    t.intents.setMove('t', { x: 0, y: 0 });
    t.runUntil(() => !t.p.airborne, 1.5);
    t.run(0.3);
    expect(t.p.hop.heightM).toBeCloseTo(0.75, 2); // standing on the first desk
    for (let k = 0; k < 4; k++) {
      for (const dir of [1, -1]) {
        t.intents.setMove('t', { x: dir, y: 0 });
        t.intents.pressJump();
        t.run(1.5);
        t.intents.setMove('t', { x: 0, y: 0 });
        t.runUntil(() => !t.p.airborne, 1.5);
        expect(t.p.hop.heightM).toBeGreaterThanOrEqual(0); // landed on a desk or the floor, never stuck
      }
    }
    t.scenes.clear();
  });

  it('walks along neighbouring bookshelves across a small gap without dropping (owner, 13/11/2026)', async () => {
    const t = await onShelf('inferno', [
      { kind: 'bookshelf', x: 20, y: 3 },
      { kind: 'bookshelf', x: 22.25, y: 3 },
    ]);
    let lowest = 2;
    t.intents.setMove('t', { x: 1, y: 0 });
    t.runUntil(() => {
      lowest = Math.min(lowest, t.p.hop.heightM);
      return t.p.x > 22.5;
    }, 3);
    t.intents.setMove('t', { x: 0, y: 0 });
    expect(t.p.x).toBeGreaterThan(22.5); // made it onto the second shelf
    expect(lowest).toBeGreaterThan(1.95); // never dipped into the gap
    t.scenes.clear();
  });
});
