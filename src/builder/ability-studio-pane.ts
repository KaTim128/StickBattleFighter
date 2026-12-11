import type { solveSkeleton } from '../animation/skeleton';
import { soundCatalogue } from '../audio/sound-catalogue';
import { gameConfirm } from '../interface/game-dialog';
import { type BuilderOptions, poseSvg } from './builder-pane';
import {
  ABILITY_LABEL_MAX,
  ABILITY_NAME_MAX,
  abilitiesInUse,
  type CustomAbility,
  cleanCustomAbility,
  compileAbility,
  compileNotes,
  describeAbility,
  duplicateAbility,
  LIMITS,
  MAX_CUSTOM_ABILITIES,
  MECHANIC_IDS,
  MECHANIC_LABEL,
  type MechanicId,
  mechanicApplies,
  newAbility,
  SHAPE_LABEL,
  SHAPES,
  type Shape,
  SUMMON_CHARACTERS,
} from './custom-ability';
import { NEUTRAL_EDIT, POSE_KEYS, type PoseEdit, type PoseKey } from './custom-animation';
import { type CustomFighter, cleanCustomFighter, startFrom } from './custom-fighter';

type Range = (typeof LIMITS)[keyof typeof LIMITS];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, onClick: () => void, cls = 'ac-btn'): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const LIMB: Record<PoseKey, string> = {
  armFront: 'Front arm',
  armBack: 'Back arm',
  legFront: 'Front leg',
  legBack: 'Back leg',
};

/** The id of the one fighter the test bench rebuilds each time: the chosen base fighter wearing the ability on its first button. */
export const TEST_BENCH_ID = 'custom-ability-test';

/**
 * The Ability Studio (owner, 10/12/2026): create an ability from nothing, switch each mechanic on or off with its own settings, shape its timing, look, sound,
 * conditions and body animation, test it against a dummy, and mark it ready so fighters can equip it. All values are saved on this device; the editor shows the
 * description the game will show, built from the very same settings.
 */
export class AbilityStudioPane {
  private selected: string | null = null;
  private testBase = '';

  constructor(private readonly o: BuilderOptions) {}

  private abilities(): readonly CustomAbility[] {
    return this.o.abilities.list();
  }

  private commit(list: readonly CustomAbility[], redraw: boolean, message = 'Saved on this device.'): boolean {
    if (!this.o.abilities.save(list)) {
      this.o.say('This browser could not save the ability (storage is full or blocked).');
      return false;
    }
    this.o.say(message);
    if (redraw) this.o.rerender();
    return true;
  }

  /** Apply a change to one ability; re-read the saved state first, so several edits between redraws each build on the last. */
  private update(id: string, patch: (a: CustomAbility) => CustomAbility, redraw = false): void {
    const all = this.abilities();
    const cur = all.find((a) => a.id === id);
    if (!cur) return;
    const next = cleanCustomAbility(patch(cur));
    if (!next) {
      this.o.say('That change is not valid and was not applied.');
      return;
    }
    this.commit(
      all.map((a) => (a.id === id ? next : a)),
      redraw,
    );
  }

  private usedBy(id: string): string[] {
    return abilitiesInUse(this.o.list().filter((f) => f.id !== TEST_BENCH_ID)).get(id) ?? [];
  }

  render(): HTMLElement[] {
    const list = this.abilities();
    const out: HTMLElement[] = [
      el('h3', 'ac-line', 'Ability Studio'),
      el(
        'p',
        'ac-line',
        'Create abilities from scratch: choose what it is, switch on only the mechanics you want and set each one, then test it on a dummy and mark it ready so a custom fighter can equip it. Saved on this device.',
      ),
    ];
    const row = el('div', 'ac-row');
    const name = el('input', 'ac-input');
    name.type = 'text';
    name.maxLength = ABILITY_NAME_MAX;
    name.placeholder = 'New ability name';
    name.setAttribute('aria-label', 'New ability name');
    name.dataset.studio = 'new-name';
    const make = button('Create ability', () => {
      if (list.length >= MAX_CUSTOM_ABILITIES) {
        this.o.say(`At most ${MAX_CUSTOM_ABILITIES} custom abilities.`);
        return;
      }
      const a = newAbility(name.value, new Set(list.map((l) => l.id)));
      if (this.commit([...list, a], false, `Created ${a.name} as a draft.`)) {
        this.selected = a.id;
        this.o.rerender();
      }
    });
    make.dataset.studio = 'create';
    row.append(name, make);
    out.push(row);
    for (const a of list) out.push(this.listRow(a, list));
    const sel = list.find((a) => a.id === this.selected);
    if (sel) out.push(...this.editor(sel));
    return out;
  }

