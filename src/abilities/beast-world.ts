import type { AbilityDef, AbilityPayload, BeastBlow, BeastMoveDelivery, ShiftDelivery } from './ability-def';
import type { AbilityHost, AbilityTarget, Vec2 } from './ability-world';

/**
 * Mimic's animal forms (owner brief 25/12/2026). One entry per caster from the button press until he is himself again: he reshapes, is free to fight as the
 * animal, and changes back when its time is up, when it is beaten, or when he chooses. An animal's ability runs inside the form: a warning, a rush, a strike,
 * a grip, a recovery. Deterministic; the server and every screen run the same steps.
 */

const PHASES = ['morph', 'free', 'windup', 'hop', 'travel', 'strike', 'grip', 'recover', 'revert'] as const;
export type BeastPhase = (typeof PHASES)[number];

const MOVE_SLOTS = ['a1', 'a2', 'a3'] as const;

/**
 * A form as the online snapshot carries it: [ability id, seconds as the animal, phase, seconds in it, the way it attacks in radians, the animal's health, the
 * slot of the ability under way (-1: none)]. Health -1: beaten.
 */
export type BeastSnap = readonly [string, number, number, number, number, number, number];

export interface Beast {
  readonly casterId: string;
  readonly def: AbilityDef;
  readonly d: ShiftDelivery;
  /** The health it had a moment ago, and how long it has gone unhurt (a form that mends). */
  hpSeen: number;
  calmS: number;
  /** Since the button press, and as the animal. */
  sinceS: number;
  ageS: number;
  phase: BeastPhase;
  phaseS: number;
  /** Its own health ran out: it passes out before he is himself again. */
  beaten: boolean;
  /** The ability under way. */
  move: AbilityDef | null;
  /** Way the attack goes (unit). */
  dir: Vec2;
  /** Who it is after, and who it has hold of. */
  targetId: string | null;
  heldId: string | null;
  /** Length of the rush now under way (s). */
  travelS: number;
  /** Blows or grip ticks done. */
  count: number;
  /** Everyone this rush has struck, when, and whether the second claw has followed. */
  struck: Map<string, { readonly atS: number; again: boolean }>;
}

/** The phases in which the animal is busy with an ability (the player cannot steer). */
const BUSY: readonly BeastPhase[] = ['windup', 'hop', 'travel', 'strike', 'grip', 'recover'];
/** A leap stops this far short of its mark; a rush that has gone by can still catch it with the second claw this far out. */
const LAND_SHORT_M = 0.7;
const AGAIN_REACH_M = 1.2;
/** How far down an overhead leap must have come before its hind claws reach anyone. */
const OVER_STRIKES_AT = 0.55;

export class BeastWorld {
  list: Beast[] = [];

  constructor(
    private readonly nearest: (casterId: string, at: Vec2, rangeM: number, host: AbilityHost) => AbilityTarget | null,
    private readonly friendly: (f: AbilityTarget, casterId: string, host: AbilityHost) => boolean,
  ) {}

  of(casterId: string): Beast | null {
    return this.list.find((b) => b.casterId === casterId) ?? null;
  }

  /** The ability that is running (it holds the cast open and the caster's feet), or null while he is free to move. */
  driving(casterId: string): AbilityDef | null {
    const b = this.of(casterId);
    if (!b) return null;
    return b.phase === 'morph' ? b.def : b.move;
  }

  /** Begin to change. The animal's body and health are only there once the change is complete. */
  start(casterId: string, def: AbilityDef, dir: Vec2, host: AbilityHost): void {
    const d = def.delivery;
    if (d.type !== 'shift') return;
    this.end(casterId, host);
    this.list.push({
      casterId,
      def,
      d,
      hpSeen: d.hp,
      calmS: 0,
      sinceS: 0,
      ageS: 0,
      phase: 'morph',
      phaseS: 0,
      beaten: false,
      move: null,
      dir: { ...dir },
      targetId: null,
      heldId: null,
      travelS: 0,
      count: 0,
      struck: new Map(),
    });
  }

  /** The change is complete: the animal's body, pace and blows. */
  private becomeAnimal(b: Beast, host: AbilityHost, hp = b.d.hp): void {
    const d = b.d;
    host.wearBody?.(b.casterId, hp, d.hp);
    host.buff?.(
      b.casterId,
      {
        beast: d.beast,
        // The form's own clock ends it; the buff only has to outlast it.
        durationS: d.durationS * 4,
        speedFactor: d.speedFactor,
        damageTakenFactor: 1,
        tapDamage: d.tapDamage,
        heavyDamage: d.heavyDamage,
        dodgeFactor: d.dodgeFactor,
        rangeFactor: d.reachFactor,
        knockbackFactor: d.knockbackFactor,
        attackSpeedFactor: d.attackSpeedFactor,
        massKg: d.massKg,
        knockbackTaken: d.knockbackTaken,
        trait: d.trait,
      },
      b.def.id,
    );
    this.burst(b, host);
  }

