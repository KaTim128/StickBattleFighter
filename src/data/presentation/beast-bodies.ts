import type { BeastKind } from '../../abilities/ability-def';

/**
 * The anatomy of Mimic's five animals (owner, 24/12/2026: original animals with Kahrok's Ancient Bison as the reference for build, volume and finish). Like the
 * bison, each is a solid body: chains of rounded cross-sections from rump to skull and from shoulder to paw, under one dark outline, shaded below and lit along
 * the back, with a coat of locks laid over it. Metres, in the animal's own frame: forward, height, side (+ is its leading side; limbs are mirrored).
 */
export type V3 = readonly [number, number, number];

export type BoneName =
  | 'body'
  | 'chest'
  | 'head'
  | 'jaw'
  /** Leading (n) and other (f) side, fore and hind legs: the upper and the lower half. */
  | 'nf1'
  | 'nf2'
  | 'ff1'
  | 'ff2'
  | 'nh1'
  | 'nh2'
  | 'fh1'
  | 'fh2'
  | 'tail1'
  | 'tail2'
  | 'tail3'
  /** Wings, root and tip. */
  | 'nw1'
  | 'nw2'
  | 'fw1'
  | 'fw2';

export interface Bone {
  readonly name: BoneName;
  readonly parent: BoneName | null;
  readonly pivot: V3;
  /** A wing beats about the line of the body instead of swinging fore and aft. */
  readonly wing?: true;
}

/** A tone of the hide, darkest to lightest, or a plain colour. */
export type Tone = 'outline' | 'shade' | 'base' | 'light' | 'lit' | number;

/** A cross-section: which bone carries it, where, half its height and half its width. */
export type Section = readonly [bone: BoneName, fw: number, z: number, side: number, high: number, wide: number];

/** Locks (fur), plates (scutes) or feathers over a chain. Angles run from the spine (0) round to the belly (pi). */
export interface Coat {
  readonly rows: readonly number[];
  readonly gapM: number;
  readonly longM: number;
  readonly wideM: number;
  /** How far the tips stand off the hide. */
  readonly standM: number;
  /** Tones from the spine down. */
  readonly tones: readonly Tone[];
  /** Only this stretch of the chain (0 to 1). */
  readonly from?: number;
  readonly to?: number;
  /** Which way it lies: with the chain or against it (a trunk runs rump to neck, so its coat lies against). */
  readonly lie: 1 | -1;
}

/** A chain of flesh. */
export interface Flesh {
  readonly sections: readonly Section[];
  readonly coats?: readonly Coat[];
  /** The hide here, when it is not the animal's own (a bald head, a horny shank). */
  readonly tones?: Readonly<Partial<Record<'shade' | 'base' | 'light', number>>>;
  /** Its first stretch melts into the body with no outline between (0 to 1 of the chain). */
  readonly melt?: number;
  /** Belly and throat in this colour instead of shadow. */
  readonly under?: number;
  /** Drawn straight after this chain and before the next (what lies inside a mouth). */
  readonly marks?: readonly (Lump | Stroke)[];
}

/** A swell of muscle, an ear, a nose: an ellipsoid. `out` hides it when that side is turned away; `twin` puts another on the other side. */
export interface Lump {
  readonly bone: BoneName;
  readonly at: V3;
  readonly r: V3;
  readonly tone: Tone;
  readonly alpha?: number;
  readonly rim?: true;
  readonly out?: V3;
  readonly twin?: true;
}

/** A tapering stroke: a crease, a tooth, a claw, a feather. */
export interface Stroke {
  readonly bone: BoneName;
  readonly pts: readonly V3[];
  readonly w: readonly number[];
  readonly tone: Tone;
  readonly alpha?: number;
  readonly out?: V3;
  /** Seen only while the jaws are open. */
  readonly roar?: true;
  readonly twin?: true;
}

export interface Eye {
  readonly bone: BoneName;
  readonly at: V3;
  readonly r: number;
  readonly iris: number;
}

/** One piece of the animal, painted in one go: pieces go back to front by their depth. `twin` makes the other side's too. */
export interface Piece {
  readonly flesh: readonly Flesh[];
  /** Drawn before the flesh (a far ear, the inside of a mouth) and after it. */
  readonly behind?: readonly (Lump | Stroke)[];
  readonly lumps?: readonly (Lump | Stroke)[];
  readonly eyes?: readonly Eye[];
  readonly twin?: true;
  /** Nudged toward (+) or away from the viewer when pieces are put in order. */
  readonly over?: number;
}

export interface BeastBody {
  readonly hide: {
    readonly outline: number;
    readonly shade: number;
    readonly base: number;
    readonly light: number;
    readonly lit: number;
  };
  readonly bones: readonly Bone[];
  readonly pieces: readonly Piece[];
  /** The hind feet it rears up on, and the middle of its mass: forward, height. */
  readonly rearOn: readonly [number, number];
  readonly centre: readonly [number, number];
  /** Width of its shadow beside a stickman's. */
  readonly shadow: number;
  /** How far off the floor it is held, metres (an eagle is on the wing). */
  readonly aloftM: number;
  /** Swing of each step, and how far the jaws open, radians. */
  readonly step: number;
  readonly gape: number;
}

const TOOTH = 0xe8dcc0;
const MAW = 0x5c1a18;
const TONGUE = 0x9c3a34;

const bone = (name: BoneName, parent: BoneName | null, fw: number, z: number, side = 0): Bone => ({
  name,
  parent,
  pivot: [fw, z, side],
});

/** The bones of a pair of limbs, one each side. */
const pair = (limb: 'f' | 'h', parent: BoneName, top: V3, joint: V3): Bone[] =>
  (['n', 'f'] as const).flatMap((s) => {
    const k = s === 'n' ? 1 : -1;
    return [
      bone(`${s}${limb}1`, parent, top[0], top[1], top[2] * k),
      bone(`${s}${limb}2`, `${s}${limb}1`, joint[0], joint[1], joint[2] * k),
    ];
  });

/** Claws or toes fanned across the front of a paw. */
const claws = (
  b: BoneName,
  fw: number,
  z: number,
  side: number,
  spread: number,
  long: number,
  w: number,
  tone: Tone,
): Stroke[] =>
  [-1, -0.33, 0.33, 1].map((k) => ({
    bone: b,
    pts: [
      [fw, z, side + spread * k],
      [fw + long * 0.6, z - 0.005, side + spread * k * 1.15],
      [fw + long, Math.max(0.005, z - 0.05), side + spread * k * 1.2],
    ],
    w: [w, w * 0.8, 0.004],
    tone,
  }));

