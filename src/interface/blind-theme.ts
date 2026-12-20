/**
 * Fighter-themed blinds (owner, 20/12/2026): the view closes in wearing the colours of whoever blinded the player, derived from that fighter's
 * own rig colour so every fighter, present and future, gets a veil without a hand-kept colour table (Aquaris: deep ocean navy; Necro: violet).
 * Presentation only.
 */
export interface BlindPalette {
  /** The ring of the veil next to the clear window (a deep, saturated shade of the theme). */
  readonly mid: string;
  /** The far edge of the view (near black, tinted by the theme). */
  readonly edge: string;
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): string => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** The veil palette for a fighter whose rig colour is `rgb` (0xRRGGBB). */
export function blindPalette(rgb: number): BlindPalette {
  const r = ((rgb >> 16) & 0xff) / 255;
  const g = ((rgb >> 8) & 0xff) / 255;
  const b = (rgb & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = d < 1e-6 ? 0 : d / (1 - Math.abs(2 * l - 1));
  // Near-black fighters (Shroud, Inkmaster) keep a neutral dark veil; coloured ones keep their hue with a floor on saturation so it never greys out.
  const sat = s < 0.12 ? s : Math.min(0.85, Math.max(0.45, s));
  return { mid: hslToHex(h, sat, 0.17), edge: hslToHex(h, sat * 0.9, 0.04) };
}
