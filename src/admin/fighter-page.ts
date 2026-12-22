import type { ConfigField, FighterView } from '../interface/fighter-config';

/**
 * One fighter's own page in the Admin Console (owner, 22/12/2026): every setting of that fighter as sections of one screen, so moving between them never
 * leaves the fighter or loses what was typed. Each ability setting appears in exactly one section.
 */
export type FighterSection =
  | 'appearance'
  | 'stats'
  | 'abilities'
  | 'ultimate'
  | 'moves'
  | 'buttons'
  | 'text'
  | 'ai'
  | 'other';

const part = (f: ConfigField): string => f.key.split(':').slice(2).join(':');
const isButton = (f: ConfigField): boolean => f.kind === 'picture' || ['label', 'buttonScale'].includes(part(f));
const isText = (f: ConfigField): boolean => ['name', 'description'].includes(part(f));
const isRule = (f: ConfigField): boolean => !isButton(f) && !isText(f);
const isMove = (title: string): boolean => title.startsWith('Move:');
const isAi = (title: string): boolean => title.startsWith('Opponent');

export const FIGHTER_SECTIONS: readonly (FighterView & { readonly id: FighterSection })[] = [
  { id: 'appearance', label: 'Appearance', tab: 'appearance' },
  { id: 'stats', label: 'Character stats', tab: 'stats' },
  { id: 'abilities', label: 'Abilities', tab: 'moves', groups: (g) => !!g.tag && g.tag !== 'ULTIMATE', fields: isRule },
  { id: 'ultimate', label: 'Ultimate', tab: 'moves', groups: (g) => g.tag === 'ULTIMATE', fields: isRule },
  { id: 'moves', label: 'Melee moves', tab: 'moves', groups: (g) => isMove(g.title) },
  { id: 'buttons', label: 'Button configuration', tab: 'moves', groups: (g) => !!g.tag, fields: isButton },
  { id: 'text', label: 'Text and descriptions', tab: 'moves', groups: (g) => !!g.tag, fields: isText },
  { id: 'ai', label: 'AI', tab: 'other', groups: (g) => isAi(g.title) },
  { id: 'other', label: 'Other', tab: 'other', groups: (g) => !isAi(g.title) },
];
