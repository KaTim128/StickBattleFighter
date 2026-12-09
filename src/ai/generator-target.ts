/**
 * When should an AI fighter go for its opponent's support generator (Geargrind's Auto Repair engine) instead of the opponent
 * (owner, 09/12/2026)? Pure rule, so it is unit-tested; the scene feeds it what is on screen. It only chooses the engine when it is
 * a real advantage: the engine is up and wired, it is nearer than the foe (or the foe is already healed up and hard to wear down),
 * the foe is not in its face, and the fighter is smart enough (Easy never thinks of it).
 */
export interface GeneratorChoice {
  readonly selfX: number;
  readonly selfY: number;
  readonly foeX: number;
  readonly foeY: number;
  readonly engineX: number;
  readonly engineY: number;
  /** Engine durability left, 0..1. */
  readonly engineFrac: number;
  readonly foeHpFrac: number;
  readonly selfHpFrac: number;
  /** The fighter's `punishSkill`: how well it spots an opening (Easy ignores generators). */
  readonly smartness: number;
  /** Already going for it: keep going unless clearly wrong (stops the target flickering). */
  readonly alreadyTargeting: boolean;
}

/** A foe this close is dealt with first: turning away from a fight in progress is not an advantage. */
const FOE_IN_FACE_M = 2.2;
/** The engine must be this close to be worth the walk. */
const ENGINE_RANGE_M = 10;

export function shouldTargetGenerator(c: GeneratorChoice): boolean {
  if (c.smartness < 0.5 || c.engineFrac <= 0) return false;
  const toFoe = Math.hypot(c.foeX - c.selfX, c.foeY - c.selfY);
  const toEngine = Math.hypot(c.engineX - c.selfX, c.engineY - c.selfY);
  if (toEngine > ENGINE_RANGE_M) return false;
  if (toFoe < FOE_IN_FACE_M && !c.alreadyTargeting) return false;
  if (c.selfHpFrac < 0.25) return false; // desperate: finish the fight, not the machine
  // Healing is what makes the foe hard to kill: worth cutting when the foe is hurt (it is being mended) or the engine is already weak.
  const worthIt = c.foeHpFrac < 0.9 || c.engineFrac < 0.5;
  const nearer = toEngine <= toFoe + (c.alreadyTargeting ? 3 : 1);
  return worthIt && nearer;
}
