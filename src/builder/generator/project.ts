import type { AbilityKit } from '../../abilities/ability-def';
import { ABILITY_KITS } from '../../abilities/kits';
import type { CharacterLibrary } from '../../characters/schema';
import { type CustomAbility, compileAbility, newAbilityId } from '../custom-ability';
import {
  ABILITY_SLOTS,
  type AbilitySlot,
  type CustomFighter,
  cleanCustomFighter,
  MAX_CUSTOM_FIGHTERS,
  newCustomId,
} from '../custom-fighter';
import { type Design, SECTIONS, type Section } from './design';

/**
 * Generator projects (TD-251). A project keeps the two layers the owner asked for:
 *  - the AI-generated design (`design`): what the generator and the description box made;
 *  - the approved configuration: what is actually saved as a custom fighter and custom abilities in the Builder and Ability Studio stores. Manual edits made
 *    there are never overwritten by an unrelated edit, because an edit works on the live state and touches only the paths it names.
 * Every change first snapshots the live state into `versions`, so any step can be restored. Everything lives on this device (localStorage).
 */
export const GENERATOR_KEY = 'stickman-arena.generator.v1';
export const MAX_PROJECTS = 8;
export const MAX_VERSIONS = 30;
export const MAX_LOG = 40;

export interface Version {
  readonly at: number;
  readonly label: string;
  readonly fighter: CustomFighter | null;
  readonly abilities: readonly CustomAbility[];
  readonly design: Design;
}

export interface Candidate {
  readonly label: string;
  readonly design: Design;
}

export interface Project {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly seed: number;
  readonly fighterId: string;
  readonly abilityIds: Readonly<Record<AbilitySlot, string>>;
  /** The AI layer: the generated design with every description-box edit applied. */
  readonly design: Design;
  /** A regenerated replacement waiting for approval; the live fighter is untouched until it is approved. */
  readonly candidate: Candidate | null;
  readonly published: boolean;
  readonly log: readonly { readonly at: number; readonly text: string }[];
  readonly versions: readonly Version[];
  readonly createdAt: number;
}

/** Fresh ids for a new project's fighter and six abilities. */
export function newProjectIds(
  name: string,
  takenFighters: ReadonlySet<string>,
  takenAbilities: ReadonlySet<string>,
): { fighterId: string; abilityIds: Record<AbilitySlot, string> } {
  const fighterId = newCustomId(name, takenFighters);
  const taken = new Set(takenAbilities);
  const abilityIds = {} as Record<AbilitySlot, string>;
  for (const slot of ABILITY_SLOTS) {
    const id = newAbilityId(`${name} ${slot}`, taken);
    taken.add(id);
    abilityIds[slot] = id;
  }
  return { fighterId, abilityIds };
}

/** Kits with these abilities added, so a fighter that borrows them can be validated before they are saved. */
function kitsWith(abilities: readonly CustomAbility[]): Record<string, AbilityKit> {
  const table = ABILITY_KITS as Record<string, AbilityKit>;
  const template = Object.entries(table).find(([k]) => !k.startsWith('cab-'))![1];
  const out: Record<string, AbilityKit> = { ...table };
  for (const a of abilities) {
    const def = compileAbility(a);
    out[a.id] = { ...template, a1: def, a2: def, a3: def, a4: def, a5: def, ult: def };
  }
  return out;
}

/** The saved records a design stands for: one custom fighter and its six abilities (always ready, so the fighter can use them). Null when the base is unavailable. */
export function designToRecords(
  design: Design,
  project: Pick<Project, 'fighterId' | 'abilityIds'>,
  lib: CharacterLibrary,
): { fighter: CustomFighter; abilities: CustomAbility[] } | null {
  const abilities = ABILITY_SLOTS.map((s) => ({
    ...design.abilities[s],
    id: project.abilityIds[s],
    status: 'ready' as const,
  }));
  const refs = Object.fromEntries(ABILITY_SLOTS.map((s) => [s, { kit: project.abilityIds[s], slot: 'a1' }]));
  const fighter = cleanCustomFighter(
    {
      id: project.fighterId,
      name: design.name,
      base: design.appearance.base,
      skinColour: design.appearance.skinColour,
      parts: design.appearance.parts,
      animation: design.animation,
      body: design.appearance.body,
      attributes: design.attributes,
      look: design.appearance.look,
      head: design.appearance.head,
      abilities: refs,
    },
    lib,
    kitsWith(abilities),
  );
  return fighter ? { fighter, abilities } : null;
}

