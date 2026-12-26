import { accentColour } from './accent-colour';
import { EffectList, type HudEffect } from './effect-list';
import { onKeyTap } from './key-tap';
import { setHidden, setText } from './unchanged';

/**
 * Top HUD (PRS-10, owner-adopted presentation targets): both fighters at a glance across the top
 * of the screen: portrait, name, health and stamina bars, status chips (PRS-6), a match timer
 * in the middle and the name of the player's last action. Original design.
 *
 * Look (owner, 12/11/2026, styled after a reference image of an arcade fighter's HUD, not copied):
 * slanted, framed bars with glossy fills, a tick scale and a red damage trail; bold italic names
 * and a big italic timer on a slanted plate; slanted portrait frames; each side in its fighter's
 * colour.
 */
/** Pips in the Crystal Armour bar: each stands for a tenth of its health pool. */
const ARMOUR_PIPS = 10;

export interface HudFighter {
  /** Which character this is: its face, where the bars pass from one fighter to another (4 vs 4, watching). */
  readonly id?: string;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly stamina: number;
  readonly maxStamina: number;
  /** Status chips: 'guarding', 'down', 'ko'. What was done to him, with its time left, is in `effects`. */
  readonly status: readonly string[];
  /** What is helping or hurting him now (`EffectList`). */
  readonly effects?: readonly HudEffect[];
  /** Portrait style: a living flame or a plain head, in the fighter's colour. */
  readonly portrait: 'flame' | 'brute' | 'round';
  readonly colour: string;
  /**
   * The move this fighter is making (or just made), shown beside their own portrait in their own theme (owner, 25/11/2026):
   * compact for blows and abilities, large and dramatic for an ultimate. Null when none.
   */
  readonly move?: HudMove | null;
  /** Crystal Armour (Prismor): the health it has left of its own pool, shown apart from HP; absent when no armour is on (spec 5.5). */
  readonly armour?: { readonly hp: number; readonly max: number } | null;
  /** The Spiritual Monk's spirits on the field, each as the share of its health left; absent when none stands. */
  readonly spirits?: readonly number[];
  /** Share of his bubble's health left (0 while he is on his feet). */
  readonly bubble?: number;
  /** Voltar's electric stun stage, its chance and the progress to the next stage (spec 5.6). */
  readonly electric?: { readonly stage: number; readonly chance: number; readonly progress: number } | null;
}

export interface HudMove {
  readonly name: string;
  readonly ultimate: boolean;
  /** CSS colours of the fighter's theme for this move: the main and the bright one. */
  readonly colour: string;
  readonly bright: string;
}

export interface TopHudState {
  readonly left: HudFighter;
  readonly right: HudFighter;
  readonly timerS: number;
  readonly lastAction: string | null;
  /** 2 vs 2: each side's second fighter, drawn like the first (portrait, name, health) under it; absent in every other fight. */
  readonly leftMate?: HudFighter | null;
  readonly rightMate?: HudFighter | null;
  /** 4 vs 4 (the strips at the sides show everyone): `own` shows only your bar at the top; `weakest`, for a spectator, the two of each team with the least health (`weakestTwo`). Absent in every other fight. */
  readonly crowd?: 'own' | 'weakest';
}

const STATUS_LABEL: Record<string, string> = {
  guarding: 'GUARD',
  down: 'DOWN',
  ko: 'KO',
};

/** A bar's width, in steps of about a pixel: finer ones would lay the bar out again every frame for nothing anyone can see. */
const width = (k: number): string => `${Math.round(k * 200) / 2}%`;

/** mm:ss for the match timer. */
export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** A side's effects in one list; in a 2 vs 2 the second fighter's carry his name. */
function sideEffects(f: HudFighter, mate?: HudFighter | null): readonly HudEffect[] {
  const own = f.effects ?? [];
  if (!mate?.effects?.length) return own;
  return [...own, ...mate.effects.map((e) => ({ ...e, id: `mate-${e.id}`, text: `${mate.name}: ${e.text}` }))];
}

class Side {
  readonly root: HTMLDivElement;
  private readonly portrait: HTMLDivElement;
  private readonly name: HTMLDivElement;
  private readonly hp: HTMLDivElement;
  private readonly hpLag: HTMLDivElement;
  private readonly hpNum: HTMLDivElement;
  private shownHp = -1;
  private readonly st: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly armour: HTMLDivElement;
  private readonly armourPips: HTMLElement;
  private readonly armourNum: HTMLElement;
  private shownArmour = '';
  private readonly electric: HTMLDivElement;
  private readonly electricLabel: HTMLElement;
  private readonly electricFill: HTMLElement;
  private readonly spirits: HTMLDivElement;
  private readonly move: HTMLDivElement;
  private shownMove = '';
  private shown = '';
  private lag = 1;

