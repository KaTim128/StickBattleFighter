import { describe, expect, it } from 'vitest';
import { generate } from '../../../../src/builder/generator/design';
import { applyPlan, cleanDesign, describePlan, planEdit } from '../../../../src/builder/generator/edit';
import { BUILT_IN_LIBRARY } from '../../../../src/characters/library';

const IDS = {
  a1: 'cab-t-a1',
  a2: 'cab-t-a2',
  a3: 'cab-t-a3',
  a4: 'cab-t-a4',
  a5: 'cab-t-a5',
  ult: 'cab-t-ult',
} as const;
const base = generate('a zombie that infects enemies and summons zombies', 4, BUILT_IN_LIBRARY, IDS).design;
const ctx = { lib: BUILT_IN_LIBRARY, ids: IDS, seed: 77, description: 'a zombie', instruction: '' };
const edit = (text: string, d = base) => {
  const plan = planEdit(text, d);
  return { plan, out: applyPlan(plan, d, { ...ctx, instruction: text }) };
};

describe('targeted edits', () => {
  it('"make its arms longer" changes only the arms', () => {
    const { plan, out } = edit('make its arms longer');
    expect(plan.ops.map((o) => o.path.join('.'))).toEqual(['appearance.body.arms']);
    expect(out.appearance.body.arms).toBeGreaterThan(base.appearance.body.arms);
    expect(out).toEqual({
      ...base,
      appearance: { ...base.appearance, body: { ...base.appearance.body, arms: out.appearance.body.arms } },
    });
  });

  it('changes the ultimate summon count and nothing else ("five zombies instead of three")', () => {
    const d = cleanDesign({
      ...base,
      abilities: { ...base.abilities, ult: { ...base.abilities.ult, shape: 'summon' } },
    });
    const { plan, out } = edit('change its ultimate to summon five zombies instead of three', d);
    expect(out.abilities.ult.summon.count).toBe(5);
    expect(out.abilities.ult.summon.maxAlive).toBeGreaterThanOrEqual(5);
    expect(out.abilities.a1).toEqual(d.abilities.a1);
    expect(plan.ops.map((o) => o.label).filter((l) => !l.startsWith(d.abilities.ult.name))).toEqual([]);
  });

  it('slows the walk through the speed stat and a hunched idle, and says so', () => {
    const { plan, out } = edit('make its walking animation slower and more hunched');
    expect(out.attributes.speed).toBeLessThan(base.attributes.speed);
    expect(out.animation.idle).toBe('proc.idle.crawler');
    expect(plan.notes.join(' ')).toMatch(/follows the movement speed/);
  });

  it('raises damage but lengthens the cooldown of the ability it names, in one sentence', () => {
    const slot = (['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const).find((s) => base.abilities[s].mechanics.damage.on)!;
    const name = base.abilities[slot].name.split(' ').at(-1)!.toLowerCase();
    const before = base.abilities[slot];
    const { out } = edit(`make the ${name} ability deal more damage but increase its cooldown`);
    expect(out.abilities[slot].mechanics.damage.max).toBeGreaterThan(before.mechanics.damage.max);
    expect(out.abilities[slot].timing.cooldownS).toBeGreaterThan(before.timing.cooldownS);
    for (const s of ['a1', 'a2', 'a3', 'a4', 'a5', 'ult'] as const)
      if (s !== slot) expect(out.abilities[s]).toEqual(base.abilities[s]);
  });

  it('a different appearance with the abilities kept regenerates only the appearance', () => {
    const { plan, out } = edit('give it a completely different appearance but keep all its abilities');
    expect(plan.regenerate).toEqual(['appearance']);
    expect(plan.keep).toContain('abilities');
    expect(out.abilities).toEqual(base.abilities);
    expect(out.attributes).toEqual(base.attributes);
    expect(out.appearance).not.toEqual(base.appearance);
  });

  it('a full redesign replaces everything but honours "keep"', () => {
    const { plan, out } = edit('completely redesign this fighter');
    expect(plan.full).toBe(true);
    expect(out.abilities).not.toEqual(base.abilities);
    const kept = edit('completely redesign this fighter but keep its abilities').out;
    expect(kept.abilities).toEqual(base.abilities);
  });

  it('reports what it cannot place instead of guessing', () => {
    const { plan, out } = edit('make it dance the tango on the moon');
    expect(plan.ops).toHaveLength(0);
    expect(plan.unmatched.length).toBeGreaterThan(0);
    expect(out).toEqual(base);
  });

  it('lists what will change and what is kept before applying', () => {
    const plan = planEdit('make its arms longer', base);
    const text = describePlan(plan, base, ['abilities']);
    expect(text.changes[0]).toMatch(/arms/);
    expect(text.kept.join(' ')).toMatch(/abilities/);
    expect(text.kept.join(' ')).toMatch(/your manual changes are kept/);
  });
});