/** The design the live (approved) records stand for, with everything the records do not carry (theme, text, recipes) taken from the project's own design. */
export function liveDesign(
  project: Pick<Project, 'design' | 'fighterId' | 'abilityIds'>,
  fighters: readonly CustomFighter[],
  abilities: readonly CustomAbility[],
): Design {
  const f = fighters.find((x) => x.id === project.fighterId);
  if (!f) return project.design;
  const byId = new Map(abilities.map((a) => [a.id, a]));
  const live = {} as Record<AbilitySlot, CustomAbility>;
  for (const s of ABILITY_SLOTS) live[s] = byId.get(project.abilityIds[s]) ?? project.design.abilities[s];
  return {
    ...project.design,
    name: f.name,
    appearance: {
      base: f.base,
      skinColour: f.skinColour,
      parts: f.parts,
      look: f.look,
      head: f.head,
      body: f.body,
    },
    animation: f.animation,
    attributes: f.attributes,
    abilities: live,
  };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Sections where the live fighter differs from the AI layer: the admin's manual changes, which unrelated edits leave alone. */
export function manualSections(project: Pick<Project, 'design'>, live: Design): Section[] {
  const d = project.design;
  const out: Section[] = [];
  for (const s of SECTIONS) {
    const differs =
      s === 'appearance'
        ? !same(d.appearance, live.appearance) || d.name !== live.name
        : s === 'abilities'
          ? !same(d.abilities, live.abilities)
          : s === 'animation'
            ? !same(d.animation, live.animation)
            : !same(d.attributes, live.attributes);
    if (differs) out.push(s);
  }
  return out;
}

/** Add a snapshot of the live records, dropping the oldest beyond the cap. */
export function withVersion(p: Project, snap: Version): Project {
  return { ...p, versions: [...p.versions, snap].slice(-MAX_VERSIONS) };
}

export function withLog(p: Project, text: string, at: number): Project {
  return { ...p, log: [...p.log, { at, text: text.slice(0, 300) }].slice(-MAX_LOG) };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Read the saved projects; a damaged record is dropped, and a broken store reads as empty. */
export function loadProjects(storage: Storage = localStorage): Project[] {
  try {
    const raw: unknown = JSON.parse(storage.getItem(GENERATOR_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const out: Project[] = [];
    for (const p of raw) {
      if (
        !isObj(p) ||
        typeof p.id !== 'string' ||
        typeof p.fighterId !== 'string' ||
        !isObj(p.design) ||
        !isObj(p.abilityIds)
      )
        continue;
      if (
        !p.fighterId.startsWith('custom-') ||
        !ABILITY_SLOTS.every((s) => typeof (p.abilityIds as Record<string, unknown>)[s] === 'string')
      )
        continue;
      const design = p.design as unknown as Design;
      if (!isObj(design.abilities) || !isObj(design.appearance) || typeof design.name !== 'string') continue;
      out.push({
        id: p.id,
        title: typeof p.title === 'string' ? p.title.slice(0, 60) : design.name,
        description: typeof p.description === 'string' ? p.description.slice(0, 600) : '',
        seed: typeof p.seed === 'number' ? p.seed : 1,
        fighterId: p.fighterId,
        abilityIds: p.abilityIds as Record<AbilitySlot, string>,
        design,
        candidate:
          isObj(p.candidate) && isObj((p.candidate as Record<string, unknown>).design)
            ? (p.candidate as unknown as Candidate)
            : null,
        published: p.published === true,
        log: Array.isArray(p.log) ? (p.log as Project['log']).slice(-MAX_LOG) : [],
        versions: Array.isArray(p.versions) ? (p.versions as Version[]).slice(-MAX_VERSIONS) : [],
        createdAt: typeof p.createdAt === 'number' ? p.createdAt : 0,
      });
      if (out.length >= MAX_PROJECTS) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Save the projects; false (old data kept) when the browser refuses. */
export function saveProjects(list: readonly Project[], storage: Storage = localStorage): boolean {
  try {
    storage.setItem(GENERATOR_KEY, JSON.stringify(list.slice(0, MAX_PROJECTS)));
    return true;
  } catch {
    return false;
  }
}

export const canAddFighter = (count: number): boolean => count < MAX_CUSTOM_FIGHTERS;