/** Teeth along a jaw, pointing up or down. */
const teeth = (b: BoneName, from: V3, to: V3, n: number, long: number, w: number, roar = true): Stroke[] =>
  Array.from({ length: n }, (_, i) => {
    const u = n > 1 ? i / (n - 1) : 0;
    const p: V3 = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, from[2] + (to[2] - from[2]) * u];
    return {
      bone: b,
      pts: [p, [p[0] + 0.006, p[1] + long * (i % 2 ? 0.7 : 1), p[2]]],
      w: [w, 0.004],
      tone: TOOTH,
      twin: true,
      ...(roar ? { roar } : {}),
    };
  });

/** Broad teeth rooted along the lip, big and small by turns, seen only on the side turned to the viewer. */
const lipTeeth = (b: BoneName, from: V3, to: V3, n: number, long: number, w: number): Stroke[] =>
  teeth(b, from, to, n, long, w, false).map((t, i) => ({ ...t, w: [i % 2 ? w * 0.75 : w, 0.004], out: [0.25, 0, 1] }));

const gorilla: BeastBody = {
  hide: { outline: 0x0c0a0c, shade: 0x1b181b, base: 0x2f2a2d, light: 0x443d40, lit: 0x625a5c },
  rearOn: [-0.4, 0],
  centre: [0, 0.85],
  shadow: 2.2,
  aloftM: 0,
  step: 0.3,
  gape: 0.42,
  bones: [
    bone('body', null, -0.3, 0.8),
    bone('chest', 'body', -0.05, 0.9),
    bone('head', 'chest', 0.55, 1.2),
    bone('jaw', 'head', 0.76, 1.14),
    ...pair('f', 'chest', [0.36, 1.12, 0.36], [0.4, 0.66, 0.5]),
    ...pair('h', 'body', [-0.52, 0.62, 0.2], [-0.28, 0.4, 0.3]),
  ],
  pieces: [
    {
      flesh: [
        {
          sections: [
            ['body', -0.72, 0.58, 0, 0.2, 0.22],
            ['body', -0.55, 0.66, 0, 0.3, 0.31],
            ['body', -0.25, 0.8, 0, 0.34, 0.36],
            ['chest', 0.05, 0.96, 0, 0.39, 0.42],
            ['chest', 0.32, 1.08, 0, 0.42, 0.46],
            ['chest', 0.52, 1.14, 0, 0.32, 0.36],
          ],
          coats: [
            // The silver saddle of a grown male over his back.
            {
              rows: [0.12, 0.42, 0.74],
              gapM: 0.1,
              longM: 0.2,
              wideM: 0.05,
              standM: 0.02,
              tones: [0x8d8686, 0x6f6869, 'lit'],
              from: 0.12,
              to: 0.62,
              lie: -1,
            },
            {
              rows: [0.25, 0.6, 0.95],
              gapM: 0.11,
              longM: 0.2,
              wideM: 0.055,
              standM: 0.035,
              tones: ['lit', 'light', 'light'],
              from: 0.62,
              lie: -1,
            },
            {
              rows: [1.15, 1.5, 1.85],
              gapM: 0.12,
              longM: 0.18,
              wideM: 0.05,
              standM: 0.02,
              tones: ['light', 'base', 'shade'],
              lie: -1,
            },
          ],
        },
      ],
      lumps: [
        // The bare breast.
        { bone: 'chest', at: [0.52, 0.94, 0.17], r: [0.16, 0.2, 0.17], tone: 0x4d4446, out: [0.9, 0, 0.4], twin: true },
        { bone: 'chest', at: [0.6, 0.99, 0.16], r: [0.09, 0.11, 0.1], tone: 0x655a5b, out: [0.9, 0, 0.4], twin: true },
        {
          bone: 'body',
          at: [-0.5, 0.74, 0.22],
          r: [0.2, 0.18, 0.12],
          tone: 'light',
          alpha: 0.6,
          out: [0, 0, 1],
          twin: true,
        },
      ],
    },
    {
      twin: true,
      over: 0.05,
      flesh: [
        {
          melt: 0.3,
          sections: [
            ['nf1', 0.32, 1.12, 0.33, 0.29, 0.26],
            ['nf1', 0.38, 0.92, 0.45, 0.25, 0.235],
            ['nf1', 0.36, 0.72, 0.5, 0.17, 0.165],
            ['nf2', 0.43, 0.5, 0.5, 0.2, 0.19],
            ['nf2', 0.52, 0.27, 0.47, 0.145, 0.14],
            ['nf2', 0.58, 0.13, 0.45, 0.12, 0.13],
          ],
          coats: [
            {
              rows: [0.3, 0.9, 1.5, 2.1],
              gapM: 0.11,
              longM: 0.13,
              wideM: 0.055,
              standM: 0.02,
              tones: ['lit', 'light', 'base', 'shade'],
              from: 0.05,
              to: 0.82,
              lie: 1,
            },
          ],
        },
      ],
      lumps: [
        { bone: 'nf1', at: [0.32, 1.12, 0.5], r: [0.17, 0.19, 0.09], tone: 'light', alpha: 0.7, out: [0, 0.2, 1] },
        // The fist it leans on, knuckles down.
        { bone: 'nf2', at: [0.63, 0.1, 0.45], r: [0.12, 0.1, 0.14], tone: 0x3d3537, rim: true },
        ...[-0.09, -0.03, 0.03, 0.09].map(
          (s): Lump => ({ bone: 'nf2', at: [0.71, 0.075, 0.45 + s], r: [0.05, 0.065, 0.028], tone: 0x5a4f50 }),
        ),
      ],
    },
    {
      twin: true,
      flesh: [
        {
          melt: 0.35,
          sections: [
            ['nh1', -0.52, 0.62, 0.2, 0.25, 0.2],
            ['nh1', -0.34, 0.44, 0.3, 0.19, 0.17],
            ['nh2', -0.4, 0.2, 0.31, 0.12, 0.12],
            ['nh2', -0.38, 0.08, 0.31, 0.08, 0.1],
            ['nh2', -0.2, 0.06, 0.32, 0.065, 0.11],
          ],
          coats: [
            {
              rows: [0.5, 1.2, 1.9],
              gapM: 0.11,
              longM: 0.1,
              wideM: 0.05,
              standM: 0.015,
              tones: ['light', 'base', 'shade'],
              to: 0.65,
              lie: 1,
            },
          ],
        },
      ],
      lumps: [{ bone: 'nh2', at: [-0.17, 0.055, 0.32], r: [0.09, 0.05, 0.1], tone: 0x4a4042 }],
    },
    {
      over: 0.12,
      flesh: [
        {
          sections: [
            ['chest', 0.48, 1.16, 0, 0.29, 0.3],
            ['head', 0.62, 1.31, 0, 0.28, 0.21],
            ['head', 0.74, 1.34, 0, 0.22, 0.18],
            ['head', 0.84, 1.3, 0, 0.13, 0.15],
          ],
          melt: 0.35,
          coats: [
            {
              rows: [0, 0.4, 0.8, 1.25],
              gapM: 0.08,
              longM: 0.15,
              wideM: 0.05,
              standM: 0.035,
              tones: ['light', 'light', 'base', 'base'],
              to: 0.8,
              lie: -1,
            },
          ],
        },
        {
          // The jaw, then the broad flat muzzle over it: bare and heavy.
          sections: [
            ['jaw', 0.79, 1.12, 0, 0.09, 0.13],
            ['jaw', 0.92, 1.075, 0, 0.06, 0.1],
          ],
          tones: { shade: 0x241e20, base: 0x3b3234, light: 0x463c3e },
        },
        {
          melt: 0.6,
          sections: [
            ['head', 0.82, 1.24, 0, 0.11, 0.135],
            ['head', 0.9, 1.19, 0, 0.09, 0.12],
            ['head', 0.97, 1.16, 0, 0.065, 0.1],
          ],
          tones: { shade: 0x352c2e, base: 0x4c4143, light: 0x61555a },
        },
      ],
      behind: [
        {
          bone: 'head',
          at: [0.65, 1.3, 0.21],
          r: [0.045, 0.06, 0.025],
          tone: 0x463c3e,
          rim: true,
          twin: true,
          out: [0, 0, -1],
        },
      ],
      lumps: [
        // Nostrils and the line of the mouth, then the ears and the shelf of the brow.
        {
          bone: 'head',
          at: [1.0, 1.215, 0.035],
          r: [0.028, 0.022, 0.03],
          tone: 0x140f10,
          out: [1, 0.2, 0.3],
          twin: true,
        },
        {
          bone: 'head',
          pts: [
            [0.88, 1.12, 0.12],
            [0.97, 1.115, 0.09],
            [1.03, 1.12, 0],
          ],
          w: [0.01, 0.022, 0.018],
          tone: 0x140d0e,
          out: [0.7, 0, 0.7],
          twin: true,
        },
        {
          bone: 'head',
          at: [0.65, 1.3, 0.21],
          r: [0.045, 0.06, 0.03],
          tone: 0x54494a,
          rim: true,
          twin: true,
          out: [0, 0, 1],
        },
        {
          bone: 'head',
          pts: [
            [0.82, 1.38, 0.15],
            [0.91, 1.355, 0.09],
            [0.94, 1.345, 0],
          ],
          w: [0.04, 0.065, 0.06],
          tone: 'base',
          out: [0.8, 0, 0.5],
          twin: true,
        },
      ],
      eyes: [{ bone: 'head', at: [0.9, 1.295, 0.085], r: 0.022, iris: 0xb0672a }],
    },
  ],
};

