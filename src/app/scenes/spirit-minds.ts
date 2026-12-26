import type { SpiritSpec } from '../../abilities/ability-def';
import type { FighterEntity } from './fighter-entity';
import type { SummonHost } from './scene-summons';

/**
 * How the Spiritual Monk's jade spirits fight (owner, 26/12/2026). The knight hunts with his greatsword: measured cuts in chains, a raised blade when a blow
 * is coming, a charge across open ground. The guardian never leaves the monk: it stands between him and whoever threatens him with both shields up, and
 * shoves away anyone who gets through. The celestial cannot be fought at all: it drifts to its mark and strikes a fixed series of its own blows.
 */
type Vec2 = { x: number; y: number };
type Of<K extends SpiritSpec['kind']> = Extract<SpiritSpec, { kind: K }>;

const STILL: Vec2 = { x: 0, y: 0 };
const len = (v: Vec2): number => Math.hypot(v.x, v.y);
const to = (f: Vec2, at: Vec2): Vec2 & { d: number } => {
  const [x, y] = [at.x - f.x, at.y - f.y];
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d, d };
};
const busy = (f: FighterEntity): boolean => f.combo.attack !== null || (f.caster?.cast ?? null) !== null;

export class SpiritMinds {
  constructor(private readonly host: SummonHost) {}

  /** One step of a spirit's life. */
  think(f: FighterEntity, spec: SpiritSpec, stepS: number): void {
    if (spec.kind === 'knight') this.knight(f, spec, stepS);
    else if (spec.kind === 'bodyguard') this.bodyguard(f, spec, stepS);
    else this.avatar(f, spec, stepS);
  }

  /**
   * The bodyguard that takes this blow in the place of whoever it guards: only with its shields up, beside him and on the side the blow comes from, and not
   * again until it has recovered from the last one.
   */
  coverFor(target: FighterEntity, from: Vec2, spirits: readonly FighterEntity[]): FighterEntity | null {
    for (const f of spirits) {
      const s = f.summon;
      const spec = s?.spirit;
      if (spec?.kind !== 'bodyguard' || s?.owner !== target || f.combatant.isKo || !f.combatant.guarding) continue;
      if ((s.ai?.bite ?? 0) > 0) continue;
      const [me, foe] = [to(target, f), to(target, from)];
      if (me.d > spec.coverM || me.x * foe.x + me.y * foe.y < 0.2) continue;
      if (s.ai) s.ai.bite = spec.coverRestS;
      f.faceToward(from.x - f.x, from.y - f.y);
      return f;
    }
    return null;
  }

  private nearest(f: FighterEntity, around: Vec2, withinM: number): FighterEntity | null {
    let best = withinM;
    let found: FighterEntity | null = null;
    for (const o of this.host.fighters()) {
      if (o.team === f.team || o.combatant.isKo || o.combatant.sheltered) continue;
      // Another's minion is only worth it when nobody else is about.
      const d = Math.hypot(o.x - around.x, o.y - around.y) + (o.summon ? 2 : 0);
      if (d < best) {
        best = d;
        found = o;
      }
    }
    return found;
  }

  private state(f: FighterEntity, phase: string, t: number): NonNullable<NonNullable<FighterEntity['summon']>['ai']> {
    const s = f.summon!;
    s.ai ??= { phase, t, n: 0, hp: f.combatant.hp };
    return s.ai;
  }

  private knight(f: FighterEntity, spec: Of<'knight'>, stepS: number): void {
    const c = f.combatant;
    const ai = this.state(f, 'fight', spec.guardEveryS * 0.5);
    ai.t -= stepS;
    const target = c.blinded ? null : this.nearest(f, f, Math.min(spec.sightM, c.sightM));
    if (!target) {
      c.setGuard(false);
      const home = to(f, f.summon!.owner);
      this.host.step(f, stepS, home.d > 2.6 ? { x: home.x * 0.8, y: home.y * 0.8 } : STILL);
      return;
    }
    const foe = to(f, target);
    if (c.canAct && !busy(f)) f.faceToward(foe.x, foe.y);
    if (ai.phase === 'guard') {
      if (ai.t <= 0 || !c.guarding) {
        c.setGuard(false);
        ai.phase = 'fight';
        ai.t = spec.guardEveryS;
      } else {
        this.host.step(f, stepS, foe.d > 1.8 ? { x: foe.x * 0.4, y: foe.y * 0.4 } : STILL);
        return;
      }
    }
    // A blow is on its way: now and then the blade goes up to meet it.
    if (ai.t <= 0 && c.state === 'free' && !busy(f) && foe.d < 3.6 && busy(target)) {
      ai.t = 0.5;
      if (this.host.random() < spec.guardChance) {
        c.setGuard(true);
        ai.phase = 'guard';
        ai.t = spec.guardS;
        this.host.step(f, stepS, STILL);
        return;
      }
    }
    const opener = f.def.moves[f.def.starters.tap ?? ''];
    const reach = (opener?.reachM ?? 1.5) + target.def.body.footRadiusM;
    if (foe.d >= spec.chargeFromM && c.canAct && !busy(f) && this.host.cast(f, 'a1', { x: target.x, y: target.y })) {
      this.host.step(f, stepS, STILL);
      return;
    }
    // The chain he set out on: the next cut is asked for while the last one is still swinging.
    if (f.combo.attack) {
      if (ai.n > 0 && f.combo.progress > 0.6 && foe.d < reach + 0.8) {
        ai.n--;
        this.host.attack(f);
      }
      this.host.step(f, stepS, STILL);
      return;
    }
    let move = STILL;
    if (foe.d > reach * 0.92) {
      const way = to(f, this.host.route(f, target, stepS) ?? target);
      move = { x: way.x, y: way.y };
    }
    if (foe.d <= reach && c.state === 'free' && !busy(f) && f.attackCooldownS === 0) {
      const heavy = this.host.random() < spec.heavyShare;
      ai.n = heavy ? 0 : Math.floor(this.host.random() * 3);
      this.host.attack(f, heavy);
      f.attackCooldownS = f.def.ai.attackEveryS * (0.85 + this.host.random() * 0.3);
    }
    this.host.step(f, stepS, move);
  }

