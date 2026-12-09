/**
 * The Stickman Builder's part library (plan Phase 4, owner decision 09/12/2026: a constrained part library, not free-form drawing).
 *
 * Every part is an optional piece of the premium skin that the renderer already draws (`PremiumSkin` in `premium-model.ts`), so a custom fighter looks like the
 * rest of the game and animates through every state with no new drawing code. A custom fighter stores only plain numbers: which parts it wears and their colours
 * (`SkinParts`). `skinFromParts` turns them into the skin fields; `cleanParts` drops anything unknown or out of range, so a damaged draft can never crash the
 * renderer. No renderer or DOM types here: it is data plus pure functions.
 */
export interface PartField {
  readonly key: string;
  readonly label: string;
  readonly kind: 'colour' | 'int' | 'flag';
  readonly min?: number;
  readonly max?: number;
  /** Colours are 0xRRGGBB numbers; flags are 0 or 1. */
  readonly default: number;
}

export interface PartDef {
  /** The `PremiumSkin` field this part fills. */
  readonly id: string;
  readonly label: string;
  /** Which fighter it comes from, for the picker's hint. */
  readonly from: string;
  readonly fields: readonly PartField[];
}

const colour = (key: string, label: string, def: number): PartField => ({ key, label, kind: 'colour', default: def });

export const PART_LIBRARY: readonly PartDef[] = [
  {
    id: 'cape',
    label: 'Cape',
    from: 'Vesper',
    fields: [
      colour('cloth', 'Outside', 0x16121c),
      colour('shade', 'Shade', 0x0a080e),
      colour('lining', 'Lining', 0xa31d33),
      { key: 'collar', label: 'High collar', kind: 'flag', default: 1 },
    ],
  },
  {
    id: 'hair',
    label: 'Hair',
    from: 'Rawa',
    fields: [
      colour('colour', 'Colour', 0x3f9d4b),
      colour('shade', 'Shade', 0x24602e),
      { key: 'strands', label: 'Strands', kind: 'int', min: 3, max: 14, default: 8 },
    ],
  },
  {
    id: 'wings',
    label: 'Wings',
    from: 'Aerion',
    fields: [
      colour('feather', 'Feathers', 0xf3f6fb),
      colour('featherShade', 'Shade', 0xb9c5d8),
      colour('edge', 'Edge', 0x8fa2c0),
      colour('glow', 'Glow', 0xbfe6ff),
    ],
  },
  {
    id: 'helm',
    label: 'Helmet and horns',
    from: 'Kenshiro',
    fields: [colour('armour', 'Armour', 0x7a1d24), colour('trim', 'Trim', 0xd9b24a)],
  },
  {
    id: 'halo',
    label: 'Floating ring',
    from: 'Psion',
    fields: [colour('ring', 'Ring', 0x7d5cff), colour('glow', 'Glow', 0xc7b8ff)],
  },
  {
    id: 'backpack',
    label: 'Tool backpack',
    from: 'Geargrind',
    fields: [colour('shell', 'Shell', 0x5b6573), colour('trim', 'Trim', 0xe08a2e), colour('light', 'Light', 0x66ff99)],
  },
  {
    id: 'glasses',
    label: 'Round glasses',
    from: 'DX07',
    fields: [colour('frame', 'Frame', 0x1c1c1c), colour('lens', 'Lens', 0x9fd8ff)],
  },
  {
    id: 'holsters',
    label: 'Hip holsters',
    from: 'DX07',
    fields: [colour('leather', 'Leather', 0x5a3a22), colour('metal', 'Metal', 0xa8b0bb)],
  },
];

/** The values of the parts a custom fighter wears: part id, then field key to number. A part not listed is not worn. */
export type SkinParts = Readonly<Record<string, Readonly<Record<string, number>>>>;

/** The main body colour a custom fighter picks; the lit, shade and back tones are derived from it. */
export interface BodyColours {
  readonly skin: number;
}

export const MAX_PARTS = PART_LIBRARY.length;

export function partDef(id: string): PartDef | undefined {
  return PART_LIBRARY.find((p) => p.id === id);
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Keep only worn parts that exist, and only their known fields within range; a missing field takes the part's default. */
export function cleanParts(raw: unknown): SkinParts {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, Record<string, number>> = {};
  for (const [id, values] of Object.entries(raw as Record<string, unknown>)) {
    const def = partDef(id);
    if (!def) continue;
    const v = typeof values === 'object' && values !== null ? (values as Record<string, unknown>) : {};
    const clean: Record<string, number> = {};
    for (const f of def.fields) {
      const given = v[f.key];
      const n = typeof given === 'number' && Number.isFinite(given) ? given : f.default;
      clean[f.key] =
        f.kind === 'colour'
          ? clamp(Math.round(n), 0, 0xffffff)
          : f.kind === 'flag'
            ? n
              ? 1
              : 0
            : clamp(Math.round(n), f.min ?? 0, f.max ?? 100);
    }
    out[id] = clean;
  }
  return out;
}

/** A part's default values (what it looks like the moment it is added). */
export function defaultPart(id: string): Record<string, number> {
  return Object.fromEntries((partDef(id)?.fields ?? []).map((f) => [f.key, f.default]));
}

const channel = (c: number, shift: number): number => (c >> shift) & 0xff;
/** Blend a colour toward another (0 = unchanged, 1 = the other). */
export function mixColour(a: number, b: number, t: number): number {
  const m = (s: number): number => Math.round(channel(a, s) + (channel(b, s) - channel(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** The skin tones derived from one body colour. */
export function bodyPalette(skin: number): {
  skin: number;
  skinLit: number;
  skinShade: number;
  skinBack: number;
  rim: number;
  armour: number;
  armourLit: number;
} {
  return {
    skin,
    skinLit: mixColour(skin, 0xffffff, 0.3),
    skinShade: mixColour(skin, 0x000000, 0.35),
    skinBack: mixColour(skin, 0x000000, 0.2),
    rim: mixColour(skin, 0xffffff, 0.6),
    armour: skin,
    armourLit: mixColour(skin, 0xffffff, 0.25),
  };
}

/**
 * The `PremiumSkin` fields for a worn set of parts. The result is a plain object the renderer lays over the base fighter's skin. `cape.collar` is a boolean in the
 * skin, so flags are turned back into booleans here.
 */
export function skinFromParts(parts: SkinParts): Record<string, unknown> {
  const clean = cleanParts(parts);
  const out: Record<string, unknown> = {};
  for (const [id, values] of Object.entries(clean)) {
    const def = partDef(id)!;
    out[id] = Object.fromEntries(
      def.fields.map((f) => [f.key, f.kind === 'flag' ? values[f.key] === 1 : values[f.key]]),
    );
  }
  return out;
}
