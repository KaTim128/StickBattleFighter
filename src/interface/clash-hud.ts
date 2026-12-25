import type { ClashCondition } from '../combat/clash-condition';
import { setHidden, setText } from './unchanged';

/**
 * Clash HUD (owner request 11/11/2026): both fighters' Clash Power in
 * real time as a tug-of-war bar with numbers, the countdown, a "mash" prompt
 * for the player's device, a red-hot final stretch, and the result banner.
 * Read-only: it never changes gameplay.
 */
export interface ClashHudInput {
  readonly state: {
    readonly phase: 'intro' | 'mash' | 'done';
    readonly remainingS: number;
    readonly powerA: number;
    readonly powerB: number;
    readonly final: boolean;
    readonly intensity: number;
    readonly conditionA: ClashCondition;
    readonly conditionB: ClashCondition;
    readonly extraTaps: number;
  } | null;
  readonly banner: { readonly text: string; readonly kind: 'win' | 'lose' | 'tie'; readonly ageS: number } | null;
}

/** A side's Clash power as a whole number: the running total is a sum of fractional press weights (it showed 15.965025708726968). */
export function clashScore(power: number): string {
  return String(Math.round(Math.max(0, power)));
}

/** How much harder or easier the two fighters' condition makes this clash for the player ('' when it hardly matters). */
export function clashDifficulty(extraTaps: number): { readonly text: string; readonly kind: 'hard' | 'easy' | 'even' } {
  const percent = Math.round(Math.abs(extraTaps) * 100);
  if (percent < 2) return { text: '', kind: 'even' };
  return extraTaps > 0
    ? { text: `HARDER: ${percent}% MORE TAPS`, kind: 'hard' }
    : { text: `EASIER: ${percent}% FEWER TAPS`, kind: 'easy' };
}

const conditionText = (c: ClashCondition): string =>
  c.lines.map((l) => `${l.change > 0 ? '▲' : '▼'} ${l.text}`).join('\n');

export class ClashHud {
  private readonly root: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly a: HTMLElement;
  private readonly b: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly shapeA: HTMLElement;
  private readonly shapeB: HTMLElement;
  private readonly difficulty: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly banner: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'clash-hud';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="clash-title">CLASH</div>
      <div class="clash-row">
        <span class="clash-power clash-a">0</span>
        <div class="clash-bar"><div class="clash-fill"></div></div>
        <span class="clash-power clash-b">0</span>
      </div>
      <div class="clash-shape"><span></span><b></b><span></span></div>
      <div class="clash-timer">4</div>
      <div class="clash-prompt"></div>`;
    parent.appendChild(this.root);
    this.banner = document.createElement('div');
    this.banner.className = 'clash-banner';
    this.banner.hidden = true;
    parent.appendChild(this.banner);
    this.fill = this.root.querySelector('.clash-fill')!;
    this.a = this.root.querySelector('.clash-a')!;
    this.b = this.root.querySelector('.clash-b')!;
    const [shapeA, difficulty, shapeB] = this.root.querySelector('.clash-shape')!.children as unknown as HTMLElement[];
    this.shapeA = shapeA!;
    this.difficulty = difficulty!;
    this.shapeB = shapeB!;
    this.timer = this.root.querySelector('.clash-timer')!;
    this.prompt = this.root.querySelector('.clash-prompt')!;
  }

  update(input: ClashHudInput): void {
    const s = input.state;
    setHidden(this.root, s === null);
    if (s) {
      const total = s.powerA + s.powerB;
      const share = total > 0 ? s.powerA / total : 0.5;
      this.fill.style.width = `${(share * 100).toFixed(1)}%`;
      setText(this.a, clashScore(s.powerA));
      setText(this.b, clashScore(s.powerB));
      setText(this.shapeA, conditionText(s.conditionA));
      setText(this.shapeB, conditionText(s.conditionB));
      const { text, kind } = clashDifficulty(s.extraTaps);
      setText(this.difficulty, text);
      this.difficulty.className = `clash-${kind}`;
      setText(this.timer, s.phase === 'intro' ? 'READY…' : String(Math.max(1, Math.ceil(s.remainingS))));
      const touch = document.body.classList.contains('touch-mode');
      setText(this.prompt, s.phase === 'intro' ? 'GET READY' : touch ? 'TAP MELEE FAST!' : 'MASH J / CLICK!');
      this.root.classList.toggle('final', s.final);
      this.root.style.setProperty('--intensity', s.intensity.toFixed(2));
    }
    const b = input.banner;
    setHidden(this.banner, b === null);
    if (b) {
      setText(this.banner, b.text);
      this.banner.dataset.kind = b.kind;
    }
  }
}
