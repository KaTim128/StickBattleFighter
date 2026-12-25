import type { AbilityKit, BeastKind } from '../../abilities/ability-def';

export const BISON_MODEL = 'bison';
export const beastModel = (kind: BeastKind): string => `beast-${kind}`;
/** Animals are solid bodies; every stickman, and all he holds, is 2D art (owner, 25/12/2026). */
export const isAnimal = (model: string): boolean => model === BISON_MODEL || model.startsWith('beast-');

/** The animals a kit can call up or turn into, by model: asked for as the fight loads, so none is still on its way when it is first needed. */
export function animalModels(kit: AbilityKit | null): string[] {
  const models = new Set<string>();
  if (!kit) return [];
  // A kit also holds whole sets of moves for a form (`batKit`, `forms`): the forms' animals are the ones its own abilities turn into.
  for (const ability of [kit.a1, kit.a2, kit.a3, kit.a4, kit.a5, kit.ult]) {
    const d = ability?.delivery;
    if (!d) continue;
    if (d.type === 'shift' || d.type === 'beastMove') models.add(beastModel(d.beast));
    else if (d.type === 'bull' && d.style === 'bison') models.add(BISON_MODEL);
  }
  return [...models];
}