  constructor(cls: string) {
    this.root = document.createElement('div');
    this.root.className = `th-side ${cls}`;
    this.root.innerHTML = `
      <div class="th-portrait"><span></span></div>
      <div class="th-info">
        <div class="th-label"><div class="th-name"></div><div class="th-hpnum"></div></div>
        <div class="th-bar th-hp"><div class="th-lag"></div><div class="th-fill"></div></div>
        <div class="th-bar th-st"><div class="th-fill"></div></div>
        <div class="th-armour" hidden><span class="th-armour-label">ARMOUR</span><span class="th-armour-pips"></span><span class="th-armour-num"></span></div>
        <div class="th-spirits" hidden></div>
        <div class="th-electric" hidden><span class="th-electric-label"></span><span class="th-electric-bar"><i></i></span></div>
        <div class="th-status"></div>
        <div class="th-move"></div>
      </div>`;
    this.portrait = this.root.querySelector('.th-portrait')!;
    this.name = this.root.querySelector('.th-name')!;
    this.hp = this.root.querySelector('.th-hp .th-fill')!;
    this.hpLag = this.root.querySelector('.th-hp .th-lag')!;
    this.hpNum = this.root.querySelector('.th-hpnum')!;
    this.st = this.root.querySelector('.th-st .th-fill')!;
    this.status = this.root.querySelector('.th-status')!;
    this.armour = this.root.querySelector('.th-armour')!;
    this.spirits = this.root.querySelector('.th-spirits')!;
    this.electric = this.root.querySelector('.th-electric')!;
    this.electricLabel = this.root.querySelector('.th-electric-label')!;
    this.electricFill = this.root.querySelector('.th-electric-bar i')!;
    this.armourPips = this.root.querySelector('.th-armour-pips')!;
    this.armourNum = this.root.querySelector('.th-armour-num')!;
    this.move = this.root.querySelector('.th-move')!;
  }

  private hasImage = false;

  private face = '';
  private holder = '';

  /** This bar now stands for another fighter: his face, and no trail of the last one's lost health. */
  hold(f: HudFighter, url: string | undefined): void {
    const holder = `${f.id}|${f.name}`;
    if (holder !== this.holder) {
      this.holder = holder;
      this.lag = 0;
    }
    if (url && url !== this.face) this.setPortrait(url);
  }

  /** The fighter's own rendered face. */
  setPortrait(url: string): void {
    this.face = url;
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    this.portrait.dataset.style = 'image';
    this.portrait.replaceChildren(img);
    this.hasImage = true;
  }

