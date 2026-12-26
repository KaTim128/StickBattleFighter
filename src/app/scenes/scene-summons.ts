import type { AbilityPayload, SummonSpec } from '../../abilities/ability-def';
import type { FighterDef } from '../../data/fighters/fighter-def';
import { FINISHER_DELAY_S, FINISHER_MAX_S, FINISHER_MIN_S, finisherFor } from '../../data/finishers/finishers';
import { FighterEntity } from './fighter-entity';
import { SpiritMinds } from './spirit-minds';

type Vec2 = { x: number; y: number };

/** What the summons need from the fight scene. */
export interface SummonHost {
  /** The resolved fighter for a character id (the summon's own data: look, stats, moves). */
  loadDef(characterId: string): FighterDef;
  /** Every playable fighter in the roster (ids), for a summon drawn from it. */
  rosterIds(): readonly string[];
  /** Give a new fighter a body and a view in the arena; remove them again. */
  attach(f: FighterEntity): void;
  detach(f: FighterEntity): void;
  /** Fraction 0..1 along a segment where a wall, door or furniture blocks it, or null. */
  blocked(from: Vec2, to: Vec2): number | null;
  /** True if a body of this radius can stand here (not inside walls or furniture, inside the arena). */
  isFree(at: Vec2, radiusM: number): boolean;
  fighters(): readonly FighterEntity[];
  /** The arena's width and height in metres. */
  arenaSize(): { w: number; h: number };
  /** One simulation step of a fighter under the shared rules (attacks, movement, physics). */
  step(f: FighterEntity, stepS: number, move: Vec2): void;
  /** Press the fighter's attack button (it starts or continues its combo). */
  attack(f: FighterEntity, heavy?: boolean): void;
  /** Cast one of a minion's own abilities at a spot (Ink Clone's arrows, the ink monster's slam and breath); true if it started. */
  cast(f: FighterEntity, slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult', at: Vec2): boolean;
  /** A minion fell or ran out of time: whatever it was still doing (a breath, a slam's warning) stops at once. */
  stopAbilities(f: FighterEntity): void;
  /** A minion rose (dust and a sound) or crumbled away. */
  risen(f: FighterEntity): void;
  /** Magix's rabbit goes off: hurt and push everyone close, with confetti. */
  burst(f: FighterEntity, spec: NonNullable<SummonSpec['rabbit']>): void;
  /** Magix's rabbit was knocked out before its fuse ran down: it pops harmlessly (no damage, no push). */
  defuse(f: FighterEntity, spec: NonNullable<SummonSpec['rabbit']>): void;
  /** A minion's blow on an enemy, credited to its summoner (a pounce's tackle and bite). */
  strike(f: FighterEntity, target: FighterEntity, payload: AbilityPayload, dir: Vec2): void;
  random(): number;
  /** The next step of the way round walls and furniture from a fighter toward a target, or null when the straight line is clear (Zombie Survival's hunters). */
  route(f: FighterEntity, to: Vec2, stepS: number): Vec2 | null;
  /** True once the match is decided. */
  fightOver(): boolean;
  /** Add to a fighter's movement for this step: a shove with no flinch. */
  nudge(f: FighterEntity, velocity: Vec2): void;
  /** Spirit light where a tribal warrior appears or leaves. */
  spirit(f: FighterEntity, leaving: boolean): void;
}

/** A tribal warrior fades in over this long. */
export const SPIRIT_IN_S = 0.35;
/** The angle each of a pair stands off the straight line to their mark, so they come at it from two sides. */
const FLANK_RAD = 0.95;

/** A KO'd or expired minion crumbles for this long, then is gone. */
const CRUMBLE_S = 1.6;
/** One whose time ran out only fades (it is not knocked out): gone after this long. */
const FADE_S = 0.9;
/** How far a minion looks for an enemy, and how close it stays to its summoner otherwise. */
const SIGHT_M = 12;
const FOLLOW_M = 2.4;
/** Minions raised together at random spots stand at least this far apart. */
const SPREAD_M = 4;

/**
 * Summoned minions (Undead Army and Death's Dominion, owner 12/11/2026): real fighters on their
 * summoner's team, run by the shared combat engine (INV-5), so they move, attack, get hit, fall and
 * crumble exactly like everyone else. Each has its own simple AI: go for the nearest enemy in
 * sight and attack in reach, otherwise stay near the summoner. They never appear inside walls or
 * furniture, crumble when their time is up, and a summoner never has more than `maxAlive` (a
 * summon past the cap is refused, B5).
 */
export class SceneSummons {
  readonly list: FighterEntity[] = [];
  private made = 0;

  private readonly minds: SpiritMinds;

  constructor(private readonly host: SummonHost) {
    this.minds = new SpiritMinds(host);
  }

