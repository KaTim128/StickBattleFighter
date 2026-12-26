import type { FinisherStyle } from '../data/finishers/finishers';
import type { BurningThing, DustSource } from '../vfx/ability-vfx';

/**
 * The look of every finisher (owner, 10/12/2026). Each style is a pure function from "how far through the finisher" to what the loser's body and the air around it
 * look like this frame; the fight scene only applies the answer. Presentation only: nothing here touches health, state or the match, so a finisher can never change an
 * outcome, and every screen that knows the style and the time since the knock-out draws the same thing.
 *
 * Every style moves the body its own way (flames and a charred husk, a flattened squash, a spiral into the dark, a spinning card, a column of light...) and has its own
 * palette and particle shapes. No style shows gore: bodies burn, shatter, melt, fade or crumble.
 */
type Pt = { x: number; y: number; z: number };

export interface FinisherInput {
  readonly style: FinisherStyle;
  /** 0..1 through the finisher. */
  readonly k: number;
  /** Seconds since the finisher began. */
  readonly timeS: number;
  readonly dtS: number;
  /** Strength of the effects (particle amounts, shake), 1 = as designed. */
  readonly intensity: number;
  readonly rng: () => number;
  /** The floor point under the loser. */
  readonly foot: Pt;
  /** A point along the (fallen) body, `f` = 0 at the feet to 1 at the head, `lift` metres to the side of the body line. */
  readonly at: (f: number) => Pt;
  /** Which way the winner stands from the loser (-1 left of the loser, 1 right), so impacts fly away from the winner. */
  readonly awayX: number;
}

export interface FinisherOutput {
  /** Body colour wash (the hit-flash tint), amount 0..1. */
  readonly tint: { readonly colour: number; readonly amount: number } | null;
  readonly alpha: number;
  /** Whole-figure scale about the feet. */
  readonly growth: number;
  readonly stretchX: number;
  readonly stretchY: number;
  /** Keep only the part of the body above this share of its height (0 = whole body; erodes from the feet). */
  readonly burn: number;
  /** Camera shake added this frame (0..1). */
  readonly shake: number;
  readonly dust: DustSource[];
  readonly burning: BurningThing[];
  readonly smoke: { x: number; y: number; z: number; count: number }[];
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const ease = (v: number): number => {
  const k = clamp01(v);
  return k * k * (3 - 2 * k);
};
/** 0 before `a`, 1 after `b`. */
const span = (k: number, a: number, b: number): number => clamp01((k - a) / (b - a));

/** The beat after the fall when the ground-level effects of a slam begin (share of the finisher). */
const GROUND = 0.06;

function ringPoints(foot: Pt, radius: number, n: number, z: number, spin = 0): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = spin + (i / n) * Math.PI * 2;
    return { x: foot.x + Math.cos(a) * radius, y: foot.y + Math.sin(a) * radius * 0.6, z };
  });
}

function bodyPoints(at: FinisherInput['at'], n: number, from = 0, to = 1): Pt[] {
  return Array.from({ length: n }, (_, i) => at(from + ((to - from) * i) / Math.max(1, n - 1)));
}

const EMPTY: FinisherOutput = {
  tint: null,
  alpha: 1,
  growth: 1,
  stretchX: 1,
  stretchY: 1,
  burn: 0,
  shake: 0,
  dust: [],
  burning: [],
  smoke: [],
};

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type Build = (i: FinisherInput, n: (rate: number) => number) => Partial<FinisherOutput>;

const dust = (points: Pt[], colours: number[], count: number, embers = 0): DustSource => ({
  points,
  colour: colours[0]!,
  colours,
  onlyColours: true,
  count,
  ...(embers > 0 ? { embers } : {}),
});

const flameAt = (p: Pt, height: number, width = 0.5): BurningThing => ({
  x: p.x,
  y: p.y,
  heightM: p.z + height,
  baseM: Math.max(0, p.z - 0.1),
  widthM: width,
});

