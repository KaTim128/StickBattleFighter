import { writeFileSync } from 'node:fs';
import { Container, Graphics } from 'pixi.js';
import { it } from 'vitest';
import { FightArenaScene } from '../../../src/app/scenes/fight-arena-scene';
import { SceneManager } from '../../../src/core/scene';
import { COLOSSEUM } from '../../../src/data/arenas/colosseum';
import { PlayerIntents } from '../../../src/input/intents';
import { initPhysics } from '../../../src/physics/physics-world';

/** Which drawings are rebuilt every frame in a 4 vs 4 (where each one is first drawn from), and how many shapes they hold. REDRAW_OUT names the report. */
const OUT = process.env.REDRAW_OUT ?? '';
const ROSTER = ['inferno', 'voltar', 'necro', 'geargrind', 'aquaris', 'psion', 'rampage', 'vesper'];

it.skipIf(!OUT)(
  'redraw audit',
  async () => {
    await initPhysics();
    const scene = new FightArenaScene(
      COLOSSEUM,
      new Container(),
      new PlayerIntents(),
      () => ({ width: 1280, height: 720 }),
      false,
      {
        player: ROSTER[0]!,
        opponent: ROSTER[4]!,
        match: { spectate: true },
        difficulty: 'hard',
        squad: {
          ally: ROSTER[1]!,
          foe: ROSTER[5]!,
          more: { allies: [ROSTER[2]!, ROSTER[3]!], foes: [ROSTER[6]!, ROSTER[7]!] },
        },
      },
    );
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    for (let i = 0; i < 600; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
    }
    const where = new WeakMap<Graphics, string>();
    const clears = new Map<string, number>();
    const shapes = new Map<string, number>();
    const orig = Graphics.prototype.clear;
    Graphics.prototype.clear = function (this: Graphics) {
      let w = where.get(this);
      if (!w) {
        const stack = new Error().stack?.split('\n').slice(2, 4) ?? [];
        w = stack
          .map((l) =>
            l
              .trim()
              .replace(/^at /, '')
              .replace(/\(.*\/src\//, '('),
          )
          .join(' < ');
        where.set(this, w);
      }
      clears.set(w, (clears.get(w) ?? 0) + 1);
      shapes.set(w, (shapes.get(w) ?? 0) + this.context.instructions.length);
      return orig.call(this);
    };
    const frames = 600;
    for (let i = 0; i < frames; i++) {
      scenes.update(1 / 60);
      scenes.render(1, 1 / 60);
    }
    Graphics.prototype.clear = orig;
    const rows = [...clears.entries()].sort((a, b) => (shapes.get(b[0]) ?? 0) - (shapes.get(a[0]) ?? 0));
    writeFileSync(
      OUT,
      rows
        .map(
          ([w, n]) =>
            `${(n / frames).toFixed(1)} clears/frame, ${((shapes.get(w) ?? 0) / frames).toFixed(0)} shapes/frame  ${w}`,
        )
        .join('\n'),
    );
    scenes.clear();
  },
  600_000,
);
