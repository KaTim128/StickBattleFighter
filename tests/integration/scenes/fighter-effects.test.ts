import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { TRAINING_YARD } from '../../../src/data/arenas/training-yard';
import { PlayerIntents } from '../../../src/input/intents';
import { soonestFirst, timeText } from '../../../src/interface/effect-list';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

async function setup() {
  const scene = new FightArenaScene(TRAINING_YARD, new Container(), new PlayerIntents(), () => ({
    width: 1280,
    height: 720,
  }));
  const scenes = new SceneManager();
  await scenes.switchTo(() => scene);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) scenes.update(STEP);
  };
  run(0.1);
  const [me, foe] = [scene.playerFighter, scene.dummyFighter];
  const on = (side: 'left' | 'right') => scene.topHud[side].effects ?? [];
  return { scene, scenes, run, me, foe, on };
}

describe('what is helping or hurting each fighter, with its time left (owner, 25/12/2026)', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it('nothing is listed at the start, and each effect is on the side of the fighter it is on', async () => {
    const { scenes, foe, on } = await setup();
    expect([...on('left'), ...on('right')]).toEqual([]);
    foe.combatant.mute(3);
    expect(on('left')).toEqual([]);
    expect(on('right')).toMatchObject([{ id: 'mute', good: false }]);
    scenes.clear();
  });

  it('counts down and goes when it is over; poison stays for good and shows its stacks', async () => {
    const { scenes, run, foe, on } = await setup();
    foe.combatant.slow(1, 0.8);
    foe.combatant.status.toxicity.apply(7);
    const first = on('right').find((e) => e.id === 'slow')!.leftS!;
    run(0.5);
    expect(on('right').find((e) => e.id === 'slow')!.leftS!).toBeCloseTo(first - 0.5, 1);
    run(0.7);
    expect(on('right').map((e) => e.id)).toEqual(['toxicity']);
    expect(on('right')[0]).toMatchObject({ detail: '×7', leftS: null, good: false });
    scenes.clear();
  });

  it('a shield is a good one, a lock on every ability a bad one, and longer cooldowns last for good', async () => {
    const { scenes, me, on } = await setup();
    me.combatant.raiseBarrier(120, 4);
    me.caster!.sealAbilities(2);
    me.caster!.taxCooldowns(1.4);
    const by = new Map(on('left').map((e) => [e.id, e]));
    expect(by.get('barrier')).toMatchObject({ good: true, detail: '120' });
    expect(by.get('seal')).toMatchObject({ good: false, leftS: 2 });
    expect(by.get('tax')).toMatchObject({ good: false, leftS: null, detail: 'cooldowns +40%' });
    scenes.clear();
  });

  it('the one that ends soonest is on top and what lasts for good at the bottom; near ties keep their places', () => {
    const e = (id: string, leftS: number | null) => ({ id, leftS, text: id, detail: '', good: false });
    const ids = (list: { id: string }[]) => list.map((o) => o.id).join('');
    const first = soonestFirst([e('p', null), e('a', 8), e('b', 2), e('c', 5)], []);
    expect(ids(first)).toBe('bcap');
    expect(ids(soonestFirst([e('p', null), e('a', 7), e('b', 9), e('c', 4)], first))).toBe('cabp'); // b was given again
    expect(ids(soonestFirst([e('p', null), e('c', 5), e('b', 4.95)], [e('c', 5), e('b', 5), e('p', null)]))).toBe(
      'cbp',
    );
  });

  it('the time reads in whole seconds, then tenths, and ∞ for good', () => {
    expect([12.2, 3, 2.31, 0.04, null, undefined].map(timeText)).toEqual(['13s', '3s', '2.4s', '0.1s', '∞', '']);
  });
});
