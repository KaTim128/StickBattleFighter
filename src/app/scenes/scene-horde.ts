import type { FighterDef } from '../../data/fighters/fighter-def';
import {
  HordeDirector,
  type HordePhase,
  type HordeTuning,
  type RunLength,
  type ZombieKind,
} from '../../modes/survival/waves';
import type { FighterEntity } from './fighter-entity';

type Vec2 = { x: number; y: number };

/** What the horde needs from the fight scene. */
export interface HordeHost {
  readonly player: FighterEntity;
  /** Set a hunting zombie of this kind down at a spot. */
  spawn(kind: ZombieKind, at: Vec2): FighterEntity;
  isFree(at: Vec2, radiusM: number): boolean;
  arenaSize(): { w: number; h: number };
  random(): number;
  /** Whether a spot is inside what the player can see. */
  onScreen(at: Vec2): boolean;
  /** The player was healed by the second wind between waves. */
  secondWind(): void;
}

/** Zombies never appear closer to the player than this, even out of sight. */
export const SPAWN_MIN_M = 6;
/** Health the player gets back when a wave is cleared (a share of the maximum). */
export const SECOND_WIND = 0.3;
/** A zombie of this Difficulty: more health and a harder hit (Normal and below are unchanged). */
export function tuneZombie(def: FighterDef, t: HordeTuning): FighterDef {
  const c = t.control;
  if (t.hp === 1 && t.power === 1 && !c) return def;
  return {
    ...def,
    stats: {
      ...def.stats,
      maxHp: Math.round(def.stats.maxHp * t.hp),
      power: def.stats.power * t.power,
      ...(c
        ? {
            knockbackResistance: 1 - (1 - def.stats.knockbackResistance) * c.knockbackTaken,
            steady: { stunTaken: c.stunTaken, knockdownGapS: c.knockdownGapS },
          }
        : {}),
    },
  };
}

/** Zombie names by kind (the character ids). */
export const ZOMBIE_CHARACTER: Readonly<Record<ZombieKind, string>> = {
  walker: 'zombie-walker',
  runner: 'zombie-runner',
  brute: 'zombie-brute',
};

/** What the HUD shows. */
export interface HordeHudState {
  readonly phase: HordePhase;
  readonly wave: number;
  /** `null` in Endless. */
  readonly finalWave: number | null;
  readonly kills: number;
  /** Zombies left to put down this wave (alive plus still to come). */
  readonly remaining: number;
  /** Seconds before the next wave (calm phase). */
  readonly calmS: number;
  /** A wave was just cleared and the next has not begun. */
  readonly cleared: boolean;
}

/**
 * Zombie Survival's wave runner (owner, 09/12/2026): feeds the shared fight scene the zombies the `HordeDirector` asks for, keeps count of the ones alive and the ones put
 * down, and ends the run when the player falls. Every zombie is an ordinary fighter on the opponent team (the scene's summon system), so the player's own attacks,
 * abilities and ultimate fight them under the shared rules.
 */
export class SceneHorde {
  readonly director: HordeDirector;
  private readonly zombies: FighterEntity[] = [];
  private readonly counted = new Set<FighterEntity>();

  constructor(
    private readonly host: HordeHost,
    scale: number,
    finalWave?: RunLength,
  ) {
    this.director = new HordeDirector(scale, () => host.random(), finalWave);
  }

  get aliveCount(): number {
    return this.zombies.filter((z) => !z.combatant.isKo).length;
  }

  /**
   * A free spot just out of the player's sight and as near as that allows (owner, 22/12/2026), so zombies arrive quickly without popping up in view.
   * Where the whole arena is visible, the farthest free spot.
   */
  private spawnSpot(radiusM: number): Vec2 | null {
    const { w, h } = this.host.arenaSize();
    const p = this.host.player;
    let best: { at: Vec2; score: number } | null = null;
    for (let i = 0; i < 60; i++) {
      const at = {
        x: radiusM + this.host.random() * (w - 2 * radiusM),
        y: radiusM + this.host.random() * (h - 2 * radiusM),
      };
      if (!this.host.isFree(at, radiusM)) continue;
      const d = Math.hypot(at.x - p.x, at.y - p.y);
      if (d < SPAWN_MIN_M) continue;
      const crowded = this.zombies.some((z) => !z.combatant.isKo && Math.hypot(z.x - at.x, z.y - at.y) < 1.2);
      const score = (this.host.onScreen(at) ? -100 + d : -d) - (crowded ? 50 : 0);
      if (!best || score > best.score) best = { at, score };
    }
    return best?.at ?? null;
  }

  step(dt: number): void {
    const d = this.director;
    // Count each zombie put down once, and forget the crumbled.
    for (const z of this.zombies) {
      if (z.combatant.isKo && !this.counted.has(z)) {
        this.counted.add(z);
        d.onKill();
      }
    }
    for (let i = this.zombies.length - 1; i >= 0; i--) if (isGone(this.zombies[i]!)) this.zombies.splice(i, 1);
    if (this.host.player.combatant.isKo) {
      d.lose();
      return;
    }
    const wasCalm = d.phase === 'calm';
    for (const kind of d.step(dt, this.aliveCount)) {
      const spot = this.spawnSpot(0.45);
      if (!spot) continue;
      this.zombies.push(this.host.spawn(kind, spot));
    }
    if (!wasCalm && d.phase === 'calm' && d.cleared) this.host.secondWind();
  }

  get hud(): HordeHudState {
    const d = this.director;
    return {
      phase: d.phase,
      wave: d.phase === 'won' && d.finalWave !== null ? d.finalWave : d.wave,
      finalWave: d.finalWave,
      kills: d.kills,
      remaining: d.remaining(this.aliveCount),
      calmS: Math.max(0, d.calmS),
      cleared: d.cleared,
    };
  }
}

/** A zombie that has crumbled and been taken out of the arena (its body is gone). */
function isGone(z: FighterEntity): boolean {
  return z.body === null;
}
