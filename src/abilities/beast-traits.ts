/**
 * What sets one of Mimic's animals apart (owner, 26/12/2026: every animal has strengths and weaknesses, all conditional on its speciality, and less
 * health is made up for). The numbers are data on each form; these two functions are the only place they are read, so every screen and the server agree.
 */
export interface BeastTrait {
  /** The names shown to the player. */
  readonly strength: string;
  readonly weakness: string;
  /** Its blows are this much harder once its own health is under this share. */
  readonly rage?: { readonly belowShare: number; readonly factor: number };
  /** Its blows are this much harder on a back turned to it, or on a foe stunned or down. */
  readonly ambush?: number;
  /** Damage it takes from the front, from behind, from a heavy blow, while moving, while standing still and while attacking (1: unchanged). */
  readonly frontTaken?: number;
  readonly backTaken?: number;
  readonly heavyTaken?: number;
  readonly movingTaken?: number;
  readonly stillTaken?: number;
  readonly attackingTaken?: number;
  /** Left unhurt this long, it mends this much of its own health a second. */
  readonly mend?: { readonly afterS: number; readonly hpPerS: number };
}

export function beastDeals(t: BeastTrait | undefined, at: { hpShare: number; onBackOrHelpless: boolean }): number {
  if (!t) return 1;
  const rage = t.rage && at.hpShare < t.rage.belowShare ? t.rage.factor : 1;
  return rage * (at.onBackOrHelpless ? (t.ambush ?? 1) : 1);
}

export function beastTakes(
  t: BeastTrait | undefined,
  blow: { fromBehind: boolean; heavy: boolean; moving: boolean; attacking: boolean },
): number {
  if (!t) return 1;
  let f = blow.fromBehind ? (t.backTaken ?? 1) : (t.frontTaken ?? 1);
  if (blow.heavy) f *= t.heavyTaken ?? 1;
  if (blow.attacking) f *= t.attackingTaken ?? 1;
  // On the move and not caught mid-attack, or standing: never both.
  f *= blow.moving && !blow.attacking ? (t.movingTaken ?? 1) : (t.stillTaken ?? 1);
  return f;
}