const panther: BeastBody = {
  hide: { outline: 0x07070b, shade: 0x13131b, base: 0x23232e, light: 0x363747, lit: 0x565a72 },
  rearOn: [-0.55, 0],
  centre: [0, 0.6],
  shadow: 2.1,
  aloftM: 0,
  step: 0.4,
  gape: 0.62,
  bones: [
    bone('body', null, -0.3, 0.62),
    bone('chest', 'body', 0, 0.62),
    bone('head', 'chest', 0.76, 0.76),
    bone('jaw', 'head', 0.93, 0.74),
    ...pair('f', 'chest', [0.46, 0.68, 0.15], [0.38, 0.42, 0.19]),
    ...pair('h', 'body', [-0.6, 0.64, 0.12], [-0.4, 0.4, 0.18]),
    bone('tail1', 'body', -0.78, 0.68),
    bone('tail2', 'tail1', -1.12, 0.44),
    bone('tail3', 'tail2', -1.42, 0.4),
  ],
  pieces: [
    {
      flesh: [
        {
          sections: [
            ['body', -0.78, 0.64, 0, 0.13, 0.13],
            ['body', -0.62, 0.66, 0, 0.21, 0.19],
            ['body', -0.36, 0.65, 0, 0.2, 0.18],
            ['body', -0.1, 0.63, 0, 0.195, 0.175],
            ['chest', 0.18, 0.62, 0, 0.23, 0.2],
            ['chest', 0.44, 0.66, 0, 0.265, 0.22],
            ['chest', 0.62, 0.71, 0, 0.2, 0.17],
            ['chest', 0.76, 0.77, 0, 0.155, 0.14],
          ],
          coats: [
            { rows: [0.35], gapM: 0.13, longM: 0.2, wideM: 0.03, standM: 0, tones: ['lit'], from: 0.06, lie: -1 },
            {
              rows: [0.8, 1.25, 1.7],
              gapM: 0.15,
              longM: 0.14,
              wideM: 0.035,
              standM: 0.004,
              tones: ['light', 'light', 'shade'],
              from: 0.06,
              lie: -1,
            },
          ],
        },
      ],
      lumps: [
        {
          bone: 'chest',
          at: [0.44, 0.84, 0.1],
          r: [0.16, 0.09, 0.07],
          tone: 'light',
          alpha: 0.85,
          out: [0, 0.3, 1],
          twin: true,
        },
        {
          bone: 'body',
          at: [-0.6, 0.78, 0.1],
          r: [0.16, 0.09, 0.07],
          tone: 'light',
          alpha: 0.8,
          out: [0, 0.3, 1],
          twin: true,
        },
        // The ribs and the hollow behind them.
        ...[0.22, 0.12, 0.02].map(
          (f): Stroke => ({
            bone: 'chest',
            pts: [
              [f + 0.03, 0.74, 0.18],
              [f, 0.62, 0.205],
              [f + 0.03, 0.5, 0.17],
            ],
            w: [0.005, 0.02, 0.005],
            tone: 'shade',
            out: [0, 0, 1],
            twin: true,
          }),
        ),
      ],
    },
    {
      twin: true,
      over: 0.03,
      flesh: [
        {
          melt: 0.32,
          sections: [
            ['nf1', 0.45, 0.72, 0.13, 0.19, 0.12],
            ['nf1', 0.42, 0.54, 0.17, 0.14, 0.11],
            ['nf1', 0.37, 0.42, 0.18, 0.1, 0.085],
            ['nf2', 0.41, 0.26, 0.18, 0.075, 0.068],
            ['nf2', 0.44, 0.11, 0.18, 0.06, 0.06],
            ['nf2', 0.53, 0.055, 0.18, 0.055, 0.075],
          ],
          coats: [
            {
              rows: [0.9],
              gapM: 0.11,
              longM: 0.13,
              wideM: 0.03,
              standM: 0.002,
              tones: ['lit'],
              from: 0.04,
              to: 0.6,
              lie: 1,
            },
          ],
        },
      ],
      lumps: [
        { bone: 'nf1', at: [0.45, 0.68, 0.23], r: [0.1, 0.13, 0.05], tone: 'light', alpha: 0.85, out: [0, 0, 1] },
        ...claws('nf2', 0.565, 0.045, 0.18, 0.042, 0.06, 0.018, TOOTH),
      ],
    },
    {
      twin: true,
      flesh: [
        {
          melt: 0.3,
          sections: [
            ['nh1', -0.6, 0.66, 0.12, 0.21, 0.13],
            ['nh1', -0.5, 0.48, 0.16, 0.165, 0.12],
            ['nh1', -0.42, 0.38, 0.18, 0.11, 0.09],
            ['nh2', -0.6, 0.26, 0.18, 0.07, 0.06],
            ['nh2', -0.7, 0.2, 0.18, 0.06, 0.055],
            ['nh2', -0.64, 0.07, 0.18, 0.05, 0.055],
            ['nh2', -0.52, 0.05, 0.18, 0.05, 0.07],
          ],
          coats: [
            {
              rows: [0.9],
              gapM: 0.11,
              longM: 0.13,
              wideM: 0.03,
              standM: 0.002,
              tones: ['lit'],
              from: 0.04,
              to: 0.4,
              lie: 1,
            },
          ],
        },
      ],
      lumps: [
        { bone: 'nh1', at: [-0.57, 0.6, 0.23], r: [0.12, 0.13, 0.05], tone: 'light', alpha: 0.8, out: [0, 0, 1] },
        ...claws('nh2', -0.49, 0.042, 0.18, 0.04, 0.05, 0.016, TOOTH),
      ],
    },
    {
      over: -0.1,
      flesh: [
        {
          melt: 0.1,
          sections: [
            ['tail1', -0.8, 0.67, 0, 0.065, 0.065],
            ['tail1', -0.98, 0.54, 0, 0.05, 0.05],
            ['tail2', -1.14, 0.43, 0, 0.045, 0.045],
            ['tail2', -1.32, 0.37, 0, 0.043, 0.043],
            ['tail3', -1.48, 0.41, 0, 0.043, 0.043],
            ['tail3', -1.6, 0.54, 0, 0.047, 0.047],
            ['tail3', -1.6, 0.66, 0, 0.035, 0.035],
          ],
        },
      ],
    },
    {
      over: 0.15,
      flesh: [
        {
          melt: 0.25,
          sections: [
            ['chest', 0.7, 0.75, 0, 0.16, 0.14],
            ['head', 0.84, 0.83, 0, 0.155, 0.15],
            ['head', 0.95, 0.85, 0, 0.13, 0.14],
            ['head', 1.05, 0.8, 0, 0.085, 0.1],
            ['head', 1.13, 0.78, 0, 0.065, 0.08],
          ],
          coats: [
            { rows: [0.5], gapM: 0.1, longM: 0.12, wideM: 0.03, standM: 0.002, tones: ['light'], to: 0.6, lie: -1 },
          ],
        },
        {
          sections: [
            ['jaw', 0.94, 0.73, 0, 0.055, 0.09],
            ['jaw', 1.09, 0.705, 0, 0.035, 0.06],
          ],
          melt: 0.4,
        },
      ],
      behind: [
        {
          bone: 'head',
          at: [0.85, 0.98, 0.1],
          r: [0.035, 0.065, 0.045],
          tone: 'base',
          rim: true,
          twin: true,
          out: [0.3, 0, -1],
        },
        { bone: 'jaw', at: [1.02, 0.745, 0], r: [0.09, 0.02, 0.055], tone: TONGUE },
      ],
      lumps: [
        {
          bone: 'head',
          at: [0.85, 0.98, 0.1],
          r: [0.035, 0.065, 0.045],
          tone: 'base',
          rim: true,
          twin: true,
          out: [-0.3, 0, 1],
        },
        {
          bone: 'head',
          at: [0.875, 0.975, 0.1],
          r: [0.02, 0.04, 0.026],
          tone: 0x54465a,
          twin: true,
          out: [0.9, 0, 0.4],
        },
        // The broad cheek, the pale-lit bridge of the nose, the muzzle pads and the nose.
        {
          bone: 'head',
          at: [0.92, 0.79, 0.1],
          r: [0.08, 0.07, 0.05],
          tone: 'light',
          alpha: 0.8,
          out: [0.2, 0, 1],
          twin: true,
        },
        {
          bone: 'head',
          at: [1.12, 0.765, 0.035],
          r: [0.05, 0.04, 0.045],
          tone: 'light',
          out: [0.8, 0, 0.6],
          twin: true,
        },
        {
          bone: 'head',
          pts: [
            [0.98, 0.94, 0],
            [1.08, 0.87, 0],
            [1.16, 0.825, 0],
          ],
          w: [0.05, 0.05, 0.03],
          tone: 'light',
          alpha: 0.9,
          out: [0.6, 1, 0],
        },
        { bone: 'head', at: [1.185, 0.81, 0], r: [0.025, 0.022, 0.035], tone: 0x3a2a33, out: [1, 0.2, 0] },
        ...teeth('head', [1.13, 0.735, 0.045], [1.05, 0.735, 0.07], 3, -0.06, 0.022),
        ...teeth('jaw', [1.12, 0.725, 0.04], [1.04, 0.73, 0.06], 3, 0.045, 0.018),
      ],
      eyes: [{ bone: 'head', at: [1.035, 0.875, 0.085], r: 0.026, iris: 0xf2b32c }],
    },
  ],
};

