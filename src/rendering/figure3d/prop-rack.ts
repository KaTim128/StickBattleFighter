import { Container } from 'pixi.js';
import type { Point } from '../../animation/skeleton';
import { type FigureState, PropMesh } from './figure-mesh';
import { figureModel } from './figure-model';

/** The one file with everything that is held (`scripts/models/props.mjs`). */
export const PROPS = 'props';

/** A handle farther than this from a hand is not in it, metres. */
const HOLD_M = 0.13;
const GUN = -1.38;
/** Things held by a handle that does not run along them: how far round from their length it points. `null` is worn or cupped, not held by a handle. */
const HANDLE_TURN: Readonly<Record<string, number | null>> = {
  pistol: GUN,
  shotgun: GUN,
  'machine-gun': GUN,
  'ink-bow': -Math.PI / 2,
  'bone-shield': null,
  'tower-shield': null,
  pompom: null,
  horn: null,
  repulsor: null,
  'siege-cannon': null,
  'hydraulic-arm': null,
};

const turnOf = (id: string): number | null => (id in HANDLE_TURN ? HANDLE_TURN[id]! : 0);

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

  /** Which way the handle in `hand` points this frame, thumb side first, or null when nothing in it has one. */
  handleAt(hand: Point): number | null {
    let best: { angle: number; missM: number } | null = null;
    for (const m of this.made.values()) {
      const turn = m.visible && m.parent ? turnOf(m.id) : null;
      if (turn === null) continue;
      const { angle, missM } = m.through(hand);
      if (missM < (best?.missM ?? HOLD_M)) best = { angle: angle + turn, missM };
    }
    return best?.angle ?? null;
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    for (const m of this.made.values()) if (!m.parent) m.destroy();
    super.destroy(options);
  }
}
