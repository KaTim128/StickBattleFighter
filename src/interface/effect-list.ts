import { setHidden, setText } from './unchanged';

/** One thing helping or hurting a fighter. */
export interface HudEffect {
  readonly id: string;
  readonly text: string;
  /** Stacks or strength, shown quieter. */
  readonly detail: string;
  readonly good: boolean;
  /** Seconds left; null lasts for good; undefined lasts as long as he stays where he is. */
  readonly leftS: number | null | undefined;
}

/** Most shown at a time; the rest are counted in one line under them. */
const MOST = 5;
/** A row fades, then its place closes up and those under it move up. As long as the stylesheet's `fx-out`. */
const LEAVE_MS = 420;
const SLIDE: KeyframeAnimationOptions = { duration: 200, easing: 'ease-out' };
/** Two that end closer together than this keep their places, so they never trade them back and forth. */
const SAME_S = 0.1;

/** The one that ends soonest first, those that last for good at the end; `last` is the order they were in. */
export function soonestFirst(effects: readonly HudEffect[], last: readonly HudEffect[]): HudEffect[] {
  const place = new Map(last.map((e, n) => [e.id, n]));
  const out = [...effects].sort((a, b) => (place.get(a.id) ?? last.length) - (place.get(b.id) ?? last.length));
  const left = (e: HudEffect): number => e.leftS ?? Number.POSITIVE_INFINITY;
  for (let n = 1; n < out.length; n++) {
    const e = out[n]!;
    let at = n;
    while (at > 0 && left(out[at - 1]!) > left(e) + SAME_S) {
      out[at] = out[at - 1]!;
      at--;
    }
    out[at] = e;
  }
  return out;
}

/** Whole seconds while there is time, tenths at the end, ∞ for good. */
export function timeText(leftS: number | null | undefined): string {
  if (leftS === undefined) return '';
  if (leftS === null) return '∞';
  return leftS >= 3 ? `${Math.ceil(leftS)}s` : `${(Math.ceil(leftS * 10) / 10).toFixed(1)}s`;
}

interface Row {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly detail: HTMLElement;
  readonly time: HTMLElement;
  readonly left: HTMLElement;
  /** The most time it has had since it was last renewed: what its line is a share of. */
  fullS: number;
  lastS: number;
  shown: number;
}

/**
 * What is helping or hurting a fighter, at the edge of the screen on its side (owner, 25/12/2026): a short line each with the time left. The one that ends
 * soonest is at the top and what lasts for good at the bottom; when one is over it fades and the others move up. Small, see-through and never in the way of a touch.
 */
export class EffectList {
  readonly root = document.createElement('div');
  private readonly more = document.createElement('div');
  private readonly rows = new Map<string, Row>();
  private order: HudEffect[] = [];
  private places: string[] = [];

  constructor(private readonly side: 'left' | 'right') {
    this.root.className = `fx-list fx-${side}`;
    this.more.className = 'fx-more';
    this.more.hidden = true;
    this.root.append(this.more);
  }

  update(effects: readonly HudEffect[]): void {
    this.order = soonestFirst(effects, this.order);
    const shown = this.order.slice(0, MOST);
    const ids = new Set(shown.map((e) => e.id));
    let changed = false;
    for (const [id, row] of this.rows) if (!ids.has(id)) this.leave(id, row);
    for (const [n, e] of shown.entries()) {
      if (!this.rows.has(e.id) || this.places[n] !== e.id) changed = true;
    }
    if (changed) this.arrange(shown);
    this.places = shown.map((e) => e.id);
    for (const e of shown) this.show(this.rows.get(e.id)!, e);
    const hidden = effects.length - shown.length;
    setHidden(this.more, hidden === 0);
    if (hidden > 0) setText(this.more, `+${hidden} more`);
  }

  /** Puts the rows in this order: a new one slides in from the edge, and those that change place glide there. */
  private arrange(shown: readonly HudEffect[]): void {
    const before = new Map([...this.rows].map(([id, row]) => [id, row.root.offsetTop]));
    let next: Element = this.more;
    for (const e of [...shown].reverse()) {
      const { root } = this.rows.get(e.id) ?? this.enter(e);
      let after = root.nextElementSibling;
      while (after?.classList.contains('fx-out')) after = after.nextElementSibling;
      if (after !== next) this.root.insertBefore(root, next);
      next = root;
    }
    for (const e of shown) {
      const { root } = this.rows.get(e.id)!;
      const was = before.get(e.id);
      const from = this.side === 'left' ? -14 : 14;
      if (was === undefined)
        root.animate?.(
          [
            { opacity: 0, transform: `translateX(${from}px)` },
            { opacity: 1, transform: 'none' },
          ],
          SLIDE,
        );
      else if (was !== root.offsetTop)
        root.animate?.([{ transform: `translateY(${was - root.offsetTop}px)` }, { transform: 'none' }], SLIDE);
    }
  }

  private enter(e: HudEffect): Row {
    const make = (cls: string): HTMLElement => {
      const el = document.createElement('span');
      el.className = cls;
      return el;
    };
    const root = document.createElement('div');
    root.className = `fx-row ${e.good ? 'fx-good' : 'fx-bad'}`;
    const [name, detail, time, left] = [make('fx-name'), make('fx-detail'), make('fx-time'), make('fx-line')];
    root.append(name, detail, time, left);
    const row = { root, name, detail, time, left, fullS: 0, lastS: 0, shown: -1 };
    this.rows.set(e.id, row);
    return row;
  }

  private show(row: Row, e: HudEffect): void {
    setText(row.name, e.text);
    setText(row.detail, e.detail);
    setText(row.time, timeText(e.leftS));
    const s = e.leftS ?? 0;
    // Given again: its line is full again.
    if (s > row.lastS + 0.05) row.fullS = s;
    row.lastS = s;
    const share = e.leftS == null ? 1 : Math.round((s / Math.max(0.01, row.fullS)) * 50) / 50;
    if (share !== row.shown) {
      row.shown = share;
      row.left.style.transform = `scaleX(${share})`;
    }
  }

  private leave(id: string, row: Row): void {
    this.rows.delete(id);
    row.root.classList.add('fx-out');
    setTimeout(() => row.root.remove(), LEAVE_MS);
  }
}
