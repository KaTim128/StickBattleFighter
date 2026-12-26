/**
 * What Zanei's darkness does to a player's view (owner brief 23/12/2026): a veil thrown over the eyes goes from nearly black to a heavy blur that clears
 * little by little, and standing in his zone or his realm keeps the arena dim and blurred, clearest right round the player's own fighter. It is never
 * wholly black for more than a moment, so an attack can always be seen coming. Presentation only: the game state comes from the scene.
 */
export interface GloomLook {
  /** 0 (clear) to 1 (black). */
  readonly dark: number;
  /** 0 (sharp) to 1 (the heaviest blur). */
  readonly blur: number;
}

const CLEAR: GloomLook = { dark: 0, blur: 0 };
const BLACK = 0.93;
const VEILED = 0.34;
const IN_GLOOM: GloomLook = { dark: 0.68, blur: 0.85 };
/** How long the black takes to thin into the blur, and how much of what is left stays as thick as it began. */
const THIN_S = 0.45;
const HOLD_SHARE = 0.45;
/** The gloom is renewed every step he stands an enemy in it, so its last moments are it lifting. */
const LIFT_S = 0.3;

const ease = (k: number): number => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/** A veil `leftS` from its end. */
export function veilLook(leftS: number, veil: { readonly blackS: number; readonly durationS: number }): GloomLook {
  if (leftS <= 0 || veil.durationS <= 0) return CLEAR;
  const t = veil.durationS - leftS;
  const thinning = veil.blackS > 0 ? 1 - ease((t - veil.blackS) / THIN_S) : 0;
  const rest = Math.max(0.01, veil.durationS - veil.blackS);
  const clearing = 1 - ease(((t - veil.blackS) / rest - HOLD_SHARE) / (1 - HOLD_SHARE));
  const closing = ease(t / 0.12);
  return {
    dark: closing * Math.max(BLACK * thinning, VEILED * clearing),
    blur: closing * clearing,
  };
}

/** What the player sees now: the thicker of a veil and the gloom he stands in. */
export function gloomLook(p: {
  readonly veilS: number;
  readonly veil: { readonly blackS: number; readonly durationS: number };
  readonly gloomS: number;
}): GloomLook {
  const v = veilLook(p.veilS, p.veil);
  const k = Math.min(1, p.gloomS / LIFT_S);
  return { dark: Math.max(v.dark, IN_GLOOM.dark * k), blur: Math.max(v.blur, IN_GLOOM.blur * k) };
}

/** The heaviest blur, CSS pixels: a phone gets less of it (blurring a whole screen costs it more, and its screen is smaller). */
const MAX_BLUR_PX = 9;
const MAX_BLUR_TOUCH_PX = 5;

export class GloomVeil {
  private readonly el: HTMLDivElement;
  private shown = '';
  private dark = 0;
  private blur = 0;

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
    const on = this.dark > 0.01 || this.blur > 0.02;
    // In coarse steps: the browser rebuilds the blur only when it really changes.
    const px = Math.round(this.blur * (touch ? MAX_BLUR_TOUCH_PX : MAX_BLUR_PX) * 2) / 2;
    const dark = Math.round(this.dark * 40) / 40;
    const next = on
      ? `${px}|${dark}|${Math.round((at?.x ?? 0) / 2)}|${Math.round((at?.y ?? 0) / 2)}|${Math.round(radiusPx / 4)}`
      : '';
    if (next === this.shown) return;
    this.shown = next;
    this.el.classList.toggle('on', on);
    if (!on) return;
    const s = this.el.style;
    s.setProperty('--blur', `${px}px`);
    s.setProperty('--dark', dark.toFixed(3));
    s.setProperty('--x', at ? `${at.x.toFixed(0)}px` : '50%');
    s.setProperty('--y', at ? `${at.y.toFixed(0)}px` : '50%');
    s.setProperty('--r', `${Math.max(40, radiusPx).toFixed(0)}px`);
  }
}