  /** How many more of `owner`'s minions may stand now (the cap counts the living, not the crumbling). */
  room(owner: FighterEntity, spec: SummonSpec): number {
    // The cap is per kind of minion: Inkmaster's clone and his monster do not take each other's place.
    const kinds = spec.variants ?? [spec.character];
    // A tagged summon (Soul Drain's skeletons) has its own cap, so it can never block the ultimate's.
    const alive = this.list.filter(
      (m) =>
        m.summon?.owner === owner &&
        !m.combatant.isKo &&
        (spec.tag ? m.summon.tag === spec.tag : !m.summon.tag && kinds.includes(m.def.id)),
    ).length;
    return Math.max(0, spec.maxAlive - alive);
  }

  /**
   * Raise up to `spec.count` minions around `owner`, or in a fan in front of its nearest enemy
   * (`near: 'enemy'`). Returns how many appeared (some spots may be blocked).
   */
  spawn(owner: FighterEntity, spec: SummonSpec): number {
    // A variant is chosen once, here, and stays that summon's weapon for its whole life (Ink Clone).
    const pool = spec.fromRoster ? this.host.rosterIds().filter((id) => id !== owner.def.id) : spec.variants;
    const character = pool?.length
      ? (pool[Math.floor(this.host.random() * pool.length)] ?? spec.character)
      : spec.character;
    const def = this.host.loadDef(character);
    const defs = spec.squad?.map((id) => this.host.loadDef(id));
    const radius = def.body.footRadiusM;
    const enemy = spec.near === 'enemy' ? this.nearestEnemy(owner, Number.POSITIVE_INFINITY) : null;
    let raised = 0;
    const placed: Vec2[] = [];
    // Never above the cap: a summon with four standing raises none, with three it raises one (B5).
    const allowed = Math.min(spec.count, this.room(owner, spec));
    for (let i = 0; i < allowed; i++) {
      const spot =
        spec.near === 'random'
          ? this.spotAnywhere(radius, placed)
          : spec.near === 'sides'
            ? (this.spotBeside(owner, radius, i) ?? this.spotNear(owner, radius, i, spec.count))
            : enemy
              ? this.spotInFront(enemy, radius, i, spec.count, placed, spec.apartM ?? 0)
              : this.spotNear(owner, radius, i, spec.count);
      if (!spot) continue;
      placed.push(spot);
      const f = new FighterEntity(`${owner.name}-summon-${++this.made}`, defs?.[i % defs.length] ?? def, spot, false);
      f.team = owner.team;
      if (spec.ward) owner.combatant.ward?.reinforce(spec.ward);
      f.summon = {
        owner,
        leftS: spec.lifeS,
        persistent: spec.persistent === true,
        ...(spec.tag ? { tag: spec.tag } : {}),
        ...(spec.apartM ? { apartM: spec.apartM } : {}),
        rabbit: spec.rabbit,
        fuseS: null,
        burst: false,
        ...(spec.pounce ? { pounce: spec.pounce } : {}),
        ...(spec.crawl ? { crawl: spec.crawl } : {}),
        ...(spec.spear ? { spear: spec.spear, ageS: 0 } : {}),
        ...(spec.spirit ? { spirit: spec.spirit, ageS: 0 } : {}),
      };
      // Raised by an enemy: they face it; otherwise they face where the summoner looks.
      if (enemy) f.faceToward(enemy.x - spot.x, enemy.y - spot.y);
      else f.faceToward(owner.aim.x, owner.aim.y);
      this.host.attach(f);
      this.list.push(f);
      if (spec.spirit) {
        if (spec.spirit.kind === 'avatar') f.combatant.sheltered = true;
      } else this.host.risen(f);
      if (spec.spear || spec.spirit) this.host.spirit(f, false);
      raised++;
    }
    return raised;
  }

  /**
   * A hunting zombie of Zombie Survival (owner, 09/12/2026): a real fighter of `owner`'s team set down at `spot` that stays until it is knocked out (owner, 22/12/2026: no lifetime on any difficulty). It runs on the same
   * shared engine as every minion, and goes for the nearest enemy anywhere on the map.
   */
  spawnHunter(
    owner: FighterEntity,
    character: string,
    spot: Vec2,
    tune?: (def: FighterDef) => FighterDef,
  ): FighterEntity {
    const plain = this.host.loadDef(character);
    const def = tune ? tune(plain) : plain;
    const f = new FighterEntity(`zombie-${++this.made}`, def, spot, false);
    f.team = owner.team;
    f.summon = { owner, leftS: null, persistent: true, hunt: true, fuseS: null, burst: false };
    this.host.attach(f);
    this.list.push(f);
    this.host.risen(f);
    return f;
  }

