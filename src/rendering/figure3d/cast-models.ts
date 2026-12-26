import { type AbilityKit, type BeastKind, kitAbilities } from '../../abilities/ability-def';

export const BISON_MODEL = 'bison';
export const INK_BULL_MODEL = 'ink-bull';
export const INK_SNAKE_MODEL = 'ink-snake';
export const beastModel = (kind: BeastKind): string => `beast-${kind}`;

/** The animals and jade spirits a kit can call up or turn into, by model: asked for as the fight loads, so none is still on its way when it is first needed. */
export function calledModels(kit: AbilityKit | null): string[] {
  const models = new Set<string>();
  if (!kit) return [];
  // A kit also holds whole sets of moves for a form (`batKit`, `forms`): the forms' animals are the ones its own abilities turn into.
  for (const ability of kitAbilities(kit)) {
    const d = ability.delivery;
    if (!d) continue;
    if (d.type === 'shift' || d.type === 'beastMove') models.add(beastModel(d.beast));
    else if (d.type === 'serpent') models.add(INK_SNAKE_MODEL);
    else if (d.type === 'bull') models.add(d.style === 'bison' ? BISON_MODEL : INK_BULL_MODEL);
    else if (d.type === 'summon' && d.spirit) models.add(d.character); // a spirit's body carries its own name
  }
  return [...models];
}
