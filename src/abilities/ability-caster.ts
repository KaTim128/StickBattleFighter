import { ABILITY_SLOTS, type AbilityDef, type AbilityKit, type AbilitySlot, type BeastKind } from './ability-def';
import { chargedDef } from './hold-charge';

/**
 * One fighter's abilities (REQ-ABL-1..3): cooldowns, the ultimate charge meter,
 * and the cast in progress. Pure rules, no physics or rendering, so every rule
 * is unit-tested. The scene asks `check` before casting, spends stamina, then
 * calls `start`; `update` reports when the ability is released (the animation
 * event where the delivery begins) and when the cast is over.
 */
export type CastBlock =
  | 'unavailable'
  | 'busy'
  | 'cooldown'
  | 'stamina'
  | 'meter'
  | 'airborne'
  | 'limit'
  | 'muted'
  | 'bound'
  /** Wand of Misfortune: this ability is locked for a while (its cooldown is untouched). */
  | 'locked'
  | 'trapped'
  /** The button is switched off in this form (Vesper's bat): refused in the gameplay layer, drawn greyed out and empty. */
  | 'disabled'
  /** Telekinetic Toss: nothing liftable in reach. Refused before stamina or cooldown is spent. */
  | 'noObject'
  /** The ability's own start condition does not hold (Ability Studio). Refused before anything is spent. */
  | 'condition';

export interface CastContext {
  /** The fighter can act (free or guarding) and is not mid-attack. */
  readonly canAct: boolean;
  readonly stamina: number;
  readonly airborne: boolean;
}

export type CastPhase = 'windup' | 'recovery';

export interface ActiveCast {
  readonly def: AbilityDef;
  phase: CastPhase;
  /** Seconds into the current phase. */
  t: number;
  /** A charged shot let go before it was full. */
  letGo?: boolean;
}

export interface CastEvents {
  /** The wind-up finished this step: start the delivery now. */
  released: AbilityDef | null;
  /** The cast finished this step. */
  ended: AbilityDef | null;
}

/** One ability slot as the HUD and tests see it. */
export interface AbilitySlotState {
  readonly slot: AbilitySlot;
  /** The ability's id and its one-line description (the HUD's info panel and cast notice). */
  readonly id: string;
  readonly description: string;
  readonly label: string;
  readonly name: string;
  readonly icon?: string;
  /** Touch button size multiple (1 = usual). */
  readonly buttonScale?: number;
  readonly cooldownS: number;
  readonly cooldownMaxS: number;
  readonly staminaCost: number;
  /** Why it cannot be cast now, or null if ready. */
  readonly block: CastBlock | null;
  /** Switched off in this form: the button stays where it is, greyed out and empty (Addendum 3.4). */
  readonly disabled?: boolean;
  /** Seconds this ability stays locked by a Wand of Misfortune (0 = not locked). */
  readonly lockedS?: number;
  /** The button now trades places with a false image, whatever the meter or cooldown says (TD-377). */
  readonly swap?: boolean;
}

export interface AbilityHudState {
  readonly slots: readonly AbilitySlotState[];
  readonly meter: number;
  readonly meterMax: number;
  readonly casting: string | null;
  /** The melee and heavy buttons are switched off too (Vesper's bat form). */
  readonly meleeDisabled?: boolean;
}

/** The buttons a form's abilities sit on, and the old man's four that take a form. */
const FORM_SLOTS = ['a1', 'a2', 'a3'] as const;
const SHAPE_SLOTS = ['a1', 'a2', 'a3', 'a4'] as const;

/** Every form cooldown as the online snapshot carries it: his four transformations, then the three ability timers all animals share. */
export type FormCooldowns = readonly number[];

/** Seconds left on each button, and the cooldowns still waiting for their ability to end. */
interface Waits {
  readonly cooldowns: Map<AbilitySlot, number>;
  readonly pending: Map<AbilitySlot, number>;
}
const noWaits = (): Waits => ({ cooldowns: new Map(), pending: new Map() });