const SCUTE: Coat = {
  rows: [0.28, 0.72, 1.12],
  gapM: 0.13,
  longM: 0.11,
  wideM: 0.06,
  standM: 0.055,
  tones: ['lit', 'light', 'light'],
  lie: -1,
};
const HORNY = 0xc9b98c;

const crocodile: BeastBody = {
  hide: { outline: 0x10130a, shade: 0x24291a, base: 0x3d4527, light: 0x566034, lit: 0x7b8449 },
  rearOn: [-0.5, 0],
  centre: [0, 0.4],
  shadow: 2.6,
  aloftM: 0,
  step: 0.34,
  gape: 0.62,
  bones: [
    bone('body', null, -0.2, 0.4),
    bone('chest', 'body', 0.05, 0.4),
    bone('head', 'chest', 0.66, 0.4),
    bone('jaw', 'head', 0.78, 0.35),
    ...pair('f', 'chest', [0.42, 0.4, 0.26], [0.36, 0.3, 0.52]),
    ...pair('h', 'body', [-0.5, 0.4, 0.24], [-0.38, 0.3, 0.52]),
    bone('tail1', 'body', -0.7, 0.36),
    bone('tail2', 'tail1', -1.1, 0.3),
    bone('tail3', 'tail2', -1.5, 0.24),
  ],
  pieces: [
    {
      flesh: [
        {
          under: 0x8f8a5a,
          sections: [
            ['tail3', -2.05, 0.2, 0, 0.05, 0.03],
            ['tail3', -1.8, 0.21, 0, 0.09, 0.05],
            ['tail2', -1.45, 0.25, 0, 0.13, 0.09],
            ['tail1', -1.08, 0.31, 0, 0.165, 0.15],
            ['body', -0.72, 0.36, 0, 0.2, 0.22],
            ['body', -0.4, 0.4, 0, 0.25, 0.32],
            ['body', 0, 0.42, 0, 0.27, 0.36],
            ['chest', 0.35, 0.42, 0, 0.245, 0.32],
            ['chest', 0.6, 0.42, 0, 0.19, 0.24],
          ],
          coats: [
            // Two crests along the tail, plates over the back, and rows of scales down the flank.
            { ...SCUTE, rows: [0.05], standM: 0.1, wideM: 0.07, from: 0.05, to: 0.5, tones: ['light'] },
            { ...SCUTE, from: 0.42 },
            {
              rows: [1.5, 1.85],
              gapM: 0.12,
              longM: 0.07,
              wideM: 0.05,
              standM: 0.005,
              tones: ['light', 0x77763f],
              from: 0.25,
              lie: -1,
            },
          ],
        },
      ],
    },
    {
      twin: true,
      over: 0.02,
      flesh: [
        {
          melt: 0.2,
          sections: [
            ['nf1', 0.42, 0.4, 0.28, 0.13, 0.13],
            ['nf1', 0.38, 0.31, 0.48, 0.105, 0.105],
            ['nf2', 0.44, 0.16, 0.55, 0.08, 0.08],
            ['nf2', 0.5, 0.06, 0.57, 0.055, 0.075],
            ['nf2', 0.58, 0.04, 0.58, 0.04, 0.085],
          ],
          coats: [
            {
              rows: [0.4, 1.1],
              gapM: 0.08,
              longM: 0.07,
              wideM: 0.04,
              standM: 0.015,
              tones: ['lit', 'light'],
              to: 0.75,
              lie: 1,
            },
          ],
        },
      ],
      lumps: claws('nf2', 0.6, 0.04, 0.58, 0.06, 0.09, 0.026, HORNY),
    },
    {
      twin: true,
      flesh: [
        {
          melt: 0.2,
          sections: [
            ['nh1', -0.5, 0.4, 0.26, 0.165, 0.15],
            ['nh1', -0.4, 0.32, 0.48, 0.13, 0.12],
            ['nh2', -0.56, 0.17, 0.57, 0.085, 0.085],
            ['nh2', -0.56, 0.06, 0.59, 0.055, 0.08],
            ['nh2', -0.44, 0.04, 0.6, 0.04, 0.09],
          ],
          coats: [
            {
              rows: [0.4, 1.1],
              gapM: 0.08,
              longM: 0.07,
              wideM: 0.04,
              standM: 0.015,
              tones: ['lit', 'light'],
              to: 0.75,
              lie: 1,
            },
          ],
        },
      ],
      lumps: claws('nh2', -0.41, 0.04, 0.6, 0.065, 0.09, 0.026, HORNY),
    },
    {
      over: 0.2,
      flesh: [
        {
          // A deep lower jaw, with the tongue and the teeth standing in it: seen as the mouth opens.
          under: 0x8f8a5a,
          sections: [
            ['jaw', 0.7, 0.33, 0, 0.12, 0.2],
            ['jaw', 0.92, 0.29, 0, 0.08, 0.165],
            ['jaw', 1.18, 0.285, 0, 0.055, 0.125],
            ['jaw', 1.42, 0.3, 0, 0.042, 0.095],
          ],
          marks: [
            { bone: 'jaw', at: [1.12, 0.333, 0], r: [0.31, 0.014, 0.1], tone: MAW },
            { bone: 'jaw', at: [1.08, 0.345, 0], r: [0.22, 0.014, 0.06], tone: TONGUE },
            // The skin at the corner of the mouth, stretched between the jaws.
            { bone: 'head', at: [0.93, 0.345, 0], r: [0.12, 0.075, 0.125], tone: MAW },
            ...lipTeeth('jaw', [1.42, 0.33, 0.07], [1.02, 0.342, 0.115], 5, 0.07, 0.036),
          ],
        },
        {
          melt: 0.35,
          under: 0x465029,
          sections: [
            ['chest', 0.58, 0.42, 0, 0.185, 0.23],
            ['head', 0.78, 0.44, 0, 0.145, 0.215],
            ['head', 0.92, 0.435, 0, 0.12, 0.185],
            ['head', 1.12, 0.4, 0, 0.082, 0.145],
            ['head', 1.32, 0.385, 0, 0.064, 0.12],
            ['head', 1.46, 0.39, 0, 0.068, 0.115],
          ],
          coats: [
            { ...SCUTE, rows: [0.3, 0.8], to: 0.3 },
            {
              rows: [0.4, 0.9],
              gapM: 0.1,
              longM: 0.05,
              wideM: 0.045,
              standM: 0.008,
              tones: ['lit', 'light'],
              from: 0.45,
              lie: -1,
            },
          ],
        },
      ],
      lumps: [
        // The lip, turning up into the cheek at the corner, and the teeth that hang over it.
        {
          bone: 'head',
          pts: [
            [1.5, 0.35, 0.07],
            [1.32, 0.337, 0.09],
            [1.12, 0.34, 0.115],
            [0.92, 0.35, 0.15],
            [0.82, 0.385, 0.2],
          ],
          w: [0.012, 0.018, 0.02, 0.02, 0.005],
          tone: 'outline',
          out: [0, 0, 1],
          twin: true,
        },
        ...lipTeeth('head', [1.49, 0.35, 0.075], [0.98, 0.348, 0.138], 7, -0.075, 0.042),
        // The eyes ride high on their own knobs, the nostrils on another at the tip.
        {
          bone: 'head',
          at: [0.92, 0.55, 0.1],
          r: [0.085, 0.055, 0.05],
          tone: 'light',
          twin: true,
          out: [0, 1, 0.5],
        },
        {
          bone: 'head',
          at: [1.45, 0.45, 0.035],
          r: [0.05, 0.026, 0.035],
          tone: 'lit',
          twin: true,
          out: [0.4, 1, 0.3],
        },
        {
          bone: 'head',
          at: [1.47, 0.468, 0.035],
          r: [0.014, 0.01, 0.014],
          tone: 0x0c0f07,
          twin: true,
          out: [0.4, 1, 0.3],
        },
      ],
      eyes: [{ bone: 'head', at: [0.945, 0.56, 0.14], r: 0.026, iris: 0xe9b52e }],
    },
  ],
};

