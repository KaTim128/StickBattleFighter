import { describe, expect, it } from 'vitest';
import { generate } from '../../../../src/builder/generator/design';
import { applyPlan, planEdit } from '../../../../src/builder/generator/edit';
import {
  designToRecords,
  GENERATOR_KEY,
  liveDesign,
  loadProjects,
  MAX_VERSIONS,
  manualSections,
  newProjectIds,
  type Project,
  saveProjects,
  withVersion,
} from '../../../../src/builder/generator/project';
import { BUILT_IN_LIBRARY } from '../../../../src/characters/library';

const ids = newProjectIds('Rotgut', new Set(), new Set());
const design = generate('a zombie that summons a horde', 8, BUILT_IN_LIBRARY, ids.abilityIds).design;
const project: Project = {
  id: 'gen-1',
  title: design.name,
  description: 'a zombie',
  seed: 8,
  fighterId: ids.fighterId,
  abilityIds: ids.abilityIds,
  design,
  candidate: null,
  published: false,
  log: [],
  versions: [],
  createdAt: 1,
};
const memory = (): Storage => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  };
};

describe('generator projects', () => {
  it('a design saves as one custom fighter plus six ready abilities under the project ids', () => {
    const rec = designToRecords(design, project, BUILT_IN_LIBRARY)!;
    expect(rec.fighter.id).toBe(ids.fighterId);
    expect(rec.abilities.map((a) => a.id)).toEqual(Object.values(ids.abilityIds));
    expect(rec.abilities.every((a) => a.status === 'ready')).toBe(true);
    expect(rec.fighter.abilities.ult.kit).toBe(ids.abilityIds.ult);
  });

  it('manual changes made after generation are kept by an unrelated edit and are reported as adjusted', () => {
    const rec = designToRecords(design, project, BUILT_IN_LIBRARY)!;
    // The admin tunes ability 1 by hand in the Ability Studio.
    const tuned = rec.abilities.map((a) =>
      a.id === ids.abilityIds.a1 ? { ...a, timing: { ...a.timing, cooldownS: 17 } } : a,
    );
    const live = liveDesign(project, [rec.fighter], tuned);
    expect(manualSections(project, live)).toEqual(['abilities']);
    const plan = planEdit('make its arms longer', live);
    const next = applyPlan(plan, live, {
      lib: BUILT_IN_LIBRARY,
      ids: ids.abilityIds,
      seed: 1,
      description: 'a zombie',
      instruction: '',
    });
    expect(next.abilities.a1.timing.cooldownS).toBe(17);
    expect(next.appearance.body.arms).toBeGreaterThan(live.appearance.body.arms);
  });

  it('keeps at most the newest versions', () => {
    let p = project;
    for (let i = 0; i < MAX_VERSIONS + 5; i++)
      p = withVersion(p, { at: i, label: `v${i}`, fighter: null, abilities: [], design });
    expect(p.versions).toHaveLength(MAX_VERSIONS);
    expect(p.versions.at(-1)!.label).toBe(`v${MAX_VERSIONS + 4}`);
  });

  it('saves and loads, dropping damaged records and reading a broken store as empty', () => {
    const s = memory();
    expect(saveProjects([project], s)).toBe(true);
    expect(loadProjects(s)).toHaveLength(1);
    s.setItem(GENERATOR_KEY, JSON.stringify([{ id: 'x' }, project]));
    expect(loadProjects(s)).toHaveLength(1);
    s.setItem(GENERATOR_KEY, '{nope');
    expect(loadProjects(s)).toEqual([]);
  });
});