export class AbilityCaster {
  /** What the buttons now show. */
  private here = noWaits();
  private get cooldowns(): Map<AbilitySlot, number> {
    return this.here.cooldowns;
  }
  /**
   * Cooldowns waiting for their ability to finish (owner, 20/11/2026): one starts when the cast, and everything the
   * cast set going (a dash, a beam, a buff, a stalk), has fully ended, never before. The value is the full cooldown.
   */
  private get pending(): Map<AbilitySlot, number> {
    return this.here.pending;
  }
  /** New cooldowns of the non-ultimate abilities are multiplied by this (a buff; 1 normally). */
  cooldownScale = 1;
  /** How fast cooldowns recover (1 = normal; Wither Spores slows it). */
  recoveryScale = 1;
  /** Blinding Light: cooldowns and the ultimate meter stand still while true (set each step by the scene). */
  frozen = false;
  private meterValue = 0;
  /** "No cooldowns" (owner, 23/12/2026; an administrator's testing switch): nothing waits to recharge and the ultimate is always charged. */
  private freed = false;
  private active: ActiveCast | null = null;
  /** The one ability a Wand of Misfortune has locked, and for how long more. Never more than one; it never touches a cooldown. */
  private lockedSlot: { slot: AbilitySlot; leftS: number } | null = null;
  /** Nerve Lock: every regular ability is locked while this runs. */
  private sealS = 0;
  /** Puncture Point: the seal running now holds the ultimate too. */
  private sealsUlt = false;
  /** Dead Arm: new cooldowns of the regular abilities are this many times longer (1 = untouched). */
  private taxFactor = 1;

  constructor(readonly kit: AbilityKit) {
    for (const s of ABILITY_SLOTS) this.cooldowns.set(s, 0);
  }

  /** Switch "No cooldowns" on or off. An ability still being carried out cannot be cast on top of itself; stamina and locks still apply. */
  setFree(on: boolean): void {
    if (on === this.freed) return;
    this.freed = on;
    if (!on) return;
    for (const s of ABILITY_SLOTS) this.cooldowns.set(s, 0);
    this.away.cooldowns.clear();
    if (!this.pending.has('ult')) this.fillMeter();
  }

  /** Bat form (Vesper, Addendum 3.3): a1 and a2 are the bat kit's abilities with their own cooldowns, every other button is disabled. */
  private bat = false;
  /** Stolen Persona: the copied kit has no ultimate. */
  noUlt = false;
  /**
   * Mimic as an animal. His own cooldowns and the animals' are two sets that never touch each other, and whichever is not on the buttons is kept in `away`
   * and goes on running. The animals have one set between them, so an ability used as one is still recovering, slot by slot, when he is the next.
   */
  private beast: BeastKind | null = null;
  private away = noWaits();
  private stash: { slot: 'a1' | 'a2'; cooldown: number; pending: number | undefined }[] = [];

  get batForm(): boolean {
    return this.bat;
  }

  /** Enter or leave bat form. The normal a1/a2 cooldowns wait where they were and come back exactly as they were. */
  setBat(on: boolean): void {
    const wanted = on && !!this.kit.batKit;
    if (wanted === this.bat) return;
    this.bat = wanted;
    if (wanted) {
      this.stash = (['a1', 'a2'] as const).map((slot) => ({
        slot,
        cooldown: this.cooldowns.get(slot) ?? 0,
        pending: this.pending.get(slot),
      }));
      for (const slot of ['a1', 'a2'] as const) {
        this.cooldowns.set(slot, 0);
        this.pending.delete(slot);
      }
      return;
    }
    for (const { slot, cooldown, pending } of this.stash) {
      this.cooldowns.set(slot, cooldown);
      if (pending === undefined) this.pending.delete(slot);
      else this.pending.set(slot, pending);
    }
    this.stash = [];
  }

  get form(): BeastKind | null {
    return this.beast;
  }

  /** Become an animal, or himself again (null). */
  setForm(form: BeastKind | null): void {
    const wanted = this.kit.forms ? form : null;
    if (wanted === this.beast) return;
    if (this.beast) this.settleForm();
    if ((wanted === null) !== (this.beast === null)) this.swapSets();
    this.beast = wanted;
    // The button that took the form is now the one that ends it: a second press of it a moment too long must not.
    if (wanted && this.kit.formEnd) this.cooldowns.set('a4', this.kit.formEnd.cooldownS);
  }

  /** Whatever the animal was still doing is over: its cooldown starts now, and it is not carried on by the old man. */
  private settleForm(): void {
    for (const slot of FORM_SLOTS) {
      const full = this.pending.get(slot);
      if (full !== undefined) this.cooldowns.set(slot, this.freed ? 0 : full);
      this.pending.delete(slot);
    }
    this.pending.delete('a4');
    if (this.active?.def.delivery.type === 'beastMove') this.active = null;
  }

  /** The ultimate is his alone, so its wait goes with whichever set is on the buttons. */
  private swapSets(): void {
    const { here, away } = this;
    away.cooldowns.set('ult', here.cooldowns.get('ult') ?? 0);
    const ult = here.pending.get('ult');
    here.pending.delete('ult');
    if (ult !== undefined) away.pending.set('ult', ult);
    this.here = away;
    this.away = here;
  }

