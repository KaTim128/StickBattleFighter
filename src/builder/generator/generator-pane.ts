import { playableFighters } from '../../characters/roster';
import type { BuilderOptions } from './../builder-pane';
import { describeAbility, MAX_CUSTOM_ABILITIES } from '../custom-ability';
import { ABILITY_SLOTS, type AbilitySlot, MAX_CUSTOM_FIGHTERS } from '../custom-fighter';
import { referencesFor } from '../roster-reference';
import { type Design, generate, regenerateSection, SECTIONS, type Section } from './design';
import { applyPlan, describePlan, type Plan, planEdit, SLOT_LABEL } from './edit';
import {
  designToRecords,
  liveDesign,
  loadProjects,
  manualSections,
  newProjectIds,
  type Project,
  saveProjects,
  withLog,
  withVersion,
} from './project';
import { hashText } from './rng';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, onClick: () => void, cls = 'ac-btn', hook?: string): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  if (hook) b.dataset.gen = hook;
  b.addEventListener('click', onClick);
  return b;
}

const PLACEHOLDER_IDS: Readonly<Record<AbilitySlot, string>> = {
  a1: 'cab-new-a1',
  a2: 'cab-new-a2',
  a3: 'cab-new-a3',
  a4: 'cab-new-a4',
  a5: 'cab-new-a5',
  ult: 'cab-new-ult',
};

const SECTION_LABEL: Readonly<Record<Section, string>> = {
  appearance: 'Appearance',
  abilities: 'Abilities',
  animation: 'Animation',
  statistics: 'Statistics',
};

