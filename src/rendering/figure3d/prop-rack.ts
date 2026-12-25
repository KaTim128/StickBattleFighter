import { Container } from 'pixi.js';
import { type FigureState, PropMesh } from './figure-mesh';
import { figureModel } from './figure-model';

/** The one file with everything that is held (`scripts/models/props.mjs`). */
export const PROPS = 'props';

const RESTING: FigureState = { t: 0, facing: 1, flash: 0, flashColour: 0xffffff, outlineM: 0.011 };

/**
 * The solid things on show in one place this frame: call `begin`, then `take` each item and lay its pieces. Later items are drawn over earlier ones.
 * `take` gives null while the models are not here, and the caller then draws the item flat.
 */
export class PropRack extends Container {
  private readonly made = new Map<string, PropMesh>();
  private count = 0;
  private readonly taken = new Map<string, number>();
  private look = RESTING;

  constructor() {
    super();
    this.label = 'props';
    this.sortableChildren = true;
  }

  begin(look: Partial<FigureState> = {}): void {
    this.look = { ...RESTING, ...look };
    this.count = 0;
    this.taken.clear();
    for (const m of this.made.values()) m.visible = false;
  }

  /** Asking twice in one frame gives two of the item (a pistol in each hand). `worn` leaves it to the body to draw. */
  take(id: string, worn = false): PropMesh | null {
    const nth = this.taken.get(id) ?? 0;
    this.taken.set(id, nth + 1);
    const key = `${id}#${nth}`;
    let mesh = this.made.get(key);
    if (!mesh) {
      const model = figureModel(PROPS);
      if (!model) return null;
      mesh = new PropMesh(model, id);
      this.made.set(key, mesh);
      if (!worn) this.addChild(mesh);
    }
    mesh.visible = true;
    mesh.alpha = 1;
    mesh.zIndex = this.count++;
    mesh.light(this.look);
    return mesh;
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    for (const m of this.made.values()) if (!m.parent) m.destroy();
    super.destroy(options);
  }
}
