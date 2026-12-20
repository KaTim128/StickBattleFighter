/**
 * Blinded (owner, 12/11/2026, Necro's Soul Drain): while the player is blinded their view closes
 * in, a dark violet veil leaving only a small window round the middle of the screen, and opens
 * again in its last half second. Purely presentation; the game state comes from the scene.
 */
/** Seconds before the end of a flash blind when the full white-out gives way to the bright haze (the blind lasts 2.5 s). */
import type { BlindPalette } from './blind-theme';

export const BLIND_FLASH_END_S = 2.0;

export class BlindVeil {
  private readonly el: HTMLDivElement;
  private shown = -1;
  private tint = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'blind-veil';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  /** Seconds of blindness left (0 = clear). Cheap: the DOM is touched only when the level changes. */
  update(blindS: number, glareS = 0, palette: BlindPalette | null = null): void {
    // Blinding Light: the flash whites the whole view out at once, then it thins to a bright haze (still hiding what is far from the middle).
    const flash = glareS > 0 && glareS > BLIND_FLASH_END_S;
    const level = flash ? 1 : Math.round(Math.min(1, blindS / 0.5) * 20) / 20;
    const tint = palette ? palette.mid : '';
    const key = glareS > 0 ? level + 2 : level;
    if (key === this.shown && tint === this.tint) return;
    this.shown = key;
    this.tint = tint;
    if (palette && glareS <= 0) {
      this.el.style.setProperty('--bv-mid', palette.mid);
      this.el.style.setProperty('--bv-edge', palette.edge);
    } else {
      this.el.style.removeProperty('--bv-mid');
      this.el.style.removeProperty('--bv-edge');
    }
    this.el.style.opacity = String(level);
    this.el.classList.toggle('on', level > 0);
    this.el.classList.toggle('light', glareS > 0);
    this.el.classList.toggle('flash', flash);
  }
}

/**
 * Ink Dragon's burst (owner, 25/11/2026): a black ink splat covers the CENTRE of the screen for its short duration, the edges still
 * showing; it thins out over the last 0.3 s and disappears by itself. Presentation only.
 */
export class InkSplatVeil {
  private readonly el: HTMLDivElement;
  private shown = -1;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'ink-splat-veil';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  /** Seconds of ink left (0 = clear). Cheap: the DOM is touched only when the level changes. */
  update(splatS: number): void {
    const level = Math.round(Math.min(1, splatS / 0.3) * 20) / 20;
    if (level === this.shown) return;
    this.shown = level;
    this.el.style.opacity = String(level);
    this.el.classList.toggle('on', level > 0);
  }
}
