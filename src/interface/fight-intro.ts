import type { IntroPhase } from '../app/scenes/fight-arena-scene';
import { COUNTDOWN_HEARD_S } from '../data/audio/music';

/** FIGHT! stays up this long (ms) after it first shows, even though combat unlocks a moment before the voice says it. */
const FIGHT_HOLD_MS = 450;

/** The word the listener is on, from seconds of the clip heard. */
export function phaseHeard(heardS: number): IntroPhase {
  const H = COUNTDOWN_HEARD_S;
  return heardS < H.three
    ? 'lead-in'
    : heardS < H.two
      ? 'three'
      : heardS < H.one
        ? 'two'
        : heardS < H.fight
          ? 'one'
          : 'fight';
}

/**
 * Which word to show: the scene's phase, adjusted to the voice once its clip plays (`heardS`, null before that). `shown` is what is on screen now and `fightAgeMs` how long
 * FIGHT! has been up. Pure, so the rules are unit-tested.
 */
export function resolvePhase(
  scene: IntroPhase | 'none',
  shown: IntroPhase | 'none',
  heardS: number | null,
  fightAgeMs: number,
): IntroPhase | 'none' {
  let next = scene;
  if (heardS !== null && shown !== 'none' && next !== 'lead-in') {
    const heard = phaseHeard(heardS);
    // Combat unlocks just before the voice says FIGHT, so the scene's intro can be over while the word is still to come: it waits for the voice.
    if (next !== 'none') next = heard === 'lead-in' ? next : heard;
    // FIGHT! itself is never held by the clip (it plays on after the word): once the scene is over it only stays for FIGHT_HOLD_MS (owner, 08/12/2026: it never went away).
    else next = shown !== 'fight' && heard === 'fight' ? 'fight' : shown === 'fight' ? 'none' : shown;
  }
  // FIGHT! stays up a moment so it can be read, however early the scene's intro ends.
  if (next === 'none' && shown === 'fight' && fightAgeMs < FIGHT_HOLD_MS) next = 'fight';
  return next;
}

/**
 * The fight countdown (owner, 13/11/2026: "3, 2, 1, FIGHT", no READY). Each number punches in as
 * the supplied voice says it; FIGHT slams down with a flash, a shockwave and speed lines, then
 * bursts away. Only transforms and opacity animate (no blurs or animated filters), so it stays
 * smooth on phones. Presentation only: the scene's intro timeline drives it.
 */
export class FightIntro {
  private readonly root: HTMLDivElement;
  private readonly num: HTMLDivElement;
  private readonly numFace: HTMLSpanElement;
  private readonly fight: HTMLDivElement;
  private shown: IntroPhase | 'none' = 'none';
  private fightShownAt = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'fight-intro';
    this.root.hidden = true;
    this.root.setAttribute('aria-live', 'assertive');
    this.root.innerHTML = `
      <div class="fi-vignette"></div>
      <div class="fi-lines"></div>
      <div class="fi-ring"></div>
      <div class="fi-flash"></div>
      <div class="fi-word fi-num" data-text="3"><span class="fi-face fi-face-num">3</span></div>
      <div class="fi-word fi-fight" data-text="FIGHT!"><span class="fi-face fi-face-fight">FIGHT!</span></div>`;
    this.num = this.root.querySelector('.fi-num')!;
    this.numFace = this.root.querySelector('.fi-face-num')!;
    this.fight = this.root.querySelector('.fi-fight')!;
    parent.appendChild(this.root);
  }

  /** The countdown is on screen (the scene's intro may already be over while the last word waits for the voice). */
  get active(): boolean {
    return this.shown !== 'none';
  }

  /**
   * Follow the scene's intro. Returns the phase that just began (so the caller can start the voice
   * on the same frame), 'done' when it has finished, or null. Once the voice clip is playing, `heardS` (seconds of it the listener has heard) sets
   * which word shows, so the words land with the voice; the scene's phase still starts the clip and says when the intro is over.
   */
  update(state: { phase: IntroPhase } | null, heardS: number | null = null): IntroPhase | 'done' | null {
    const next = resolvePhase(state?.phase ?? 'none', this.shown, heardS, performance.now() - this.fightShownAt);
    if (next === 'fight' && this.shown !== 'fight') this.fightShownAt = performance.now();
    if (next === this.shown) return null;
    const was = this.shown;
    this.shown = next;
    if (next === 'none') {
      // FIGHT bursts away; the overlay hides once its exit animation has played.
      this.root.classList.add('fi-out');
      window.setTimeout(() => {
        if (this.shown === 'none') {
          this.root.hidden = true;
          this.root.className = 'fight-intro';
        }
      }, 600);
      return was === 'none' ? null : 'done';
    }
    this.root.hidden = false;
    const digit = next === 'three' ? '3' : next === 'two' ? '2' : next === 'one' ? '1' : null;
    this.root.className = `fight-intro fi-${digit ? 'count' : next}`;
    if (digit) {
      this.num.dataset.text = digit;
      this.numFace.textContent = digit;
    }
    // Restart the word's animation each time it is shown.
    for (const el of [this.num, this.fight]) {
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    }
    return next;
  }
}
