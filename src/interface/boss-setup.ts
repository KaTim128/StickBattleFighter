import { BOSS_PROFILES } from '../data/modes/boss-profiles';
import { bossRulesFor, bossTraitsFor } from '../data/modes/boss-rules';
import { CharacterPicker, type PickerFighter } from './character-picker';

/**
 * Boss Battle selection screen (owner, 17/12/2026): pick the boss on a big card (no fighter statistics: the screen stays clean), your own
 * fighter, and an optional AI partner (2 vs 1), then the arena and difficulty. A self-contained overlay like the 4 vs 4 setup: it owns no game rules, it only
 * hands the choice to `start`.
 */
export interface BossSetup {
  /** Who is the boss (owner, 18/12/2026): the computer (you fight it) or you. */
  readonly role: 'fight' | 'boss';
  /** Fighting the boss: the boss. Being the boss: the first hero you face. */
  readonly boss: string;
  /** Your fighter (the boss itself when `role` is 'boss'). */
  readonly fighter: string;
  /** Fighting the boss: the AI partner, empty = alone. Being the boss: a second hero, empty = one hero. */
  readonly ally: string;
  /** Being the boss: the opponent is a boss too (boss against boss, one on one). */
  readonly rival: boolean;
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

export class BossScreen {
  private readonly root: HTMLDivElement;
  private readonly picker: CharacterPicker;
  private host: Host | null = null;
  private pick: Record<Slot, string> = { boss: '', fighter: '', ally: '' };
  private role: 'fight' | 'boss' = 'fight';
  private rival = false;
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
    this.role = 'fight';
    this.rival = false;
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
    // Whoever is the boss gets the boss frame (owner, 18/12/2026: boss characters stand out from regular fighters).
    const isBoss =
      (which === 'boss' && (this.role === 'fight' || this.rival)) || (which === 'fighter' && this.role === 'boss');
    const tile = this.btn(`bs-slot bs-${which}${isBoss ? ' bs-isboss' : ''}`, '', () => {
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
    name.textContent = id
      ? this.nameOf(id)
      : which === 'ally' && this.role === 'boss'
        ? 'None (one hero)'
        : 'None (alone)';
    text.append(tag, name);
    tile.append(text);
    return tile;
  }

  /**
   * What playing this boss means, before the fight (owner, 18/12/2026): its boss figures and the strengths and weaknesses every boss shares. Read from the same
   * rules the fight applies (`bossRulesFor`, `bossTraitsFor`), so every boss shows its own figures and its signature strength and weakness, so the card never disagrees with the game.
   */
  private traits(id: string): HTMLElement {
    const r = bossRulesFor(id);
    const t = bossTraitsFor(id);
    const profile = BOSS_PROFILES[id];
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const box = document.createElement('div');
    box.className = 'bs-traits';
    const list = (cls: string, title: string, lines: string[], signature?: string) => {
      const ul = document.createElement('ul');
      ul.className = cls;
      const h = document.createElement('li');
      h.className = 'bs-traits-h';
      h.textContent = title;
      ul.append(h);
      if (signature)
        ul.append(Object.assign(document.createElement('li'), { className: 'bs-sig', textContent: signature }));
      ul.append(...lines.map((l) => Object.assign(document.createElement('li'), { textContent: l })));
      return ul;
    };
    box.append(
      list(
        'bs-pros',
        'BOSS STRENGTHS',
        [
          `Health ×${r.healthMultiplier}${t.extraFoeHealth > 0 ? `, +${pct(t.extraFoeHealth)} per extra opponent` : ''}`,
          'Never knocked down by ordinary blows',
          `Takes ${pct(t.knockbackTaken)} of a push, stuns last ${pct(t.stunTaken)}`,
          `Hits push ${pct(t.knockbackDealt)} as hard; ${r.sizeMultiplier}× size`,
          ...(r.damageMultiplier > 1 ? [`Damage ×${r.damageMultiplier}`] : []),
          'Its own abilities and ultimate',
        ],
        profile?.strength,
      ),
      list(
        'bs-cons',
        'BOSS WEAKNESSES',
        [
          `Moves at ${pct(r.speedMultiplier)} speed, turns and dodges at ${pct(t.agility)}`,
          `Swings and casts at ${pct(t.pace)} speed`,
          `Ability cooldowns ×${r.cooldownMultiplier}`,
          `A missed heavy blow leaves it open ${t.whiffRecoveryS} s`,
          ...(r.damageMultiplier < 1 ? [`Damage ×${r.damageMultiplier}`] : []),
          'A big body is easy to hit',
        ],
        profile?.weakness,
      ),
    );
    return box;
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

    // Who is the boss (owner, 18/12/2026): the computer, or you.
    const roles = document.createElement('div');
    roles.className = 'bs-roles';
    for (const [id, text] of [
      ['fight', 'Fight the boss'],
      ['boss', 'Be the boss'],
    ] as const) {
      const b = this.btn(`ui-btn bs-role${this.role === id ? ' on' : ''}`, text, () => {
        if (this.role === id) return;
        this.role = id;
        this.rival = false;
        this.pick.ally = '';
        this.draw();
      });
      b.dataset.role = id;
      b.setAttribute('aria-pressed', String(this.role === id));
      roles.append(b);
    }

    const body = document.createElement('div');
    body.className = 'bs-body';
    const bossBox = document.createElement('div');
    bossBox.className = 'bs-bossbox';
    const side = document.createElement('div');
    side.className = 'bs-side';
    const you = this.role === 'boss';
    const bossId = you ? this.pick.fighter : this.pick.boss;
    if (you) {
      bossBox.append(this.slot('fighter', 'YOU · THE BOSS'), this.traits(bossId));
      side.append(this.slot('boss', this.rival ? 'RIVAL BOSS' : 'HERO'));
      if (!this.rival) side.append(this.slot('ally', 'SECOND HERO (OPTIONAL)'));
      if (this.pick.ally)
        side.append(
          this.btn('ui-btn bs-noally', 'One hero only', () => {
            this.pick.ally = '';
            this.draw();
          }),
        );
      const rival = this.btn(`ui-btn bs-rival${this.rival ? ' on' : ''}`, 'Boss vs boss', () => {
        this.rival = !this.rival;
        this.pick.ally = '';
        this.draw();
      });
      rival.setAttribute('aria-pressed', String(this.rival));
      side.append(rival);
    } else {
      bossBox.append(this.slot('boss', 'THE BOSS'), this.traits(bossId));
      side.append(this.slot('fighter', 'YOU'), this.slot('ally', 'AI PARTNER (OPTIONAL)'));
      if (this.pick.ally)
        side.append(
          this.btn('ui-btn bs-noally', 'Fight alone', () => {
            this.pick.ally = '';
            this.draw();
          }),
        );
    }
    body.append(bossBox, side);

    const foot = document.createElement('div');
    foot.className = 'bs-foot';
    foot.append(
      this.btn('ui-btn bs-back', 'Back', () => this.close()),
      this.btn('ui-btn bs-random', 'Random boss', () => {
        const slot: Slot = you ? 'fighter' : 'boss';
        const ids = host.fighters
          .map((f) => f.id)
          .filter((id) => id !== this.pick.fighter && id !== this.pick.ally && id !== this.pick.boss);
        this.pick[slot] = ids[Math.floor(Math.random() * ids.length)] ?? this.pick[slot];
        this.draw();
      }),
      this.btn('ui-btn bs-go', 'FIGHT', () => {
        const p = this.pick;
        this.close();
        host.start({
          role: this.role,
          boss: p.boss,
          fighter: p.fighter,
          ally: this.rival ? '' : p.ally,
          rival: this.role === 'boss' && this.rival,
          arena: host.arenas[this.arenaAt]!.id,
          difficulty: host.difficulties[this.difficultyAt]!.id,
        });
      }),
    );
    card.append(head, roles, body, foot);
    this.root.replaceChildren(card);
  }
}