const STYLES: Readonly<Record<FinisherStyle, Build>> = {
  // 1 Inferno: engulfed, then a charred husk stands for a beat, then crumbles to ash from the feet up.
  charred: (i, n) => {
    const wash = ease(span(i.k, 0, 0.4));
    const out: Mutable<Partial<FinisherOutput>> = { tint: { colour: 0x14100e, amount: 0.15 + wash * 0.8 } };
    if (i.k < 0.55) {
      const fade = 1 - span(i.k, 0.4, 0.55);
      out.burning = bodyPoints(i.at, 4, 0.05, 0.95).map((p) => flameAt(p, 0.7 * fade + 0.15, 0.55));
      out.smoke = [{ ...i.at(0.6), count: n(40) }];
      out.dust = [dust(bodyPoints(i.at, 5), [0xff9a2e, 0xffd25a, 0x3a2a22], n(120), n(30))];
    } else if (i.k < 0.78) {
      out.smoke = [{ ...i.at(0.7), count: n(24) }];
      out.dust = [dust(bodyPoints(i.at, 4), [0x2a1f1a, 0x3a3430, 0x6b3b20], n(26), n(14))];
    } else {
      const b = span(i.k, 0.78, 1);
      out.burn = ease(b);
      out.tint = { colour: 0x0d0a09, amount: 0.95 };
      out.dust = [dust([i.at(b), i.at(Math.max(0, b - 0.06))], [0x2a2420, 0x4a423c, 0x8a7a6a], n(220), n(30))];
    }
    return out;
  },

  // 2 Necro: the body is drawn into a spiral of violet and black, shrinking to nothing.
  void: (i, n) => {
    const pull = ease(span(i.k, 0.25, 0.92));
    const r = 1.6 * (1 - pull) + 0.1;
    return {
      tint: { colour: 0x1a0f2e, amount: 0.2 + ease(span(i.k, 0, 0.5)) * 0.7 },
      growth: 1 - pull * 0.97,
      alpha: 1 - span(i.k, 0.93, 1),
      dust: [
        dust(
          ringPoints(i.foot, r, 8, 0.2 + (1 - pull) * 0.9, i.k * 14),
          [0x8a5cff, 0xc9a8ff, 0x2e1a4d, 0x120a1f],
          n(150),
        ),
        dust(bodyPoints(i.at, 3, 0.2, 1), [0xb58cff, 0x3b2a66], n(50)),
      ],
      smoke: i.k > 0.4 ? [{ ...i.foot, z: 0.2, count: n(18) }] : [],
    };
  },

  // 3 Titan: slammed flat into the cracked floor; a shockwave rolls out and the body lies squashed in a crater.
  crush: (i, n) => {
    const squash = ease(span(i.k, 0, 0.1));
    const wave = span(i.k, GROUND, 0.5);
    return {
      stretchY: 1 - squash * 0.72,
      stretchX: 1 + squash * 0.35,
      tint: { colour: 0x6b5b4a, amount: squash * 0.45 },
      alpha: 1 - span(i.k, 0.82, 1),
      shake: i.k < 0.08 ? 0.5 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.5 + wave * 3.4, 14, 0.1), [0xcbbfae, 0x8a7d6c, 0x5a4f43], n(i.k < 0.55 ? 240 : 0)),
        dust(ringPoints(i.foot, 0.3 + wave * 1.4, 8, 0.25), [0xe6dccb, 0xa59886], n(i.k < 0.4 ? 90 : 12)),
      ],
    };
  },

  // 4 Vesper: drained pale grey-blue while bats burst out of the body and scatter; a husk then crumbles.
  vampire: (i, n) => {
    const drain = ease(span(i.k, 0, 0.55));
    const out: Mutable<Partial<FinisherOutput>> = { tint: { colour: 0xcfd8e6, amount: 0.1 + drain * 0.7 } };
    out.dust = [
      dust(bodyPoints(i.at, 4, 0.3, 1), [0x15101c, 0x2a1d3a, 0x0a0710], i.k < 0.6 ? n(160) : n(30)),
      dust(bodyPoints(i.at, 3, 0.2, 0.8), [0x9a1030, 0xd0203f], i.k < 0.5 ? n(50) : 0),
    ];
    if (i.k > 0.6) {
      const b = span(i.k, 0.6, 1);
      out.burn = ease(b) * 0.95;
      out.tint = { colour: 0xb8c0cc, amount: 0.8 };
      out.dust = [...(out.dust ?? []), dust([i.at(ease(b))], [0x8a909c, 0x4a4e58], n(110))];
    }
    return out;
  },

  // 5 Gutrot: a horde drags the loser down; the body is jerked about and sinks into the ground.
  swarm: (i, n) => {
    const sink = ease(span(i.k, 0.45, 0.95));
    return {
      tint: { colour: 0x6b8a4a, amount: 0.15 + ease(span(i.k, 0, 0.4)) * 0.45 },
      stretchX: 1 + Math.sin(i.k * 150) * 0.07 * (1 - sink),
      stretchY: 1 + Math.cos(i.k * 130) * 0.04 * (1 - sink),
      burn: sink * 0.95,
      alpha: 1 - span(i.k, 0.95, 1),
      dust: [
        dust(ringPoints(i.foot, 0.7, 7, 0.15 + sink * 0.1, i.k * 5), [0x8fa07a, 0x5a6b48, 0xb7c49a, 0x3b2a1f], n(110)),
        dust(bodyPoints(i.at, 3, 0, 0.5), [0x7ac143, 0x3f6b2a], i.k < 0.5 ? n(40) : 0),
      ],
    };
  },

  // 6 Goliath: rusts into a bronze statue, cracks, and falls apart in flakes.
  statue: (i, n) => {
    const rust = ease(span(i.k, 0, 0.3));
    const crack = span(i.k, 0.5, 0.9);
    return {
      tint: { colour: 0x8a6a3a, amount: rust * 0.85 },
      stretchX: 1 - crack * 0.1,
      alpha: 1 - ease(span(i.k, 0.8, 1)),
      shake: i.k > 0.85 && i.k < 0.9 ? 0.3 : 0,
      dust: [
        dust(bodyPoints(i.at, 5), [0xb5651d, 0x8a4b14, 0xd4a35a, 0x6b4a22], n(crack > 0 ? 40 + crack * 220 : 10)),
        dust(ringPoints(i.foot, 0.8, 6, 0.1), [0xc9a063, 0x7a5a30], i.k > 0.85 ? n(260) : 0),
      ],
    };
  },

  // 7 Aerion: whited out and drawn up into a thin column of light that scatters into golden motes.
  light: (i, n) => {
    const up = ease(span(i.k, 0.15, 0.85));
    return {
      tint: { colour: 0xfff6c8, amount: ease(span(i.k, 0, 0.3)) },
      stretchX: 1 - up * 0.55,
      stretchY: 1 + up * 0.25,
      alpha: 1 - span(i.k, 0.7, 1),
      dust: [
        dust(
          Array.from({ length: 6 }, (_, j) => ({ x: i.foot.x, y: i.foot.y, z: 0.2 + j * 0.45 + up * 1.2 })),
          [0xfff2b0, 0xffffff, 0xffd86b],
          n(190),
        ),
        dust(ringPoints(i.foot, 0.9 - up * 0.6, 6, 0.1), [0xffe9a0, 0xffffff], n(60)),
      ],
    };
  },

  // 8 Voltar: thrown about by current, flashing white and black, blackened, then scattered in sparks.
  shock: (i, n) => {
    const live = i.k < 0.5;
    const flicker = i.rng() < 0.5;
    return {
      tint: live
        ? { colour: flicker ? 0xffffff : 0x0a0a14, amount: 0.55 + i.rng() * 0.3 }
        : { colour: 0x16141a, amount: 0.9 },
      stretchX: live ? 1 + (i.rng() - 0.5) * 0.3 : 1,
      alpha: 1 - ease(span(i.k, 0.82, 1)),
      shake: live ? 0.04 : 0,
      dust: [
        dust(bodyPoints(i.at, 6), [0xfff7a0, 0x7fd6ff, 0xffffff, 0xb6a6ff], live ? n(260) : i.k > 0.8 ? n(200) : n(30)),
      ],
      smoke: !live ? [{ ...i.at(0.6), count: n(12) }] : [],
    };
  },

  // 9 Psion: held in a spinning ring of thought that tightens until the body implodes to a point.
  mind: (i, n) => {
    const squeeze = ease(span(i.k, 0.55, 0.92));
    const radius = 1.2 * (1 - squeeze) + 0.05;
    return {
      tint: { colour: 0xe27bff, amount: 0.25 + Math.sin(i.k * 40) * 0.12 + ease(span(i.k, 0, 0.5)) * 0.3 },
      stretchY: 1 + ease(span(i.k, 0, 0.35)) * 0.12 - squeeze * 0.2,
      growth: 1 - squeeze * 0.96,
      alpha: 1 - span(i.k, 0.93, 1),
      dust: [
        dust(ringPoints(i.foot, radius, 9, 0.9, i.k * 9), [0xe27bff, 0xb89cff, 0xffffff], n(160)),
        dust(ringPoints(i.foot, radius * 0.7, 6, 0.4, -i.k * 12), [0xff9ae8, 0x7a5cff], n(90)),
      ],
    };
  },

  // 10 Chronos: the body glitches in and out of time, goes sand-gold, then runs out like an hourglass.
  sand: (i, n) => {
    const glitch = i.k > 0.25 && i.k < 0.55 && i.rng() < 0.3;
    const run = span(i.k, 0.5, 1);
    return {
      tint: { colour: 0xe8c872, amount: ease(span(i.k, 0, 0.3)) * 0.85 },
      alpha: glitch ? 0.35 : 1,
      stretchX: glitch ? 1.12 : 1,
      burn: ease(run) * 0.97,
      dust: [
        dust(
          [i.at(ease(run)), i.at(Math.max(0, ease(run) - 0.15))],
          [0xe8c872, 0xc9a24a, 0xfff0b0],
          i.k > 0.45 ? n(260) : n(40),
        ),
        dust(ringPoints(i.foot, 0.5, 4, 0.1), [0xc9a24a, 0xe8c872], run > 0 ? n(70) : 0),
      ],
    };
  },

  // 11 Geargrind: overheats, shakes, glows orange, then bursts apart in sparks and smoke.
  overload: (i, n) => {
    const heat = ease(span(i.k, 0, 0.5));
    const boom = i.k >= 0.55;
    return {
      tint: { colour: boom ? 0x2a2a30 : 0xff7a1a, amount: boom ? 0.7 : heat * 0.8 },
      stretchX: boom ? 1 : 1 + (i.rng() - 0.5) * 0.1 * heat * 2,
      growth: boom ? 1 - span(i.k, 0.55, 0.62) : 1,
      alpha: boom ? 1 - span(i.k, 0.55, 0.65) : 1,
      shake: i.k >= 0.55 && i.k < 0.58 ? 0.6 : heat * 0.02,
      dust: [
        dust(
          boom ? ringPoints(i.foot, 0.7, 10, 0.8) : bodyPoints(i.at, 4),
          [0xffb347, 0xffe08a, 0x8a8f98, 0x4a4d55],
          boom ? (i.k < 0.62 ? n(900) : n(30)) : n(60 + heat * 150),
          boom ? 0 : n(20),
        ),
      ],
      smoke: [{ ...i.at(0.6), count: n(boom ? 40 : 14 * heat) }],
    };
  },

  // 12 DX07: a rattle of muzzle flashes: the body jolts with each one, and the smoke hangs.
  riddled: (i, n) => {
    const volley = i.k < 0.6;
    const beat = Math.floor(i.timeS / 0.11);
    const jolt = volley ? (beat % 2 === 0 ? 1 : -1) * 0.1 : 0;
    return {
      tint: { colour: 0x555a63, amount: 0.15 + ease(span(i.k, 0, 0.5)) * 0.4 },
      stretchX: 1 + jolt,
      stretchY: 1 - Math.abs(jolt) * 0.5,
      alpha: 1 - ease(span(i.k, 0.78, 1)),
      shake: volley ? 0.03 : 0,
      dust: [
        dust(bodyPoints(i.at, 6), [0xffe27a, 0xffffff, 0xff9d3a], volley ? n(180) : 0),
        dust(bodyPoints(i.at, 3), [0xb7b0a4, 0x7d776c], n(volley ? 40 : 20)),
      ],
      smoke: [{ ...i.at(0.5), count: n(volley ? 24 : 10) }],
    };
  },

  // 13 Kenshiro: three clean diagonal cuts in turn, then the body is gone and petals fall.
  slashed: (i, n) => {
    const cuts = [0.1, 0.22, 0.34];
    const near = cuts.find((c) => i.k >= c && i.k < c + 0.04);
    const gone = span(i.k, 0.42, 0.55);
    const slashLine = (flip: boolean): Pt[] =>
      Array.from({ length: 12 }, (_, j) => {
        const f = j / 11;
        const p = i.at(flip ? 1 - f : f);
        return { x: p.x + (f - 0.5) * 1.6 * i.awayX, y: p.y, z: p.z };
      });
    return {
      tint: near !== undefined ? { colour: 0xffffff, amount: 0.9 } : { colour: 0xb01030, amount: 0.12 },
      alpha: 1 - gone,
      dust: [
        ...(near !== undefined
          ? [dust(slashLine(cuts.indexOf(near) % 2 === 1), [0xffffff, 0xd0203f, 0xffd0d8], n(900))]
          : []),
        dust(
          ringPoints(i.foot, 1.1, 10, 0.9 - gone * 0.7, i.k * 3),
          [0xffb7c5, 0xe8607a, 0xffffff],
          i.k > 0.34 ? n(80) : 0,
        ),
      ],
    };
  },

  // 14 Magix: spun like a card, then a puff of smoke and a burst of confetti.
  confetti: (i, n) => {
    const pop = i.k >= 0.5;
    return {
      tint: { colour: 0xd8213c, amount: pop ? 0 : 0.35 },
      stretchX: pop ? 1 : Math.cos(i.k * 38),
      alpha: pop ? 0 : 1,
      shake: i.k >= 0.5 && i.k < 0.52 ? 0.25 : 0,
      dust: [
        dust(
          pop ? ringPoints(i.foot, 0.6, 8, 1) : bodyPoints(i.at, 4),
          [0xd8213c, 0xffffff, 0x151515, 0xf2c94c, 0x8a3cff],
          pop ? (i.k < 0.56 ? n(1100) : n(70)) : n(50),
        ),
      ],
      smoke: pop && i.k < 0.56 ? [{ ...i.at(0.5), count: n(80) }] : [],
    };
  },

  // 15 Prismor: crystallises to a sparkling cyan figure, then shatters into shards.
  crystal: (i, n) => {
    const shatter = i.k >= 0.55;
    return {
      tint: { colour: 0xa8f0ff, amount: ease(span(i.k, 0, 0.3)) * 0.9 },
      alpha: shatter ? 1 - span(i.k, 0.55, 0.62) : 1,
      shake: i.k >= 0.55 && i.k < 0.57 ? 0.35 : 0,
      dust: [
        dust(
          shatter ? bodyPoints(i.at, 8) : bodyPoints(i.at, 4),
          [0xbff4ff, 0xffffff, 0x7fe9ff, 0xe0fbff],
          shatter ? (i.k < 0.62 ? n(1000) : n(40)) : n(40 + ease(span(i.k, 0, 0.3)) * 70),
        ),
      ],
    };
  },

  // 16 Rawa: vines coil up the body and haul it down into the marsh mud.
  marsh: (i, n) => {
    const sink = ease(span(i.k, 0.4, 0.95));
    return {
      tint: { colour: 0x3f6b2a, amount: ease(span(i.k, 0, 0.35)) * 0.6 },
      burn: sink * 0.95,
      alpha: 1 - span(i.k, 0.95, 1),
      dust: [
        dust(
          Array.from({ length: 6 }, (_, j) => {
            const f = ((i.k * 1.5 + j / 6) % 1) * (1 - sink);
            const p = i.at(f);
            return { x: p.x + Math.sin(f * 14 + j) * 0.18, y: p.y, z: p.z };
          }),
          [0x4f8a2e, 0x2f5a1c, 0x9bd467],
          n(110),
        ),
        dust(ringPoints(i.foot, 0.6, 6, 0.1), [0x4a3a22, 0x2f2616, 0x6b5636], sink > 0 ? n(120) : 0),
        dust([i.at(0.1)], [0xcfe8b0, 0xe8f5d0], n(20)),
      ],
    };
  },

  // 17 Reson: shaken by rings of sound until it flies apart.
  resonance: (i, n) => {
    const buzz = ease(span(i.k, 0, 0.6));
    const wave = (i.k * 2.5) % 1;
    return {
      tint: { colour: 0xcfe8ff, amount: 0.2 + buzz * 0.5 },
      stretchX: 1 + Math.sin(i.k * 260) * 0.12 * buzz,
      alpha: 1 - ease(span(i.k, 0.6, 0.72)),
      shake: buzz * 0.03,
      dust: [
        dust(ringPoints(i.foot, 0.4 + wave * 2.8, 16, 0.8), [0xcfe8ff, 0x8fd0ff, 0xffffff], i.k < 0.8 ? n(220) : 0),
        dust(bodyPoints(i.at, 4), [0xffffff, 0xb6a6ff], i.k >= 0.6 && i.k < 0.68 ? n(700) : n(30)),
      ],
    };
  },

  // 18 Shroud: flickers into shadow and is gone in a heavy plume of black smoke; shards of porcelain mask drop.
  vanish: (i, n) => {
    const fade = ease(span(i.k, 0.3, 0.6));
    return {
      tint: { colour: 0x050507, amount: ease(span(i.k, 0, 0.3)) * 0.95 },
      alpha: (1 - fade) * (i.k > 0.15 && i.rng() < 0.25 ? 0.3 : 1),
      dust: [
        dust(bodyPoints(i.at, 5), [0x050507, 0x1a1a22, 0x33333f], i.k < 0.65 ? n(130) : n(20)),
        dust(bodyPoints(i.at, 2, 0.8, 1), [0xf5f0e6, 0xd9d2c2], i.k > 0.45 && i.k < 0.55 ? n(500) : 0),
      ],
      smoke: [{ ...i.at(0.5), count: n(i.k < 0.7 ? 60 : 20) }],
    };
  },

  // 19 Vexoris: swallowed by a green gas, bubbling as it melts down into a puddle that dries away.
  toxic: (i, n) => {
    const melt = ease(span(i.k, 0.35, 0.85));
    return {
      tint: { colour: 0x9ccf2e, amount: ease(span(i.k, 0, 0.35)) * 0.7 },
      stretchY: 1 - melt * 0.65,
      stretchX: 1 + melt * 0.4,
      alpha: 1 - span(i.k, 0.85, 1),
      dust: [
        dust(bodyPoints(i.at, 5), [0x9ccf2e, 0xc8e86a, 0x4f7a1c], n(120)),
        dust(ringPoints(i.foot, 0.5 + melt * 0.6, 6, 0.1 + (1 - melt) * 0.5), [0xd8ff8a, 0x7fae2a], n(80)),
      ],
      smoke: [{ ...i.at(0.7), count: n(30) }],
    };
  },

  // 20 Kurojin: turns to black ink, slumps and spreads into a pool, with a calligraphy stroke across the air.
  ink: (i, n) => {
    const pool = ease(span(i.k, 0.25, 0.7));
    return {
      tint: { colour: 0x050505, amount: ease(span(i.k, 0, 0.25)) * 0.97 },
      stretchY: 1 - pool * 0.88,
      stretchX: 1 + pool * 0.7,
      alpha: 1 - span(i.k, 0.85, 1),
      dust: [
        dust(bodyPoints(i.at, 4), [0x050505, 0x14141f, 0x2a2a3a], n(120)),
        dust(
          Array.from({ length: 12 }, (_, j) => {
            const f = j / 11;
            return { x: i.foot.x + (f - 0.5) * 2.4 * i.awayX, y: i.foot.y, z: 0.3 + Math.sin(f * Math.PI) * 1.2 };
          }),
          [0x050505, 0x1a1a24],
          i.k < 0.5 ? n(120) : 0,
        ),
        dust(ringPoints(i.foot, 0.3 + pool * 0.9, 8, 0.05), [0x050505, 0x0a0a12], n(90)),
      ],
    };
  },

  // 21 Bohemeth: a blur of rapid blows (dust stars and squashes) ending in one big burst that drops the body.
  pummel: (i, n) => {
    const barrage = i.k < 0.55;
    const beat = Math.floor(i.timeS / 0.06);
    const finale = span(i.k, 0.55, 0.62);
    return {
      tint: { colour: 0xffffff, amount: barrage && beat % 3 === 0 ? 0.55 : 0.1 },
      stretchX: barrage ? 1 + (beat % 2 === 0 ? 0.11 : -0.09) : 1,
      stretchY: barrage ? 1 + (beat % 2 === 0 ? -0.08 : 0.07) : 1,
      alpha: 1 - ease(span(i.k, 0.6, 0.9)),
      shake: i.k >= 0.55 && i.k < 0.58 ? 0.4 : barrage ? 0.025 : 0,
      dust: [
        dust(bodyPoints(i.at, 7), [0xffffff, 0xffd9a0, 0xffb347], barrage ? n(240) : 0),
        dust(
          ringPoints(i.foot, 0.4 + finale * 2.4, 12, 0.5),
          [0xffffff, 0xffe9c8, 0xc9b79a],
          i.k >= 0.55 && i.k < 0.7 ? n(600) : 0,
        ),
      ],
    };
  },

  // 22 Brock: the ground cracks under the loser, the body goes grey and stiff like stone, then crumbles into rubble and a cloud of dust.
  petrify: (i, n) => {
    const stone = ease(span(i.k, 0, 0.45));
    const crumble = span(i.k, 0.5, 0.62);
    return {
      tint: { colour: 0x8a7f70, amount: 0.15 + stone * 0.75 },
      stretchY: 1 - ease(crumble) * 0.18,
      alpha: 1 - ease(span(i.k, 0.62, 0.95)),
      shake: i.k >= 0.5 && i.k < 0.55 ? 0.35 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.4 + span(i.k, 0, 0.3) * 1.6, 10, 0.05), [0x6a6054, 0x3e372f], n(i.k < 0.3 ? 90 : 0)),
        dust(bodyPoints(i.at, 4, 0.2, 1), [0xb3a692, 0x8a7f70, 0x574e43], i.k >= 0.5 && i.k < 0.75 ? n(320) : 0),
      ],
    };
  },

  // 23 Stacey: a stiletto kick lands first (a hard jolt and a spray of silver sparks), then the loser flushes pink, shudders as if a heart were cracking in its
  // chest, and bursts into a shower of rose-coloured petals.
  heartbreak: (i, n) => {
    const flush = ease(span(i.k, 0, 0.4));
    const burst = span(i.k, 0.5, 0.6);
    const kick = i.k < 0.07;
    return {
      tint: { colour: 0xff6fa8, amount: 0.1 + flush * 0.7 },
      growth: 1 + (i.k < 0.5 ? Math.sin(i.k * 60) * 0.015 * flush : 0),
      stretchX: kick ? 0.88 : 1,
      alpha: 1 - ease(span(i.k, 0.55, 0.9)),
      shake: kick ? 0.55 : i.k >= 0.5 && i.k < 0.56 ? 0.3 : 0,
      dust: [
        dust(bodyPoints(i.at, 2, 0.15, 1), [0xffffff, 0xe6e9f0, 0xff7fb4], kick ? n(160) : 0),
        dust(bodyPoints(i.at, 3, 0.15, 1), [0xff9ec7, 0xff3d8b], i.k < 0.5 ? n(60 * flush) : 0),
        dust(bodyPoints(i.at, 5, 0.25, 1), [0xffd0e2, 0xff6fa8, 0xc21f63], burst > 0 && i.k < 0.8 ? n(380) : 0),
      ],
    };
  },

  // 24 Aquaris: a column of water gathers round the loser, which turns blue and shudders, then bursts into spray.
  drown: (i, n) => {
    const soak = ease(span(i.k, 0, 0.45));
    const burst = span(i.k, 0.5, 0.6);
    return {
      tint: { colour: 0x3fb8ff, amount: 0.1 + soak * 0.65 },
      growth: 1 + (i.k < 0.5 ? Math.sin(i.k * 50) * 0.012 * soak : 0),
      alpha: 1 - ease(span(i.k, 0.58, 0.92)),
      shake: i.k >= 0.5 && i.k < 0.56 ? 0.3 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.3 + span(i.k, 0, 0.4) * 0.9, 10, 0.05), [0x5fd0ff, 0xe6fbff], n(i.k < 0.5 ? 110 : 0)),
        dust(bodyPoints(i.at, 4, 0.2, 1), [0xbdf0ff, 0x3fb8ff, 0x1f7fe0], burst > 0 && i.k < 0.8 ? n(360) : 0),
      ],
    };
  },

  // 25 Dr. Puncture: needle glints flash at pressure points along the body one by one, the body locks stiff and still, then goes limp and fades inside a ring of teal light.
  pinned: (i, n) => {
    const points = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
    const done = points.filter((_, j) => i.k >= 0.06 + j * 0.07).length;
    const lock = ease(span(i.k, 0.4, 0.5));
    const limp = ease(span(i.k, 0.6, 0.9));
    return {
      tint: { colour: 0x7fe0c8, amount: 0.08 + lock * 0.4 },
      stretchY: 1 + lock * 0.03 - limp * 0.06,
      alpha: 1 - ease(span(i.k, 0.7, 0.95)),
      shake: done > 0 && i.k < 0.5 && Math.floor(i.k * 100) % 7 === 0 ? 0.12 : 0,
      dust: [
        dust(
          points.slice(0, done).map((f) => i.at(f)),
          [0xffffff, 0xbff7ea, 0x2fbfa5],
          i.k < 0.5 ? n(26) : 0,
        ),
        dust(
          ringPoints(i.foot, 0.3 + limp * 1.1, 12, 0.05),
          [0x7fe0c8, 0xe6fffa],
          i.k >= 0.5 && i.k < 0.92 ? n(60) : 0,
        ),
      ],
    };
  },

  // 26 Kahrok: the ground shakes, dust rolls in from the side, a heavy beat of hooves thunders over the loser, then the dust settles and the body fades in it.
  stampede: (i, n) => {
    const hit = ease(span(i.k, 0.35, 0.5));
    const settle = ease(span(i.k, 0.6, 0.95));
    return {
      tint: { colour: 0x8a6a48, amount: 0.05 + hit * 0.3 },
      stretchY: 1 - hit * 0.05 + settle * 0.03,
      alpha: 1 - ease(span(i.k, 0.75, 0.97)),
      shake: i.k > 0.1 && i.k < 0.55 && Math.floor(i.k * 100) % 5 === 0 ? 0.3 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.4 + i.k * 2.2, 14, 0.12), [0xb9824a, 0x8a6a48, 0xe8c48a], i.k < 0.8 ? n(54) : 0),
        dust([i.at(0.1), i.at(0.4)], [0xe8c48a, 0xffffff], i.k >= 0.35 && i.k < 0.55 ? n(30) : 0),
      ],
    };
  },

  // 29 Mimic: the body is pulled tall, squashed wide and drawn thin, as if trying on shapes, then folds up into nothing.
  manyfaces: (i, n) => {
    const writhe = span(i.k, 0.05, 0.6);
    const gone = ease(span(i.k, 0.62, 0.92));
    const turn = Math.sin(writhe * Math.PI * 6);
    return {
      tint: { colour: 0xd8d0c0, amount: 0.15 + writhe * 0.5 },
      stretchY: (1 + turn * 0.25) * (1 - gone * 0.8),
      alpha: 1 - gone,
      shake: i.k >= 0.6 && i.k < 0.66 ? 0.3 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.7, 8, 0.05, -i.timeS * 2), [0x8a8278, 0xd8d0c0], i.k < 0.65 ? n(40) : 0),
        dust(bodyPoints(i.at, 6), [0xd8d0c0, 0xffffff, 0x8a8278], gone > 0 && i.k < 0.9 ? n(300) : 0),
      ],
    };
  },

  // 28 Sorcerer: symbols turn in a ring underfoot, light pours down, the body brightens and breaks up into rising stars.
  starfall: (i, n) => {
    const charge = ease(span(i.k, 0.05, 0.45));
    const burst = span(i.k, 0.55, 0.7);
    return {
      tint: { colour: 0xffdc7a, amount: 0.08 + charge * 0.6 },
      stretchY: 1 + charge * 0.05,
      alpha: 1 - ease(span(i.k, 0.6, 0.9)),
      shake: i.k >= 0.55 && i.k < 0.6 ? 0.35 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.8, 9, 0.05, i.timeS * 2), [0x8cc8ff, 0xffdc7a], i.k < 0.6 ? n(70) : 0),
        dust([i.at(1), i.at(0.85)], [0xffffff, 0xffdc7a], i.k < 0.55 ? n(20 + charge * 60) : 0),
        dust(bodyPoints(i.at, 6), [0xffffff, 0xf0f8ff, 0x8cc8ff, 0xffdc7a], burst > 0 && i.k < 0.85 ? n(420) : 0),
      ],
    };
  },

  // 30 Hexon: a hex burns underfoot, bands of gold close round the body from the feet up, and it is dragged down into the floor.
  shackled: (i, n) => {
    const bind = ease(span(i.k, 0.08, 0.5));
    const drag = ease(span(i.k, 0.55, 0.9));
    return {
      tint: { colour: 0xf2b63c, amount: 0.08 + bind * 0.5 },
      stretchY: 1 - drag * 0.75,
      stretchX: 1 - bind * 0.1,
      alpha: 1 - ease(span(i.k, 0.68, 0.93)),
      shake: i.k >= 0.55 && i.k < 0.62 ? 0.35 : 0,
      dust: [
        dust(ringPoints(i.foot, 1, 6, 0.02, i.timeS * 0.6), [0xf2b63c, 0xfff1c4], i.k < 0.9 ? n(80) : 0),
        dust(ringPoints(i.at(bind * 0.9), 0.36, 10, 0.02, i.timeS * 5), [0xf2b63c, 0xb06f10], i.k < 0.8 ? n(90) : 0),
        dust(bodyPoints(i.at, 5), [0xffd36a, 0x7a4a08, 0x3a2206], drag > 0 && i.k < 0.88 ? n(160) : 0),
      ],
    };
  },

  // 31 Spiritual Monk: a seal opens underfoot, a sphere of jade closes from the floor up and lifts the loser, then bursts empty.
  jade: (i, n) => {
    const close = ease(span(i.k, 0.1, 0.5));
    const burst = i.k >= 0.72;
    const shell = (lat: number, spin: number) => {
      const r = Math.sqrt(Math.max(0.02, 1 - lat * lat));
      return ringPoints(i.at(0.5 + lat * 0.5), 0.72 * r, 14, 0.03, i.timeS * spin);
    };
    return {
      tint: { colour: 0x2fe39a, amount: 0.06 + close * 0.6 },
      riseM: ease(span(i.k, 0.35, 0.72)) * 0.55,
      stretchY: 1 + close * 0.04,
      alpha: 1 - ease(span(i.k, 0.6, 0.74)),
      shake: burst && i.k < 0.8 ? 0.3 : 0,
      dust: [
        dust(ringPoints(i.foot, 0.95, 8, 0.02, i.timeS * 0.7), [0x18a86c, 0xd6ffe8], i.k < 0.92 ? n(80) : 0),
        dust(shell(-0.8 + close * 1.6, 3), [0x5ff0b0, 0xf0fff8], burst ? 0 : n(110)),
        dust(shell(0, -2), [0x18a86c, 0x5ff0b0], close > 0.9 && !burst ? n(70) : 0),
        dust(bodyPoints(i.at, 6), [0xd6ffe8, 0x5ff0b0, 0x18a86c], burst && i.k < 0.86 ? n(220) : 0),
      ],
    };
  },

  // 32 Zanei: the shadow under the loser stirs, winds up round the body in two strands, and draws it down into the floor.
  umbra: (i, n) => {
    const climb = ease(span(i.k, 0.1, 0.55));
    const sink = ease(span(i.k, 0.6, 0.92));
    const strand = (turn: number): Pt[] =>
      Array.from({ length: 7 }, (_, q) => {
        const f = (q / 6) * climb;
        const p = i.at(f);
        const a = f * 9 + turn + i.timeS * 3;
        return { x: p.x + Math.cos(a) * 0.3, y: p.y + Math.sin(a) * 0.3, z: p.z + 0.05 };
      });
    return {
      tint: { colour: 0x0b0912, amount: 0.12 + climb * 0.8 },
      stretchY: 1 - sink * 0.15,
      alpha: 1 - ease(span(i.k, 0.7, 0.93)),
      shake: i.k >= 0.6 && i.k < 0.66 ? 0.2 : 0,
      dust: [
        dust(
          ringPoints(i.foot, 0.9 - sink * 0.6, 12, 0.02, -i.timeS * 1.4),
          [0x0b0912, 0x17121f, 0x3a2a5c],
          i.k < 0.94 ? n(130) : 0,
        ),
        dust(strand(0), [0x0b0912, 0x2a2140, 0x8f74c8], i.k < 0.85 ? n(110) : 0),
        dust(strand(Math.PI), [0x0b0912, 0x17121f, 0x6d55a6], i.k < 0.85 ? n(110) : 0),
      ],
    };
  },

  // 27 Riftwalker: cyan rings open round the feet and climb; the body brightens, thins and is gone, and the rings snap shut.
  doorway: (i, n) => {
    const open = ease(span(i.k, 0.1, 0.45));
    const pull = ease(span(i.k, 0.55, 0.9));
    return {
      tint: { colour: 0x22e6ff, amount: 0.08 + open * 0.45 },
      stretchY: 1 + pull * 0.1,
      stretchX: 1 - pull * 0.12,
      alpha: 1 - ease(span(i.k, 0.65, 0.92)),
      shake: i.k > 0.86 && i.k < 0.92 ? 0.25 : 0,
      dust: [
        dust(
          ringPoints(i.foot, 0.95 - pull * 0.75, 16, 0.05, i.timeS * 3),
          [0x22e6ff, 0x1668ff, 0xeaffff],
          i.k < 0.93 ? n(60) : 0,
        ),
        dust(
          ringPoints(i.foot, 0.55, 10, 0.2 + ((i.k * 3) % 1) * 1.6, -i.timeS * 4),
          [0xeaffff, 0x22e6ff],
          i.k > 0.3 && i.k < 0.8 ? n(30) : 0,
        ),
      ],
    };
  },
};

/** Limits on how far a finisher may squash or stretch the loser's figure. */
export const FINISHER_STRETCH_MIN = 0.85;
export const FINISHER_STRETCH_MAX = 1.15;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** What the loser looks like `k` of the way through a finisher with this look. */
export function finisherFrame(input: FinisherInput): FinisherOutput {
  const rate = (r: number): number => {
    const x = r * input.dtS * input.intensity;
    return Math.floor(x + input.rng());
  };
  const o = { ...EMPTY, ...STYLES[input.style](input, rate) };
  // The body is never flattened, pooled or turned edge-on (owner, 14/12/2026): the stickman keeps its shape, with at most a small squash or stretch.
  return {
    ...o,
    growth: Math.max(0.02, o.growth),
    stretchX: clamp(Math.abs(o.stretchX), FINISHER_STRETCH_MIN, FINISHER_STRETCH_MAX),
    stretchY: clamp(Math.abs(o.stretchY), FINISHER_STRETCH_MIN, FINISHER_STRETCH_MAX),
  };
}