/** One long feather, broad to a blunt tip. */
const feather = (b: BoneName, root: V3, tip: V3, w: number, tone: Tone): Stroke => ({
  bone: b,
  pts: [root, [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2, (root[2] + tip[2]) / 2], tip],
  w: [w * 0.75, w, w * 0.3],
  tone,
});
/** A row of feathers fanned between two, each over the last with a dark edge between. */
const fan = (
  b: BoneName,
  n: number,
  root: readonly [V3, V3],
  tip: readonly [V3, V3],
  w: number,
  tones: readonly Tone[],
): Stroke[] =>
  Array.from({ length: n }, (_, i) => {
    const u = n > 1 ? i / (n - 1) : 0;
    const at = ([a, c]: readonly [V3, V3]): V3 => [
      a[0] + (c[0] - a[0]) * u,
      a[1] + (c[1] - a[1]) * u,
      a[2] + (c[2] - a[2]) * u,
    ];
    return [
      feather(b, at(root), at(tip), w * 1.35, 'outline'),
      feather(b, at(root), at(tip), w, tones[i % tones.length]!),
    ];
  }).flat();

const WHITE = { shade: 0xa9a496, base: 0xd9d4c6, light: 0xf3efe4 } as const;
const YELLOW = { shade: 0x8f6112, base: 0xcf9420, light: 0xeeba45 } as const;