  /** A random free spot anywhere in the arena (Soul Drain), clear of fighters, walls and furniture. */
  private spotAnywhere(radius: number, apart: readonly Vec2[] = []): Vec2 | null {
    const size = this.host.arenaSize();
    // Minions raised by one cast stand well apart (Zombie Swarm: they come at the enemy from different directions); if the map is too crowded for that the spacing relaxes.
    for (let attempt = 0; attempt < 48; attempt++) {
      const gap = attempt < 32 ? SPREAD_M : attempt < 40 ? SPREAD_M / 2 : 0;
      const at = {
        x: radius + this.host.random() * (size.w - 2 * radius),
        y: radius + this.host.random() * (size.h - 2 * radius),
      };
      const crowded = this.host
        .fighters()
        .some((o) => !o.combatant.isKo && Math.hypot(o.x - at.x, o.y - at.y) < o.def.body.footRadiusM + radius + 0.3);
      if (apart.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < gap)) continue;
      if (!crowded && this.host.isFree(at, radius)) return at;
    }
    return null;
  }

  /** One side of the summoner or the other (`i` even: its left), a step out, never inside anything. */
  private spotBeside(owner: FighterEntity, radius: number, i: number): Vec2 | null {
    const aim = Math.atan2(owner.aim.y, owner.aim.x);
    const side = i % 2 === 0 ? -1 : 1;
    for (const turn of [Math.PI / 2, Math.PI / 3, (2 * Math.PI) / 3]) {
      const a = aim + side * turn;
      const at = { x: owner.x + Math.cos(a) * 1.15, y: owner.y + Math.sin(a) * 1.15 };
      if (this.host.blocked({ x: owner.x, y: owner.y }, at) === null && this.host.isFree(at, radius)) return at;
    }
    return null;
  }

  /** A free spot in a ring around the summoner, in front first, never inside walls or furniture. */
  private spotNear(owner: FighterEntity, radius: number, i: number, n: number): Vec2 | null {
    const base = Math.atan2(owner.aim.y, owner.aim.x);
    for (let attempt = 0; attempt < 8; attempt++) {
      const a = base + (((i - (n - 1) / 2) * 0.9 + attempt * 2.4) % (Math.PI * 2));
      const want = 1.4 + (attempt % 3) * 0.4;
      const end = { x: owner.x + Math.cos(a) * want, y: owner.y + Math.sin(a) * want };
      const block = this.host.blocked({ x: owner.x, y: owner.y }, end);
      const d = block === null ? want : want * block - radius - 0.1;
      if (d < radius + 0.5) continue;
      const at = { x: owner.x + Math.cos(a) * d, y: owner.y + Math.sin(a) * d };
      const crowded = this.host
        .fighters()
        .some((o) => !o.combatant.isKo && Math.hypot(o.x - at.x, o.y - at.y) < o.def.body.footRadiusM + radius + 0.05);
      if (!crowded && this.host.isFree(at, radius)) return at;
    }
    return null;
  }