  private listRow(a: CustomAbility, list: readonly CustomAbility[]): HTMLElement {
    const row = el('div', 'ac-row ac-item');
    row.dataset.studio = `row-${a.id}`;
    row.append(
      el('span', 'ac-grow', `${a.name} · ${SHAPE_LABEL[a.shape]} · ${a.status === 'ready' ? 'READY' : 'draft'}`),
      button(this.selected === a.id ? 'Close' : 'Edit', () => {
        this.selected = this.selected === a.id ? null : a.id;
        this.o.rerender();
      }),
      button('Duplicate', () => {
        if (list.length >= MAX_CUSTOM_ABILITIES) {
          this.o.say(`At most ${MAX_CUSTOM_ABILITIES} custom abilities.`);
          return;
        }
        const copy = duplicateAbility(a, new Set(list.map((l) => l.id)));
        if (this.commit([...list, copy], false, `Duplicated as ${copy.name}.`)) {
          this.selected = copy.id;
          this.o.rerender();
        }
      }),
      button('Delete', () => {
        const users = this.usedBy(a.id);
        if (users.length) {
          this.o.say(`${a.name} is equipped by ${users.join(', ')}. Change their abilities first.`);
          return;
        }
        void gameConfirm(`Delete ${a.name}?`, { title: 'Delete ability', confirmLabel: 'Delete', danger: true }).then(
          (ok) => {
            if (!ok) return;
            if (this.selected === a.id) this.selected = null;
            this.commit(
              list.filter((l) => l.id !== a.id),
              true,
              `Deleted ${a.name}.`,
            );
          },
        );
      }),
    );
    return row;
  }

  // ---- field helpers

  private slider(
    label: string,
    key: string,
    lim: Range,
    value: number,
    set: (v: number) => void,
    fmt: (v: number) => string = (v) => `${v}${lim.unit ? ` ${lim.unit}` : ''}`,
  ): HTMLElement {
    const r = el('div', 'ac-row');
    const input = el('input');
    input.type = 'range';
    input.min = String(lim.min);
    input.max = String(lim.max);
    input.step = String(lim.step);
    input.value = String(value);
    input.dataset.studio = key;
    input.setAttribute('aria-label', label);
    const shown = el('span', 'ac-small', fmt(value));
    input.addEventListener('input', () => {
      shown.textContent = fmt(Number(input.value));
    });
    input.addEventListener('change', () => set(Number(input.value)));
    r.append(el('label', 'ac-line', label), input, shown);
    return r;
  }

  private check(label: string, key: string, value: boolean, set: (v: boolean) => void, redraw = true): HTMLElement {
    const r = el('label', 'ac-row');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = value;
    box.dataset.studio = key;
    box.addEventListener('change', () => {
      set(box.checked);
      if (redraw) this.o.rerender();
    });
    r.append(box, el('span', 'ac-line', label));
    return r;
  }

  private pick<T extends string>(
    label: string,
    key: string,
    options: readonly (readonly [T, string])[],
    value: T,
    set: (v: T) => void,
    redraw = false,
  ): HTMLElement {
    const r = el('div', 'ac-row');
    const sel = el('select', 'ac-input');
    sel.dataset.studio = key;
    sel.setAttribute('aria-label', label);
    for (const [v, text] of options) sel.append(new Option(text, v));
    sel.value = value;
    sel.addEventListener('change', () => {
      set(sel.value as T);
      if (redraw) this.o.rerender();
    });
    r.append(el('label', 'ac-line', label), sel);
    return r;
  }