const eagle: BeastBody = {
  hide: { outline: 0x140b06, shade: 0x2b190d, base: 0x452a17, light: 0x633f22, lit: 0x8a5c33 },
  rearOn: [0, 0.4],
  centre: [0, 0.78],
  shadow: 1.1,
  aloftM: 0.42,
  step: 0,
  gape: 0.35,
  bones: [
    bone('body', null, 0, 0.78),
    bone('head', 'body', 0.24, 0.87),
    bone('jaw', 'head', 0.44, 0.91),
    ...pair('f', 'body', [0, 0.7, 0.07], [0.04, 0.56, 0.08]),
    bone('tail1', 'body', -0.28, 0.74),
    { ...bone('nw1', 'body', 0.1, 0.86, 0.1), wing: true },
    { ...bone('nw2', 'nw1', 0.14, 0.88, 0.52), wing: true },
    { ...bone('fw1', 'body', 0.1, 0.86, -0.1), wing: true },
    { ...bone('fw2', 'fw1', 0.14, 0.88, -0.52), wing: true },
  ],
  pieces: [
    {
      over: -0.05,
      flesh: [],
      lumps: fan(
        'tail1',
        7,
        [
          [-0.26, 0.74, -0.05],
          [-0.26, 0.74, 0.05],
        ],
        [
          [-0.62, 0.69, -0.2],
          [-0.62, 0.69, 0.2],
        ],
        0.075,
        [WHITE.base, WHITE.light],
      ),
    },
    {
      flesh: [
        {
          sections: [
            ['body', -0.32, 0.74, 0, 0.06, 0.07],
            ['body', -0.17, 0.75, 0, 0.115, 0.115],
            ['body', 0.02, 0.77, 0, 0.155, 0.145],
            ['body', 0.17, 0.83, 0, 0.13, 0.12],
            ['head', 0.27, 0.9, 0, 0.1, 0.09],
          ],
          coats: [
            {
              rows: [0.3, 0.8, 1.3, 1.8, 2.3],
              gapM: 0.07,
              longM: 0.1,
              wideM: 0.04,
              standM: 0.012,
              tones: ['lit', 'light', 'lit', 'light', 'base'],
              lie: -1,
            },
          ],
        },
      ],
    },
    {
      twin: true,
      over: -0.04,
      flesh: [
        {
          melt: 0.2,
          sections: [
            ['nf1', 0, 0.71, 0.07, 0.085, 0.065],
            ['nf1', 0.04, 0.58, 0.08, 0.055, 0.05],
          ],
          coats: [
            {
              rows: [0.6, 1.5],
              gapM: 0.05,
              longM: 0.08,
              wideM: 0.035,
              standM: 0.012,
              tones: ['light', 'base'],
              lie: 1,
            },
          ],
        },
        {
          tones: YELLOW,
          sections: [
            ['nf2', 0.045, 0.54, 0.08, 0.024, 0.024],
            ['nf2', 0.06, 0.46, 0.08, 0.026, 0.026],
          ],
        },
      ],
      lumps: [
        ...[
          [0.09, 0.045],
          [0.11, 0],
          [0.09, -0.045],
          [-0.06, 0],
        ].flatMap(([f, s]): Stroke[] => [
          {
            bone: 'nf2',
            pts: [
              [0.06, 0.46, 0.08],
              [0.06 + f! * 0.7, 0.45, 0.08 + s! * 0.8],
              [0.06 + f!, 0.42, 0.08 + s!],
            ],
            w: [0.034, 0.03, 0.022],
            tone: YELLOW.base,
          },
          {
            bone: 'nf2',
            pts: [
              [0.06 + f!, 0.425, 0.08 + s!],
              [0.06 + f! * 1.35, 0.4, 0.08 + s! * 1.1],
              [0.06 + f! * 1.3, 0.355, 0.08 + s! * 1.1],
            ],
            w: [0.024, 0.018, 0.003],
            tone: 0x1b1512,
          },
        ]),
      ],
    },
    {
      // A wing: the long flight feathers first, the shorter coverts over them, then the arm and the small feathers along its edge.
      twin: true,
      over: 0.02,
      flesh: [
        {
          melt: 0.15,
          sections: [
            ['nw1', 0.1, 0.86, 0.09, 0.05, 0.05],
            ['nw1', 0.06, 0.885, 0.28, 0.026, 0.034],
            ['nw1', 0.13, 0.885, 0.5, 0.022, 0.03],
            ['nw2', 0.13, 0.885, 0.7, 0.012, 0.018],
          ],
        },
      ],
      behind: [
        ...fan(
          'nw1',
          7,
          [
            [0.02, 0.86, 0.1],
            [0.08, 0.875, 0.5],
          ],
          [
            [-0.3, 0.84, 0.12],
            [-0.34, 0.86, 0.58],
          ],
          0.085,
          ['shade', 'base'],
        ),
        ...fan(
          'nw2',
          7,
          [
            [0.09, 0.875, 0.5],
            [0.13, 0.88, 0.7],
          ],
          [
            [-0.33, 0.865, 0.66],
            [0.06, 0.9, 1.16],
          ],
          0.07,
          ['shade', 'base'],
        ),
        ...fan(
          'nw1',
          6,
          [
            [0.04, 0.88, 0.12],
            [0.1, 0.89, 0.5],
          ],
          [
            [-0.15, 0.875, 0.13],
            [-0.13, 0.885, 0.55],
          ],
          0.08,
          ['base', 'light'],
        ),
        ...fan(
          'nw2',
          5,
          [
            [0.11, 0.89, 0.5],
            [0.13, 0.89, 0.7],
          ],
          [
            [-0.1, 0.885, 0.6],
            [0.05, 0.895, 0.86],
          ],
          0.06,
          ['base', 'light'],
        ),
      ],
      lumps: [
        ...fan(
          'nw1',
          6,
          [
            [0.07, 0.9, 0.12],
            [0.12, 0.9, 0.5],
          ],
          [
            [-0.03, 0.9, 0.13],
            [0, 0.9, 0.53],
          ],
          0.07,
          ['light', 'lit'],
        ),
      ],
    },
    {
      over: 0.1,
      flesh: [
        {
          melt: 0.25,
          tones: WHITE,
          sections: [
            ['head', 0.27, 0.9, 0, 0.095, 0.085],
            ['head', 0.34, 0.95, 0, 0.09, 0.08],
            ['head', 0.41, 0.95, 0, 0.07, 0.065],
          ],
          coats: [
            {
              rows: [0.2, 0.7, 1.3, 1.9],
              gapM: 0.055,
              longM: 0.09,
              wideM: 0.032,
              standM: 0.014,
              tones: [WHITE.light, WHITE.base, WHITE.light, WHITE.shade],
              to: 0.75,
              lie: -1,
            },
          ],
        },
      ],
      lumps: [
        // The great hooked beak.
        {
          bone: 'jaw',
          pts: [
            [0.42, 0.915, 0],
            [0.49, 0.905, 0],
            [0.525, 0.9, 0],
          ],
          w: [0.045, 0.03, 0.008],
          tone: YELLOW.shade,
        },
        {
          bone: 'head',
          pts: [
            [0.42, 0.95, 0],
            [0.51, 0.955, 0],
            [0.56, 0.915, 0],
            [0.555, 0.865, 0],
          ],
          w: [0.09, 0.075, 0.045, 0.004],
          tone: 'outline',
        },
        {
          bone: 'head',
          pts: [
            [0.43, 0.95, 0],
            [0.505, 0.952, 0],
            [0.548, 0.915, 0],
            [0.55, 0.878, 0],
          ],
          w: [0.066, 0.052, 0.028, 0.003],
          tone: YELLOW.base,
        },
        {
          bone: 'head',
          pts: [
            [0.44, 0.965, 0],
            [0.5, 0.967, 0],
            [0.54, 0.94, 0],
          ],
          w: [0.02, 0.018, 0.004],
          tone: YELLOW.light,
        },
      ],
      eyes: [{ bone: 'head', at: [0.41, 0.965, 0.058], r: 0.017, iris: 0xf0b02a }],
    },
  ],
};