  /**
   * A free spot in front of `centre`, the way it faces (owner, 13/11/2026: "spawn further away from
   * the opponent, in front of it instead of surrounding it"): the minions stand in a fan 2.6–3.6 m
   * ahead of it, in sight of it (not through a wall), inside the map; if the front is blocked the
   * fan widens toward its sides, never behind it.
   */
  private spotInFront(
    centre: FighterEntity,
    radius: number,
    i: number,
    n: number,
    placed: readonly Vec2[],
    apartM: number,
  ): Vec2 | null {
    const base = Math.atan2(centre.aim.y, centre.aim.x);
    const slot = i - (n - 1) / 2; // -1.5 .. 1.5 for four
    const fan = apartM > 0 ? 2.9 / Math.max(1, n - 1) : 0.38;
    // Those told to rise apart take turns nearer and farther out, and settle for less room only when the map leaves no better spot.
    const tries = apartM > 0 ? 40 : 14;
    for (let attempt = 0; attempt < tries; attempt++) {
      const wander = Math.min(2.2, 0.5 + attempt * 0.12);
      const spread = fan * slot + (attempt === 0 ? 0 : (this.host.random() - 0.5) * wander);
      const a = base + Math.max(-1.45, Math.min(1.45, spread));
      const want = apartM > 0 ? (i % 2 ? 5 : 3.2) + this.host.random() * 0.9 : 2.6 + this.host.random() * 1.0;
      const end = { x: centre.x + Math.cos(a) * want, y: centre.y + Math.sin(a) * want };
      const block = this.host.blocked({ x: centre.x, y: centre.y }, end);
      const d = block === null ? want : want * block - radius - 0.1;
      if (d < 1.8) continue;
      const at = { x: centre.x + Math.cos(a) * d, y: centre.y + Math.sin(a) * d };
      const room = apartM * (attempt < tries * 0.7 ? 1 : 0.5);
      if (placed.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < room)) continue;
      const crowded = this.host
        .fighters()
        .some((o) => !o.combatant.isKo && Math.hypot(o.x - at.x, o.y - at.y) < o.def.body.footRadiusM + radius + 0.05);
      if (!crowded && this.host.isFree(at, radius)) return at;
    }
    return null;
  }

  private nearestEnemy(f: FighterEntity, within: number): FighterEntity | null {
    let target: FighterEntity | null = null;
    let best = within;
    for (const o of this.host.fighters()) {
      if (o.team === f.team || o.combatant.isKo || o.summon) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d < best) {
        best = d;
        target = o;
      }
    }
    return target;
  }

  /** One step: lifetimes, crumbling, and each minion's AI. */
  update(stepS: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]!;
      const s = f.summon!;
      if (s.leftS !== null) s.leftS -= stepS;
      if (s.spirit) s.ageS = (s.ageS ?? 0) + stepS;
      if (s.spear) {
        // Gone at once, not faded, when the one who called them falls or the fight is decided.
        if (s.owner.combatant.isKo || this.host.fightOver()) {
          this.remove(i);
          continue;
        }
        s.ageS = (s.ageS ?? 0) + stepS;
        if (!f.combatant.isKo && s.leftS !== null && s.leftS <= 0) this.host.spirit(f, true);
        this.shoveOn(s, stepS);
      }
      // Time's up, or its summoner fell (unless it stays until killed): it crumbles.
      const expired = s.leftS !== null && s.leftS <= 0;
      // The rabbit goes off when its fuse runs out or its time is up. Whoever knocks it out first defuses it: it pops harmlessly (owner, 17/12/2026).
      if (s.rabbit && !s.burst && (f.combatant.isKo || expired || (s.fuseS !== null && s.fuseS <= 0))) {
        s.burst = true;
        if (f.combatant.isKo) this.host.defuse(f, s.rabbit);
        else {
          this.host.burst(f, s.rabbit);
          f.combatant.expire(); // it is gone in the burst
        }
      }
      if (!f.combatant.isKo && (expired || (!s.persistent && s.owner.combatant.isKo))) f.combatant.expire();
      if (f.combatant.isKo) {
        this.host.stopAbilities(f);
        this.host.step(f, stepS, { x: 0, y: 0 });
        if (f.combatant.koAge >= (f.combatant.expired ? FADE_S : this.crumbleS(f))) {
          this.host.detach(f);
          this.list.splice(i, 1);
        }
        continue;
      }
      this.think(f, stepS);
    }
  }

  private remove(i: number): void {
    const f = this.list[i]!;
    this.host.stopAbilities(f);
    this.host.spirit(f, true);
    this.host.detach(f);
    this.list.splice(i, 1);
  }

  /** A warrior's poke landed: now and then it shoves the one it hit a little. */
  poked(f: FighterEntity, target: FighterEntity): void {
    const s = f.summon;
    const spec = s?.spear;
    if (!s || !spec || this.host.random() >= spec.shoveChance) return;
    const dx = target.x - f.x;
    const dy = target.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    s.push = { targetId: target.name, x: (dx / d) * spec.shoveMps, y: (dy / d) * spec.shoveMps, leftS: spec.shoveS };
  }

  private shoveOn(s: NonNullable<FighterEntity['summon']>, stepS: number): void {
    const push = s.push;
    if (!push) return;
    const target = this.host.fighters().find((o) => o.name === push.targetId);
    if (target && !target.combatant.isKo) this.host.nudge(target, { x: push.x, y: push.y });
    push.leftS -= stepS;
    if (push.leftS <= 0) s.push = undefined;
  }

  /**
   * A tribal warrior: it picks a mark (the nearest, unless its partner has that one and another is about as near), walks to a spot a spear's length
   * from it on its own side, steps back if crowded, and pokes with a rest between.
   */
  private thinkSpear(f: FighterEntity, stepS: number): void {
    const s = f.summon!;
    const c = f.combatant;
    const still = { x: 0, y: 0 };
    const partners = this.list.filter(
      (o) => o !== f && o.summon?.owner === s.owner && o.summon.spear && !o.combatant.isKo,
    );
    const taken = new Set(partners.map((o) => o.summon!.markId));
    let target: FighterEntity | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const o of this.host.fighters()) {
      if (o.team === f.team || o.combatant.isKo || o.combatant.sheltered) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      const score = d + (taken.has(o.name) ? 3 : 0) + (o.summon ? 1.5 : 0) - (o.name === s.markId ? 0.5 : 0);
      if (d < Math.min(SIGHT_M, c.sightM) && score < best) {
        best = score;
        target = o;
      }
    }
    if (c.blinded) target = null;
    s.markId = target?.name;
    let move: Vec2 = still;
    if (!target) {
      const dx = s.owner.x - f.x;
      const dy = s.owner.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d > FOLLOW_M) move = { x: (dx / d) * 0.7, y: (dy / d) * 0.7 };
      this.host.step(f, stepS, move);
      return;
    }
    const dx = target.x - f.x;
    const dy = target.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    const poke = f.def.moves[f.def.starters.tap ?? ''];
    const reach = (poke?.reachM ?? 1.4) + target.def.body.footRadiusM;
    const busy = f.combo.attack !== null;
    if (c.canAct && !busy) f.faceToward(dx, dy);
    // Its own side of the line from the summoner to the mark: the first of a pair to the left, the second to the right.
    const sameMark = partners.find((o) => o.summon!.markId === target.name);
    const side = sameMark && sameMark.name < f.name ? 1 : -1;
    const from = Math.atan2(s.owner.y - target.y, s.owner.x - target.x) + side * FLANK_RAD;
    const want = reach * 0.85;
    const spot = { x: target.x + Math.cos(from) * want, y: target.y + Math.sin(from) * want };
    const gx = spot.x - f.x;
    const gy = spot.y - f.y;
    const gap = Math.hypot(gx, gy);
    if (d < want * 0.65) move = { x: -dx / d, y: -dy / d };
    else if (d > reach * 0.95) {
      const way = this.host.route(f, gap > 0.3 ? spot : target, stepS);
      const wx = (way ? way.x : spot.x) - f.x;
      const wy = (way ? way.y : spot.y) - f.y;
      const wd = Math.hypot(wx, wy) || 1;
      move = { x: wx / wd, y: wy / wd };
    } else if (gap > 0.45 && f.attackCooldownS > 0) move = { x: (gx / gap) * 0.5, y: (gy / gap) * 0.5 };
    // Never standing in one another.
    for (const o of partners) {
      const ox = f.x - o.x;
      const oy = f.y - o.y;
      const od = Math.hypot(ox, oy) || 1;
      if (od < 0.8) move = { x: move.x + (ox / od) * 0.6, y: move.y + (oy / od) * 0.6 };
    }
    if (d <= reach && c.state === 'free' && !busy && f.attackCooldownS === 0) {
      this.host.attack(f);
      f.attackCooldownS = s.spear!.restS * (0.85 + this.host.random() * 0.3);
    }
    this.host.step(f, stepS, move);
  }

  /** How long a knocked-out minion stays: long enough for the finisher of whoever put it down to play out. */
  private crumbleS(f: FighterEntity): number {
    const setting = f.finisher ? finisherFor(f.finisher) : null;
    if (!setting) return CRUMBLE_S;
    const durationS = Math.min(FINISHER_MAX_S, Math.max(FINISHER_MIN_S, setting.durationS));
    return Math.max(CRUMBLE_S, FINISHER_DELAY_S + durationS + 0.2);
  }

  /** Go for the nearest enemy in sight and attack in reach; otherwise stay by the summoner. */
  private think(f: FighterEntity, stepS: number): void {
    const owner = f.summon!.owner;
    if (f.summon!.rabbit) {
      this.thinkRabbit(f, stepS);
      return;
    }
    if (f.summon!.spear) {
      this.thinkSpear(f, stepS);
      return;
    }
    if (f.summon!.spirit) {
      this.minds.think(f, f.summon!.spirit, stepS);
      return;
    }
    if (this.thinkRoutine(f, stepS)) return;
    let target: FighterEntity | null = null;
    const hunting = f.summon!.hunt === true;
    let best = Math.min(hunting ? Number.POSITIVE_INFINITY : SIGHT_M, f.combatant.sightM); // in the dark: only what is close
    for (const o of this.host.fighters()) {
      if (o.team === f.team || o.combatant.isKo) continue;
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d < best) {
        best = d;
        target = o;
      }
    }
    const c = f.combatant;
    let move: Vec2 = { x: 0, y: 0 };
    if (c.blinded) target = null; // blinded: it cannot find anyone
    if (target) {
      const dx = target.x - f.x;
      const dy = target.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const opener = f.def.moves[f.def.starters.tap ?? ''];
      const reach = (opener?.reachM ?? 0.8) + target.def.body.footRadiusM + f.def.body.footRadiusM * 0.5;
      const busy = f.combo.attack !== null || (f.caster?.cast ?? null) !== null;
      if (c.canAct && !busy) f.faceToward(dx, dy);
      // Its own abilities first (an archer's arrows, the monster's slam and breath): each only in its useful range.
      if (f.caster && c.canAct && !busy && this.useAbility(f, target, d)) {
        this.host.step(f, stepS, { x: 0, y: 0 });
        return;
      }
      // A minion with no melee at all (the bow clone) keeps its distance and shoots.
      if (!opener && f.caster) {
        const want = Math.min(7, f.caster.def('a1').aimRangeM * 0.7);
        if (d < want * 0.55) move = { x: -dx / d, y: -dy / d };
        else if (d > want * 1.15) move = { x: (dx / d) * 0.8, y: (dy / d) * 0.8 };
      } else if (d > reach) {
        // A hunter finds its way round walls and furniture; the others walk straight at the target.
        const way = hunting ? this.host.route(f, target, stepS) : null;
        const wx = (way ? way.x : target.x) - f.x;
        const wy = (way ? way.y : target.y) - f.y;
        const wd = Math.hypot(wx, wy) || 1;
        move = { x: wx / wd, y: wy / wd };
      } else if (!opener) move = { x: 0, y: 0 };
      else if (c.state === 'free' && !f.combo.attack && f.attackCooldownS === 0) {
        // A minion with a heavy move (the ink monster's bite) uses it now and then, like a player would.
        this.host.attack(f, f.def.starters.heavy !== undefined && this.host.random() < 0.4);
        f.attackCooldownS = f.def.ai.attackEveryS * (0.8 + this.host.random() * 0.4);
      }
    } else if (!hunting) {
      const dx = owner.x - f.x;
      const dy = owner.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d > FOLLOW_M) move = { x: (dx / d) * 0.7, y: (dy / d) * 0.7 };
    }
    this.host.step(f, stepS, this.apart(f, move));
  }

  /** The same way to go, bent away from others of its band that stand too near. */
  private apart(f: FighterEntity, move: Vec2): Vec2 {
    // Half of what they rose with: six of them still fit round one enemy.
    const roomM = (f.summon!.apartM ?? 0) / 2;
    if (roomM <= 0 || f.combo.attack) return move;
    let { x, y } = move;
    for (const o of this.list) {
      if (o === f || o.summon!.owner !== f.summon!.owner || o.combatant.isKo) continue;
      const dx = f.x - o.x;
      const dy = f.y - o.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d >= roomM) continue;
      const push = (1 - d / roomM) * 0.9;
      x += (dx / d) * push;
      y += (dy / d) * push;
    }
    const size = Math.hypot(x, y);
    return size > 1 ? { x: x / size, y: y / size } : { x, y };
  }

  /**
   * Half Dead's own routine: flung at the nearest enemy, then (if it touched nobody) crawling after it, then clinging on, rooting and biting it, or dying
   * and fading when it never catches anyone. It never touches `leftS` except to end early.
   */
  private thinkCrawl(f: FighterEntity, stepS: number): boolean {
    const s = f.summon!;
    const cw = s.crawl!;
    const c = f.combatant;
    const still = { x: 0, y: 0 };
    const owner = s.owner;
    f.minionPose = null;
    if (!s.ai) {
      const foe = this.nearestEnemy(f, SIGHT_M * 2);
      const dx = foe ? foe.x - f.x : owner.aim.x;
      const dy = foe ? foe.y - f.y : owner.aim.y;
      const d = Math.hypot(dx, dy) || 1;
      const run = foe ? Math.min(d + 0.5, cw.flightRangeM) : cw.flightRangeM;
      f.leapDir = { x: dx / d, y: dy / d };
      f.faceToward(dx, dy);
      f.driveVelocity = { x: (dx / d) * (run / cw.flightS), y: (dy / d) * (run / cw.flightS) };
      s.ai = { phase: 'fly', t: cw.flightS, n: 0, hp: c.hp };
    }
    const ai = s.ai;
    ai.t -= stepS;
    const contact = (): FighterEntity | null => {
      for (const o of this.host.fighters()) {
        if (o.team === f.team || o.combatant.isKo) continue;
        if (Math.hypot(o.x - f.x, o.y - f.y) <= f.def.body.footRadiusM + o.def.body.footRadiusM + cw.reachM) return o;
      }
      return null;
    };
    const cling = (o: FighterEntity): void => {
      const dx = f.x - o.x;
      const dy = f.y - o.y;
      const d = Math.hypot(dx, dy) || 1;
      const hold = (o.def.body.footRadiusM + f.def.body.footRadiusM) * 0.7;
      ai.phase = 'cling';
      ai.t = cw.attachS;
      ai.targetId = o.name;
      ai.offX = (dx / d) * hold;
      ai.offY = (dy / d) * hold;
      ai.bite = 0.2;
      f.driveVelocity = null;
      f.abilityLift = 0;
    };
    if (ai.phase === 'cling') {
      const o = this.host.fighters().find((x) => x.name === ai.targetId);
      if (!o || o.combatant.isKo || !c.canAct || ai.t <= 0) {
        c.expire();
        return true;
      }
      f.placeAt({ x: o.x + (ai.offX ?? 0), y: o.y + (ai.offY ?? 0) });
      f.faceToward(o.x - f.x, o.y - f.y);
      f.abilityLift = 0.45;
      f.minionPose = 'gnaw';
      // Held where it stands: no walking, jumping or dodging while the zombie hangs on.
      o.combatant.trapLegs(0.2);
      ai.bite = (ai.bite ?? 0) - stepS;
      if (ai.bite <= 0) {
        ai.bite += cw.biteEveryS;
        const dx = o.x - f.x;
        const dy = o.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        this.host.strike(f, o, cw.bite, { x: dx / d, y: dy / d });
      }
      this.host.step(f, stepS, still);
      return true;
    }
    if (!c.canAct && ai.phase === 'crawl') {
      this.host.step(f, stepS, still);
      return true;
    }
    if (ai.phase === 'fly') {
      f.minionPose = 'fling';
      const k = 1 - Math.max(0, ai.t) / cw.flightS;
      f.abilityLift = Math.sin(Math.PI * Math.min(1, k)) * 1.1;
      const o = contact();
      if (o) {
        const dx = o.x - f.x;
        const dy = o.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        this.host.strike(f, o, cw.hit, { x: dx / d, y: dy / d });
        cling(o);
      } else if (ai.t <= 0) {
        f.driveVelocity = null;
        f.abilityLift = 0;
        ai.phase = 'crawl';
        ai.t = cw.crawlS;
      }
      this.host.step(f, stepS, still);
      return true;
    }
    // Crawling: slowly at whoever is nearest, clinging on at the first touch; dead and faded when the time is up.
    f.minionPose = 'crawl';
    const o = contact();
    if (o) {
      cling(o);
      this.host.step(f, stepS, still);
      return true;
    }
    if (ai.t <= 0) {
      c.expire();
      return true;
    }
    const foe = this.nearestEnemy(f, Number.POSITIVE_INFINITY);
    let move = still;
    if (foe) {
      const dx = foe.x - f.x;
      const dy = foe.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.faceToward(dx, dy);
      move = { x: dx / d, y: dy / d };
    }
    this.host.step(f, stepS, move);
    return true;
  }

  /**
   * Gutrot's pouncer's own routine (Ripper Pouncer's crouch, pounce, tackle and bite). Returns
   * true when the routine took this step; false lets the ordinary minion AI run (a pouncer out of pounces). A routine
   * never touches `leftS`: nothing a minion does resets or extends its time.
   */
  private thinkRoutine(f: FighterEntity, stepS: number): boolean {
    const s = f.summon!;
    if (s.crawl) return this.thinkCrawl(f, stepS);
    if (!s.pounce) return false;
    const c = f.combatant;
    f.minionPose = null;
    f.pounceLane = null;
    if (!c.canAct) {
      // Interrupted (hit down, stunned): the routine starts over from the walk; the minion's time keeps running.
      s.ai = undefined;
      f.driveVelocity = null;
      f.abilityLift = 0;
      return false;
    }
    if (!s.ai) s.ai = { phase: 'walk', t: 0, n: 0, hp: c.hp };
    const ai = s.ai;
    const target = c.blinded ? null : this.nearestEnemy(f, Math.min(SIGHT_M * 1.5, c.sightM));
    if (!target) return false;
    const dx = target.x - f.x;
    const dy = target.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    const still = { x: 0, y: 0 };
    const p = s.pounce;
    ai.t -= stepS;
    switch (ai.phase) {
      case 'walk':
        if (ai.n >= p.maxPounces) return false;
        if (d > p.leapRangeM) return false;
        ai.phase = 'crouch';
        ai.t = p.crouchS;
        return true;
      case 'crouch': {
        f.faceToward(dx, dy);
        f.minionPose = 'crouch';
        // The warning lane: where the leap will carry it (the same run the leap sets below), filling in as the crouch ends.
        const lane = Math.min(d + 0.4, p.leapRangeM * 1.15);
        f.pounceLane = { toX: f.x + (dx / d) * lane, toY: f.y + (dy / d) * lane, k: 1 - Math.max(0, ai.t) / p.crouchS };
        this.host.step(f, stepS, still);
        if (ai.t <= 0) {
          ai.phase = 'leap';
          ai.t = p.leapS;
          ai.n++;
          // The leap carries it the whole way (and a little past): one fixed direction, set now.
          const run = Math.min(d + 0.4, p.leapRangeM * 1.15);
          const v = run / p.leapS;
          f.leapDir = { x: dx / d, y: dy / d };
          f.driveVelocity = { x: (dx / d) * v, y: (dy / d) * v };
        }
        return true;
      }
      case 'leap': {
        f.minionPose = 'leap';
        const k = 1 - Math.max(0, ai.t) / p.leapS;
        f.abilityLift = Math.sin(Math.PI * Math.min(1, k)) * 0.9;
        const touching = d <= f.def.body.footRadiusM + target.def.body.footRadiusM + 0.25;
        if (touching || ai.t <= 0) {
          f.driveVelocity = null;
          f.abilityLift = 0;
          if (touching) {
            this.host.strike(f, target, p.tackle, f.leapDir ?? { x: dx / d, y: dy / d });
            ai.phase = 'cling';
            ai.t = p.biteS;
          } else {
            ai.phase = 'rest';
            ai.t = p.restS;
          }
        }
        this.host.step(f, stepS, still);
        return true;
      }
      case 'cling': {
        f.faceToward(dx, dy);
        f.minionPose = 'bite';
        // The bite lands in the middle of the cling, once.
        if (ai.t <= p.biteS / 2 && ai.hp >= 0) {
          ai.hp = -1;
          this.host.strike(f, target, p.bite, { x: dx / d, y: dy / d });
        }
        this.host.step(f, stepS, still);
        if (ai.t <= 0) {
          ai.hp = c.hp;
          ai.phase = 'rest';
          ai.t = p.restS;
        }
        return true;
      }
      default:
        // rest
        f.minionPose = null;
        this.host.step(f, stepS, still);
        if (ai.t <= 0) ai.phase = 'walk';
        return true;
    }
  }

  /** The rabbit hops at the nearest opponent; within its arming range a short fuse begins, and the burst is up to `update`. */
  private thinkRabbit(f: FighterEntity, stepS: number): void {
    const s = f.summon!;
    const spec = s.rabbit!;
    const target = this.nearestEnemy(f, Number.POSITIVE_INFINITY);
    let move: Vec2 = { x: 0, y: 0 };
    if (target) {
      const dx = target.x - f.x;
      const dy = target.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      if (f.combatant.canAct) f.faceToward(dx, dy);
      move = { x: dx / d, y: dy / d };
      if (s.fuseS === null && d <= spec.armRangeM + target.def.body.footRadiusM) s.fuseS = spec.fuseS;
    }
    if (s.fuseS !== null) s.fuseS -= stepS;
    this.host.step(f, stepS, move);
  }

  /** Try the minion's abilities, nearest-range first; true if one started. */
  private useAbility(f: FighterEntity, target: FighterEntity, d: number): boolean {
    const caster = f.caster;
    if (!caster) return false;
    for (const slot of ['ult', 'a1', 'a2', 'a3', 'a4'] as const) {
      const def = caster.def(slot);
      if (def.id.startsWith('dormant-')) continue;
      const minM = def.delivery.type === 'beam' ? 2.6 : 0;
      const maxM = def.delivery.type === 'nova' ? def.delivery.radiusM + 0.6 : def.aimRangeM;
      if (d < minM || d > maxM) continue;
      if (this.host.cast(f, slot, { x: target.x, y: target.y })) return true;
    }
    return false;
  }

  /** Its summoner's barrier was broken: everything he had called fades away where it stands. */
  dispelOwnedBy(owner: FighterEntity): number {
    let gone = 0;
    for (const f of this.list) {
      if (f.summon?.owner !== owner || f.combatant.isKo) continue;
      this.host.stopAbilities(f);
      this.host.spirit(f, true);
      f.combatant.expire();
      gone++;
    }
    return gone;
  }

  /** What `owner` has called that is still standing. */
  standing(owner: FighterEntity): FighterEntity[] {
    return this.list.filter((f) => f.summon?.owner === owner && !f.combatant.isKo);
  }

  /** Sends `owner`'s Monkey King the way he faces (or at `at`); the spot he was sent to, or null when he was told only just now. */
  order(owner: FighterEntity, at?: Vec2): Vec2 | null {
    const king = this.standing(owner).find((f) => f.summon?.spirit?.kind === 'king');
    return king ? this.minds.send(king, at ? { x: at.x - owner.x, y: at.y - owner.y } : owner.aim) : null;
  }

  /** The bodyguard that takes a close blow meant for `target`, if one does. */
  coverFor(target: FighterEntity, from: Vec2): FighterEntity | null {
    return this.minds.coverFor(target, from, this.list);
  }

  /** Everything this fighter raised is gone at once (it left the arena, Open Zone character switch). */
  clearOwnedBy(owner: FighterEntity): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]!;
      if (f.summon?.owner !== owner) continue;
      this.host.detach(f);
      this.list.splice(i, 1);
    }
  }

  /** Everyone gone at once (scene exit). */
  clear(): void {
    for (const f of this.list) this.host.detach(f);
    this.list.length = 0;
  }
}