  private editor(a: CustomAbility): HTMLElement[] {
    const id = a.id;
    const m = a.mechanics;
    const out: HTMLElement[] = [el('h4', 'ac-line', `Editing ${a.name}`)];
    const put = (...e: HTMLElement[]): void => {
      out.push(...e);
    };
    const mech = <K extends MechanicId>(k: K, patch: Partial<CustomAbility['mechanics'][K]>): void =>
      this.update(id, (x) => ({ ...x, mechanics: { ...x.mechanics, [k]: { ...x.mechanics[k], ...patch } } }));
    const timing = (patch: Partial<CustomAbility['timing']>): void =>
      this.update(id, (x) => ({ ...x, timing: { ...x.timing, ...patch } }));
    const behaviour = (patch: Partial<CustomAbility['behaviour']>): void =>
      this.update(id, (x) => ({ ...x, behaviour: { ...x.behaviour, ...patch } }));

    // identity
    const nameRow = el('div', 'ac-row');
    const name = el('input', 'ac-input');
    name.type = 'text';
    name.maxLength = ABILITY_NAME_MAX;
    name.value = a.name;
    name.setAttribute('aria-label', 'Ability name');
    name.addEventListener('change', () => this.update(id, (x) => ({ ...x, name: name.value }), true));
    const label = el('input', 'ac-input');
    label.type = 'text';
    label.maxLength = ABILITY_LABEL_MAX;
    label.value = a.label;
    label.setAttribute('aria-label', 'Button label');
    label.addEventListener('change', () => this.update(id, (x) => ({ ...x, label: label.value })));
    nameRow.append(el('label', 'ac-line', 'Name'), name, el('label', 'ac-line', 'Button text'), label);
    put(nameRow);
    put(
      this.pick(
        'What it is',
        'shape',
        SHAPES.map((s) => [s, SHAPE_LABEL[s]] as const),
        a.shape,
        (v: Shape) => this.update(id, (x) => ({ ...x, shape: v }), true),
      ),
    );

    // activation and timing
    put(el('h4', 'ac-line', 'Activation and timing'));
    put(
      this.slider(
        'Activation / charge time',
        'castS',
        LIMITS.castS,
        a.timing.castS,
        (v) => timing({ castS: v }),
        (v) => (v <= 0.1 ? 'instant' : `${v} s charge`),
      ),
      this.check(
        'A hit during the charge cancels it',
        'interruptible',
        a.timing.interruptible,
        (v) => timing({ interruptible: v }),
        false,
      ),
      this.slider('Recovery time', 'recoveryS', LIMITS.recoveryS, a.timing.recoveryS, (v) => timing({ recoveryS: v })),
      this.slider('Cooldown', 'cooldownS', LIMITS.cooldownS, a.timing.cooldownS, (v) => timing({ cooldownS: v })),
      this.slider('Energy cost', 'staminaCost', LIMITS.staminaCost, a.timing.staminaCost, (v) =>
        timing({ staminaCost: v }),
      ),
      this.slider(
        'Movement while casting',
        'moveFactor',
        LIMITS.moveFactor,
        a.behaviour.moveFactor,
        (v) => behaviour({ moveFactor: v }),
        (v) => (v === 0 ? 'rooted' : `${Math.round(v * 100)}% speed`),
      ),
    );
    if (a.shape === 'buff') {
      put(
        this.check(
          'Lasts until I land a blow (no timer, 60 s at most)',
          'untilHit',
          a.timing.untilHit,
          (v) => timing({ untilHit: v }),
          true,
        ),
      );
      if (!a.timing.untilHit)
        put(this.slider('Active duration', 'activeS', LIMITS.activeS, a.timing.activeS, (v) => timing({ activeS: v })));
    }
    if (a.shape === 'nova')
      put(
        this.slider('Warning time before it erupts', 'telegraphS', LIMITS.telegraphS, a.timing.telegraphS, (v) =>
          timing({ telegraphS: v }),
        ),
      );

    // reach
    if (a.shape !== 'buff') {
      put(el('h4', 'ac-line', 'Range and shape'));
      put(
        this.slider(a.shape === 'nova' ? 'Aim range' : 'Range', 'rangeM', LIMITS.rangeM, a.behaviour.rangeM, (v) =>
          behaviour({ rangeM: v }),
        ),
        this.slider(
          a.shape === 'projectile' ? 'Hit radius' : 'Radius',
          'radiusM',
          LIMITS.radiusM,
          a.behaviour.radiusM,
          (v) => behaviour({ radiusM: v }),
        ),
      );
      if (a.shape === 'projectile' || a.shape === 'dash')
        put(this.slider('Speed', 'speedMps', LIMITS.speedMps, a.behaviour.speedMps, (v) => behaviour({ speedMps: v })));
      if (a.shape === 'strike') {
        put(
          this.slider('Extra hits', 'repeatHits', LIMITS.repeatHits, a.behaviour.repeatHits, (v) =>
            behaviour({ repeatHits: v }),
          ),
          this.slider('Gap between hits', 'repeatGapS', LIMITS.repeatGapS, a.behaviour.repeatGapS, (v) =>
            behaviour({ repeatGapS: v }),
          ),
        );
      }
      if (a.shape === 'projectile') {
        put(
          this.slider('Shots at once', 'fanCount', LIMITS.fanCount, a.behaviour.fanCount, (v) =>
            behaviour({ fanCount: v }),
          ),
          this.slider('Spread', 'fanSpreadDeg', LIMITS.fanSpreadDeg, a.behaviour.fanSpreadDeg, (v) =>
            behaviour({ fanSpreadDeg: v }),
          ),
        );
      }
      if (a.shape === 'nova')
        put(
          this.check(
            'Erupts where I aim instead of around me',
            'atTarget',
            a.behaviour.atTarget,
            (v) => behaviour({ atTarget: v }),
            false,
          ),
        );
    }

    if (a.shape === 'summon') {
      const sm = (patch: Partial<CustomAbility['summon']>): void =>
        this.update(id, (x) => ({ ...x, summon: { ...x.summon, ...patch } }));
      put(el('h4', 'ac-line', 'Minions'));
      put(
        this.pick('Minion', 'summon-character', SUMMON_CHARACTERS, a.summon.character, (v) => sm({ character: v })),
        this.slider('Summoned per cast', 'summon-count', LIMITS.summonCount, a.summon.count, (v) => sm({ count: v })),
        this.slider('Minions live for', 'summon-life', LIMITS.summonLifeS, a.summon.lifeS, (v) => sm({ lifeS: v })),
        this.slider('Most alive at once', 'summon-max', LIMITS.summonMax, a.summon.maxAlive, (v) =>
          sm({ maxAlive: v }),
        ),
        this.pick(
          'Appear near',
          'summon-near',
          [
            ['caster', 'Me'],
            ['enemy', 'The enemy'],
          ] as const,
          a.summon.near,
          (v) => sm({ near: v }),
        ),
      );
    }
    if (a.shape === 'cloud') {
      const cl = (patch: Partial<CustomAbility['cloud']>): void =>
        this.update(id, (x) => ({ ...x, cloud: { ...x.cloud, ...patch } }));
      put(el('h4', 'ac-line', 'Cloud'));
      put(
        this.slider('Cloud lasts', 'cloud-life', LIMITS.cloudLifeS, a.cloud.lifeS, (v) => cl({ lifeS: v })),
        this.slider('Damage per second inside', 'cloud-dps', LIMITS.cloudDps, a.cloud.chipDps, (v) =>
          cl({ chipDps: v }),
        ),
        this.slider('Speed inside', 'cloud-speed', LIMITS.cloudSpeed, a.cloud.speedFactor, (v) =>
          cl({ speedFactor: v }),
        ),
        this.slider('Sight inside', 'cloud-sight', LIMITS.cloudSight, a.cloud.sightM, (v) => cl({ sightM: v })),
      );
    }

    // mechanics
    put(el('h4', 'ac-line', 'Mechanics (switch on only what you want)'));
    for (const mid of MECHANIC_IDS) {
      if (!mechanicApplies(mid, a.shape)) continue;
      const cfg = m[mid] as { on: boolean };
      put(this.check(MECHANIC_LABEL[mid], `mech-${mid}`, cfg.on, (v) => mech(mid, { on: v } as never)));
      if (cfg.on) put(...this.mechanicFields(a, mid, mech));
    }

    // conditions
    put(el('h4', 'ac-line', 'Conditions (it can only be used when all of these hold)'));
    const cond = (patch: Partial<CustomAbility['conditions']>): void =>
      this.update(id, (x) => ({ ...x, conditions: { ...x.conditions, ...patch } }));
    const c = a.conditions;
    put(
      this.check('Only when an enemy is nearby', 'cond-near', c.enemyWithinM !== null, (v) =>
        cond({ enemyWithinM: v ? 4 : null }),
      ),
    );
    if (c.enemyWithinM !== null)
      put(
        this.slider('Enemy within', 'cond-near-m', LIMITS.enemyWithin, c.enemyWithinM, (v) =>
          cond({ enemyWithinM: v }),
        ),
      );
    put(
      this.check('Only when my health is low', 'cond-own', c.ownHpBelowPct !== null, (v) =>
        cond({ ownHpBelowPct: v ? 50 : null }),
      ),
    );
    if (c.ownHpBelowPct !== null)
      put(
        this.slider('My health below', 'cond-own-pct', LIMITS.hpBelowPct, c.ownHpBelowPct, (v) =>
          cond({ ownHpBelowPct: v }),
        ),
      );
    put(
      this.check('Only when an enemy is weak', 'cond-foe', c.enemyHpBelowPct !== null, (v) =>
        cond({ enemyHpBelowPct: v ? 40 : null }),
      ),
    );
    if (c.enemyHpBelowPct !== null)
      put(
        this.slider('An enemy below', 'cond-foe-pct', LIMITS.hpBelowPct, c.enemyHpBelowPct, (v) =>
          cond({ enemyHpBelowPct: v }),
        ),
      );

    // look and sound
    put(el('h4', 'ac-line', 'Visual effects'));
    const fx = (patch: Partial<CustomAbility['effects']>): void =>
      this.update(id, (x) => ({ ...x, effects: { ...x.effects, ...patch } }));
    const colour = el('input', 'ac-input');
    colour.type = 'color';
    colour.value = hex(a.effects.colour);
    colour.dataset.studio = 'fx-colour';
    colour.setAttribute('aria-label', 'Effect colour');
    colour.addEventListener('change', () => fx({ colour: Number.parseInt(colour.value.slice(1), 16) }));
    const colourRow = el('div', 'ac-row');
    colourRow.append(el('label', 'ac-line', 'Colour'), colour);
    put(
      colourRow,
      this.slider('Particles', 'fx-particles', LIMITS.particles, a.effects.particles, (v) => fx({ particles: v })),
      this.slider('Impact size', 'fx-impact', LIMITS.impactM, a.effects.impactM, (v) => fx({ impactM: v })),
      this.slider('Screen shake', 'fx-shake', LIMITS.shake, a.effects.shake, (v) => fx({ shake: v })),
    );
    put(el('h4', 'ac-line', 'Sounds'));
    const ids = soundCatalogue().flatMap((g) => g.rows.map((r) => r.id));
    const unique = [...new Set(ids)].sort();
    for (const [key, text] of [
      ['cast', 'Activation / charge'],
      ['release', 'Release / attack'],
      ['impact', 'Impact'],
    ] as const) {
      const choices = unique.includes(a.sounds[key]) ? unique : [a.sounds[key], ...unique];
      put(
        this.pick(
          text,
          `snd-${key}`,
          choices.map((s) => [s, s] as const),
          a.sounds[key],
          (v) => this.update(id, (x) => ({ ...x, sounds: { ...x.sounds, [key]: v } })),
        ),
      );
    }
    put(
      el(
        'p',
        'ac-small',
        'Each choice is an existing game sound; uploading your own for a sound id (Audio tab) replaces it wherever it plays. Separate charging-loop, cancel and finish sounds are not hooked into combat yet.',
      ),
    );

    // animation
    put(el('h4', 'ac-line', 'Body animation (draw the two key poses)'));
    put(...this.poseEditor(a));

    // description + notes + status
    put(el('h4', 'ac-line', 'Description the game shows'));
    const desc = el('textarea', 'ac-input');
    desc.rows = 3;
    desc.maxLength = 240;
    desc.placeholder = describeAbility({ ...a, description: null });
    desc.value = a.description ?? '';
    desc.dataset.studio = 'description';
    desc.setAttribute('aria-label', 'Description override');
    desc.addEventListener('change', () => this.update(id, (x) => ({ ...x, description: desc.value }), true));
    const auto = el('p', 'ac-line', describeAbility(a));
    auto.dataset.studio = 'description-preview';
    put(
      auto,
      desc,
      el(
        'p',
        'ac-small',
        'Leave the box empty and the description is written from the settings above and updates by itself.',
      ),
    );
    for (const n of compileNotes(a)) put(el('p', 'ac-small', `⚠ ${n}`));

    // test bench and status
    put(el('h4', 'ac-line', 'Test and publish'));
    put(...this.bench(a));
    const users = this.usedBy(id);
    const ready = a.status === 'ready';
    const statusBtn = button(ready ? 'Back to draft' : 'Mark ready (fighters can equip it)', () => {
      if (ready && users.length) {
        this.o.say(`${a.name} is equipped by ${users.join(', ')}; it cannot go back to a draft.`);
        return;
      }
      this.update(id, (x) => ({ ...x, status: ready ? 'draft' : 'ready' }), true);
    });
    statusBtn.dataset.studio = 'status';
    put(statusBtn);
    return out;
  }