  /** Both sets of form cooldowns, for the snapshot (null: a fighter with no forms). */
  get formCooldowns(): FormCooldowns | null {
    if (!this.kit.forms) return null;
    const left = (set: Waits, slot: AbilitySlot) =>
      Math.round((set.pending.get(slot) ?? set.cooldowns.get(slot) ?? 0) * 10) / 10;
    const [own, animal] = this.beast ? [this.away, this.here] : [this.here, this.away];
    return [...SHAPE_SLOTS.map((s) => left(own, s)), ...FORM_SLOTS.map((s) => left(animal, s))];
  }

  /** Online client: the server's form cooldowns. One still waiting for its ability to end here is left to do so. */
  syncFormCooldowns(all: FormCooldowns): void {
    const [own, animal] = this.beast ? [this.away, this.here] : [this.here, this.away];
    const put = (set: Waits, s: AbilitySlot, v: number) => {
      // The snapshot is a moment old and rounded: only a real difference is taken.
      if (!set.pending.has(s) && Math.abs((set.cooldowns.get(s) ?? 0) - v) > 0.4) set.cooldowns.set(s, v);
    };
    for (const [i, s] of SHAPE_SLOTS.entries()) put(own, s, all[i] ?? 0);
    for (const [i, s] of FORM_SLOTS.entries()) put(animal, s, all[SHAPE_SLOTS.length + i] ?? 0);
  }

  def(slot: AbilitySlot): AbilityDef {
    const form = this.beast ? this.kit.forms?.[this.beast] : undefined;
    if (form) {
      if (slot === 'a1' || slot === 'a2' || slot === 'a3') return form[slot];
      if (slot === 'a4' && this.kit.formEnd) return this.kit.formEnd;
      return this.kit[slot];
    }
    const bat = this.bat ? this.kit.batKit : undefined;
    if (bat && (slot === 'a1' || slot === 'a2')) return bat[slot];
    return this.kit[slot];
  }

  /** Is this button switched off right now (drawn greyed out and empty, and refused whatever the input)? */
  disabled(slot: AbilitySlot): boolean {
    if (slot === 'ult' && (this.noUlt || this.beast)) return true;
    return this.bat && slot !== 'a1' && slot !== 'a2';
  }

  /** Lock one ability for `seconds` (ignored while another is locked, so a lock can never be extended or stacked). True if it locked. */
  lock(slot: AbilitySlot, seconds: number): boolean {
    if (this.immune || this.lockedSlot || seconds <= 0) return false;
    this.lockedSlot = { slot, leftS: seconds };
    if (this.active?.def.slot === slot) this.active = null; // a cast of that ability in progress is cut off
    return true;
  }

  /**
   * Lock every regular ability for `seconds`, and the ultimate too when `ultimate` is set. Refused while already locked, so it can neither stack nor be
   * renewed; only a lock of everything replaces one of the regular abilities alone.
   */
  sealAbilities(seconds: number, ultimate = false): boolean {
    if (this.immune || seconds <= 0 || (this.sealS > 0 && (this.sealsUlt || !ultimate))) return false;
    this.sealS = seconds;
    this.sealsUlt = ultimate;
    if (this.active && (ultimate || this.active.def.slot !== 'ult')) this.active = null;
    return true;
  }

  /** Is the ultimate locked along with the rest? Then no button does anything, second presses included. */
  get sealedAll(): boolean {
    return this.sealS > 0 && this.sealsUlt;
  }

  /** Make the regular abilities' cooldowns `factor` times longer for the rest of the match, those not yet running included. It does not stack. */
  taxCooldowns(factor: number): boolean {
    if (this.immune || this.taxFactor > 1 || factor <= 1) return false;
    this.taxFactor = factor;
    for (const set of [this.pending, this.away.pending])
      for (const [slot, full] of set) if (slot !== 'ult') set.set(slot, full * factor);
    return true;
  }

  /** Nobody can lock his abilities or slow their recovery (Iron Pulse); set by the fight each step. As it begins, what he already carries is gone. */
  set immune(on: boolean) {
    if (on && !this.isImmune) {
      this.syncWeakness(0, 1);
      this.lockedSlot = null;
    }
    this.isImmune = on;
  }
  get immune(): boolean {
    return this.isImmune;
  }
  private isImmune = false;

  /** Seconds left of a Nerve Lock. */
  get sealedLeftS(): number {
    return this.sealS;
  }

  get cooldownTax(): number {
    return this.taxFactor;
  }

