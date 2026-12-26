/**
 * What Zanei's darkness does to a player's view (owner briefs 23/12/2026 and 26/12/2026): a veil thrown over the eyes is wholly black for its moment, thins,
 * and leaves whatever blur it was cast with to clear little by little; the smoke of his ultimate keeps the arena grey and blurred, clearest right round the
 * player's own fighter. It lies over the arena and under the buttons and bars. Presentation only: the game state comes from the scene.
 */
export interface GloomLook {
  /** 0 (clear) to 1 (black). */
  readonly dark: number;
  /** 0 (sharp) to 1 (the heaviest blur). */
  readonly blur: number;
  /** 0 (the violet-black of a veil) to 1 (the grey of his smoke). */
  readonly grey: number;
}

const CLEAR: GloomLook = { dark: 0, blur: 0, grey: 0 };
const VEILED = 0.26;
const IN_SMOKE: GloomLook = { dark: 0.42, blur: 0.8, grey: 1 };
/** How dark the arena goes for his own side while his opponents see nothing. */
const DUSK = 0.45;
/** The screen takes this long to close, so the black is held this much longer than its time; then it thins over `THIN_S`. */
const CLOSE_S = 0.15;
const THIN_S = 0.5;
/** How much of the blur's time it stays as thick as it began. */
const HOLD_SHARE = 0.35;

const ease = (k: number): number => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/** A veil `leftS` from its end. */
export function veilLook(leftS: number, veil: { readonly blackS: number; readonly durationS: number }): GloomLook {
  if (leftS <= 0 || veil.durationS <= 0) return CLEAR;
  const t = veil.durationS - leftS;
  const thinned = veil.blackS > 0 ? ease((t - veil.blackS - CLOSE_S) / THIN_S) : 1;
  const rest = Math.max(0.01, veil.durationS - veil.blackS);
  const clearing = 1 - ease(((t - veil.blackS) / rest - HOLD_SHARE) / (1 - HOLD_SHARE));
  // The blur only comes as the black goes: under it there is nothing to blur.
  return { dark: Math.max(1 - thinned, VEILED * clearing), blur: thinned * clearing, grey: 0 };
}

/** What the player sees now: the thickest of a veil, the smoke he stands against and his own side's dusk. */
export function gloomLook(p: {
  readonly veilS: number;
  readonly veil: { readonly blackS: number; readonly durationS: number };
  readonly gloomK: number;
  readonly duskK: number;
}): GloomLook {
  const v = veilLook(p.veilS, p.veil);
  const smoke = IN_SMOKE.dark * p.gloomK;
  return {
    dark: Math.max(v.dark, smoke, DUSK * p.duskK),
    blur: Math.max(v.blur, IN_SMOKE.blur * p.gloomK),
    grey: p.gloomK * (1 - ease((v.dark - smoke) / (1 - smoke))),
  };
}

/** The heaviest blur, CSS pixels: a phone gets less of it (blurring a whole screen costs it more, and its screen is smaller). */
const MAX_BLUR_PX = 7;
const MAX_BLUR_TOUCH_PX = 4;

export class GloomVeil {
  private readonly el: HTMLDivElement;
  private shown = '';
  private dark = 0;
  private blur = 0;
  private grey = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'gloom-veil';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  /**
   * @param at the player's own fighter on screen, CSS pixels
   * @param radiusPx how far round it stays clearest, in CSS pixels
   */
  update(look: GloomLook, at: { x: number; y: number } | null, radiusPx: number, touch: boolean, dtS: number): void {
    // Eased, so walking in and out of the darkness never flickers.
    const k = 1 - Math.exp(-14 * dtS);
    this.dark += (look.dark - this.dark) * k;
    this.blur += (look.blur - this.blur) * k;
    this.grey += (look.grey - this.grey) * k;
    const on = this.dark > 0.01 || this.blur > 0.02;
    // In coarse steps: the browser rebuilds the blur only when it really changes.
    const px = Math.round(this.blur * (touch ? MAX_BLUR_TOUCH_PX : MAX_BLUR_PX) * 2) / 2;
    const dark = Math.round(this.dark * 40) / 40;
    const grey = Math.round(this.grey * 20) / 20;
    const next = on
      ? `${px}|${dark}|${grey}|${Math.round((at?.x ?? 0) / 2)}|${Math.round((at?.y ?? 0) / 2)}|${Math.round(radiusPx / 4)}`
      : '';
    if (next === this.shown) return;
    this.shown = next;
    this.el.classList.toggle('on', on);
    if (!on) return;
    const s = this.el.style;
    s.setProperty('--blur', `${px}px`);
    s.setProperty('--dark', dark.toFixed(3));
    s.setProperty('--grey', grey.toFixed(2));
    s.setProperty('--x', at ? `${at.x.toFixed(0)}px` : '50%');
    s.setProperty('--y', at ? `${at.y.toFixed(0)}px` : '50%');
    s.setProperty('--r', `${Math.max(40, radiusPx).toFixed(0)}px`);
  }
}
