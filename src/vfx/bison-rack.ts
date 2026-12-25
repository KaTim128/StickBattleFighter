import { Container } from 'pixi.js';
import type { Bull } from '../abilities/ink-world';
import { BeastMesh } from '../rendering/figure3d/beast-mesh';
import { BisonRig } from '../rendering/figure3d/bison-rig';
import { BISON_MODEL, INK_BULL_MODEL } from '../rendering/figure3d/cast-models';
import { FigureCast } from '../rendering/figure3d/figure-mesh';
import { figureModel } from '../rendering/figure3d/figure-model';
import { graphicsDetail } from '../rendering/graphics-quality';
import { iso } from '../rendering/projection';

const OUTLINE_M = 0.021;
/** How far in front of its landing place a leaping beast is sorted, so whatever it is clearing is under it. */
const LEAP_DEPTH_M = 0.6;
/** Kurojin's bull is a little smaller than Kahrok's beast. */
const INK_SIZE = 0.92;

interface Stall {
  /** Whose body it holds. */
  readonly model: string;
  readonly root: Container;
  readonly mesh: BeastMesh;
  readonly cast: FigureCast;
  readonly rig: BisonRig;
  used: boolean;
}

/** The solid bodies of the charging beasts on the field (Kahrok's bison and Kurojin's bull), sorted among the fighters by where each one stands. */
export class BisonRack {
  private readonly stalls: Stall[] = [];

  start(): void {
    for (const s of this.stalls) s.used = false;
  }

  /** Stands this bison in the scene; false when it has to be drawn flat (its body is not here yet). */
  stand(b: Bull, t: number, actors: Container | null): boolean {
    const { lighting, shadow } = graphicsDetail();
    const ink = b.spec.style !== 'bison';
    const name = ink ? INK_BULL_MODEL : BISON_MODEL;
    const model = actors ? figureModel(name) : null;
    if (!actors || !model) return false;
    let stall = this.stalls.find((s) => !s.used && s.model === name);
    if (!stall) {
      const mesh = new BeastMesh(model);
      stall = {
        model: name,
        root: new Container(),
        mesh,
        cast: new FigureCast(mesh),
        rig: new BisonRig(),
        used: false,
      };
      stall.root.label = 'bison3d';
      stall.root.addChild(stall.cast, mesh);
      this.stalls.push(stall);
      actors.addChild(stall.root);
    }
    stall.used = true;
    const { root, mesh, cast, rig } = stall;
    const m = rig.pose(b, t);
    mesh.stand({ bones: rig.bones, heading: b.heading, lead: 1, upM: 0, t, flash: 0, outlineM: OUTLINE_M, ink });
    const at = iso(b.x, b.y, 0);
    root.position.set(at.x, at.y);
    // The ink bull is painted into being: it swells up off the floor as the brush goes round.
    const up = ink && b.phase === 'form' ? Math.min(1, b.phaseS / b.spec.formS) ** 0.6 : 1;
    root.scale.set(m.Z * (ink ? INK_SIZE : 1) * (0.5 + 0.5 * up));
    root.alpha = m.alpha * Math.min(1, up * 1.5);
    // Over something, it is drawn in front of what it clears, not behind it.
    const down = iso(b.x + Math.cos(b.heading) * b.leapM, b.y + Math.sin(b.heading) * b.leapM, 0);
    root.zIndex = b.leapM > 0 ? Math.max(at.y, down.y) + LEAP_DEPTH_M : at.y;
    cast.visible = shadow !== 'low';
    cast.layers = shadow === 'high' ? 3 : 2;
    cast.dark = 0.8 * m.alpha;
    return true;
  }

  end(): void {
    for (const s of this.stalls) s.root.visible = s.used;
  }
}
