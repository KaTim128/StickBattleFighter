import type { TournamentState } from '../modes/tournament/tournament';
import { progressOf, ranking, type StatsBook } from '../modes/tournament/tournament-stats';

export interface BoardOptions {
  readonly title: string;
  /** The record to rank, read by the caller as the board opens so it is never stale. */
  readonly book: StatsBook;
  /** Every playable fighter (zero records until they take part). */
  readonly roster: readonly string[];
  name(fighter: string): string;
  face(fighter: string): HTMLElement;
  /** The tournament under way: adds the "Now" column saying how far each fighter has got. */
  readonly state?: TournamentState;
  close(): void;
}

const el = (tag: string, className: string, text = ''): HTMLElement => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

/** The tournament scoreboard: portraits and statistics, best first (wins, finals, semi-finals, quarter-finals, matches). Covers the whole screen. */
export function tournamentBoard(o: BoardOptions): HTMLElement {
  const panel = el('div', 'tn-board');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', o.title);
  panel.appendChild(el('h2', 'tn-board-title', o.title));
  const table = el('table', 'tn-board-table');
  const head = el('tr', 'tn-board-head');
  const columns = ['Rank', '', 'Fighter', 'Tournaments', 'Titles', 'Wins', 'Losses', 'Top 2', 'Top 4', 'Top 8'];
  for (const h of o.state ? [...columns, 'Now'] : columns) head.appendChild(el('th', '', h));
  table.appendChild(head);
  for (const row of ranking(o.book, o.roster)) {
    const tr = el('tr', 'tn-board-row');
    tr.dataset.fighter = row.fighter;
    const face = el('td', 'tn-board-face');
    face.appendChild(o.face(row.fighter));
    const s = row.stats;
    tr.append(
      el('td', 'tn-board-rank', `${row.rank}${row.tied ? '=' : ''}`),
      face,
      el('td', 'tn-board-name', o.name(row.fighter)),
      ...[s.participations, s.wins, s.matchW, s.matchL, s.top2, s.top4, s.top8].map((n) => el('td', '', String(n))),
    );
    if (o.state) tr.appendChild(el('td', 'tn-board-now', progressOf(o.state, row.fighter)));
    table.appendChild(tr);
  }
  const scroll = el('div', 'tn-board-scroll');
  scroll.appendChild(table);
  const close = el('button', 'tn-board-close', 'Close') as HTMLButtonElement;
  close.type = 'button';
  close.addEventListener('click', o.close);
  panel.append(scroll, close);
  return panel;
}
