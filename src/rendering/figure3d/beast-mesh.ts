import { ISO_T } from '../projection';
import { FigureMesh } from './figure-mesh';
import type { FigureModel } from './figure-model';

/** A bone's place as three rows of (forward, height, side, shift). */
export type BoneRows = ArrayLike<number>;

export interface BeastStand {
  /** Bone name → where it has carried its flesh, in the animal's own frame. */
  readonly bones: Readonly<Record<string, BoneRows>>;
  /** Which way it faces on the map, radians, and which side leads: -1 swaps its left for its right. */
  readonly heading: number;
  readonly lead: 1 | -1;
  /** Lifted this far so no foot sinks into the floor, metres. */
  readonly upM: number;
  /** Render clock, seconds. */
  readonly t: number;
  /** Lit up by a blow, 0 to 1. */
  readonly flash: number;
  readonly outlineM: number;
  /** Drawn in ink: black, white and the greys between, with no colour in its shade. */
  readonly ink?: boolean;
}

/** Every paint taken down to its own grey, as light as it was. */
export const INK_TINT = { colour: 0xc4c4c4, k: 1 } as const;

/** An animal's solid body (TD-419): the fighters' renderer, on the animal's own bones, seen from whichever side its heading shows. */
export class BeastMesh extends FigureMesh {
  private readonly names: readonly string[];

  constructor(model: FigureModel) {
    super(model);
    this.label = 'beast3d';
    this.names = model.bones;
  }

  stand(s: BeastStand): void {
    this.names.forEach((name, i) => {
      const m = s.bones[name];
      if (!m) throw new Error(`the animal has no bone called ${name}`);
      const o = i * 12;
      for (let k = 0; k < 8; k++) this.bone[o + k] = m[k]!;
      for (let k = 8; k < 12; k++) this.bone[o + k] = m[k]! * s.lead;
      this.bone[o + 7]! += s.upM;
    });
    // The floor is seen turned an eighth: heading east runs down and to the right.
    this.seenFrom(s.heading + Math.PI / 4, ISO_T);
    this.light({
      t: s.t,
      facing: 1,
      flash: s.flash,
      flashColour: 0xffffff,
      outlineM: s.outlineM,
      tint: s.ink ? INK_TINT : undefined,
    });
  }
}
