import { CharacterPicker, type PickerFighter } from './character-picker';
import type { FourSetup } from './setup-memory';

/**
 * 4 vs 4 team setup (owner, 17/12/2026): your team (blue) against theirs (red), four fighters a side. Fight (you play the first blue slot, the rest are AI)
 * or Spectate (all eight are AI and you only watch). Every slot can be picked; Randomise fills the lot with different fighters. A self-contained overlay:
 * it owns no game rules, it only hands the chosen eight to `start`.
 */
export interface FourVsFourSetup {
  readonly watch: boolean;
  /** The first blue slot: the player in a fight, the first fighter of the left team when spectating. */
  readonly fighter: string;
  readonly allies: readonly [string, string, string];
  readonly foes: readonly [string, string, string, string];
  readonly arena: string;
  readonly difficulty: string;
}

interface Host {
  readonly fighters: readonly PickerFighter[];
  readonly portraits: ReadonlyMap<string, string>;
  readonly arenas: readonly { id: string; name: string }[];
  readonly difficulties: readonly { id: string; name: string }[];
  /** The fighter, arena and difficulty chosen last, as the starting point. */
  readonly last: { fighter: string; arena: string; difficulty: string };
  /** The setup as it was left (null: never set up), and where each change is kept. */
  readonly saved: FourSetup | null;
  save(setup: FourSetup): void;
  start(setup: FourVsFourSetup): void;
  onOpenChange(open: boolean): void;
}

/** Eight different fighters, shuffled (fewer than eight in the roster: repeats are allowed). */
export function draftEight(ids: readonly string[], random: () => number): string[] {
  const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return Array.from({ length: 8 }, (_, i) => pool[i % pool.length]!);
}

export class FourVsFourScreen {
  private readonly root: HTMLDivElement;
  private readonly picker: CharacterPicker;
  private host: Host | null = null;
  private watch = false;
  private slots: string[] = [];
  private arenaAt = 0;
  private difficultyAt = 0;
  private target = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'fv-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '4 vs 4');
    parent.appendChild(this.root);
    this.picker = new CharacterPicker(
      parent,
      (id) => {
        this.slots[this.target] = id;
        this.draw();
      },
      () => {},
    );
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(host: Host): void {
    this.host = host;
    const ids = host.fighters.map((f) => f.id);
    const saved = host.saved;
    if (saved) {
      // Kept as it was left; only a fighter no longer on offer is replaced.
      this.slots = saved.slots.map((id) => (ids.includes(id) ? id : ids[Math.floor(Math.random() * ids.length)]!));
    } else {
      this.slots = draftEight(ids, Math.random);
      if (ids.includes(host.last.fighter))
        this.slots = [host.last.fighter, ...this.slots.filter((s) => s !== host.last.fighter)].slice(0, 8);
      while (this.slots.length < 8) this.slots.push(ids[this.slots.length % ids.length]!);
    }
    this.watch = saved?.watch ?? false;
    const arena = host.arenas.findIndex((a) => a.id === saved?.arena);
    this.arenaAt =
      arena >= 0
        ? arena
        : Math.max(
            0,
            host.arenas.findIndex((a) => a.id === 'colosseum'),
          );
    const wanted = saved?.difficulty || host.last.difficulty;
    this.difficultyAt = Math.max(
      0,
      host.difficulties.findIndex((d) => d.id === wanted),
    );
    this.root.hidden = false;
    host.onOpenChange(true);
    this.draw();
  }

  close(): void {
    if (this.root.hidden) return;
    this.picker.close();
    this.root.hidden = true;
    this.host?.onOpenChange(false);
  }

  private nameOf(id: string): string {
    return this.host?.fighters.find((f) => f.id === id)?.name ?? id;
  }

  private btn(cls: string, text: string, on: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', on);
    return b;
  }