const stamp = (t: number): string => {
  const d = new Date(t);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

interface Pending {
  readonly text: string;
  readonly plan: Plan;
}

/**
 * The AI Stickman Generator pane (TD-251), in the admin Stickman Builder. A description makes a whole fighter (appearance, proportions, movement style, six
 * abilities with real mechanics); the same box edits it afterwards, one plan at a time, and the previous version is always kept. It is a free, offline reader of
 * a fixed vocabulary — no paid service, no network — and it says what it did not understand.
 */
export class GeneratorPane {
  private selected: string | null = null;
  private description = '';
  private instruction = '';
  private opponent = '';
  private pending: Pending | null = null;
  private notes: string[] = [];
  private confirmPublish = false;
  private confirmDelete = false;

  constructor(private readonly o: BuilderOptions) {}

  render(): HTMLElement[] {
    const projects = loadProjects();
    const out: HTMLElement[] = [el('h3', 'ac-line', 'AI Stickman Generator')];
    out.push(
      el(
        'p',
        'ac-line',
        'Describe a fighter and it is built for you: body, look, movement and six abilities that really work in a fight. It runs free on this device and understands a fixed set of themes (zombie, vampire, skeleton, knight, ninja, fire, ice, lightning, robot, ghost, demon, wizard, beast, giant, assassin, plague, nature, gunslinger) plus colours, parts and build words. What it does not understand is listed back to you.',
      ),
    );
    const box = el('textarea', 'ac-text');
    box.rows = 3;
    box.maxLength = 500;
    box.placeholder = 'A hunched green zombie with a red cape that infects enemies and summons a horde…';
    box.setAttribute('aria-label', 'Describe the fighter');
    box.dataset.gen = 'description';
    box.value = this.description;
    box.addEventListener('input', () => (this.description = box.value));
    out.push(box);
    out.push(button('Generate Stickman', () => this.generateNew(projects), 'ac-btn', 'generate'));
    if (this.notes.length) {
      const n = el('div', 'ac-item');
      n.dataset.gen = 'notes';
      for (const t of this.notes) n.append(el('p', 'ac-small', t));
      out.push(n);
    }
    if (projects.length) out.push(el('h4', 'ac-line', 'Generated fighters'));
    for (const p of projects) out.push(this.row(p));
    const sel = projects.find((p) => p.id === this.selected);
    if (sel) out.push(...this.editor(sel, projects));
    return out;
  }

  private row(p: Project): HTMLElement {
    const row = el('div', 'ac-row ac-item');
    row.dataset.gen = `row-${p.id}`;
    row.append(
      el('span', 'ac-grow', `${p.design.name} · ${p.design.theme} · ${p.published ? 'PUBLISHED' : 'draft'}`),
      button(this.selected === p.id ? 'Close' : 'Open', () => {
        this.selected = this.selected === p.id ? null : p.id;
        this.pending = null;
        this.confirmPublish = false;
        this.confirmDelete = false;
        this.o.rerender();
      }),
    );
    return row;
  }

  // ---- writing to the Builder and Ability Studio stores

  /** The saved Builder and Studio records for a design (this replaces only this project's own fighter and six abilities). */
  private write(p: Project, design: Design): boolean {
    const rec = designToRecords(design, p, this.o.library());
    if (!rec) {
      this.o.say('The base fighter for this design is not available.');
      return false;
    }
    const ids = new Set(rec.abilities.map((a) => a.id));
    const abilities = [...this.o.abilities.list().filter((a) => !ids.has(a.id)), ...rec.abilities];
    const fighters = [...this.o.list().filter((f) => f.id !== p.fighterId), rec.fighter];
    if (abilities.length > MAX_CUSTOM_ABILITIES || fighters.length > MAX_CUSTOM_FIGHTERS) {
      this.o.say('The Builder is full: delete a custom fighter or ability first.');
      return false;
    }
    if (!this.o.abilities.save(abilities) || !this.o.save(fighters)) {
      this.o.say('The browser would not save (storage is full or blocked).');
      return false;
    }
    return true;
  }

  private live(p: Project): Design {
    return liveDesign(p, this.o.list(), this.o.abilities.list());
  }

  private snapshot(p: Project, label: string): Project {
    const f = this.o.list().find((x) => x.id === p.fighterId) ?? null;
    const ids = new Set(Object.values(p.abilityIds));
    return withVersion(p, {
      at: Date.now(),
      label,
      fighter: f,
      abilities: this.o.abilities.list().filter((a) => ids.has(a.id)),
      design: this.live(p),
    });
  }

  private persist(projects: readonly Project[], next: Project): boolean {
    const list = projects.some((x) => x.id === next.id)
      ? projects.map((x) => (x.id === next.id ? next : x))
      : [...projects, next];
    if (!saveProjects(list)) {
      this.o.say('The browser would not save the generator history (storage is full or blocked).');
      return false;
    }
    return true;
  }

  // ---- actions

  private generateNew(projects: readonly Project[]): void {
    const text = this.description.trim();
    if (text.length < 3) {
      this.o.say('Describe the fighter first.');
      return;
    }
    if (projects.length >= 8) {
      this.o.say('At most 8 generated fighters. Delete one first.');
      return;
    }
    const seed = hashText(text) ^ (projects.length * 7919);
    const taken = new Set(this.o.list().map((f) => f.id));
    const takenAb = new Set(this.o.abilities.list().map((a) => a.id));
    // The design is made first; the saved ids come from its name, and each saved ability takes its project id when written.
    const final = generate(text, seed, this.o.library(), PLACEHOLDER_IDS);
    const ids = newProjectIds(final.design.name, taken, takenAb);
    const now = Date.now();
    const project: Project = {
      id: `gen-${now.toString(36)}`,
      title: final.design.name,
      description: text,
      seed,
      fighterId: ids.fighterId,
      abilityIds: ids.abilityIds,
      design: final.design,
      candidate: null,
      published: false,
      log: [{ at: now, text: `Generated from: ${text}` }],
      versions: [],
      createdAt: now,
    };
    if (!this.write(project, final.design) || !this.persist(projects, project)) return;
    this.selected = project.id;
    this.pending = null;
    this.notes = [
      ...final.notes,
      ...(final.unrecognised.length ? [`Not understood (ignored): ${final.unrecognised.join(', ')}.`] : []),
    ];
    this.o.say(`Generated ${final.design.name}.`);
    this.o.rerender();
  }

  private reviewEdit(p: Project): void {
    const text = this.instruction.trim();
    if (text.length < 3) {
      this.o.say('Type what to change first.');
      return;
    }
    this.pending = { text, plan: planEdit(text, this.live(p)) };
    this.o.rerender();
  }

  private applyEdit(p: Project, projects: readonly Project[], pending: Pending): void {
    const live = this.live(p);
    const ctx = {
      lib: this.o.library(),
      ids: p.abilityIds,
      seed: p.seed + p.log.length * 101,
      description: p.description,
      instruction: pending.text,
    };
    const nextLive = applyPlan(pending.plan, live, ctx);
    // The AI layer takes the same edits; sections that were regenerated come from the live result so both layers agree.
    const touched = new Set<Section>(pending.plan.full ? SECTIONS : pending.plan.regenerate);
    const nextDesign: Design = pending.plan.full
      ? nextLive
      : {
          ...applyPlan({ ...pending.plan, regenerate: [], full: false }, p.design, ctx),
          ...(touched.has('appearance') ? { appearance: nextLive.appearance, name: nextLive.name } : {}),
          ...(touched.has('abilities') ? { abilities: nextLive.abilities, archetypes: nextLive.archetypes } : {}),
          ...(touched.has('animation') ? { animation: nextLive.animation } : {}),
          ...(touched.has('statistics') ? { attributes: nextLive.attributes } : {}),
        };
    const snap = this.snapshot(p, `Before: ${pending.text.slice(0, 60)}`);
    if (!this.write(p, nextLive)) return;
    const next = withLog({ ...snap, design: nextDesign, candidate: null }, pending.text, Date.now());
    if (!this.persist(projects, next)) return;
    this.pending = null;
    this.instruction = '';
    this.o.say('Change applied. The previous version is in the history.');
    this.o.rerender();
  }

  private regenerateWhole(p: Project, projects: readonly Project[]): void {
    const seed = p.seed + (p.versions.length + 1) * 977 + p.log.length * 31;
    const made = generate(p.description, seed, this.o.library(), p.abilityIds);
    this.persist(projects, {
      ...p,
      seed,
      candidate: { label: 'New variation of the whole fighter', design: made.design },
    });
    this.o.rerender();
  }

  private regenerateSection(p: Project, projects: readonly Project[], section: Section): void {
    const seed = p.seed + (p.versions.length + 1) * 977 + p.log.length * 31;
    const design = regenerateSection(this.live(p), section, seed, p.abilityIds);
    this.persist(projects, { ...p, seed, candidate: { label: `New ${SECTION_LABEL[section].toLowerCase()}`, design } });
    this.o.rerender();
  }

  private approveCandidate(p: Project, projects: readonly Project[]): void {
    const c = p.candidate;
    if (!c) return;
    const snap = this.snapshot(p, `Before: ${c.label}`);
    if (!this.write(p, c.design)) return;
    const next = withLog({ ...snap, design: c.design, candidate: null }, `Approved: ${c.label}`, Date.now());
    if (!this.persist(projects, next)) return;
    this.o.say('Replacement approved. The previous version is in the history.');
    this.o.rerender();
  }

  private restore(p: Project, projects: readonly Project[], index: number): void {
    const v = p.versions[index];
    if (!v) return;
    const snap = this.snapshot(p, `Before restoring: ${v.label.slice(0, 40)}`);
    const ids = new Set(Object.values(p.abilityIds));
    const abilities = [...this.o.abilities.list().filter((a) => !ids.has(a.id)), ...v.abilities];
    const fighters = [...this.o.list().filter((f) => f.id !== p.fighterId), ...(v.fighter ? [v.fighter] : [])];
    if (!this.o.abilities.save(abilities) || !this.o.save(fighters)) {
      this.o.say('The browser would not save.');
      return;
    }
    if (
      !this.persist(
        projects,
        withLog({ ...snap, design: v.design, candidate: null }, `Restored: ${v.label}`, Date.now()),
      )
    )
      return;
    this.o.say('Version restored.');
    this.o.rerender();
  }

  private remove(p: Project, projects: readonly Project[]): void {
    const ids = new Set(Object.values(p.abilityIds));
    const abilities = this.o.abilities.list().filter((a) => !ids.has(a.id));
    const fighters = this.o.list().filter((f) => f.id !== p.fighterId);
    // The fighter goes first, so its abilities are no longer "in use" when they are removed.
    if (!this.o.save(fighters) || !this.o.abilities.save(abilities)) {
      this.o.say('The browser would not save.');
      return;
    }
    saveProjects(projects.filter((x) => x.id !== p.id));
    this.selected = null;
    this.confirmDelete = false;
    this.o.say(`Deleted ${p.design.name}.`);
    this.o.rerender();
  }

  // ---- views

  private editor(p: Project, projects: readonly Project[]): HTMLElement[] {
    const live = this.live(p);
    const out: HTMLElement[] = [];
    const card = el('div', 'ac-item');
    card.dataset.gen = 'card';
    card.append(el('h4', 'ac-line', `${live.name} — ${p.design.theme}`));
    card.append(
      el(
        'p',
        'ac-small',
        `Built on ${this.o.library().characters[live.appearance.base]?.displayName ?? live.appearance.base}. Personality: ${p.design.personality}. Movement style: ${live.animation.idle?.replace('proc.idle.', '') ?? "the base fighter's own"}.`,
      ),
    );
    const baseDef = this.o.library().characters[live.appearance.base];
    if (baseDef) {
      const refs = referencesFor(baseDef, this.o.library())
        .map((c) => c.displayName)
        .join(', ');
      card.append(
        el(
          'p',
          'ac-small',
          `Roster reference: modelled on ${refs}, so the build, outline, shading and proportions match the existing fighters. The head is always plain, with no eyes, mouth or mask.`,
        ),
      );
    }
    for (const s of ABILITY_SLOTS) {
      const a = live.abilities[s];
      card.append(el('p', 'ac-small', `${SLOT_LABEL[s]}: ${a.name} — ${describeAbility(a)}`));
    }
    const manual = manualSections(p, live);
    if (manual.length)
      card.append(
        el(
          'p',
          'ac-small',
          `Adjusted by hand: ${manual.map((m) => SECTION_LABEL[m]).join(', ')} (kept when you edit anything else).`,
        ),
      );
    card.append(
      el(
        'p',
        'ac-small',
        'Fine-tune any number by hand in the Stickman Builder and Ability Studio below; those changes are kept.',
      ),
    );
    out.push(card);

    // the description box for edits
    out.push(el('h4', 'ac-line', 'Change this fighter'));
    const box = el('textarea', 'ac-text');
    box.rows = 2;
    box.maxLength = 300;
    box.placeholder =
      'make its arms longer · change its ultimate to summon five zombies instead of three · make its walking slower and more hunched';
    box.setAttribute('aria-label', 'Describe the change');
    box.dataset.gen = 'instruction';
    box.value = this.instruction;
    box.addEventListener('input', () => (this.instruction = box.value));
    out.push(
      box,
      button('Review change', () => this.reviewEdit(p), 'ac-btn', 'review'),
    );
    if (this.pending) {
      const pend = this.pending;
      const { changes, kept } = describePlan(
        pend.plan,
        live,
        manual.map((m) => SECTION_LABEL[m]),
      );
      const plan = el('div', 'ac-item');
      plan.dataset.gen = 'plan';
      plan.append(el('strong', '', 'This will change:'));
      if (changes.length) for (const c of changes) plan.append(el('p', 'ac-small', `• ${c}`));
      else plan.append(el('p', 'ac-small', 'Nothing: it could not place the request.'));
      for (const u of pend.plan.unmatched) plan.append(el('p', 'ac-small', `Not understood — ${u}`));
      for (const n of [...new Set(pend.plan.notes)]) plan.append(el('p', 'ac-small', n));
      plan.append(el('strong', '', 'This stays exactly as it is:'));
      for (const k of kept) plan.append(el('p', 'ac-small', `• ${k}`));
      const row = el('div', 'ac-row');
      if (changes.length) row.append(button('Apply', () => this.applyEdit(p, projects, pend), 'ac-btn', 'apply'));
      row.append(
        button('Cancel', () => {
          this.pending = null;
          this.o.rerender();
        }),
      );
      plan.append(row);
      out.push(plan);
    }

    // regenerate
    out.push(el('h4', 'ac-line', 'Regenerate'));
    const regen = el('div', 'ac-row');
    regen.append(button('Regenerate', () => this.regenerateWhole(p, projects), 'ac-btn', 'regenerate'));
    for (const s of SECTIONS)
      regen.append(button(SECTION_LABEL[s], () => this.regenerateSection(p, projects, s), 'ac-btn', `regen-${s}`));
    out.push(regen);
    if (p.candidate) {
      const c = p.candidate;
      const cand = el('div', 'ac-item');
      cand.dataset.gen = 'candidate';
      cand.append(el('strong', '', `Replacement waiting: ${c.label}`));
      cand.append(el('p', 'ac-small', `${c.design.name}. The current fighter is kept until you approve this.`));
      for (const s of ABILITY_SLOTS) {
        const a = c.design.abilities[s];
        const was = live.abilities[s];
        if (a.name !== was.name) cand.append(el('p', 'ac-small', `${SLOT_LABEL[s]}: ${was.name} → ${a.name}`));
      }
      const row = el('div', 'ac-row');
      row.append(
        button('Approve replacement', () => this.approveCandidate(p, projects), 'ac-btn', 'approve'),
        button(
          'Discard',
          () => {
            this.persist(projects, { ...p, candidate: null });
            this.o.rerender();
          },
          'ac-btn',
          'discard',
        ),
      );
      cand.append(row);
      out.push(cand);
    }

    // preview
    out.push(el('h4', 'ac-line', 'Preview Fighter'));
    out.push(
      el(
        'p',
        'ac-small',
        'Loads the real fighter in an isolated test fight against an existing fighter. Nothing from it is recorded in tournaments, statistics or public data.',
      ),
    );
    const prev = el('div', 'ac-row');
    const opp = el('select', 'ac-input');
    opp.setAttribute('aria-label', 'Opponent');
    opp.dataset.gen = 'opponent';
    opp.append(new Option('Opponent: training yard default', ''));
    for (const c of playableFighters(this.o.library())) opp.append(new Option(c.displayName, c.id));
    opp.value = this.opponent;
    opp.addEventListener('change', () => (this.opponent = opp.value));
    prev.append(
      opp,
      button('Preview Fighter', () => this.o.testFight(p.fighterId, this.opponent || undefined), 'ac-btn', 'preview'),
    );
    out.push(prev);

    // save / publish
    out.push(el('h4', 'ac-line', 'Save and publish'));
    const pub = el('div', 'ac-row');
    pub.append(
      button(
        'Save as Draft',
        () => {
          this.persist(projects, { ...p, published: false });
          this.o.say('Saved as a draft on this device.');
          this.o.rerender();
        },
        'ac-btn',
        'draft',
      ),
    );
    if (!this.confirmPublish)
      pub.append(
        button(
          p.published ? 'Published' : 'Publish Fighter',
          () => {
            this.confirmPublish = true;
            this.o.rerender();
          },
          'ac-btn',
          'publish',
        ),
      );
    out.push(pub);
    if (this.confirmPublish) {
      const ask = el('div', 'ac-item');
      ask.dataset.gen = 'publish-ask';
      ask.append(
        el(
          'p',
          'ac-small',
          `Publish ${live.name}? This marks it as approved and final on this device. Custom fighters play in test fights and are not yet in the shared rosters, tournaments or online play.`,
        ),
      );
      const row = el('div', 'ac-row');
      row.append(
        button(
          'Confirm publish',
          () => {
            this.confirmPublish = false;
            this.persist(projects, withLog({ ...p, published: true }, 'Published', Date.now()));
            this.o.say(`${live.name} published.`);
            this.o.rerender();
          },
          'ac-btn',
          'confirm-publish',
        ),
        button('Cancel', () => {
          this.confirmPublish = false;
          this.o.rerender();
        }),
      );
      ask.append(row);
      out.push(ask);
    }

    // history
    out.push(el('h4', 'ac-line', `Version history (${p.versions.length})`));
    if (!p.versions.length) out.push(el('p', 'ac-small', 'Earlier versions appear here after the first change.'));
    p.versions.forEach((v, i) => {
      const r = el('div', 'ac-row ac-item');
      r.dataset.gen = `version-${i}`;
      r.append(
        el('span', 'ac-grow', `${stamp(v.at)} · ${v.label}`),
        button('Restore', () => this.restore(p, projects, i), 'ac-btn', `restore-${i}`),
      );
      out.push(r);
    });
    if (p.log.length) {
      out.push(el('h4', 'ac-line', 'Instructions so far'));
      for (const l of p.log.slice(-6)) out.push(el('p', 'ac-small', `${stamp(l.at)} · ${l.text}`));
    }

    // delete
    const del = el('div', 'ac-row');
    if (!this.confirmDelete)
      del.append(
        button(
          'Delete this fighter',
          () => {
            this.confirmDelete = true;
            this.o.rerender();
          },
          'ac-btn',
          'delete',
        ),
      );
    else
      del.append(
        el('span', 'ac-grow', `Delete ${live.name} and its six abilities?`),
        button('Delete', () => this.remove(p, projects), 'ac-btn', 'confirm-delete'),
        button('Cancel', () => {
          this.confirmDelete = false;
          this.o.rerender();
        }),
      );
    out.push(del);
    return out;
  }
}
