import { accentColour } from './accent-colour';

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
export interface HudFighter {
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly stamina: number;
  readonly maxStamina: number;
  /** Status chips: 'burning', 'stunned', 'guarding', 'down', 'ko'. */
  readonly status: readonly string[];
  /** Portrait style: a living flame or a plain head, in the fighter's colour. */
  readonly portrait: 'flame' | 'brute' | 'round';
  readonly colour: string;
  /**
   * The move this fighter is making (or just made), shown beside their own portrait in their own theme (owner, 25/11/2026):
   * compact for blows and abilities, large and dramatic for an ultimate. Null when none.
   */
  readonly move?: HudMove | null;
  /** Crystal Armour durability (Prismor), shown apart from HP; absent when no armour is on (spec 5.5). */
  readonly armour?: { readonly hits: number; readonly max: number } | null;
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
  /** 2 vs 2: each side's second fighter, as a small strip under the main bar (null/absent in every other fight). */
  readonly leftMate?: HudMate | null;
  readonly rightMate?: HudMate | null;
}

/** A team-mate's compact health strip (2 vs 2). */
export interface HudMate {
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly ko: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  burning: 'BURNING',
  stunned: 'STUNNED',
  guarding: 'GUARD',
  down: 'DOWN',
  ko: 'KO',
};

/** mm:ss for the match timer. */
export function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
  private shownArmour = '';
  private readonly electric: HTMLDivElement;
  private readonly electricLabel: HTMLElement;
  private readonly electricFill: HTMLElement;
  private readonly move: HTMLDivElement;
  private shownMove = '';
  private readonly mate: HTMLDivElement;
  private readonly mateName: HTMLElement;
  private readonly mateFill: HTMLElement;
  private shown = '';
  private lag = 1;

  constructor(cls: string) {
    this.root = document.createElement('div');
    this.root.className = `th-side ${cls}`;
    this.root.innerHTML = `
      <div class="th-portrait"><span></span></div>
      <div class="th-info">
        <div class="th-name"></div>
        <div class="th-hpnum"></div>
        <div class="th-bar th-hp"><div class="th-lag"></div><div class="th-fill"></div></div>
        <div class="th-bar th-st"><div class="th-fill"></div></div>
        <div class="th-armour" hidden><span class="th-armour-label">ARMOUR</span><span class="th-armour-pips"></span></div>
        <div class="th-electric" hidden><span class="th-electric-label"></span><span class="th-electric-bar"><i></i></span></div>
        <div class="th-status"></div>
        <div class="th-mate" hidden><span class="th-mate-name"></span><span class="th-mate-bar"><i></i></span></div>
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
    this.electric = this.root.querySelector('.th-electric')!;
    this.electricLabel = this.root.querySelector('.th-electric-label')!;
    this.electricFill = this.root.querySelector('.th-electric-bar i')!;
    this.armourPips = this.root.querySelector('.th-armour-pips')!;
    this.move = this.root.querySelector('.th-move')!;
    this.mate = this.root.querySelector('.th-mate')!;
    this.mateName = this.root.querySelector('.th-mate-name')!;
    this.mateFill = this.root.querySelector('.th-mate-bar i')!;
  }

  /** The 2 vs 2 team-mate strip: name and a small health bar (hidden when there is no team-mate). */
  setMate(m: HudMate | null | undefined): void {
    this.mate.hidden = !m;
    if (!m) return;
    this.mateName.textContent = m.name;
    this.mateFill.style.width = `${Math.max(0, Math.min(1, m.hp / m.maxHp)) * 100}%`;
    this.mate.classList.toggle('ko', m.ko);
  }

  private hasImage = false;

  /** The fighter's own rendered face. */
  setPortrait(url: string): void {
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
    this.hp.style.width = `${hp * 100}%`;
    // The hit points left, as a number on the bar's inner end (owner, 26/11/2026).
    const left = Math.ceil(Math.max(0, f.hp));
    if (left !== this.shownHp) {
      this.shownHp = left;
      this.hpNum.textContent = String(left);
    }
    this.hpLag.style.width = `${this.lag * 100}%`;
    this.st.style.width = `${Math.max(0, Math.min(1, f.stamina / f.maxStamina)) * 100}%`;
    // Crystal Armour: one pip per blow it can still absorb, emptied as it takes them, gone when it expires or breaks.
    const ar = f.armour && f.armour.hits > 0 ? f.armour : null;
    const akey = ar ? `${ar.hits}/${ar.max}` : '';
    if (akey !== this.shownArmour) {
      this.shownArmour = akey;
      this.armour.hidden = !ar;
      this.armourPips.replaceChildren(
        ...(ar ? Array.from({ length: ar.max }, (_, i) => Object.assign(document.createElement('i'), { className: i < ar.hits ? 'on' : '' })) : []),
      );
    }
    // Voltar's electric stun stage: STAGE n (chance), with the progress to the next stage.
    const el = f.electric ?? null;
    this.electric.hidden = !el;
    if (el) {
      this.electricLabel.textContent = `STATIC ${el.stage}/5 · ${Math.round(el.chance * 100)}%`;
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
  private readonly timer: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'top-hud';
    const centre = document.createElement('div');
    centre.className = 'th-centre';
    this.timer = document.createElement('div');
    this.timer.className = 'th-timer';
    // Only one ability notification remains: the per-fighter move pill beside each portrait (owner, spec 10.1: the top-centre name is gone).
    centre.append(this.timer);
    this.root.append(this.left.root, centre, this.right.root);
    parent.appendChild(this.root);
  }

  /** Rendered faces for the two fighters. */
  setPortraits(left: string, right: string): void {
    this.left.setPortrait(left);
    this.right.setPortrait(right);
  }

  update(s: TopHudState): void {
    this.left.update(s.left);
    this.right.update(s.right);
    this.left.setMate(s.leftMate);
    this.right.setMate(s.rightMate);
    this.timer.textContent = formatTimer(s.timerS);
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