  /** The change itself seen: a burst off his body, in the animal's colours. */
  private burst(b: Beast, host: AbilityHost): void {
    const { def } = b;
    const at = host.position(b.casterId);
    host.emit({
      kind: 'impact',
      ability: def.id,
      vfx: def.vfx,
      sfx: null,
      look: def.look,
      x: at.x,
      y: at.y,
      radiusM: 1.1,
    });
  }

  /** The old man again, with the health he had. */
  private becomeMan(b: Beast, host: AbilityHost): void {
    this.stopMove(b, host);
    host.wearBody?.(b.casterId, null);
    host.buff?.(b.casterId, null);
    this.to(b, 'revert');
    this.burst(b, host);
    this.sound(b, host, b.def.sfx.cast);
  }

  /** An animal's ability button. */
  act(casterId: string, def: AbilityDef, dir: Vec2, host: AbilityHost): void {
    const b = this.of(casterId);
    if (!b || b.phase !== 'free' || def.delivery.type !== 'beastMove' || def.delivery.beast !== b.d.beast) return;
    b.move = def;
    b.dir = { ...dir };
    b.targetId = this.nearest(casterId, host.position(casterId), def.aimRangeM, host)?.id ?? null;
    b.struck.clear();
    this.to(b, 'windup');
  }

  /** The button that ends the form early. */
  leave(casterId: string, host: AbilityHost): void {
    const b = this.of(casterId);
    if (b && b.phase !== 'morph' && b.phase !== 'revert') this.becomeMan(b, host);
  }

  snap(casterId: string, host: AbilityHost): BeastSnap | null {
    const b = this.of(casterId);
    if (!b) return null;
    const r = (v: number) => Math.round(v * 100) / 100;
    return [
      b.def.id,
      r(b.ageS),
      PHASES.indexOf(b.phase),
      r(b.phaseS),
      r(Math.atan2(b.dir.y, b.dir.x)),
      b.beaten ? -1 : Math.round(host.bodyHealth?.(casterId) ?? 0),
      b.move ? MOVE_SLOTS.indexOf(b.move.slot as (typeof MOVE_SLOTS)[number]) : -1,
    ];
  }

  /** Online client: hold the form to where the server has it (`def` is the form the snapshot names, `moves` that animal's abilities). */
  adopt(casterId: string, def: AbilityDef, moves: readonly AbilityDef[], snap: BeastSnap, host: AbilityHost): void {
    const [, ageS, at, phaseS, dirRad, hp, slot] = snap;
    const dir = { x: Math.cos(dirRad), y: Math.sin(dirRad) };
    const phase = PHASES[at] ?? 'free';
    let b = this.of(casterId);
    if (!b || b.def.id !== def.id) {
      this.start(casterId, def, dir, host);
      b = this.of(casterId);
    }
    if (!b) return;
    const animal = phase !== 'morph' && phase !== 'revert';
    if (animal) {
      if (b.phase === 'morph' || b.phase === 'revert') this.becomeAnimal(b, host, hp);
      else host.wearBody?.(casterId, hp, b.d.hp);
    }
    b.ageS = ageS;
    b.beaten = hp < 0;
    if (b.phase === phase) return;
    // The server has moved on: whoever this screen still has in the jaws is let go unless the grip is what comes next.
    if (phase !== 'grip') this.letGo(b, host);
    if (phase === 'revert') {
      host.wearBody?.(casterId, null);
      host.buff?.(casterId, null);
    }
    b.move = BUSY.includes(phase) ? (moves[slot] ?? null) : null;
    if (!b.move) host.drive(casterId, null, 0);
    b.phase = b.move || !BUSY.includes(phase) ? phase : 'free';
    b.phaseS = phaseS;
    b.dir = dir;
  }

  /** The ability is broken off (stunned, knocked down): whoever it holds is let go; the form itself runs on. A change not yet complete is lost. */
  abort(casterId: string, host: AbilityHost): void {
    const b = this.of(casterId);
    if (!b) return;
    if (b.phase === 'morph') {
      host.readyAfter?.(casterId, b.def.id, b.d.brokenS);
      this.end(casterId, host);
    } else if (b.move) {
      this.stopMove(b, host);
      this.to(b, 'free');
    }
  }