  private slot(i: number): HTMLElement {
    const host = this.host!;
    const id = this.slots[i]!;
    const you = i === 0 && !this.watch;
    const tile = this.btn(`fv-slot fv-${i < 4 ? 'blue' : 'red'}${you ? ' fv-you' : ''}`, '', () => {
      this.target = i;
      this.picker.open(host.fighters, host.portraits, id);
    });
    tile.dataset.slot = String(i);
    const url = host.portraits.get(id);
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      tile.append(img);
    }
    const name = document.createElement('span');
    name.className = 'fv-name';
    name.textContent = this.nameOf(id);
    tile.append(name);
    if (you) {
      const tag = document.createElement('span');
      tag.className = 'fv-tag';
      tag.textContent = 'YOU';
      tile.append(tag);
    }
    return tile;
  }

  private draw(): void {
    const host = this.host;
    if (!host) return;
    const card = document.createElement('div');
    card.className = 'fv-card';
    const head = document.createElement('div');
    head.className = 'fv-head';
    const title = document.createElement('h2');
    title.textContent = '4 VS 4';
    const mode = this.btn('ui-btn fv-mode', this.watch ? 'Mode: Spectate' : 'Mode: Fight', () => {
      this.watch = !this.watch;
      // Watching the AI play: always start on Expert (owner, 18/12/2026); the level can still be changed afterwards.
      const expert = host.difficulties.findIndex((d) => d.id === 'expert');
      if (this.watch && expert >= 0) this.difficultyAt = expert;
      this.draw();
    });
    const arena = this.btn('ui-btn fv-opt', `Arena: ${host.arenas[this.arenaAt]?.name ?? ''}`, () => {
      this.arenaAt = (this.arenaAt + 1) % host.arenas.length;
      this.draw();
    });
    const diff = this.btn('ui-btn fv-opt', `Difficulty: ${host.difficulties[this.difficultyAt]?.name ?? ''}`, () => {
      this.difficultyAt = (this.difficultyAt + 1) % host.difficulties.length;
      this.draw();
    });
    head.append(title, mode, arena, diff);
    const teams = document.createElement('div');
    teams.className = 'fv-teams';
    for (const [label, from] of [
      ['YOUR TEAM', 0],
      ['THEIR TEAM', 4],
    ] as const) {
      const col = document.createElement('div');
      col.className = `fv-col fv-col-${from === 0 ? 'blue' : 'red'}`;
      const h = document.createElement('h3');
      h.textContent = this.watch && from === 0 ? 'BLUE TEAM' : this.watch ? 'RED TEAM' : label;
      col.append(h);
      for (let i = from; i < from + 4; i++) col.append(this.slot(i));
      teams.append(col);
    }
    const foot = document.createElement('div');
    foot.className = 'fv-foot';
    foot.append(
      this.btn('ui-btn fv-back', 'Back', () => this.close()),
      this.btn('ui-btn fv-random', 'Randomise', () => {
        const keep = this.watch ? null : this.slots[0];
        this.slots = draftEight(
          host.fighters.map((f) => f.id).filter((id) => id !== keep),
          Math.random,
        );
        if (keep) this.slots[0] = keep;
        this.draw();
      }),
      this.btn('ui-btn fv-go', this.watch ? 'SPECTATE' : 'FIGHT', () => {
        const s = this.slots;
        this.close();
        host.start({
          watch: this.watch,
          fighter: s[0]!,
          allies: [s[1]!, s[2]!, s[3]!],
          foes: [s[4]!, s[5]!, s[6]!, s[7]!],
          arena: host.arenas[this.arenaAt]!.id,
          difficulty: host.difficulties[this.difficultyAt]!.id,
        });
      }),
    );
    host.save({
      watch: this.watch,
      slots: [...this.slots],
      arena: host.arenas[this.arenaAt]?.id ?? '',
      difficulty: host.difficulties[this.difficultyAt]?.id ?? '',
    });
    card.append(head, teams, foot);
    this.root.replaceChildren(card);
  }
}
