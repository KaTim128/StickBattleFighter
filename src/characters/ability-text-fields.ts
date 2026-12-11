/** The ability fields that hold text, with their longest allowed length: the name on every screen, the short label on the button (owner, 08/12/2026) and the description (owner, 13/12/2026). */
export const ABILITY_TEXT_FIELDS: Readonly<Record<string, number>> = { name: 40, label: 12, description: 400 };

/** How much bigger or smaller an administrator may make an ability's touch button (1 = the usual size). */
export const BUTTON_SCALE = { min: 0.7, max: 1.5, step: 0.05 } as const;

/** The picture slot of one ability's custom picture (image store; `ability:<fighterId>:<slot>`). */
export const abilityPictureSlot = (fighterId: string, slot: string): string => `ability:${fighterId}:${slot}`;
