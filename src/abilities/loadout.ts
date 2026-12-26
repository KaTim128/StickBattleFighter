import { type AbilityDef, type AbilityKit, SPARE_SLOTS } from './ability-def';

/**
 * Ability loadout (master plan B13 and B14, owner 16/11/2026 and 18/11/2026): every fighter knows
 * five normal abilities and equips four. Any one of the five can sit on the bench: the loadout names
 * which ability goes on each of the four ability buttons (a1 to a4), and the one left over is the
 * unequipped alternative, never locked. The combat buttons, the AI, the tutorial and the HUD keep
 * working on a1..a4 unchanged (TD-085, TD-092). A fighter that knows more than five keeps every one
 * left over on the bench (a5 to a8).
 */
export type NormalSlot = 'a1' | 'a2' | 'a3' | 'a4';
export const NORMAL_SLOTS: readonly NormalSlot[] = ['a1', 'a2', 'a3', 'a4'];

export interface Loadout {
  /** Ability ids for a1, a2, a3 and a4, in that order. Empty = the standard four (as the kit lists them). */
  readonly equipped: readonly string[];
}

export const DEFAULT_LOADOUT: Loadout = { equipped: [] };

/** The abilities on the bench, as the kit lists them. */
export const benched = (kit: AbilityKit): AbilityDef[] => SPARE_SLOTS.flatMap((s) => kit[s] ?? []);

/** Every ability a kit knows (on the buttons and on the bench), by id, as the kit lists them. */
function pool(kit: AbilityKit): Map<string, AbilityDef> {
  const all = new Map<string, AbilityDef>();
  for (const a of [kit.a1, kit.a2, kit.a3, kit.a4, ...benched(kit)]) all.set(a.id, a);
  return all;
}

/** Is this a usable arrangement for the kit (four different known abilities)? */
export function validLoadout(kit: AbilityKit, loadout: Loadout): boolean {
  if (loadout.equipped.length !== NORMAL_SLOTS.length) return false;
  const known = pool(kit);
  return new Set(loadout.equipped).size === NORMAL_SLOTS.length && loadout.equipped.every((id) => known.has(id));
}

/**
 * The kit as it fights: each chosen ability on its button, those left over kept on the bench
 * (`a5` onwards). An ability moved off its own slot remembers where it started (`homeSlot`), which is how
 * the AI still knows how to use it. A loadout that does not fit the kit leaves the standard four.
 */
export function applyLoadout(kit: AbilityKit, loadout: Loadout = DEFAULT_LOADOUT): AbilityKit {
  if (!kit.a5 || loadout.equipped.length === 0 || !validLoadout(kit, loadout)) return kit;
  const known = pool(kit);
  const placed = new Map<NormalSlot, AbilityDef>();
  NORMAL_SLOTS.forEach((slot, i) => {
    const def = known.get(loadout.equipped[i] as string) as AbilityDef;
    placed.set(slot, def.slot === slot ? def : { ...def, slot, homeSlot: def.homeSlot ?? def.slot });
  });
  const left = [...known.values()].filter((a) => !loadout.equipped.includes(a.id));
  return {
    ...kit,
    a1: placed.get('a1') as AbilityDef,
    a2: placed.get('a2') as AbilityDef,
    a3: placed.get('a3') as AbilityDef,
    a4: placed.get('a4') as AbilityDef,
    ...Object.fromEntries(left.map((a, i) => [SPARE_SLOTS[i], a])),
  };
}

/**
 * A random arrangement for a computer fighter (owner, 18/12/2026): four different abilities drawn from all the kit knows, in a random order across
 * the buttons. A kit without a fifth ability has nothing to choose from and keeps the standard four. `random` is the fight's seeded generator, so a
 * replay or a test with the same seed gets the same loadouts. The result is always a loadout `validLoadout` accepts.
 */
export function randomLoadout(kit: AbilityKit, random: () => number): Loadout {
  if (!kit.a5) return DEFAULT_LOADOUT;
  const ids = [...pool(kit).keys()];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j] as string, ids[i] as string];
  }
  return { equipped: ids.slice(0, NORMAL_SLOTS.length) };
}

/** The ids on the four buttons of an (applied) kit. */
export function equippedIds(kit: AbilityKit): string[] {
  return [kit.a1.id, kit.a2.id, kit.a3.id, kit.a4.id];
}

/** The loadout after an ability from the bench (the first, unless named) takes the place of whatever is on `slot` (that one goes to the bench). */
export function loadoutAfterSwap(applied: AbilityKit, slot: NormalSlot, spareId = applied.a5?.id): Loadout {
  const alt = benched(applied).find((a) => a.id === spareId);
  if (!alt) return DEFAULT_LOADOUT;
  const ids = equippedIds(applied);
  ids[NORMAL_SLOTS.indexOf(slot)] = alt.id;
  return { equipped: ids };
}

/** True when every ability sits where the kit lists it. */
export function isStandard(kit: AbilityKit, loadout: Loadout): boolean {
  return (
    applyLoadout(kit, loadout) === kit || equippedIds(applyLoadout(kit, loadout)).join() === equippedIds(kit).join()
  );
}