const MUZZLE = 0x9a6d40;
const PAW = 0x2c1a0e;

const bear: BeastBody = {
  hide: { outline: 0x1a0e07, shade: 0x331d0e, base: 0x523017, light: 0x704422, lit: 0x976034 },
  rearOn: [-0.52, 0],
  centre: [0, 0.8],
  shadow: 2.4,
  aloftM: 0,
  step: 0.3,
  gape: 0.55,
  bones: [
    bone('body', null, -0.35, 0.78),
    bone('chest', 'body', -0.05, 0.84),
    bone('head', 'chest', 0.72, 0.92),
    bone('jaw', 'head', 0.98, 0.84),
    ...pair('f', 'chest', [0.42, 0.86, 0.28], [0.44, 0.48, 0.33]),
    ...pair('h', 'body', [-0.6, 0.72, 0.24], [-0.42, 0.42, 0.3]),
  ],
  pieces: [
    {
      flesh: [
        {
          sections: [
            ['body', -0.86, 0.7, 0, 0.22, 0.24],
            ['body', -0.65, 0.76, 0, 0.35, 0.36],
            ['body', -0.3, 0.8, 0, 0.39, 0.42],
            ['chest', 0.05, 0.84, 0, 0.41, 0.43],
            ['chest', 0.36, 0.95, 0, 0.45, 0.42],
            ['chest', 0.6, 0.93, 0, 0.36, 0.35],
            ['chest', 0.76, 0.92, 0, 0.28, 0.28],
          ],
          coats: [
            {
              rows: [0.1, 0.45, 0.8, 1.15],
              gapM: 0.13,
              longM: 0.23,
              wideM: 0.06,
              standM: 0.03,
              tones: ['lit', 'lit', 'light', 'light'],
              lie: -1,
            },
            // The shaggy hump over the shoulders, and long hair hanging under the belly and throat.
            {
              rows: [0, 0.3, 0.6],
              gapM: 0.11,
              longM: 0.24,
              wideM: 0.075,
              standM: 0.085,
              tones: ['light', 'lit', 'light'],
              from: 0.55,
              to: 0.86,
              lie: -1,
            },
            {
              rows: [1.5, 1.85, 2.25],
              gapM: 0.13,
              longM: 0.2,
              wideM: 0.06,
              standM: 0.04,
              tones: ['base', 'base', 'shade'],
              lie: -1,
            },
          ],
        },
      ],
      behind: [{ bone: 'body', at: [-0.98, 0.84, 0], r: [0.09, 0.08, 0.07], tone: 'base', rim: true }],
      lumps: [],
    },
    {
      twin: true,
      over: 0.05,
      flesh: [
        {
          melt: 0.32,
          sections: [
            ['nf1', 0.42, 0.88, 0.26, 0.29, 0.2],
            ['nf1', 0.44, 0.66, 0.32, 0.225, 0.19],
            ['nf1', 0.42, 0.48, 0.34, 0.18, 0.17],
            ['nf2', 0.46, 0.27, 0.34, 0.16, 0.155],
            ['nf2', 0.5, 0.12, 0.34, 0.125, 0.14],
            ['nf2', 0.6, 0.085, 0.34, 0.085, 0.145],
          ],
          coats: [
            {
              rows: [0.3, 0.9, 1.5, 2.1],
              gapM: 0.11,
              longM: 0.14,
              wideM: 0.065,
              standM: 0.025,
              tones: ['lit', 'light', 'base', 'shade'],
              from: 0.05,
              to: 0.85,
              lie: 1,
            },
          ],
        },
      ],
      lumps: claws('nf2', 0.66, 0.08, 0.34, 0.095, 0.13, 0.036, 0xd8c8a4),
    },
    {
      twin: true,
      flesh: [
        {
          melt: 0.3,
          sections: [
            ['nh1', -0.6, 0.74, 0.22, 0.3, 0.2],
            ['nh1', -0.5, 0.52, 0.29, 0.23, 0.18],
            ['nh1', -0.44, 0.42, 0.31, 0.18, 0.16],
            ['nh2', -0.58, 0.22, 0.31, 0.125, 0.125],
            ['nh2', -0.58, 0.1, 0.31, 0.095, 0.12],
            ['nh2', -0.44, 0.07, 0.31, 0.07, 0.125],
          ],
          coats: [
            {
              rows: [0.4, 1.0, 1.6],
              gapM: 0.12,
              longM: 0.13,
              wideM: 0.06,
              standM: 0.02,
              tones: ['lit', 'light', 'base'],
              to: 0.75,
              lie: 1,
            },
          ],
        },
      ],
      lumps: claws('nh2', -0.39, 0.065, 0.31, 0.085, 0.09, 0.03, 0xd8c8a4),
    },
    {
      over: 0.18,
      flesh: [
        {
          sections: [
            ['jaw', 0.94, 0.8, 0, 0.1, 0.15],
            ['jaw', 1.08, 0.755, 0, 0.06, 0.095],
            ['jaw', 1.2, 0.755, 0, 0.045, 0.07],
          ],
        },
        {
          melt: 0.25,
          sections: [
            ['chest', 0.7, 0.93, 0, 0.28, 0.28],
            ['head', 0.86, 0.97, 0, 0.235, 0.24],
            ['head', 0.99, 0.95, 0, 0.18, 0.19],
          ],
          coats: [
            {
              rows: [0.2, 0.6, 1.0, 1.45, 1.9],
              gapM: 0.09,
              longM: 0.16,
              wideM: 0.055,
              standM: 0.035,
              tones: ['lit', 'light', 'lit', 'light', 'base'],
              lie: -1,
            },
          ],
        },
        {
          // The long pale muzzle.
          melt: 0.3,
          tones: { shade: 0x6b4826, base: MUZZLE, light: 0xb98a57 },
          sections: [
            ['head', 1.03, 0.9, 0, 0.115, 0.125],
            ['head', 1.15, 0.875, 0, 0.085, 0.095],
            ['head', 1.26, 0.865, 0, 0.068, 0.08],
          ],
        },
      ],
      behind: [
        {
          bone: 'head',
          at: [0.86, 1.19, 0.17],
          r: [0.04, 0.08, 0.07],
          tone: 'base',
          rim: true,
          twin: true,
          out: [0.2, 0, -1],
        },
        { bone: 'jaw', at: [1.08, 0.805, 0], r: [0.13, 0.025, 0.07], tone: TONGUE },
      ],
      lumps: [
        {
          bone: 'head',
          at: [0.86, 1.19, 0.17],
          r: [0.04, 0.08, 0.07],
          tone: 'base',
          rim: true,
          twin: true,
          out: [-0.2, 0, 1],
        },
        { bone: 'head', at: [0.89, 1.185, 0.17], r: [0.02, 0.05, 0.042], tone: PAW, twin: true, out: [1, 0, 0.35] },
        { bone: 'head', at: [1.32, 0.905, 0], r: [0.04, 0.038, 0.055], tone: 0x100a07, out: [1, 0.3, 0] },
        { bone: 'head', at: [1.335, 0.925, 0], r: [0.015, 0.01, 0.025], tone: 0x5b4a40, out: [1, 0.3, 0] },
        ...teeth('head', [1.27, 0.815, 0.05], [1.14, 0.81, 0.085], 3, -0.065, 0.026),
        ...teeth('jaw', [1.21, 0.785, 0.045], [1.1, 0.79, 0.075], 3, 0.05, 0.022),
      ],
      eyes: [{ bone: 'head', at: [1.08, 1.0, 0.105], r: 0.022, iris: 0xc07a2c }],
    },
  ],
};

export const BEAST_BODIES: Readonly<Record<BeastKind, BeastBody>> = { gorilla, panther, crocodile, eagle, bear };