  /** Online client: take the server's word on both weakenings. */
  syncWeakness(sealS: number, tax: number, sealsUlt = false): void {
    this.sealS = sealS;
    this.sealsUlt = sealsUlt;
    this.taxFactor = tax;
  }

  /** The second press of a charged shot: let it go now, if it is winding up and has charged long enough. */
  releaseCharge(slot: AbilitySlot): boolean {
    const c = this.active;
    if (!c || c.def.slot !== slot || c.phase !== 'windup') return false;
    const d = c.def.delivery;
    if (d.type !== 'projectile' || !d.holdCharge || c.t < d.holdCharge.minS) return false;
    c.letGo = true;
    return true;
  }

  /** The locked ability, if any. */
  get locked(): { readonly slot: AbilitySlot; readonly leftS: number } | null {
    return this.lockedSlot;
  }

  /** Lift any lock at once (a KO, a reset, the end of a fight). */
  unlock(): void {
    this.lockedSlot = null;
  }

  /** Seconds of cooldown left; while the ability is still being executed, its full cooldown, not yet running. */
  cooldown(slot: AbilitySlot): number {
    return this.pending.get(slot) ?? this.cooldowns.get(slot) ?? 0;
  }

  /**
   * The ability with this id is ready again `seconds` after it finishes, instead of after its full cooldown (a boomerang caught on its return). Applies to
   * a cooldown still waiting for the ability to finish, or one already running if it is longer.
   */
  readyAfter(abilityId: string, seconds: number): void {
    const slot = this.slotOf(abilityId);
    if (!slot) return;
    if (this.pending.has(slot)) this.pending.set(slot, seconds);
    else if ((this.cooldowns.get(slot) ?? 0) > seconds) this.cooldowns.set(slot, seconds);
  }

  /** Is this slot's ability still being executed (its cooldown, and the ultimate's recharge, have not begun)? */
  executing(slot: AbilitySlot): boolean {
    return this.pending.has(slot);
  }

  /** The slot a kit ability sits in, by its id (or null). */
  slotOf(abilityId: string): AbilitySlot | null {
    for (const s of ABILITY_SLOTS) if (this.kit[s].id === abilityId) return s;
    return null;
  }

  get meter(): number {
    return this.meterValue;
  }

  get meterFull(): boolean {
    return this.meterValue >= this.kit.charge.max;
  }

  get cast(): ActiveCast | null {
    return this.active;
  }

  /** 0..1 through the current phase (animation). */
  get phaseProgress(): number {
    const c = this.active;
    if (!c) return 0;
    const length = c.phase === 'windup' ? c.def.castS : c.def.recoveryS;
    return length > 0 ? Math.min(1, c.t / length) : 1;
  }

  /** Why this ability cannot be cast right now, or null if it can. */
  check(slot: AbilitySlot, ctx: CastContext): CastBlock | null {
    const def = this.def(slot);
    if (this.disabled(slot)) return 'disabled';
    if (this.lockedSlot?.slot === slot) return 'locked';
    if (this.sealS > 0 && (slot !== 'ult' || this.sealsUlt)) return 'locked';
    if (this.active || !ctx.canAct) return 'busy';
    if (ctx.airborne) return 'airborne';
    if (this.pending.has(slot) || (this.cooldowns.get(slot) ?? 0) > 0) return 'cooldown';
    if (slot === 'ult') return this.meterFull ? null : 'meter';
    if (ctx.stamina < def.staminaCost) return 'stamina';
    return null;
  }

  /** Begin a cast outside the slots (a finisher): no cooldown, meter or stamina is touched. False while another cast is on. */
  startExtra(def: AbilityDef): boolean {
    if (this.active) return false;
    this.active = { def, phase: 'windup', t: 0 };
    return true;
  }

  /** Begin a cast the caller has already checked (and paid stamina for). */
  start(slot: AbilitySlot): AbilityDef {
    const def = this.def(slot);
    this.active = { def, phase: 'windup', t: 0 };
    const full = def.cooldownS * (slot === 'ult' ? 1 : this.cooldownScale * this.taxFactor);
    // A transformation recovers from the moment it is used, whatever he then does as the animal; anything else once it has ended.
    if (def.delivery.type === 'shift' && !this.freed) this.cooldowns.set(slot, full);
    else {
      this.cooldowns.set(slot, 0);
      this.pending.set(slot, full);
    }
    if (slot === 'ult') this.meterValue = 0;
    return def;
  }