  update(f: HudFighter): void {
    const hp = Math.max(0, Math.min(1, f.hp / f.maxHp));
    // The red "lost health" shadow catches up a moment after a hit, so the damage reads.
    this.lag = Math.max(hp, this.lag - 0.012);
    if (hp > this.lag) this.lag = hp;
    this.hp.style.width = width(hp);
    // The hit points left, as a number on the bar's inner end (owner, 26/11/2026).
    const left = Math.ceil(Math.max(0, f.hp));
    if (left !== this.shownHp) {
      this.shownHp = left;
      this.hpNum.textContent = String(left);
    }
    this.hpLag.style.width = width(this.lag);
    this.st.style.width = width(Math.max(0, Math.min(1, f.stamina / f.maxStamina)));
    // Crystal Armour: ten pips for its own health pool, emptied as it takes damage, gone when it expires or breaks.
    const ar = f.armour && f.armour.hp > 0 ? f.armour : null;
    const lit = ar ? Math.ceil((ar.hp / ar.max) * ARMOUR_PIPS) : 0;
    const akey = ar ? `${lit}/${Math.ceil(ar.hp)}` : '';
    if (akey !== this.shownArmour) {
      this.shownArmour = akey;
      setHidden(this.armour, !ar);
      this.armourPips.replaceChildren(
        ...(ar
          ? Array.from({ length: ARMOUR_PIPS }, (_, i) =>
              Object.assign(document.createElement('i'), { className: i < lit ? 'on' : '' }),
            )
          : []),
      );
      this.armourNum.textContent = ar ? String(Math.ceil(ar.hp)) : '';
    }
    // A pale bar for his bubble while it stands, then one small bar for each spirit he has out.
    const spirits = [...(f.bubble ? [f.bubble] : []), ...(f.spirits ?? [])];
    setHidden(this.spirits, !spirits.length);
    while (this.spirits.childElementCount > spirits.length) this.spirits.lastElementChild!.remove();
    spirits.forEach((k, i) => {
      const bar = this.spirits.children[i] ?? this.spirits.appendChild(document.createElement('span'));
      const fill = (bar.firstElementChild ?? bar.appendChild(document.createElement('i'))) as HTMLElement;
      fill.style.width = width(Math.max(0, Math.min(1, k)));
      bar.classList.toggle('bubble', i === 0 && !!f.bubble);
    });
    // Voltar's electric stun stage: STAGE n (chance), with the progress to the next stage.
    const el = f.electric ?? null;
    setHidden(this.electric, !el);
    if (el) {
      setText(this.electricLabel, `STATIC ${el.stage}/5 · ${Math.round(el.chance * 100)}%`);
      this.electricFill.style.width = `${Math.round(el.progress * 100)}%`;
    }
    const mv = f.move ?? null;
    const mkey = mv ? `${mv.name}|${mv.ultimate}|${mv.colour}|${mv.bright}` : '';
    if (mkey !== this.shownMove) {
      this.shownMove = mkey;
      this.move.classList.remove('on', 'ult', 'pop');
      if (mv) {
        this.move.textContent = mv.name;
        this.move.style.setProperty('--mv', mv.colour);
        this.move.style.setProperty('--mv2', mv.bright);
        void this.move.offsetWidth; // restart the entrance animation for each new move
        this.move.classList.add('on', 'pop');
        if (mv.ultimate) this.move.classList.add('ult');
      } else this.move.textContent = '';
    }
    const key = `${f.name}|${f.portrait}|${f.colour}|${f.status.join(',')}`;
    if (key === this.shown) return;
    this.shown = key;
    this.name.textContent = f.name;
    if (!this.hasImage) this.portrait.dataset.style = f.portrait;
    this.portrait.style.setProperty('--fighter', f.colour);
    // Each side's frame and glow take its fighter's own colour (owner, 12/11/2026).
    this.root.style.setProperty('--accent', accentColour(f.colour));
    this.status.replaceChildren(
      ...f.status.map((s) => {
        const chip = document.createElement('span');
        chip.className = `th-chip th-chip-${s}`;
        chip.textContent = STATUS_LABEL[s] ?? s.toUpperCase();
        return chip;
      }),
    );
  }
}

export class TopHud {
  readonly root: HTMLDivElement;
  private readonly left = new Side('th-left');
  private readonly right = new Side('th-right');
  private readonly effects = { left: new EffectList('left'), right: new EffectList('right') };
  /**
   * 2 vs 2: the second fighter of each side, the same look as the first, beside it. Made only when a 2 vs 2 fight needs them, so every other
   * fight has exactly one `.th-left` and one `.th-right` in the page.
   */
  private leftMate: Side | null = null;
  private rightMate: Side | null = null;
  private readonly columns: { left: HTMLDivElement; right: HTMLDivElement };
  private matePortraits: [string, string] | null = null;
  private readonly timer: HTMLDivElement;
  private readonly centre: HTMLDivElement;
  private oppSwitch: HTMLButtonElement | null = null;
  private oppRow: HTMLDivElement | null = null;

  constructor(
    parent: HTMLElement,
    private readonly portraitOf: (id: string) => string | undefined,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'top-hud';
    const centre = document.createElement('div');
    centre.className = 'th-centre';
    this.timer = document.createElement('div');
    this.timer.className = 'th-timer';
    // Only one ability notification remains: the per-fighter move pill beside each portrait (owner, spec 10.1: the top-centre name is gone).
    centre.append(this.timer);
    this.centre = centre;
    const column = (...sides: Side[]): HTMLDivElement => {
      const c = document.createElement('div');
      c.className = 'th-col';
      c.append(...sides.map((x) => x.root));
      return c;
    };
    this.columns = { left: column(this.left), right: column(this.right) };
    this.root.append(this.columns.left, centre, this.columns.right);
    parent.append(this.root, this.effects.left.root, this.effects.right.root);
  }

