import { Container } from 'pixi.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

const STEP = 1 / 60;

/** Owner, 26/12/2026: in the Colosseum the bison stood on the wall, inside the ruins and, pawing in mid-leap, on air. */
describe('the Ancient Bison keeps its feet on the open floor', () => {
  beforeAll(async () => {
    await initPhysics();
  });

  it.each([0, 1, 2, 3, 4, 5])(
    'called from place %i round the ring',
    async (place) => {
      const scene = new FightArenaScene(
        COLOSSEUM,
        new Container(),
        new PlayerIntents(),
        () => ({ width: 1280, height: 720 }),
        false,
        { player: 'kahrok', opponent: 'sorcerer', match: { spectate: true } },
      );
      const scenes = new SceneManager();
      await scenes.switchTo(() => scene);
      for (let i = 0; i < 200; i++) scenes.update(STEP);
      const abilities = scene.abilities!;
      const { cx, cy, radiusM } = COLOSSEUM.round!;
      const p = scene.playerFighter;
      const o = scene.dummyFighter;
      p.placeAt({ x: cx + Math.cos(place) * 10.5, y: cy + Math.sin(place) * 10.5 });
      abilities.world.release(p.name, p.caster!.def('ult'), { x: o.x, y: o.y }, abilities);
      let frames = 0;
      let inside = 0;
      for (let i = 0; i < 900; i++) {
        for (const f of [p, o]) f.combatant.hp = f.combatant.healthMax;
        scenes.update(STEP);
        const b = abilities.world.ink.bulls[0];
        if (!b || b.phase === 'fade') continue;
        frames++;
        if (b.phase === 'paw' || b.phase === 'turn') expect(b.leapM).toBe(0); // it lands before it does anything else
        const body = [1.15, 0.1, -0.9].map((m) => ({
          x: b.x + Math.cos(b.heading) * m,
          y: b.y + Math.sin(b.heading) * m,
        }));
        for (const at of body) expect(Math.hypot(at.x - cx, at.y - cy)).toBeLessThan(radiusM - 1);
        if (b.leapM <= 0 && body.some((at) => !scene.physics!.isFree(at, 0.4, true, 'charge'))) inside++;
      }
      expect(frames).toBeGreaterThan(300);
      expect(inside / frames).toBeLessThan(0.06); // a graze as it swings round, never standing in the stone
      scenes.clear();
    },
    60_000,
  );
});
