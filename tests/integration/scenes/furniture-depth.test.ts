import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { footprint, type PropPlacement } from '../../../src/data/objects/props';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** The parts of the scene the test reads: the drawn props and the depth layer. */
interface Drawn {
  view: { props: Map<number, Container>; actors: { update(): void } };
}

/** Draw order around furniture follows where the stickman stands (owner, 24/12/2026). */
describe('stickmen in front of and behind furniture', { timeout: 60_000 }, () => {
  beforeAll(initPhysics);

  const stage = async () => {
    const view = () => ({ width: 1280, height: 720 });
    const scene = new FightArenaScene(COLOSSEUM, new Container(), new PlayerIntents(), view, false, {});
    await new SceneManager().switchTo(() => scene);
    const drawn = (scene as unknown as Drawn).view;
    const me = scene.playerFighter;
    const above = (p: PropPlacement, dx: number, dy: number): boolean => {
      const at = { x: p.x + dx, y: p.y + dy };
      me.body?.setTranslation(at, true);
      Object.assign(me.curr, at);
      Object.assign(me.prev, at);
      scene.render(1, 1 / 60);
      drawn.actors.update();
      return me.view!.root.zIndex > drawn.props.get(COLOSSEUM.props.indexOf(p))!.zIndex;
    };
    return { above };
  };

  // A fixed column and three loose pieces: the loose ones were never corrected before.
  for (const kind of ['column-stub', 'stone-block', 'crate', 'amphora'] as const) {
    it(`draws a stickman over and under a ${kind} by the side they stand on`, async () => {
      const { above } = await stage();
      for (const p of COLOSSEUM.props.filter((q) => q.kind === kind)) {
        const { w, d } = footprint(p);
        const where = `${kind} at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`;
        expect(above(p, -w / 2 + 0.1, d / 2 + 0.35), `in front of the ${where}`).toBe(true);
        expect(above(p, w / 2 - 0.1, -d / 2 - 0.35), `behind the ${where}`).toBe(false);
      }
    });
  }
});
