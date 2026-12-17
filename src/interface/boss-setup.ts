import { bossRulesFor } from '../data/modes/boss-rules';
import { CharacterPicker, type PickerFighter } from './character-picker';

/**
 * Boss Battle selection screen (owner, 17/12/2026): pick the boss on a big card that shows its boss figures (size, health, speed, cooldowns, damage), your own
 * fighter, and an optional AI partner (2 vs 1), then the arena and difficulty. A self-contained overlay like the 4 vs 4 setup: it owns no game rules, it only
 * hands the choice to `start`.
 */
export interface BossSetup {
  readonly boss: string;
  readonly fighter: string;
  /** The AI partner's fighter id; empty = the player faces the boss alone. */
  readonly ally: string;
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
  start(setup: BossSetup): void;
  onOpenChange(open: boolean): void;
}

type Slot = 'boss' | 'fighter' | 'ally';

const times = (v: number): string => `x${Math.round(v * 100) / 100}`;

export class BossScreen {
  private readonly root: HTMLDivElement;
  private readonly picker: CharacterPicker;
  private host: Host | null = null;
  private pick: Record<Slot, string> = { boss: '', fighter: '', ally: '' };
  private target: Slot = 'boss';
  private arenaAt = 0;
  private difficultyAt = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'bs-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Boss Battle');
    parent.appendChild(this.root);
    this.picker = new CharacterPicker(
      parent,
      (id) => {
        this.pick[this.target] = id;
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
    const fighter = ids.includes(host.last.fighter) ? host.last.fighter : ids[0]!;
    const others = ids.filter((id) => id !== fighter);
    const boss = others[Math.floor(Math.random() * others.length)] ?? fighter;
    this.pick = { boss, fighter, ally: '' };
    this.arenaAt = Math.max(
      0,
      host.arenas.findIndex((a) => a.id === host.last.arena),
    );
    this.difficultyAt = Math.max(
      0,
      host.difficulties.findIndex((d) => d.id === host.last.difficulty),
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

  /** A fighter slot: portrait and name; pressing it opens the picker for that slot. */
  private slot(which: Slot, label: string): HTMLElement {
    const host = this.host!;
    const id = this.pick[which];
    const tile = this.btn(`bs-slot bs-${which}`, '', () => {
      this.target = which;
      this.picker.open(host.fighters, host.portraits, id || host.fighters[0]!.id);
    });
    tile.dataset.slot = which;
    const url = id ? host.portraits.get(id) : undefined;
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      tile.append(img);
    }
    const text = document.createElement('span');
    text.className = 'bs-text';
    const tag = document.createElement('small');
    tag.textContent = label;
    const name = document.createElement('b');
    name.textContent = id ? this.nameOf(id) : 'None (alone)';
    text.append(tag, name);
    tile.append(text);
    return tile;
  }

  private figures(): HTMLElement {
    const r = bossRulesFor(this.pick.boss);
    const list = document.createElement('dl');
    list.className = 'bs-figures';
    for (const [k, v] of [
      ['Size', times(r.sizeMultiplier)],
      ['Health', times(r.healthMultiplier)],
      ['Speed', times(r.speedMultiplier)],
      ['Cooldowns', times(r.cooldownMultiplier)],
      ['Damage', times(r.damageMultiplier)],
    ] as const) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      row.append(dt, dd);
      list.append(row);
    }
    return list;
  }

  private draw(): void {
    const host = this.host;
    if (!host) return;
    const card = document.createElement('div');
    card.className = 'bs-card';
    const head = document.createElement('div');
    head.className = 'bs-head';
    const title = document.createElement('h2');
    title.textContent = 'BOSS BATTLE';
    const arena = this.btn('ui-btn bs-opt', `Arena: ${host.arenas[this.arenaAt]?.name ?? ''}`, () => {
      this.arenaAt = (this.arenaAt + 1) % host.arenas.length;
      this.draw();
    });
    const diff = this.btn('ui-btn bs-opt', `Difficulty: ${host.difficulties[this.difficultyAt]?.name ?? ''}`, () => {
      this.difficultyAt = (this.difficultyAt + 1) % host.difficulties.length;
      this.draw();
    });
    head.append(title, arena, diff);

    const body = document.createElement('div');
    body.className = 'bs-body';
    const bossBox = document.createElement('div');
    bossBox.className = 'bs-bossbox';
    const bossTile = this.slot('boss', 'THE BOSS');
    bossBox.append(bossTile, this.figures());
    const side = document.createElement('div');
    side.className = 'bs-side';
    const ally = this.slot('ally', 'AI PARTNER (OPTIONAL)');
    side.append(this.slot('fighter', 'YOU'), ally);
    if (this.pick.ally)
      side.append(
        this.btn('ui-btn bs-noally', 'Fight alone', () => {
          this.pick.ally = '';
          this.draw();
        }),
      );
    body.append(bossBox, side);

    const foot = document.createElement('div');
    foot.className = 'bs-foot';
    foot.append(
      this.btn('ui-btn bs-back', 'Back', () => this.close()),
      this.btn('ui-btn bs-random', 'Random boss', () => {
        const ids = host.fighters.map((f) => f.id).filter((id) => id !== this.pick.fighter && id !== this.pick.ally);
        this.pick.boss = ids[Math.floor(Math.random() * ids.length)] ?? this.pick.boss;
        this.draw();
      }),
      this.btn('ui-btn bs-go', 'FIGHT', () => {
        const p = this.pick;
        this.close();
        host.start({
          boss: p.boss,
          fighter: p.fighter,
          ally: p.ally,
          arena: host.arenas[this.arenaAt]!.id,
          difficulty: host.difficulties[this.difficultyAt]!.id,
        });
      }),
    );
    card.append(head, body, foot);
    this.root.replaceChildren(card);
  }
}
