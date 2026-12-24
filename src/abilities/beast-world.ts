import type { AbilityDef, AbilityPayload, ShiftDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Mimic's animal forms (owner brief 24/12/2026). One entry per caster from the button press until he is himself again: reshape, warn, travel, strike or grip,
 * then free movement until the form's time is up, then reshape back. Deterministic; the server and every screen run the same steps.
 */

const PHASES = ['morph', 'windup', 'travel', 'strike', 'grip', 'carry', 'recover', 'free', 'revert'] as const;
export type BeastPhase = (typeof PHASES)[number];

/** A form as the online snapshot carries it: [ability id, seconds since the press, phase, seconds in it, the way it attacks in radians]. */
export type BeastSnap = readonly [string, number, number, number, number];

export interface Beast {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly d: ShiftDelivery;
  /** Since the button press. */
  ageS: number;
  phase: BeastPhase;
  phaseS: number;
  /** Way the attack goes (unit). */
  dir: Vec2;
  /** Who it is after, and who it has hold of. */
  targetId: string | null;
  heldId: string | null;
  /** Length of the travel now under way (s). */
  travelS: number;
  /** Smashes or grip ticks done. */
  count: number;
}

/** The phases in which the animal is busy with its attack (the player cannot steer). */
const BUSY: readonly BeastPhase[] = ['morph', 'windup', 'travel', 'strike', 'grip', 'carry', 'recover'];
/** How long a gorilla takes to stand after its last smash, and the panther's spring back. */
const SPRING_BACK_S = 0.3;
const SPRING_BACK_MPS = 7;

export class BeastWorld {
  list: Beast[] = [];

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
  ) {}

  of(casterId: string): Beast | null {
    return this.list.find((b) => b.casterId === casterId) ?? null;
  }

  /** The ability whose attack is running (it holds the cast open and the caster's feet), or null once the animal is free to move. */
  driving(casterId: string): AbilityDef | null {
    const b = this.of(casterId);
    return b && BUSY.includes(b.phase) ? b.def : null;
  }

  start(casterId: string, def: AbilityDef, aim: Vec2, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'shift') return;
    this.end(casterId, host);
    const target = this.nearest(casterId, host.position(casterId), d.rangeM + 2, host);
    this.list.push({
      casterId,
      def,
      d,
      ageS: 0,
      phase: 'morph',
      phaseS: 0,
      dir: { ...aim },
      targetId: target?.id ?? null,
      heldId: null,
      travelS: 0,
      count: 0,
    });
    host.buff?.(
      casterId,
      {
        beast: d.beast,
        durationS: d.durationS,
        speedFactor: d.speedFactor,
        damageTakenFactor: 1,
        tapDamage: d.tapDamage,
        heavyDamage: d.heavyDamage,
        dodgeFactor: d.dodgeFactor,
      },
      def.id,
    );
  }

  snap(casterId: string): BeastSnap | null {
    const b = this.of(casterId);
    if (!b) return null;
    const r = (v: number) => Math.round(v * 100) / 100;
    return [b.def.id, r(b.ageS), PHASES.indexOf(b.phase), r(b.phaseS), r(Math.atan2(b.dir.y, b.dir.x))];
  }

  /** Online client: hold the form to where the server has it (`def` is the ability the snapshot names). */
  adopt(casterId: string, def: AbilityDef, snap: BeastSnap, host: AbilityHost): void {
    const [, ageS, at, phaseS, dirRad] = snap;
    const dir = { x: Math.cos(dirRad), y: Math.sin(dirRad) };
    const phase = PHASES[at] ?? 'free';
    let b = this.of(casterId);
    if (!b || b.def.id !== def.id) {
      this.start(casterId, def, dir, host);
      b = this.of(casterId);
    }
    if (!b) return;
    b.ageS = ageS;
    if (b.phase === phase) return;
    // The server has moved on: whoever this screen still has in the jaws is let go unless the grip is what comes next.
    if (phase !== 'grip' && phase !== 'carry') this.letGo(b, host);
    if (!BUSY.includes(phase)) host.drive(casterId, null, 0);
    if (phase === 'revert') host.buff?.(casterId, null);
    b.phase = phase;
    b.phaseS = phaseS;
    b.dir = dir;
  }

  /** The attack is broken off (stunned, knocked down): whoever it holds is let go; the form itself runs on. */
  abort(casterId: string, host: AbilityHost): void {
    const b = this.of(casterId);
    if (!b || !BUSY.includes(b.phase) || b.phase === 'morph') return;
    this.letGo(b, host);
    host.drive(casterId, null, 0);
    b.phase = 'free';
    b.phaseS = 0;
  }

  /** Gone at once (knock-out, fighter replaced). */
  end(casterId: string, host: AbilityHost): void {
    const b = this.of(casterId);
    if (!b) return;
    this.letGo(b, host);
    host.drive(casterId, null, 0);
    host.buff?.(casterId, null);
    this.list.splice(this.list.indexOf(b), 1);
  }

  private letGo(b: Beast, host: AbilityHost): void {
    if (!b.heldId) return;
    host.unhold?.(b.heldId);
    host.drive(b.heldId, null, 0);
    b.heldId = null;
  }

  private to(b: Beast, phase: BeastPhase): void {
    b.phase = phase;
    b.phaseS = 0;
    b.count = 0;
  }

  update(dtS: number, host: AbilityHost): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]!;
      const me = host.fighters().find((f) => f.id === b.casterId);
      if (!me || (me.hp ?? 1) <= 0) {
        this.end(b.casterId, host);
        continue;
      }
      b.ageS += dtS;
      b.phaseS += dtS;
      if (b.phase !== 'revert' && b.ageS >= b.d.durationS) {
        this.letGo(b, host);
        host.drive(b.casterId, null, 0);
        host.buff?.(b.casterId, null);
        this.to(b, 'revert');
        this.sound(b, host, b.def.sfx.cast);
      }
      if (me.canAct === false) this.abort(b.casterId, host);
      this.step(b, dtS, host);
    }
  }

  private step(b: Beast, dtS: number, host: AbilityHost): void {
    const d = b.d;
    const id = b.casterId;
    const at = host.position(id);
    const target = host.fighters().find((f) => f.id === (b.heldId ?? b.targetId)) ?? null;
    switch (b.phase) {
      case 'morph':
        host.drive(id, { x: 0, y: 0 }, 0);
        if (b.phaseS >= d.morphS) this.to(b, 'windup');
        return;
      case 'windup':
        // It keeps turning to follow its mark until it commits.
        if (target) b.dir = unit(target.x - at.x, target.y - at.y, b.dir);
        host.face?.(id, b.dir);
        host.drive(id, { x: 0, y: 0 }, 0);
        if (b.phaseS >= d.windupS) this.commit(b, at, target, host);
        return;
      case 'travel':
        this.travel(b, dtS, at, target, host);
        return;
      case 'strike':
        this.strike(b, at, host);
        return;
      case 'grip':
        this.grip(b, host, target);
        return;
      case 'carry': {
        const k = Math.min(1, b.phaseS / (d.carryS ?? 0.5));
        const h = Math.sin(k * Math.PI) * 1.4;
        host.drive(id, { x: 0, y: 0 }, h + 0.6 * (1 - k));
        if (b.heldId) host.drive(b.heldId, { x: 0, y: 0 }, h);
        if (k >= 1) {
          this.letGo(b, host);
          this.ring(b, host, at, 1.2);
          this.to(b, 'recover');
        }
        return;
      }
      case 'recover': {
        // The panther springs away from whoever it has just released.
        const back = d.beast === 'panther' && b.count > 0 && b.phaseS < SPRING_BACK_S;
        host.drive(
          id,
          back ? { x: -b.dir.x * SPRING_BACK_MPS, y: -b.dir.y * SPRING_BACK_MPS } : { x: 0, y: 0 },
          back ? Math.sin((b.phaseS / SPRING_BACK_S) * Math.PI) * 0.6 : 0,
        );
        if (b.phaseS >= Math.max(d.recoverS, back ? SPRING_BACK_S : 0)) {
          host.drive(id, null, 0);
          this.to(b, 'free');
        }
        return;
      }
      case 'free':
        return;
      case 'revert':
        host.drive(id, { x: 0, y: 0 }, 0);
        if (b.phaseS >= d.revertS) {
          host.drive(id, null, 0);
          this.list.splice(this.list.indexOf(b), 1);
        }
        return;
    }
  }

  /** The end of the warning: the way and length of the attack are fixed here, so it can be dodged. */
  private commit(b: Beast, at: Vec2, target: AbilityTarget | null, host: AbilityHost): void {
    const d = b.d;
    if (d.beast === 'bear') {
      this.to(b, 'strike');
      return;
    }
    const gap = target ? Math.hypot(target.x - at.x, target.y - at.y) : d.rangeM;
    // A leap or a dive lands on the spot; a pounce or a lunge carries a little past it.
    const lands = d.beast === 'gorilla' || d.beast === 'eagle';
    const reach = Math.min(d.rangeM, lands ? Math.max(0.5, gap - 0.6) : gap + 0.8);
    b.travelS = Math.max(0.15, reach / d.speedMps);
    this.to(b, 'travel');
    this.sound(b, host, b.def.sfx.release);
  }

  private travel(b: Beast, dtS: number, at: Vec2, target: AbilityTarget | null, host: AbilityHost): void {
    const d = b.d;
    const id = b.casterId;
    const k = Math.min(1, b.phaseS / b.travelS);
    // The eagle climbs, then dives; a leap is an arc.
    const h =
      d.beast === 'eagle'
        ? k < 0.55
          ? (k / 0.55) * d.peakM
          : (1 - (k - 0.55) / 0.45) * d.peakM
        : Math.sin(k * Math.PI) * d.peakM;
    const ahead = { x: at.x + b.dir.x * d.speedMps * dtS, y: at.y + b.dir.y * d.speedMps * dtS };
    const walled = d.peakM < 1 && host.blocked(at, ahead, false) !== null;
    host.drive(id, walled ? { x: 0, y: 0 } : { x: b.dir.x * d.speedMps, y: b.dir.y * d.speedMps }, h);
    const touching =
      target &&
      Math.hypot(target.x - at.x, target.y - at.y) <= d.radiusM + target.radiusM &&
      (d.beast !== 'eagle' || k > 0.75);
    if ((d.beast === 'panther' || d.beast === 'crocodile') && touching) {
      this.bite(b, target, host);
      return;
    }
    if (k < 1 && !walled && !(d.beast === 'eagle' && touching)) return;
    host.drive(id, { x: 0, y: 0 }, 0);
    if (d.beast === 'gorilla') {
      this.to(b, 'strike');
      return;
    }
    if (d.beast === 'eagle' && touching && this.blow(b, target, b.def.payload, host)) {
      this.ring(b, host, target, d.radiusM);
      if ((target.massKg ?? 0) <= d.liftMaxKg && (target.hp ?? 1) > 0) {
        b.heldId = target.id;
        host.hold?.(target.id, d.carryS ?? 0.5);
        this.to(b, 'carry');
        return;
      }
    }
    this.to(b, 'recover');
  }

  /** The panther's or crocodile's jaws close (a dodge gets clear of them). */
  private bite(b: Beast, target: AbilityTarget, host: AbilityHost): void {
    host.drive(b.casterId, { x: 0, y: 0 }, 0);
    if (!b.d.grip || !this.blow(b, target, b.def.payload, host)) {
      this.to(b, 'recover');
      return;
    }
    b.heldId = target.id;
    host.hold?.(target.id, b.d.grip.holdS);
    this.ring(b, host, target, 0.8);
    this.to(b, 'grip');
  }

  private grip(b: Beast, host: AbilityHost, target: AbilityTarget | null): void {
    const grip = b.d.grip!;
    const id = b.casterId;
    host.drive(id, { x: 0, y: 0 }, 0);
    if (target && (target.hp ?? 1) > 0) {
      // The death roll takes a fighter light enough off the floor; a heavy one stays down and is wrenched where it stands.
      const lifted = b.d.beast === 'crocodile' && (target.massKg ?? 0) <= b.d.liftMaxKg;
      host.drive(target.id, { x: 0, y: 0 }, lifted ? Math.abs(Math.sin(b.phaseS * 9)) * 0.35 : 0);
      while (b.count < Math.floor(Math.min(b.phaseS, grip.holdS) / grip.tickS)) {
        b.count++;
        this.blow(
          b,
          target,
          { ...b.def.payload, damage: grip.tickDamage, knockbackMps: 0, heavy: false, noFlinch: true },
          host,
        );
      }
    }
    if (b.phaseS >= grip.holdS || !target || (target.hp ?? 1) <= 0) {
      const last = target && (target.hp ?? 1) > 0 ? target : null;
      this.letGo(b, host);
      // The crocodile throws its victim clear as the roll ends.
      if (last && b.d.beast === 'crocodile')
        this.blow(b, last, { ...b.def.payload, damage: grip.tickDamage, bleedDps: undefined, bleed: false }, host);
      this.to(b, 'recover');
      b.count = 1;
    }
  }

  /** The gorilla's smashes in turn, or the bear's one great blow. */
  private strike(b: Beast, at: Vec2, host: AbilityHost): void {
    const d = b.d;
    host.drive(b.casterId, { x: 0, y: 0 }, 0);
    if (d.beast === 'bear') {
      if (b.count === 0) {
        b.count = 1;
        const centre = { x: at.x + b.dir.x * d.radiusM * 0.6, y: at.y + b.dir.y * d.radiusM * 0.6 };
        this.area(b, host, centre, d.radiusM, b.def.payload);
      }
      if (b.phaseS >= 0.25) this.to(b, 'recover');
      return;
    }
    const s = d.smashes!;
    if (b.count < s.count && b.phaseS >= (b.count + 0.5) * s.everyS) {
      b.count++;
      const last = b.count === s.count;
      const p = b.def.payload;
      this.area(
        b,
        host,
        { x: at.x + b.dir.x * 0.7, y: at.y + b.dir.y * 0.7 },
        last ? s.finalRadiusM : d.radiusM,
        last ? { ...p, damage: p.damage * s.finalFactor, knockbackMps: s.finalKnockbackMps, heavy: true } : p,
      );
    }
    if (b.phaseS >= s.count * s.everyS) this.to(b, 'recover');
  }

  private area(b: Beast, host: AbilityHost, centre: Vec2, radiusM: number, payload: AbilityPayload): void {
    for (const f of host.fighters()) {
      if (f.id === b.casterId || this.friendly(f, b.casterId, host) || !f.hittable) continue;
      if (Math.hypot(f.x - centre.x, f.y - centre.y) > radiusM + f.radiusM) continue;
      this.blow(b, f, payload, host);
    }
    host.hitEnvironment(b.casterId, centre, radiusM, payload, b.dir, false);
    this.ring(b, host, centre, radiusM);
  }

  private blow(b: Beast, target: AbilityTarget, payload: AbilityPayload, host: AbilityHost): boolean {
    if (!target.hittable || this.friendly(target, b.casterId, host)) return false;
    const at = host.position(b.casterId);
    return host.hitFighter(
      b.casterId,
      target.id,
      payload,
      unit(target.x - at.x, target.y - at.y, b.dir),
      b.def.look?.hitFlash,
    );
  }

  private ring(b: Beast, host: AbilityHost, at: Vec2, radiusM: number): void {
    host.emit({
      kind: 'impact',
      ability: b.def.id,
      vfx: b.def.vfx,
      sfx: b.def.sfx.impact,
      look: b.def.look,
      x: at.x,
      y: at.y,
      radiusM,
    });
  }

  private sound(b: Beast, host: AbilityHost, sfx: string): void {
    const at = host.position(b.casterId);
    host.emit({ kind: 'cast', ability: b.def.id, vfx: b.def.vfx, sfx, look: b.def.look, x: at.x, y: at.y });
  }
}

function unit(x: number, y: number, fallback: Vec2): Vec2 {
  const n = Math.hypot(x, y);
  return n < 1e-6 ? fallback : { x: x / n, y: y / n };
}