  /** Gone at once (knock-out, fighter replaced). */
  end(casterId: string, host: AbilityHost): void {
    const b = this.of(casterId);
    if (!b) return;
    this.stopMove(b, host);
    host.wearBody?.(casterId, null);
    host.buff?.(casterId, null);
    this.list.splice(this.list.indexOf(b), 1);
  }

  private stopMove(b: Beast, host: AbilityHost): void {
    this.letGo(b, host);
    host.drive(b.casterId, null, 0);
    b.move = null;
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
      b.sinceS += dtS;
      b.phaseS += dtS;
      if (me.canAct === false) this.abort(b.casterId, host);
      if (!this.list.includes(b)) continue;
      if (b.phase !== 'morph' && b.phase !== 'revert') {
        b.ageS += dtS;
        b.beaten = host.bodyHealth?.(b.casterId) === null;
        if (b.beaten || b.ageS >= b.d.durationS - 1e-9) this.becomeMan(b, host);
        else this.mend(b, dtS, host);
      }
      this.step(b, dtS, me, host);
    }
  }

  /** A thick-coated animal left alone gets its health back. */
  private mend(b: Beast, dtS: number, host: AbilityHost): void {
    const mend = b.d.trait.mend;
    if (!mend) return;
    const hp = host.bodyHealth?.(b.casterId) ?? 0;
    b.calmS = hp < b.hpSeen ? 0 : b.calmS + dtS;
    if (b.calmS >= mend.afterS) host.mendBody?.(b.casterId, mend.hpPerS * dtS);
    b.hpSeen = host.bodyHealth?.(b.casterId) ?? 0;
  }

  private step(b: Beast, dtS: number, me: AbilityTarget, host: AbilityHost): void {
    const id = b.casterId;
    if (b.phase === 'morph') {
      host.drive(id, { x: 0, y: 0 }, 0);
      if (b.phaseS < b.d.morphS) return;
      host.drive(id, null, 0);
      this.becomeAnimal(b, host);
      this.to(b, 'free');
      return;
    }
    if (b.phase === 'revert') {
      // Knocked out of the animal, he goes where the blow sends him.
      if (me.canAct !== false) host.drive(id, { x: 0, y: 0 }, 0);
      if (b.phaseS < (b.beaten ? b.d.beatenS : b.d.revertS)) return;
      host.drive(id, null, 0);
      this.list.splice(this.list.indexOf(b), 1);
      return;
    }
    const move = b.move;
    if (!move || move.delivery.type !== 'beastMove') return;
    const m = move.delivery;
    const at = host.position(id);
    const target = host.fighters().find((f) => f.id === (b.heldId ?? b.targetId)) ?? null;
    const toTarget = (): Vec2 => (target ? unit(target.x - at.x, target.y - at.y, b.dir) : b.dir);
    switch (b.phase) {
      case 'windup': {
        // It keeps turning to follow its mark until it commits, and a cat circles as it does.
        b.dir = toTarget();
        host.face?.(id, b.dir);
        const flank = m.flankMps ?? 0;
        host.drive(id, { x: -b.dir.y * flank, y: b.dir.x * flank }, 0);
        if (b.phaseS < m.windupS) return;
        if (m.hop) {
          this.to(b, 'hop');
          this.sound(b, host, move.sfx.release);
        } else this.commit(b, m, at, target, host);
        return;
      }
      case 'hop': {
        const hop = m.hop!;
        b.dir = toTarget();
        host.face?.(id, b.dir);
        // Back and to one side of the foe.
        const away = unit(-b.dir.x - b.dir.y * 0.7, -b.dir.y + b.dir.x * 0.7, b.dir);
        const k = Math.min(1, b.phaseS / hop.s);
        host.drive(id, this.clear(at, away, hop.speedMps, dtS, host), Math.sin((k * Math.PI) / 2) * hop.peakM);
        if (k >= 1) this.commit(b, m, at, target, host);
        return;
      }
      case 'travel':
        this.travel(b, m, dtS, at, target, host);
        return;
      case 'strike':
        this.strike(b, m, at, host);
        return;
      case 'grip':
        this.grip(b, m, host, target);
        return;
      case 'recover':
        // Past its foe, or beside it: it brakes and comes round to face it again.
        b.dir = toTarget();
        host.face?.(id, b.dir);
        host.drive(id, { x: 0, y: 0 }, 0);
        if (b.phaseS < m.recoverS) return;
        this.stopMove(b, host);
        this.to(b, 'free');
        return;
    }
  }

  /** This velocity, or none with a wall in the way. */
  private clear(at: Vec2, dir: Vec2, mps: number, dtS: number, host: AbilityHost): Vec2 {
    const ahead = { x: at.x + dir.x * mps * dtS, y: at.y + dir.y * mps * dtS };
    return host.blocked(at, ahead, false) !== null ? { x: 0, y: 0 } : { x: dir.x * mps, y: dir.y * mps };
  }

  /** The end of the warning: the way and length of the attack are fixed here, so it can be dodged. */
  private commit(b: Beast, m: BeastMoveDelivery, at: Vec2, target: AbilityTarget | null, host: AbilityHost): void {
    this.sound(b, host, b.move!.sfx.release);
    if (!m.travel) {
      this.to(b, 'strike');
      return;
    }
    const t = m.travel;
    const gap = target ? Math.hypot(target.x - at.x, target.y - at.y) : t.rangeM;
    const reach = Math.min(t.rangeM, t.how === 'land' ? Math.max(0.5, gap - LAND_SHORT_M) : gap + t.pastM);
    b.travelS = Math.max(0.15, reach / t.speedMps);
    this.to(b, 'travel');
  }

  private travel(
    b: Beast,
    m: BeastMoveDelivery,
    dtS: number,
    at: Vec2,
    target: AbilityTarget | null,
    host: AbilityHost,
  ): void {
    const t = m.travel!;
    const id = b.casterId;
    const k = Math.min(1, b.phaseS / b.travelS);
    // Down out of the air after a hop; otherwise an arc.
    const h = m.hop ? (1 - k) * m.hop.peakM : Math.sin(k * Math.PI) * t.peakM;
    const v = this.clear(at, b.dir, t.speedMps, dtS, host);
    host.drive(id, v, h);
    const walled = v.x === 0 && v.y === 0;
    const payload = b.move!.payload;
    if (t.how !== 'land' && (t.how !== 'over' || k >= OVER_STRIKES_AT)) {
      for (const f of host.fighters()) {
        const gap = Math.hypot(f.x - at.x, f.y - at.y);
        const first = b.struck.get(f.id);
        if (first) {
          if (t.againS === undefined || first.again || b.phaseS - first.atS < t.againS) continue;
          first.again = true;
          if (gap <= t.touchM + f.radiusM + AGAIN_REACH_M) this.blow(b, f, payload, host);
          continue;
        }
        if (f.id === id || !f.hittable || this.friendly(f, id, host) || gap > t.touchM + f.radiusM) continue;
        if (t.how === 'catch') {
          this.caught(b, m, f, host);
          return;
        }
        b.struck.set(f.id, { atS: b.phaseS, again: false });
        if (this.blow(b, f, payload, host)) this.ring(b, host, f, 0.7);
      }
    }
    if (k < 1 && !walled) return;
    host.drive(id, { x: 0, y: 0 }, 0);
    const near = target && Math.hypot(target.x - at.x, target.y - at.y) <= t.touchM + target.radiusM ? target : null;
    if (t.how === 'land' && m.grip && near && (near.massKg ?? 0) <= m.grip.maxKg) {
      this.caught(b, m, near, host);
      if (b.heldId) return;
    }
    this.to(b, m.blows && (t.how === 'land' || t.how === 'through') ? 'strike' : 'recover');
  }

  /** It has reached someone: the blow lands (unless dodged), and whoever can be held is. */
  private caught(b: Beast, m: BeastMoveDelivery, f: AbilityTarget, host: AbilityHost): void {
    host.drive(b.casterId, { x: 0, y: 0 }, 0);
    const payload = b.move!.payload;
    const grip = m.grip;
    this.to(b, 'recover');
    if (!this.blow(b, f, payload, host)) return;
    this.ring(b, host, f, 0.8);
    if (!grip || (host.fighters().find((o) => o.id === f.id)?.hp ?? 0) <= 0) return;
    if ((f.massKg ?? 0) > grip.maxKg) {
      if (!grip.heavier) return;
      const { damage, knockbackMps, aside } = grip.heavier;
      const way = aside ? { x: -b.dir.y, y: b.dir.x } : b.dir;
      this.blow(b, f, { ...payload, damage, knockbackMps, heavy: true }, host, way);
      return;
    }
    b.heldId = f.id;
    host.hold?.(f.id, grip.holdS);
    this.to(b, 'grip');
  }

  private grip(b: Beast, m: BeastMoveDelivery, host: AbilityHost, target: AbilityTarget | null): void {
    const g = m.grip!;
    const id = b.casterId;
    const payload = b.move!.payload;
    host.drive(id, { x: 0, y: 0 }, 0);
    const alive = target && (target.hp ?? 1) > 0;
    if (alive) {
      // Heaved up and brought down; a death roll takes it round and round.
      const k = Math.min(1, b.phaseS / g.holdS);
      const h = g.tickDamage > 0 ? Math.abs(Math.sin(b.phaseS * 9)) : Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.8);
      host.drive(target.id, { x: 0, y: 0 }, h * g.liftM);
      while (g.tickDamage > 0 && b.count < Math.floor(Math.min(b.phaseS, g.holdS) / g.tickS)) {
        b.count++;
        const tick = {
          ...payload,
          damage: g.tickDamage,
          knockbackMps: 0,
          heavy: false,
          stunS: undefined,
          noFlinch: true,
        };
        this.blow(b, target, tick, host);
      }
    }
    if (b.phaseS < g.holdS && alive) return;
    this.letGo(b, host);
    if (alive) {
      this.blow(b, target, { ...payload, ...g.end, heavy: true, stunS: undefined }, host);
      this.ring(b, host, target, 1.6);
    }
    this.to(b, 'recover');
  }

  private strike(b: Beast, m: BeastMoveDelivery, at: Vec2, host: AbilityHost): void {
    const push = m.advanceMps ?? 0;
    host.drive(b.casterId, { x: b.dir.x * push, y: b.dir.y * push }, 0);
    const blows = m.blows ?? [];
    while (b.count < blows.length && b.phaseS >= blows[b.count]!.atS) this.area(b, host, at, blows[b.count++]!);
    if (b.phaseS >= m.strikeS) this.to(b, 'recover');
  }

  private area(b: Beast, host: AbilityHost, at: Vec2, blow: BeastBlow): void {
    const base = b.move!.payload;
    const payload: AbilityPayload = {
      ...base,
      damage: base.damage * (blow.factor ?? 1),
      knockbackMps: blow.knockbackMps ?? base.knockbackMps,
      heavy: blow.heavy ?? base.heavy,
      stunS: blow.stunS ?? base.stunS,
    };
    const off = blow.offsetM ?? 0;
    const centre = { x: at.x + b.dir.x * off, y: at.y + b.dir.y * off };
    for (const f of host.fighters()) {
      if (f.id === b.casterId || this.friendly(f, b.casterId, host) || !f.hittable) continue;
      const [dx, dy] = [f.x - centre.x, f.y - centre.y];
      const gap = Math.hypot(dx, dy);
      if (gap > blow.reachM + f.radiusM) continue;
      // Someone pressed right against it is inside any wedge but the one behind it.
      if (blow.halfRad !== undefined && gap > f.radiusM) {
        const cos = (dx * b.dir.x + dy * b.dir.y) / gap;
        if (Math.acos(Math.max(-1, Math.min(1, cos))) > blow.halfRad) continue;
      }
      this.blow(b, f, payload, host);
    }
    const mid = blow.halfRad === undefined ? 0 : blow.reachM * 0.5;
    const spot = { x: centre.x + b.dir.x * mid, y: centre.y + b.dir.y * mid };
    host.hitEnvironment(b.casterId, spot, blow.reachM - mid, payload, b.dir, false);
    this.ring(b, host, spot, blow.reachM - mid);
  }

  private blow(b: Beast, target: AbilityTarget, payload: AbilityPayload, host: AbilityHost, way?: Vec2): boolean {
    if (!target.hittable || this.friendly(target, b.casterId, host)) return false;
    const at = host.position(b.casterId);
    const dir = way ?? unit(target.x - at.x, target.y - at.y, b.dir);
    return host.hitFighter(b.casterId, target.id, payload, dir, b.move?.look?.hitFlash);
  }

  private ring(b: Beast, host: AbilityHost, at: Vec2, radiusM: number): void {
    const def = b.move!;
    host.emit({
      kind: 'impact',
      ability: def.id,
      vfx: def.vfx,
      sfx: def.sfx.impact,
      look: def.look,
      x: at.x,
      y: at.y,
      radiusM,
    });
  }

  private sound(b: Beast, host: AbilityHost, sfx: string): void {
    const at = host.position(b.casterId);
    const def = b.move ?? b.def;
    host.emit({ kind: 'cast', ability: def.id, vfx: def.vfx, sfx, look: def.look, x: at.x, y: at.y });
  }
}

function unit(x: number, y: number, fallback: Vec2): Vec2 {
  const n = Math.hypot(x, y);
  return n < 1e-6 ? fallback : { x: x / n, y: y / n };
}
