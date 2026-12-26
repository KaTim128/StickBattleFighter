import { Container } from 'pixi.js';
import type { Serpent } from '../abilities/ink-world';
import { BeastMesh } from '../rendering/figure3d/beast-mesh';
import { INK_SNAKE_MODEL } from '../rendering/figure3d/cast-models';
import { FigureCast } from '../rendering/figure3d/figure-mesh';
import { figureModel } from '../rendering/figure3d/figure-model';
import { ringFrame, SnakeMesh } from '../rendering/figure3d/snake-mesh';
import { graphicsDetail } from '../rendering/graphics-quality';
import { iso } from '../rendering/projection';
import { clamp01, ease } from './ink-strokes';
import type { Prey } from './ink-vfx';
import { layRings, type Ring, type Spot, snakeRings } from './snake-path';

/** Its head beside the size it was modelled at. */
const HEAD_SIZE = 1.3;
/** Where the jaw hinges, as modelled (`scripts/models/snake.mjs`). */
const JAW: Spot = [-0.06, -0.03, 0];
const FADE_S = 0.6;

interface Stall {
  /** Whose body it is. */
  id: string;
  readonly back: Container;
  readonly front: Container;
  readonly body: SnakeMesh;
  readonly casts: readonly FigureCast[];
  readonly rings: readonly Ring[];
  head: BeastMesh | null;
  used: boolean;
}

/** The solid bodies of Kurojin's ink snakes (owner, 25/12/2026: "can the snake have the same treatment style like the bull"), sorted among the fighters. */
export class SnakeRack {
  private readonly stalls: Stall[] = [];

  start(): void {
    for (const s of this.stalls) s.used = false;
  }

  stand(s: Serpent, t: number, prey: Prey | null, actors: Container | null): void {
    if (!actors) return;
    // Letting go of its prey, it fades just as it was coiled: not laid again, so no part of it moves anywhere.
    if (s.phase === 'fade' && s.wrapped) {
      const held = this.stalls.find((o) => o.id === s.id);
      if (!held) return;
      held.used = true;
      dim(held, clamp01(1 - s.phaseS / FADE_S), false);
      return;
    }
    let stall = this.stalls.find((o) => !o.used && o.id === s.id) ?? this.stalls.find((o) => !o.used);
    if (!stall) {
      const body = new SnakeMesh();
      const cast = new FigureCast(body.front);
      stall = {
        back: new Container(),
        front: new Container(),
        body,
        casts: [cast],
        rings: snakeRings(),
        id: '',
        head: null,
        used: false,
      };
      stall.back.addChild(body.back);
      stall.front.addChild(cast, body.front);
      actors.addChild(stall.back, stall.front);
      this.stalls.push(stall);
    }
    stall.used = true;
    stall.id = s.id;
    const { rings, body, front, back } = stall;
    layRings(s, t, prey, rings);
    body.lay(rings, t);
    const model = figureModel(INK_SNAKE_MODEL);
    if (model && !stall.head) {
      stall.head = new BeastMesh(model);
      front.addChild(stall.head);
    }
    if (stall.head) face(stall.head, rings, s, t);
    const at = iso(s.x, s.y, 0);
    const alpha = s.phase === 'fade' ? clamp01(1 - s.phaseS / FADE_S) : 1;
    for (const c of [front, back]) c.position.set(at.x, at.y);
    front.zIndex = prey?.depth !== undefined ? prey.depth + 0.02 : at.y;
    back.zIndex = prey?.depth !== undefined ? prey.depth - 0.02 : at.y;
    dim(stall, alpha, !prey);
  }

  end(): void {
    for (const s of this.stalls) s.front.visible = s.back.visible = s.used;
  }
}

/** How solid a snake is drawn, and its shadow with it (none while it is coiled round someone). */
function dim(stall: Stall, alpha: number, casts: boolean): void {
  stall.front.alpha = stall.back.alpha = alpha;
  const { shadow } = graphicsDetail();
  for (const c of stall.casts) {
    c.visible = shadow !== 'low' && casts;
    c.layers = shadow === 'high' ? 3 : 2;
    c.dark = 0.75 * alpha;
  }
}

/** The head on the end of the neck: held level over a reared neck, the jaws gaping as it closes in. */
function face(head: BeastMesh, rings: readonly Ring[], s: Serpent, t: number): void {
  const neck = ringFrame(rings, 1);
  const level = s.phase === 'wrap' ? 0.25 : 0.85;
  const [cx, cy] = [Math.cos(s.heading), Math.sin(s.heading)];
  const want: Spot = [
    neck.ahead[0] * (1 - level) + cx * level,
    neck.ahead[1] * (1 - level) - 0.12 * level,
    neck.ahead[2] * (1 - level) + cy * level,
  ];
  const l = Math.hypot(...want) || 1;
  const d: Spot = [want[0] / l, want[1] / l, want[2] / l];
  const flat = Math.hypot(d[0], d[2]) || 1;
  const up: Spot = [(-d[1] * d[0]) / flat, flat, (-d[1] * d[2]) / flat];
  const side: Spot = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
  const at = rings[0]!.at;
  const size = HEAD_SIZE * clamp01(rings[8]!.r / 0.14);
  const gape =
    s.phase === 'form'
      ? 0.1 + 0.75 * ease(clamp01((s.phaseS / s.spec.formS - 0.55) / 0.3))
      : s.phase === 'hunt'
        ? 0.55 + 0.25 * Math.sin(t * 7)
        : 0.7;
  /** A part turned by `tip` (down is positive) about `hinge` and then carried by the head. */
  const part = (tip: number, hinge: Spot): Float64Array => {
    const [c, n] = [Math.cos(tip), Math.sin(tip)];
    const m = new Float64Array(12);
    for (let r = 0; r < 3; r++) {
      const [a, b] = [d[r]! * size, up[r]! * size];
      m[r * 4] = a * c - b * n;
      m[r * 4 + 1] = a * n + b * c;
      m[r * 4 + 2] = side[r]! * size;
      m[r * 4 + 3] = at[r]! + a * hinge[0] + b * hinge[1] - m[r * 4]! * hinge[0] - m[r * 4 + 1]! * hinge[1];
    }
    return m;
  };
  head.stand({
    bones: {
      head: part(-gape * 0.28, JAW),
      jaw: part(gape * 0.72, JAW),
    },
    heading: 0,
    lead: 1,
    upM: 0,
    t,
    flash: 0,
    outlineM: 0.021,
    ink: true,
  });
}
