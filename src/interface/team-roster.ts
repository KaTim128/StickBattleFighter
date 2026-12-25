import { setText } from './unchanged';

/**
 * The roster of a 4 vs 4 fight (owner, 17/12/2026): every fighter of both teams as a small portrait with a health bar, blue on the left and red on the right,
 * under the main health bars. A KO'd fighter dims. Presentation only; the scene says who is in it and how they are doing.
 */
export interface RosterEntry {
  readonly id: string;
  readonly team: 'player' | 'opponent';
  /** Health as a fraction of the maximum, 0..1. */
  readonly hp: number;
  readonly ko: boolean;
  /** Hit points left, shown as a number beside the bar (owner, 26/12/2026). */
  readonly hpLeft: number;
  /** Your own fighter: gold row with a YOU tag. */
  readonly own?: boolean;
}

export class TeamRoster {
  private readonly root: HTMLDivElement;
  private readonly cols = { player: document.createElement('div'), opponent: document.createElement('div') };
  private key = '';
  private readonly bars: HTMLElement[] = [];
  private readonly rows: HTMLElement[] = [];
  private readonly numbers: HTMLElement[] = [];

  constructor(
    parent: HTMLElement,
    private readonly portraitOf: (id: string) => string | undefined,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'team-roster';
    this.root.hidden = true;
    this.cols.player.className = 'tr-col tr-blue';
    this.cols.opponent.className = 'tr-col tr-red';
    this.root.append(this.cols.player, this.cols.opponent);
    parent.appendChild(this.root);
  }

  update(entries: readonly RosterEntry[] | null): void {
    if (!entries) {
      this.root.hidden = true;
      return;
    }
    this.root.hidden = false;
    const key = entries.map((e) => `${e.team}${e.id}${e.own ? '!' : ''}${this.portraitOf(e.id) ? '+' : ''}`).join('|');
    if (key !== this.key) {
      this.key = key;
      this.bars.length = 0;
      this.rows.length = 0;
      this.numbers.length = 0;
      this.cols.player.replaceChildren();
      this.cols.opponent.replaceChildren();
      for (const e of entries) {
        const row = document.createElement('div');
        row.className = e.own ? 'tr-row tr-own' : 'tr-row';
        const img = document.createElement('img');
        img.alt = '';
        const url = this.portraitOf(e.id);
        if (url) img.src = url;
        const track = document.createElement('div');
        track.className = 'tr-track';
        const bar = document.createElement('div');
        bar.className = 'tr-bar';
        track.append(bar);
        const number = document.createElement('span');
        number.className = 'tr-hp';
        row.append(img, track, number);
        if (e.own) {
          const tag = document.createElement('b');
          tag.className = 'tr-you';
          tag.textContent = 'YOU';
          row.append(tag);
        }
        this.cols[e.team].append(row);
        this.rows.push(row);
        this.bars.push(bar);
        this.numbers.push(number);
      }
    }
    entries.forEach((e, i) => {
      this.bars[i]!.style.width = `${Math.round(Math.max(0, Math.min(1, e.hp)) * 100)}%`;
      setText(this.numbers[i]!, String(e.hpLeft));
      this.rows[i]!.classList.toggle('tr-ko', e.ko);
    });
  }
}
