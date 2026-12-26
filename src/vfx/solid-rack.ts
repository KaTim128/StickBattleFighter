import { Container } from 'pixi.js';
import type { Lay } from '../rendering/figure3d/figure-pose';
import { PropRack } from '../rendering/figure3d/prop-rack';

/** Solid things an ability puts into the scene (a flung blade, a skull on the floor), each sorted among the fighters at its own depth. */
export class SolidRack {
  private readonly stalls: { readonly root: Container; readonly rack: PropRack }[] = [];
  private used = 0;

  start(): void {
    this.used = 0;
  }

  /** Lays one item at a point of the picture, `size` times its modelled size; false while its model is not here. */
  put(
    actors: Container | null,
    id: string,
    at: { x: number; y: number; depth: number },
    size: number,
    lay: Pick<Lay, 'angle' | 'roll' | 'yaw'>,
    t: number,
    alpha = 1,
  ): boolean {
    if (!actors || size <= 0.01 || alpha <= 0.01) return false;
    let stall = this.stalls[this.used];
    if (!stall) {
      stall = { root: new Container({ label: 'solid3d' }), rack: new PropRack() };
      stall.root.addChild(stall.rack);
      this.stalls.push(stall);
    }
    if (stall.root.parent !== actors) actors.addChild(stall.root);
    stall.rack.begin({ t, outlineM: 0.014 / size });
    const mesh = stall.rack.take(id);
    if (!mesh) return false;
    this.used++;
    mesh.lay({ x: 0, y: 0, ...lay });
    mesh.alpha = alpha;
    stall.root.visible = true;
    stall.root.position.set(at.x, at.y);
    stall.root.scale.set(size);
    stall.root.zIndex = at.depth;
    return true;
  }

  end(): void {
    this.stalls.forEach((s, i) => {
      if (i >= this.used) s.root.visible = false;
    });
  }
}
