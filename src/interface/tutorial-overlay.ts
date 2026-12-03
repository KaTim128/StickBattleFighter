import { stepText, type TutorialRun, type TutorialStep } from '../tutorial/tutorial';

/**
 * The tutorial's card (owner, 13/11/2026; rewritten 03/12/2026): the step number, its name and what to know or do with the player's own keys or buttons, a
 * progress bar, Next (on a tip) or Skip step (on something to do), and Skip tutorial; at the end, a finish card with Open Zone and the main menu. It also makes
 * the controls and bars a step is about pulse (so the player sees exactly what to look at or press) and marks where the joystick works. Original design; sits
 * under the HUD, never over the touch buttons.
 */
const STICK_TEXT: Record<NonNullable<TutorialStep['stickHint']>, string> = {
  move: 'DRAG HERE TO WALK',
  run: 'DRAG PAST THE RING TO RUN',
  flick: 'SWIPE OUT FAST TO DODGE',
};

export class TutorialOverlay {
  readonly root: HTMLDivElement;
  private readonly count: HTMLElement;
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly actionsRow: HTMLElement;
  private readonly stickHint: HTMLDivElement;
  private shown = '';
  private lit = new Set<Element>();

  constructor(
    parent: HTMLElement,
    private readonly keys: () => Readonly<Record<string, string>>,
    private readonly actions: { skip(): void; next(): void; openZone(): void; menu(): void; controls(): void },
  ) {
    this.root = document.createElement('div');
    this.root.className = 'tutorial-card';
    this.root.setAttribute('role', 'status');
    this.root.innerHTML = `
      <div class="tut-head"><span class="tut-count"></span><span class="tut-title"></span></div>
      <p class="tut-text"></p>
      <div class="tut-track"><div class="tut-bar"></div></div>
      <div class="tut-actions"></div>`;
    parent.appendChild(this.root);
    this.count = this.root.querySelector('.tut-count')!;
    this.title = this.root.querySelector('.tut-title')!;
    this.text = this.root.querySelector('.tut-text')!;
    this.bar = this.root.querySelector('.tut-bar')!;
    this.actionsRow = this.root.querySelector('.tut-actions')!;
    this.stickHint = document.createElement('div');
    this.stickHint.className = 'tut-stick-hint';
    this.stickHint.hidden = true;
    parent.appendChild(this.stickHint);
  }

  private button(cls: string, label: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }

  /** Pulse the visible elements `selectors` match; stop pulsing the ones no longer wanted. */
  private highlight(selectors: readonly string[]): void {
    const want = new Set<Element>();
    for (const sel of selectors)
      for (const e of document.querySelectorAll(sel)) if (e.getClientRects().length > 0) want.add(e);
    for (const e of this.lit) if (!want.has(e)) e.classList.remove('tut-hl');
    for (const e of want) e.classList.add('tut-hl');
    this.lit = want;
  }

  update(run: TutorialRun): void {
    if (run.finished) {
      this.highlight([]);
      this.stickHint.hidden = true;
      if (this.shown === 'done') return;
      this.shown = 'done';
      this.root.classList.add('done');
      this.count.textContent = 'COMPLETE';
      this.title.textContent = 'You know the game!';
      this.text.textContent =
        'You have learned the screen, movement, combos, blocking, both dodges, every ability, the ultimate and the Punch Clash. Try every fighter in the Open Zone, or take on a tournament.';
      this.bar.style.width = '100%';
      this.actionsRow.replaceChildren(
        this.button('tut-keys', 'Change Fighter Keybinds', () => this.actions.controls()),
        this.button('tut-open', 'Open Zone', () => this.actions.openZone()),
        this.button('tut-menu', 'Main menu', () => this.actions.menu()),
      );
      return;
    }
    const step = run.step!;
    this.highlight(step.highlight ?? []);
    this.stickHint.hidden = !(step.stickHint && document.body.classList.contains('touch-mode'));
    if (step.stickHint) this.stickHint.textContent = STICK_TEXT[step.stickHint];
    const key = `${step.id}|${run.stepDone}`;
    this.root.classList.toggle('step-done', run.stepDone);
    this.root.classList.toggle('tip', step.kind === 'info');
    this.bar.style.width = step.kind === 'info' ? '0' : `${Math.round(run.progress * 100)}%`;
    if (key === this.shown) return;
    this.shown = key;
    this.count.textContent = `STEP ${run.stepNumber} / ${run.total}`;
    this.title.textContent = run.stepDone ? `${step.title} ✓` : step.title;
    this.text.textContent = run.stepDone ? 'Nice!' : stepText(step, this.keys());
    this.actionsRow.replaceChildren(
      ...(run.stepDone
        ? []
        : [
            this.button(
              step.kind === 'info' ? 'tut-next' : 'tut-skip-step',
              step.kind === 'info' ? 'Next' : 'Skip step',
              () => this.actions.next(),
            ),
          ]),
      this.button('tut-keys', 'Change Fighter Keybinds', () => this.actions.controls()),
      this.button('tut-skip', 'Skip tutorial', () => this.actions.skip()),
    );
  }
}