  private bodyguard(f: FighterEntity, spec: Of<'bodyguard'>, stepS: number): void {
    const c = f.combatant;
    const { owner } = f.summon!;
    // `bite`: seconds until it can step into another blow meant for the monk.
    const ai = this.state(f, 'post', 0);
    ai.t = Math.max(0, ai.t - stepS);
    ai.bite = Math.max(0, (ai.bite ?? 0) - stepS);
    const threat = this.nearest(f, owner, spec.watchM);
    const side = threat ? to(owner, threat) : { ...unit(owner.aim), d: 1 };
    // Its post: a step out from him toward the threat, never past the threat itself.
    const out = Math.min(spec.standM, threat ? Math.max(0.7, side.d * 0.55) : spec.standM);
    const post = { x: owner.x + side.x * out, y: owner.y + side.y * out };
    const walk = to(f, post);
    const facing = threat ? { x: threat.x - f.x, y: threat.y - f.y } : side;
    if (c.canAct && !busy(f)) f.faceToward(facing.x, facing.y);
    if (threat && !busy(f) && c.canAct && ai.t <= 0) {
      const near = Math.hypot(threat.x - f.x, threat.y - f.y);
      if (near <= spec.bashM + threat.def.body.footRadiusM && this.host.cast(f, 'a1', { x: threat.x, y: threat.y })) {
        ai.t = spec.bashRestS;
        this.host.step(f, stepS, STILL);
        return;
      }
    }
    if (!busy(f)) c.setGuard(threat !== null && walk.d < spec.coverM);
    const pace = Math.min(1, walk.d / 0.6);
    this.host.step(f, stepS, walk.d > 0.18 ? { x: walk.x * pace, y: walk.y * pace } : STILL);
  }

  private avatar(f: FighterEntity, spec: Of<'avatar'>, stepS: number): void {
    const ai = this.state(f, 'rise', spec.riseS);
    ai.t -= stepS;
    const step = (): void => {
      this.host.step(f, stepS, STILL);
      f.combatant.sheltered = true; // nothing touches it, from its first moment to its last
    };
    if (ai.phase === 'rise') {
      if (ai.t <= 0) ai.phase = 'seek';
      step();
      return;
    }
    if (ai.phase === 'strike') {
      if (!busy(f)) {
        ai.n++;
        ai.phase = ai.n >= spec.blows.length ? 'leave' : 'seek';
        ai.t = ai.phase === 'leave' ? spec.leaveS : 0;
      }
      step();
      return;
    }
    if (ai.phase === 'leave') {
      if (ai.t <= 0) f.combatant.expire();
      else step();
      return;
    }
    // Drifting to its mark, through anything in the way; it only ever stops on open floor with a clear line to the mark.
    const target = this.nearest(f, f, Number.POSITIVE_INFINITY);
    const blow = spec.blows[ai.n];
    if (!target || !blow) {
      if (!blow) ai.phase = 'leave';
      step();
      return;
    }
    const foe = to(f, target);
    f.faceToward(foe.x, foe.y);
    const spot = this.standNear(f, target, blow.fromM);
    const way = to(f, spot);
    if (way.d > 0.25) {
      const go = Math.min(way.d, spec.driftMps * stepS);
      f.placeAt({ x: f.x + way.x * go, y: f.y + way.y * go });
    } else if (this.host.cast(f, blow.slot, { x: target.x, y: target.y })) ai.phase = 'strike';
    step();
  }

  /** Open floor `m` metres from the mark, on the side it is coming from if there is any there. */
  private standNear(f: FighterEntity, target: FighterEntity, m: number): Vec2 {
    const from = Math.atan2(f.y - target.y, f.x - target.x);
    const mark = { x: target.x, y: target.y };
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI]) {
      const at = { x: mark.x + Math.cos(from + turn) * m, y: mark.y + Math.sin(from + turn) * m };
      if (this.host.isFree(at, 0.3) && this.host.blocked(mark, at) === null) return at;
    }
    return mark;
  }
}

const unit = (v: Vec2): Vec2 => {
  const d = len(v) || 1;
  return { x: v.x / d, y: v.y / d };
};