  /** A hit landed on this fighter during the cast. Returns true if the cast was cancelled. */
  interrupt(force = false): boolean {
    const c = this.active;
    if (!c) return false;
    if (!force && !c.def.breaksOnHit && (c.phase !== 'windup' || !c.def.interruptible)) return false;
    this.active = null;
    return true;
  }

  /** Cut the cooldowns already running on the non-ultimate abilities (a buff starting). */
  scaleCooldowns(factor: number): void {
    for (const s of ABILITY_SLOTS) {
      if (s === 'ult') continue;
      this.cooldowns.set(s, (this.cooldowns.get(s) ?? 0) * factor);
      const waiting = this.pending.get(s);
      if (waiting !== undefined) this.pending.set(s, waiting * factor);
    }
  }

  /** Damage dealt or taken fills the ultimate meter. */
  onDamage(dealt: number, taken: number): void {
    const ch = this.kit.charge;
    if (this.frozen) return;
    // The ultimate never charges itself: damage dealt or taken while it is being carried out does not refill the meter (it would fire again at once).
    if (this.pending.has('ult') || this.active?.def.slot === 'ult') return;
    this.meterValue = Math.min(ch.max, this.meterValue + dealt * ch.perDamageDealt + taken * ch.perDamageTaken);
  }

  /** Online client (TD-192): take the server's meter, so the ultimate is ready on this screen exactly when it is on the server. */
  syncMeter(value: number): void {
    this.meterValue = Math.max(0, Math.min(this.kit.charge.max, value));
  }

  /** Fill the meter (Practice Zone, tests). */
  fillMeter(): void {
    this.meterValue = this.kit.charge.max;
  }

  reset(): void {
    for (const s of ABILITY_SLOTS) this.cooldowns.set(s, 0);
    this.pending.clear();
    this.away = noWaits();
    this.beast = null;
    this.bat = false;
    this.sealS = 0;
    this.taxFactor = 1;
    this.stash = [];
    this.cooldownScale = 1;
    this.meterValue = 0;
    this.active = null;
    this.lockedSlot = null;
  }

  /**
   * @param driven the delivery is still carrying the caster (a charge that runs until a wall): the
   * recovery waits half-way, so the fighter cannot act mid-charge and still gets its full settle.
   * @param ongoing ids of abilities whose delivery is still under way after the cast (a dash, a beam, an assault, a
   * buff that has not run out, a mark being stalked): their cooldowns have not started.
   */
  update(dtS: number, driven = false, ongoing: ReadonlySet<string> | null = null): CastEvents {
    // A cooldown (or the ultimate's recharge) begins once its ability has fully finished: no cast, nothing ongoing.
    for (const [slot, full] of this.pending) {
      const stillCasting = this.active?.def.slot === slot;
      if (stillCasting || ongoing?.has(this.def(slot).id)) continue;
      this.pending.delete(slot);
      this.cooldowns.set(slot, this.freed ? 0 : full);
      // Whatever the ultimate's own blows earned while it ran does not carry over: it has to be charged afresh before it can be used again.
      if (slot === 'ult') this.meterValue = this.freed ? this.kit.charge.max : 0;
    }
    // Both sets run at once: his own while he is an animal, and the animals' while he is himself.
    if (!this.frozen)
      for (const set of [this.cooldowns, this.away.cooldowns])
        for (const [s, left] of set) set.set(s, Math.max(0, left - dtS * this.recoveryScale));
    this.sealS = Math.max(0, this.sealS - dtS);
    // A lock runs out by itself, exactly on time, and leaves every cooldown as it was.
    if (this.lockedSlot) {
      this.lockedSlot.leftS -= dtS;
      if (this.lockedSlot.leftS <= 0) this.lockedSlot = null;
    }
    // The ultimate recharges only while it is not being executed.
    if (!this.pending.has('ult') && !this.frozen) {
      this.meterValue = Math.min(this.kit.charge.max, this.meterValue + this.kit.charge.perSecond * dtS);
    }
    const events: CastEvents = { released: null, ended: null };
    const c = this.active;
    if (!c) return events;
    c.t += dtS;
    if (c.phase === 'windup' && (c.t >= c.def.castS || c.letGo)) {
      const held = Math.min(c.t, c.def.castS);
      events.released = chargedDef(c.def, held);
      c.phase = 'recovery';
      c.t = c.letGo ? 0 : c.t - c.def.castS;
    }
    if (c.phase === 'recovery' && driven) c.t = Math.min(c.t, c.def.recoveryS * 0.5);
    if (c.phase === 'recovery' && c.t >= c.def.recoveryS) {
      events.ended = c.def;
      this.active = null;
    }
    return events;
  }
}
