/**
 * The ability fields that hold text: the name on every screen, the short label on the button (owner, 08/12/2026) and the description (owner, 13/12/2026).
 * The numbers are only a safety cap on what is stored (owner, 15/12/2026: no length may ever refuse a save); longer text is cut at the cap, never rejected,
 * and the editor shows no limit.
 */
export const ABILITY_TEXT_FIELDS: Readonly<Record<string, number>> = { name: 200, label: 60, description: 20_000 };

/** How much bigger or smaller an administrator may make an ability's touch button (1 = the usual size). */
export const BUTTON_SCALE = { min: 0.7, max: 1.5, step: 0.05 } as const;

/** The picture slot of one ability's custom picture (image store; `ability:<fighterId>:<slot>`). */
export const abilityPictureSlot = (fighterId: string, slot: string): string => `ability:${fighterId}:${slot}`;
