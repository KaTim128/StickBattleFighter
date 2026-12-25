import { Container } from 'pixi.js';
import type { Bull } from '../abilities/ink-world';
import { BeastMesh } from '../rendering/figure3d/beast-mesh';
import { BisonRig } from '../rendering/figure3d/bison-rig';
import { BISON_MODEL } from '../rendering/figure3d/cast-models';
import { FigureCast } from '../rendering/figure3d/figure-mesh';
import { figureModel } from '../rendering/figure3d/figure-model';
import { graphicsDetail } from '../rendering/graphics-quality';
import { iso } from '../rendering/projection';

const OUTLINE_M = 0.014;

interface Stall {
  readonly root: Container;
  readonly mesh: BeastMesh;
  readonly cast: FigureCast;
  readonly rig: BisonRig;
  used: boolean;
}

/** The solid bodies of the bison on the field, sorted among the fighters by where each one stands. */
export class BisonRack {
  private readonly stalls: Stall[] = [];

  start(): void {
    for (const s of this.stalls) s.used = false;
  }

  /** Stands this bison in the scene; false when it has to be drawn flat (low lighting, or its body is not here yet). */
  stand(b: Bull, t: number, actors: Container | null): boolean {
    const { lighting, shadow } = graphicsDetail();
    const model = actors && lighting !== 'low' ? figureModel(BISON_MODEL) : null;
    if (!actors || !model) return false;
    let stall = this.stalls.find((s) => !s.used);
    if (!stall) {
      const mesh = new BeastMesh(model);
      stall = { root: new Container(), mesh, cast: new FigureCast(mesh), rig: new BisonRig(), used: false };
      stall.root.label = 'bison3d';
      stall.root.addChild(stall.cast, mesh);
      this.stalls.push(stall);
      actors.addChild(stall.root);
    }
    stall.used = true;
    const { root, mesh, cast, rig } = stall;
    const m = rig.pose(b, t);
    mesh.stand({ bones: rig.bones, heading: b.heading, lead: 1, upM: 0, t, flash: 0, outlineM: OUTLINE_M });
    const at = iso(b.x, b.y, 0);
    root.position.set(at.x, at.y);
    root.scale.set(m.Z);
    root.alpha = m.alpha;
    root.zIndex = at.y;
    cast.visible = shadow !== 'low';
    cast.layers = shadow === 'high' ? 3 : 2;
    cast.dark = 0.8 * m.alpha;
    return true;
  }

  end(): void {
    for (const s of this.stalls) s.root.visible = s.used;
  }
}
