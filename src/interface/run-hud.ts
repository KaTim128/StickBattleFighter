import type { HordeHudState } from '../app/scenes/scene-horde';
import type { Medal } from '../modes/parkour/run';

/** What the Parkour HUD shows. */
export interface ParkourHudState {
  readonly course: string;
  readonly timeS: number;
  readonly falls: number;
  readonly checkpointsSaved: number;
  readonly checkpointsTotal: number;
  /** 0..1 along the route. */
  readonly progress: number;
  readonly running: boolean;
}

export interface RunResult {
  readonly title: string;
  readonly victory: boolean;
  readonly lines: readonly string[];
  readonly onRetry: () => void;
  readonly onSelect: () => void;
  readonly onModes: () => void;
}

export function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`;
}

export const MEDAL_LABEL: Readonly<Record<Medal, string>> = {
  gold: 'GOLD MEDAL',
  silver: 'SILVER MEDAL',
  bronze: 'BRONZE MEDAL',
  none: 'NO MEDAL',
};

/**
 * The gameplay HUD of Zombie Survival and Parkour (owner, 09/12/2026): a pill at the top centre with the mode's numbers, a line stating the objective, a big banner for the
 * moments that matter (a wave begins, a checkpoint, a fall) and the end card. The fighter's own bars and ability buttons stay the shared ones; this only adds what the mode needs.
 * Presentation only: it reads state and changes none.
 */
export class RunHud {
  private readonly root: HTMLDivElement;
  private readonly pill: HTMLDivElement;
  private readonly cells: HTMLSpanElement[] = [];
  private readonly objective: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly bar: HTMLDivElement;
  private readonly fill: HTMLDivElement;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private lastWave = 0;
  private lastPhase = '';

  constructor(parent: HTMLElement) {
    document.body.classList.add('run-mode');
    this.root = document.createElement('div');
    this.root.className = 'rh';
    this.pill = document.createElement('div');
    this.pill.className = 'rh-pill';
    for (let i = 0; i < 4; i++) {
      const c = document.createElement('span');
      c.className = 'rh-cell';
      this.cells.push(c);
      this.pill.append(c);
    }
    this.bar = document.createElement('div');
    this.bar.className = 'rh-bar';
    this.bar.hidden = true;
    this.fill = document.createElement('div');
    this.fill.className = 'rh-fill';
    this.bar.append(this.fill);
    this.objective = document.createElement('div');
    this.objective.className = 'rh-objective';
    this.banner = document.createElement('div');
    this.banner.className = 'rh-banner';
    this.banner.hidden = true;
    const top = document.createElement('div');
    top.className = 'rh-top';
    top.append(this.pill, this.bar, this.objective);
    this.root.append(top, this.banner);
    parent.append(this.root);
  }

  private set(i: number, text: string, cls = ''): void {
    const c = this.cells[i]!;
    if (c.textContent !== text) c.textContent = text;
    const want = `rh-cell${cls ? ` ${cls}` : ''}`;
    if (c.className !== want) c.className = want;
    c.hidden = text === '';
  }

  setObjective(text: string): void {
    this.objective.textContent = text;
  }

  /** A big banner in the middle of the screen for a moment. */
  toast(title: string, sub = '', tone: 'info' | 'good' | 'bad' = 'info', ms = 1800): void {
    this.banner.replaceChildren();
    const t = document.createElement('strong');
    t.textContent = title;
    this.banner.append(t);
    if (sub) {
      const s = document.createElement('span');
      s.textContent = sub;
      this.banner.append(s);
    }
    this.banner.className = `rh-banner ${tone}`;
    this.banner.hidden = false;
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      this.banner.hidden = true;
    }, ms);
  }

  survival(s: HordeHudState): void {
    this.bar.hidden = true;
    this.set(0, s.finalWave === null ? `WAVE ${s.wave}` : `WAVE ${Math.min(s.wave, s.finalWave)}/${s.finalWave}`);
    this.set(
      1,
      s.phase === 'calm'
        ? `STARTS IN ${Math.ceil(s.calmS)}s`
        : s.phase === 'wave'
          ? `${s.remaining} LEFT`
          : s.phase === 'won'
            ? 'SURVIVED'
            : 'OVERRUN',
      s.phase === 'calm' ? 'calm' : '',
    );
    this.set(2, `${s.kills} KILLS`);
    this.set(3, '');
    if (s.phase === 'wave' && s.wave !== this.lastWave) {
      this.lastWave = s.wave;
      this.toast(`WAVE ${s.wave}`, s.finalWave !== null && s.wave === s.finalWave ? 'The final wave' : '', 'bad', 1700);
    }
    if (s.phase === 'calm' && this.lastPhase === 'wave' && s.cleared)
      this.toast('WAVE CLEARED', '+30% health, stamina restored', 'good', 2200);
    this.lastPhase = s.phase;
  }

  parkour(s: ParkourHudState): void {
    this.set(0, s.course.toUpperCase(), 'name');
    this.set(1, formatTime(s.timeS), s.running ? 'clock' : 'clock idle');
    this.set(2, `CHECKPOINT ${s.checkpointsSaved}/${s.checkpointsTotal}`);
    this.set(3, `FALLS ${s.falls}`);
    this.bar.hidden = false;
    this.fill.style.width = `${Math.round(s.progress * 100)}%`;
  }

  /** The end card, in the same style as the other modes' result cards. */
  result(r: RunResult): HTMLElement {
    const card = document.createElement('div');
    card.className = `team-result run-result ${r.victory ? 'victory' : 'defeat'}`;
    const h = document.createElement('h1');
    h.className = 'team-title';
    h.textContent = r.title;
    card.append(h);
    for (const l of r.lines) {
      const p = document.createElement('p');
      p.textContent = l;
      card.append(p);
    }
    const row = document.createElement('div');
    row.className = 'fe-row';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'fe-go run-retry';
    again.textContent = 'Retry';
    again.addEventListener('click', r.onRetry);
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'fe-back run-select';
    pick.textContent = 'Fighter Select';
    pick.addEventListener('click', r.onSelect);
    const modes = document.createElement('button');
    modes.type = 'button';
    modes.className = 'fe-back team-menu run-modes';
    modes.textContent = 'Game Modes';
    modes.addEventListener('click', r.onModes);
    row.append(again, pick, modes);
    card.append(row);
    document.body.append(card);
    return card;
  }

  dispose(): void {
    this.root.remove();
    document.body.classList.remove('run-mode');
  }
}
