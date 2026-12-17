import { type ClashBreakdown, type ClashFighter, clashBreakdown, weightTerm, winChance } from '../combat/clash-model';
import { simulateClashes } from '../combat/clash-sim';
import { CLASH_CONTEXT_LABEL, CLASH_CONTEXTS, CLASH_MODEL, type ClashContext } from '../data/combat/clash-model';

/** A fighter as the Clash Lab needs it: the numbers the clash formula reads. */
export interface ClashSubject extends ClashFighter {
  readonly id: string;
  readonly combatStyle: string;
}

export interface ClashLabOptions {
  rows(): readonly { readonly id: string; readonly name: string }[];
  fighter(id: string): ClashSubject | null;
  setStat(id: string, path: string, value: number): readonly string[];
  say(text: string): void;
  rerender(): void;
}

/** What each breakdown line edits on the fighter ('' = a game-wide setting or a built-in rule, shown but not editable here). */
const EDIT_PATH: Readonly<Record<string, readonly [string, string][]>> = {
  base: [['multipliers.clashPower', 'Clash strength']],
  weight: [['body.massKg', 'Mass (kg)']],
  parry: [['multipliers.clashParry', 'Parry bonus']],
  traits: [
    ['multipliers.heavyFists', 'Heavy Fists'],
    ['multipliers.powerfulKicks', 'Powerful Kicks'],
    ['multipliers.grapplingExpertise', 'Grappling Expertise'],
  ],
  modifier: [['multipliers.clashModifier', 'Custom modifier']],
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function valueAt(def: ClashSubject, path: string): number {
  const [a, b] = path.split('.') as [string, string];
  const group = (def as unknown as Record<string, Record<string, number | undefined>>)[a];
  return group?.[b] ?? 0;
}

const pts = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(3)}`;
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/**
 * The Clash Lab (owner request 17/12/2026): pick two fighters, see every contribution to their clash points with its own editable number, set a target
 * and see what is left to allocate, preview the matchup and simulate repeated clashes. Everything shown comes from `clashBreakdown`, the function the game
 * uses, and the simulator runs the real `PunchClash` without touching any stored number. Edits are Local Saves of the fighter's own stats.
 */
export class ClashLabPane {
  private a = '';
  private b = '';
  private context: ClashContext = 'punch';
  private rateA = 8;
  private rateB = 8;
  private runs = 200;
  private sim: ReturnType<typeof simulateClashes> | null = null;
  /** Each side's final points when its page opened or was last reset: "allocated" is the change since. */
  private readonly start = new Map<string, number>();
  private readonly target: Record<'a' | 'b', number | null> = { a: null, b: null };

  constructor(private readonly o: ClashLabOptions) {}

  private pick(side: 'a' | 'b'): ClashSubject | null {
    const rows = this.o.rows();
    if (!this.a) this.a = rows.find((r) => r.id === 'rampage')?.id ?? rows[0]?.id ?? '';
    if (!this.b) this.b = rows.find((r) => r.id === 'crazella')?.id ?? rows[1]?.id ?? rows[0]?.id ?? '';
    return this.o.fighter(side === 'a' ? this.a : this.b);
  }

  render(): HTMLElement[] {
    const fa = this.pick('a');
    const fb = this.pick('b');
    const intro = el(
      'p',
      'ac-line',
      'Clash Lab: choose two fighters to see exactly how many clash points each contribution adds. Every line is part of the real formula (nothing is hidden), and a style or trait a fighter does not have adds nothing. Edit a number to Local Save it on that fighter; game-wide rules (style bonuses, win-chance limits, tapping and base damage) are in Game Configuration › Punch Clash. Nothing here is live until you Public Save.',
    );
    if (!fa || !fb) return [intro, el('p', 'ac-line', 'No fighters to compare.')];
    const ctxRow = el('div', 'ac-row');
    const ctx = el('select', 'ac-input');
    for (const c of CLASH_CONTEXTS) ctx.append(new Option(CLASH_CONTEXT_LABEL[c], c, false, c === this.context));
    ctx.addEventListener('change', () => {
      this.context = ctx.value as ClashContext;
      this.sim = null;
      this.o.rerender();
    });
    ctxRow.append(el('span', 'ac-small', 'Kind of clash '), ctx);

    const ba = clashBreakdown(fa, this.context);
    const bb = clashBreakdown(fb, this.context);
    const cols = el('div', 'ac-clash-cols');
    cols.append(this.column('a', fa, ba), this.column('b', fb, bb));

    const win = winChance(ba.final, bb.final);
    const preview = el('div', 'ac-item ac-clash-preview');
    preview.append(
      el(
        'strong',
        '',
        `Matchup: ${this.nameOf(fa.id)} ${ba.final.toFixed(3)} vs ${this.nameOf(fb.id)} ${bb.final.toFixed(3)}`,
      ),
      el(
        'span',
        'ac-small',
        `Estimated win chance (A ÷ (A + B), with the diminishing returns, randomness and limits set in Game Configuration): ${pct(win.a)} / ${pct(win.b)}, total ${pct(win.a + win.b)}.`,
      ),
    );
    const bar = el('span', 'ac-clash-bar');
    bar.style.width = `${Math.max(2, Math.round(win.a * 100))}%`;
    preview.append(bar);

    return [intro, ctxRow, cols, preview, this.simulator(ba.final, bb.final, fa, fb)];
  }

  private nameOf(id: string): string {
    return this.o.rows().find((r) => r.id === id)?.name ?? id;
  }

  private column(side: 'a' | 'b', def: ClashSubject, b: ClashBreakdown): HTMLElement {
    const col = el('div', 'ac-item ac-clash-col');
    const sel = el('select', 'ac-input');
    for (const r of this.o.rows()) sel.append(new Option(r.name, r.id, false, r.id === def.id));
    sel.addEventListener('change', () => {
      if (side === 'a') this.a = sel.value;
      else this.b = sel.value;
      this.sim = null;
      this.target[side] = null;
      this.o.rerender();
    });
    col.append(el('strong', '', side === 'a' ? 'Fighter A' : 'Fighter B'), sel);
    const key = `${def.id}:${this.context}`;
    if (!this.start.has(key)) this.start.set(key, b.final);
    for (const line of b.lines) {
      const row = el('div', 'ac-clash-line');
      row.append(el('span', 'ac-clash-label', line.label), el('span', 'ac-clash-pts', pts(line.points)));
      col.append(row);
      for (const [path, label] of EDIT_PATH[line.key] ?? []) col.append(this.editor(def, path, label));
      if (!(EDIT_PATH[line.key] ?? []).length && line.source)
        col.append(el('span', 'ac-small ac-clash-src', `Set by: ${line.source}`));
    }
    const total = el('div', 'ac-clash-line ac-clash-total');
    total.append(el('span', 'ac-clash-label', 'Final clash points'), el('span', 'ac-clash-pts', b.final.toFixed(3)));
    col.append(total, this.allocation(side, def, b, key));
    return col;
  }

  private editor(def: ClashSubject, path: string, label: string): HTMLElement {
    const row = el('label', 'ac-clash-edit');
    const input = el('input', 'ac-input');
    input.type = 'number';
    input.step = path === 'body.massKg' ? '1' : '0.01';
    input.dataset.key = `clash:${def.id}:${path}`;
    input.value = String(valueAt(def, path));
    input.addEventListener('change', () => {
      const problems = this.o.setStat(def.id, path, Number(input.value));
      if (problems.length) this.o.say(problems[0]!);
      else {
        this.sim = null;
        this.o.say(`${label} saved on this device.`);
      }
      this.o.rerender();
    });
    row.append(el('span', 'ac-small', label), input);
    return row;
  }

  /** The target allocation: current, target, allocated since the page opened, remaining, and a button that puts the remainder in the custom modifier. */
  private allocation(side: 'a' | 'b', def: ClashSubject, b: ClashBreakdown, key: string): HTMLElement {
    const box = el('div', 'ac-clash-alloc');
    const target = this.target[side] ?? b.final;
    const start = this.start.get(key) ?? b.final;
    const stats = el('div', 'ac-small ac-clash-allocstats');
    const refresh = (t: number) => {
      stats.textContent = `Current ${b.final.toFixed(3)} · Target ${t.toFixed(3)} · Allocated ${pts(b.final - start)} · Remaining ${pts(t - b.final)} · Final ${b.final.toFixed(3)}`;
    };
    refresh(target);
    const input = el('input', 'ac-input');
    input.type = 'number';
    input.step = '0.01';
    input.min = '0.1';
    input.value = target.toFixed(3);
    input.dataset.key = `clash:${def.id}:target`;
    input.addEventListener('input', () => {
      const t = Number(input.value);
      if (Number.isFinite(t)) {
        this.target[side] = t;
        refresh(t);
      }
    });
    const apply = el('button', 'ac-btn', 'Put the remainder in the custom modifier');
    apply.type = 'button';
    apply.addEventListener('click', () => {
      const t = this.target[side] ?? b.final;
      const per = def.multipliers.clashPower * weightTerm(def.body.massKg);
      if (per <= 0) return;
      const next = (def.multipliers.clashModifier ?? 0) + (t - b.final) / per;
      const problems = this.o.setStat(def.id, 'multipliers.clashModifier', Math.round(next * 1000) / 1000);
      this.o.say(problems[0] ?? 'Custom modifier saved on this device.');
      this.sim = null;
      this.o.rerender();
    });
    const label = el('label', 'ac-clash-edit');
    label.append(el('span', 'ac-small', 'Target clash points'), input);
    box.append(label, stats, apply);
    return box;
  }

  private simulator(fa: number, fb: number, a: ClashSubject, b: ClashSubject): HTMLElement {
    const box = el('div', 'ac-item ac-clash-sim');
    box.append(el('strong', '', 'Clash simulation'));
    const row = el('div', 'ac-row');
    const mk = (label: string, value: number, set: (n: number) => void, min: number, max: number) => {
      const wrap = el('label', 'ac-clash-edit');
      const i = el('input', 'ac-input');
      i.type = 'number';
      i.min = String(min);
      i.max = String(max);
      i.value = String(value);
      i.addEventListener('change', () => set(Math.min(max, Math.max(min, Number(i.value) || min))));
      wrap.append(el('span', 'ac-small', label), i);
      return wrap;
    };
    row.append(
      mk('Taps per second, A', this.rateA, (n) => (this.rateA = n), 1, 30),
      mk('Taps per second, B', this.rateB, (n) => (this.rateB = n), 1, 30),
      mk('Clashes', this.runs, (n) => (this.runs = Math.round(n)), 10, 2000),
    );
    const go = el('button', 'ac-btn ac-clash-run', 'Run simulation');
    go.type = 'button';
    go.addEventListener('click', () => {
      this.sim = simulateClashes(
        { factor: fa, tapRate: this.rateA },
        { factor: fb, tapRate: this.rateB },
        this.runs,
        1,
      );
      this.o.rerender();
    });
    box.append(row, go);
    const s = this.sim;
    if (s) {
      const t = CLASH_MODEL.tapping;
      box.append(
        el(
          'p',
          'ac-line ac-clash-result',
          `${s.runs} clashes with the game's own clash rules (nothing saved or changed): ${this.nameOf(a.id)} won ${s.winsA} (${pct(s.winsA / s.runs)}), ${this.nameOf(b.id)} won ${s.winsB} (${pct(s.winsB / s.runs)}), stalemates ${s.stalemates} (${pct(s.stalemates / s.runs)}).`,
        ),
        el(
          'p',
          'ac-line',
          `Average damage to the loser ${s.avgDamage.toFixed(1)} (${s.avgDamageNoTap.toFixed(1)} had it not tapped): tapping saved ${pct(s.tappingEffect)} (up to ${pct(t.maxReduction)} at ${t.fullTaps}+ taps; ${pct(t.noTapExtra)} extra at ${t.minTaps} or fewer).`,
        ),
        el(
          'p',
          'ac-line',
          `How clear the wins were: narrow ${s.outcomes.narrow}, clear ${s.outcomes.clear}, dominant ${s.outcomes.dominant}, stalemate ${s.outcomes.stalemate}. Average power gap ${pct(s.avgGap)}.`,
        ),
      );
    }
    return box;
  }
}