  private mechanicFields(
    a: CustomAbility,
    mid: MechanicId,
    mech: <K extends MechanicId>(k: K, patch: Partial<CustomAbility['mechanics'][K]>) => void,
  ): HTMLElement[] {
    const m = a.mechanics;
    const s = (label: string, key: string, lim: Range, value: number, set: (v: number) => void): HTMLElement =>
      this.slider(label, `${mid}-${key}`, lim, value, set);
    switch (mid) {
      case 'damage':
        return [
          s('Maximum damage', 'max', LIMITS.damageMax, m.damage.max, (v) =>
            mech('damage', { max: v, min: Math.min(m.damage.min, v) }),
          ),
          s('Minimum damage', 'min', LIMITS.damageMin, m.damage.min, (v) =>
            mech('damage', { min: Math.min(v, m.damage.max) }),
          ),
          s('Full damage within', 'near', LIMITS.fullWithinM, m.damage.fullWithinM, (v) =>
            mech('damage', { fullWithinM: v }),
          ),
          el('p', 'ac-small', 'Maximum damage up close, easing to the minimum at the far end of its reach.'),
        ];
      case 'execute':
        return [
          s('Target health below', 'below', LIMITS.executeBelow, m.execute.belowHp, (v) =>
            mech('execute', { belowHp: v }),
          ),
          s('Extra damage', 'bonus', LIMITS.executeBonus, m.execute.bonusPct, (v) => mech('execute', { bonusPct: v })),
        ];
      case 'stun':
        return [s('Stun time', 'dur', LIMITS.stunS, m.stun.durationS, (v) => mech('stun', { durationS: v }))];
      case 'knockback':
        return [
          s('Knockback strength', 'mps', LIMITS.knockbackMps, m.knockback.mps, (v) => mech('knockback', { mps: v })),
        ];
      case 'launch':
        return [
          s('Launch height', 'h', LIMITS.launchM, m.launch.heightM, (v) => mech('launch', { heightM: v })),
          s('Time in the air', 't', LIMITS.launchS, m.launch.airS, (v) => mech('launch', { airS: v })),
          s('Landing damage', 'fall', LIMITS.fallDamage, m.launch.fallDamage, (v) => mech('launch', { fallDamage: v })),
        ];
      case 'pull':
        return [
          s('Pull speed', 'speed', LIMITS.pullSpeed, m.pull.speedMps, (v) => mech('pull', { speedMps: v })),
          s('Stops in front of me', 'stop', LIMITS.pullStopM, m.pull.stopM, (v) => mech('pull', { stopM: v })),
        ];
      case 'immobilise':
        return [
          s('Held still for', 'dur', LIMITS.immobiliseS, m.immobilise.durationS, (v) =>
            mech('immobilise', { durationS: v }),
          ),
        ];
      case 'dot':
        return [
          this.pick(
            'Kind',
            'dot-kind',
            [
              ['burn', 'Burning'],
              ['bleed', 'Bleeding'],
            ] as const,
            m.dot.kind,
            (v) => mech('dot', { kind: v }),
          ),
          s('Damage per second', 'dps', LIMITS.dotDps, m.dot.dps, (v) => mech('dot', { dps: v })),
          s('Lasts', 'dur', LIMITS.dotS, m.dot.durationS, (v) => mech('dot', { durationS: v })),
        ];
      case 'slow':
        return [
          s('Slowed for', 'dur', LIMITS.slowS, m.slow.durationS, (v) => mech('slow', { durationS: v })),
          s('Speed while slowed', 'factor', LIMITS.slowFactor, m.slow.factor, (v) => mech('slow', { factor: v })),
        ];
      case 'lifesteal':
        return [
          s('Health regained from damage', 'pct', LIMITS.lifestealPct, m.lifesteal.pct, (v) =>
            mech('lifesteal', { pct: v }),
          ),
        ];
      case 'furniture':
        return [
          s('Impact force on furniture', 'force', LIMITS.strength, m.furniture.strength, (v) =>
            mech('furniture', { strength: v }),
          ),
          s('Damage to breakable walls', 'wall', LIMITS.wallDamage, m.furniture.wallDamage, (v) =>
            mech('furniture', { wallDamage: v }),
          ),
        ];
      case 'heal':
        return [s('Healing per second', 'perS', LIMITS.healPerS, m.heal.perS, (v) => mech('heal', { perS: v }))];
      case 'armour':
        return [
          s('Damage taken', 'taken', LIMITS.armourTaken, m.armour.takenPct, (v) => mech('armour', { takenPct: v })),
        ];
      case 'shield':
        return [
          s('Shield, share of max health', 'pct', LIMITS.shieldPct, m.shield.pctMaxHp, (v) =>
            mech('shield', { pctMaxHp: v }),
          ),
        ];
      case 'speedBoost':
        return [
          s('Movement speed', 'factor', LIMITS.speedFactor, m.speedBoost.factor, (v) =>
            mech('speedBoost', { factor: v }),
          ),
        ];
      case 'attackSpeed':
        return [
          s('Attack speed', 'factor', LIMITS.attackSpeedFactor, m.attackSpeed.factor, (v) =>
            mech('attackSpeed', { factor: v }),
          ),
        ];
      default:
        return [];
    }
  }

