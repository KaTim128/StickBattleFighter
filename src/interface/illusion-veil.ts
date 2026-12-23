/**
 * What the screen does to a player under Critical Point's illusion (TD-374): the arena sways and its colours drift, under a soft pulsing ring. The HUD and
 * the controls are untouched, and it stops when the illusion does. Presentation only.
 */
export class IllusionVeil {
  private readonly el: HTMLDivElement;
  private on = false;

  constructor(
    parent: HTMLElement,
    /** The element holding the arena drawing; only it sways. */
    private readonly arena: HTMLElement,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'illusion-veil';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  update(leftS: number): void {
    const on = leftS > 0;
    if (on === this.on) return;
    this.on = on;
    this.el.classList.toggle('dazed', on);
    this.arena.classList.toggle('illusion-dazed', on);
  }
}