  /**
   * The Open Zone opponent switch (owner, 02/12/2026): an on/off switch in the middle of the top bar, between the two health bars. ON, the opponent moves and
   * fights back; OFF, it stands still and passive. With `change`, a CHANGE button beside it opens the opponent picker. Pass null to remove it (every
   * other fight has none).
   */
  setOpponentSwitch(cfg: { get(): boolean; set(on: boolean): void; change?: () => void } | null): void {
    this.oppSwitch?.remove();
    this.oppSwitch = null;
    this.oppRow?.remove();
    this.oppRow = null;
    if (!cfg) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'th-switch';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', 'Opponent fights back');
    const label = document.createElement('span');
    label.className = 'th-switch-label';
    label.textContent = 'OPPONENT';
    const track = document.createElement('span');
    track.className = 'th-switch-track';
    const knob = document.createElement('span');
    knob.className = 'th-switch-knob';
    track.append(knob);
    const state = document.createElement('span');
    state.className = 'th-switch-state';
    b.append(label, track, state);
    const paint = (): void => {
      const on = cfg.get();
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('on', on);
      state.textContent = on ? 'ON' : 'OFF';
    };
    // Flips the instant a finger lands (owner, 20/12/2026: hard to change); a slow or sliding tap no longer misses.
    onKeyTap(b, () => {
      cfg.set(!cfg.get());
      paint();
    });
    paint();
    this.oppSwitch = b;
    if (!cfg.change) {
      this.centre.append(b);
      return;
    }
    // Change Opponent (owner, 20/12/2026): opens the opponent picker. A plain click, not pointer-down, so the lifting finger never lands on a tile.
    const change = document.createElement('button');
    change.type = 'button';
    change.className = 'th-change';
    change.textContent = 'CHANGE';
    change.setAttribute('aria-label', 'Change opponent');
    change.addEventListener('click', () => cfg.change?.());
    const row = document.createElement('div');
    row.className = 'th-opp-row';
    row.append(b, change);
    this.centre.append(row);
    this.oppRow = row;
  }

  /** Rendered faces for the two fighters. */
  setPortraits(left: string, right: string): void {
    this.left.setPortrait(left);
    this.right.setPortrait(right);
  }

  /** Rendered faces for the 2 vs 2 team-mates. */
  setMatePortraits(left: string, right: string): void {
    this.matePortraits = [left, right];
    this.leftMate?.setPortrait(left);
    this.rightMate?.setPortrait(right);
  }

  update(s: TopHudState): void {
    setText(this.timer, formatTimer(s.timerS));
    this.root.classList.toggle('th-own', s.crowd === 'own');
    this.left.update(s.left);
    // 4 vs 4: only what is on you, beside the strip of small bars.
    this.effects.left.root.classList.toggle('fx-crowd', s.crowd === 'own');
    this.effects.left.update(s.crowd === 'weakest' ? [] : sideEffects(s.left, s.leftMate));
    this.effects.right.update(s.crowd ? [] : sideEffects(s.right, s.rightMate));
    if (s.crowd === 'own') return;
    this.right.update(s.right);
    // 2 vs 2: four health bars and no stamina bars (the abilities' costs are on their buttons).
    const squad = !!(s.leftMate || s.rightMate || s.crowd);
    this.root.classList.toggle('th-squad', squad);
    if (squad && !this.leftMate) {
      this.leftMate = new Side('th-left th-mate');
      this.rightMate = new Side('th-right th-mate');
      this.columns.left.append(this.leftMate.root);
      this.columns.right.append(this.rightMate.root);
      if (this.matePortraits) this.setMatePortraits(...this.matePortraits);
    }
    for (const [side, f] of [
      [this.leftMate, s.leftMate],
      [this.rightMate, s.rightMate],
    ] as const) {
      if (!side) continue;
      setHidden(side.root, !f);
      if (f) side.update(f);
    }
    if (s.crowd !== 'weakest') return;
    for (const [side, f] of [
      [this.left, s.left],
      [this.right, s.right],
      [this.leftMate, s.leftMate],
      [this.rightMate, s.rightMate],
    ] as const)
      if (side && f?.id) side.hold(f, this.portraitOf(f.id));
  }
}

/**
 * Ultimate showcase (PRS-8): a short full-screen flash with speed lines when an ultimate lands,
 * over in about 0.4 s so play is not interrupted.
 */
export class UltimateShowcase {
  private readonly el: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'ult-showcase';
    parent.appendChild(this.el);
  }

  play(): void {
    this.el.classList.remove('on');
    void this.el.offsetWidth;
    this.el.classList.add('on');
  }
}