  /** Two key poses (wind-up and release) drawn joint by joint, with a live picture from the game's own skeleton solver. */
  private poseEditor(a: CustomAbility): HTMLElement[] {
    const lib = this.o.library();
    const base = lib.characters[this.testBaseId()]!;
    const bones = base.rig.bones as unknown as Parameters<typeof solveSkeleton>[1];
    const wrap = el('div', 'bd-keys');
    wrap.dataset.studio = 'poses';
    for (const which of ['chamber', 'strike'] as const) {
      const col = el('div', 'bd-key');
      col.append(el('strong', '', which === 'chamber' ? 'Wind-up pose' : 'Release pose'));
      let current: PoseEdit = a.pose[which];
      const picture = el('div', 'bd-pic');
      const redraw = (): void => picture.replaceChildren(poseSvg(current, bones));
      redraw();
      col.append(picture);
      const joint = (
        label: string,
        min: number,
        max: number,
        get: () => number,
        set: (v: number) => PoseEdit,
      ): void => {
        const r = el('div', 'ac-row');
        const input = el('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.value = String(get());
        input.dataset.studio = `pose-${which}-${label.toLowerCase().replace(/\s+/g, '-')}`;
        input.setAttribute('aria-label', `${which} ${label}`);
        const shown = el('span', 'ac-small', `${get()}°`);
        input.addEventListener('input', () => {
          current = set(Number(input.value));
          shown.textContent = `${input.value}°`;
          redraw();
        });
        input.addEventListener('change', () =>
          this.update(a.id, (x) => ({ ...x, pose: { ...x.pose, [which]: current } })),
        );
        r.append(el('label', 'ac-line', label), input, shown);
        col.append(r);
      };
      joint(
        'Lean',
        -60,
        60,
        () => current.lean ?? NEUTRAL_EDIT.lean,
        (v) => ({ ...current, lean: v }),
      );
      joint(
        'Head',
        -60,
        60,
        () => current.head ?? NEUTRAL_EDIT.head,
        (v) => ({ ...current, head: v }),
      );
      for (const k of POSE_KEYS) {
        joint(
          `${LIMB[k]} swing`,
          -180,
          180,
          () => (current[k] ?? NEUTRAL_EDIT[k]).root,
          (v) => ({
            ...current,
            [k]: { ...(current[k] ?? NEUTRAL_EDIT[k]), root: v },
          }),
        );
        joint(
          `${LIMB[k]} bend`,
          -170,
          170,
          () => (current[k] ?? NEUTRAL_EDIT[k]).bend,
          (v) => ({
            ...current,
            [k]: { ...(current[k] ?? NEUTRAL_EDIT[k]), bend: v },
          }),
        );
      }
      col.append(
        button('Clear pose', () => this.update(a.id, (x) => ({ ...x, pose: { ...x.pose, [which]: {} } }), true)),
      );
      wrap.append(col);
    }
    return [
      wrap,
      el(
        'p',
        'ac-small',
        'The body plays the wind-up pose while it charges and snaps to the release pose when it fires, then eases back. Leave a pose empty to keep the fighter’s own stance.',
      ),
    ];
  }

  private testBaseId(): string {
    const lib = this.o.library();
    if (this.testBase && lib.characters[this.testBase]) return this.testBase;
    return Object.values(lib.characters).find(
      (c) => c.capabilities.isPlayable && c.abilityKit && !c.id.startsWith('custom-'),
    )!.id;
  }

  /** The test bench: the chosen base fighter wears this ability on its first ability button and fights the training dummy (nothing else is changed). */
  private bench(a: CustomAbility): HTMLElement[] {
    const lib = this.o.library();
    const bases = Object.values(lib.characters).filter(
      (c) => c.capabilities.isPlayable && c.abilityKit && !c.id.startsWith('custom-'),
    );
    const row = el('div', 'ac-row');
    const sel = el('select', 'ac-input');
    sel.dataset.studio = 'bench-base';
    sel.setAttribute('aria-label', 'Test as fighter');
    for (const c of bases) sel.append(new Option(c.displayName, c.id));
    sel.value = this.testBaseId();
    sel.addEventListener('change', () => {
      this.testBase = sel.value;
      this.o.rerender();
    });
    const startTest = (): void => {
      const f = this.benchFighter(a, sel.value);
      if (!f) {
        this.o.say('Could not set up the test fighter.');
        return;
      }
      const rest = this.o.list().filter((l) => l.id !== TEST_BENCH_ID);
      if (!this.o.save([...rest, f])) {
        this.o.say('This browser could not save the test fighter (storage is full or blocked).');
        return;
      }
      this.o.testFight(f.id);
    };
    const go = button('Test on the dummy', () => {
      const notes = compileNotes(a);
      if (!notes.length) return startTest();
      void gameConfirm(`${notes.join('\n')}\n\nTest anyway?`, {
        title: 'Before you test',
        confirmLabel: 'Test anyway',
      }).then((ok) => {
        if (ok) startTest();
      });
    });
    go.dataset.studio = 'test';
    row.append(el('label', 'ac-line', 'Test as'), sel, go);
    const def = compileAbility(a);
    return [
      row,
      el(
        'p',
        'ac-small',
        `Opens a fight against the training dummy with ${a.name} on the first ability button (${def.label}); watch the damage numbers, timing, cooldown and hit shape. The test fighter is the “Ability test bench” in your fighter list and is rebuilt each time.`,
      ),
    ];
  }

  private benchFighter(a: CustomAbility, baseId: string): CustomFighter | null {
    const lib = this.o.library();
    const start = startFrom(baseId, 'Ability test bench', new Set(), lib);
    if (!start) return null;
    return cleanCustomFighter(
      { ...start, id: TEST_BENCH_ID, abilities: { ...start.abilities, a1: { kit: a.id, slot: 'a1' } } },
      lib,
    );
  }
}
