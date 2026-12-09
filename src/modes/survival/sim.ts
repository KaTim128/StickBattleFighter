/**
 * DX07 Zombie Survival rules, with no drawing (plan Phase 9, 09/12/2026). Metres and seconds; fixed step; seeded, so a run is repeatable. DX07 fires at the nearest zombie
 * on its own and has one Burst (a close fan of shots); you move and choose when to Burst. Hold out through every wave, then reach the extraction point.
 */
export type ZombieKind = 'walker' | 'runner' | 'brute';

export const ZOMBIES: Readonly<
  Record<
    ZombieKind,
    { hp: number; speedMps: number; damage: number; reachM: number; cooldownS: number; knockM: number }
  >
> = {
  walker: { hp: 40, speedMps: 1.5, damage: 8, reachM: 0.9, cooldownS: 1, knockM: 0 },
  runner: { hp: 24, speedMps: 3.3, damage: 6, reachM: 0.9, cooldownS: 0.8, knockM: 0 },
  brute: { hp: 150, speedMps: 1.1, damage: 22, reachM: 1.2, cooldownS: 1.6, knockM: 1.6 },
};

export const SURVIVAL = {
  arena: { w: 44, h: 28 },
  playerHp: 100,
  playerSpeedMps: 4.4,
  gunRangeM: 10,
  gunDamage: 14,
  gunCooldownS: 0.3,
  burstDamage: 16,
  burstPellets: 7,
  burstArcRad: 1.1,
  burstRangeM: 6.5,
  burstCooldownS: 6,
  /** Spawns are at least this far from DX07 (plan: out of the player's face). */
  spawnMinM: 12,
  maxAlive: 25,
  spawnEveryS: 0.7,
  intermissionS: 4,
  extractionRadiusM: 2.2,
} as const;

/** Zombies per wave: [walkers, runners, brutes]. Five waves, then extraction. */
export const WAVES: readonly (readonly [number, number, number])[] = [
  [6, 0, 0],
  [8, 3, 0],
  [8, 6, 1],
  [10, 8, 2],
  [12, 10, 3],
];

export interface Zombie {
  id: number;
  kind: ZombieKind;
  x: number;
  y: number;
  hp: number;
  cooldownS: number;
}

export interface SurvivalInput {
  readonly mx: number;
  readonly my: number;
  readonly burst: boolean;
}

export type SurvivalPhase = 'wave' | 'intermission' | 'extraction' | 'won' | 'lost';

export interface Shot {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ageS: number;
}

/** A small seeded generator (mulberry32) so spawns are repeatable in tests. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SurvivalSim {
  px = SURVIVAL.arena.w / 2;
  py = SURVIVAL.arena.h / 2;
  hp: number = SURVIVAL.playerHp;
  facing = 0;
  zombies: Zombie[] = [];
  shots: Shot[] = [];
  phase: SurvivalPhase = 'wave';
  /** 0-based wave being fought. */
  wave = 0;
  kills = 0;
  timeS = 0;
  burstLeftS = 0;
  readonly extraction = { x: SURVIVAL.arena.w - 3, y: SURVIVAL.arena.h / 2 };
  private gunLeftS = 0;
  private queue: ZombieKind[] = [];
  private spawnLeftS = 0;
  private pauseLeftS = 0;
  private nextId = 1;

  constructor(private readonly rng: () => number = seeded(1)) {
    this.startWave();
  }

  private startWave(): void {
    const [w, r, b] = WAVES[this.wave]!;
    const list: ZombieKind[] = [
      ...Array<ZombieKind>(w).fill('walker'),
      ...Array<ZombieKind>(r).fill('runner'),
      ...Array<ZombieKind>(b).fill('brute'),
    ];
    // Shuffle so the kinds arrive mixed.
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    this.queue = list;
    this.spawnLeftS = 0;
    this.phase = 'wave';
  }

  /** A spawn point on the arena's edge, at least `spawnMinM` from the player. */
  private spawnPoint(): { x: number; y: number } {
    const { w, h } = SURVIVAL.arena;
    for (let tries = 0; tries < 30; tries++) {
      const edge = Math.floor(this.rng() * 4);
      const t = this.rng();
      const p = [
        { x: t * w, y: 0.5 },
        { x: t * w, y: h - 0.5 },
        { x: 0.5, y: t * h },
        { x: w - 0.5, y: t * h },
      ][edge]!;
      if (Math.hypot(p.x - this.px, p.y - this.py) >= SURVIVAL.spawnMinM) return p;
    }
    return { x: 0.5, y: 0.5 };
  }

  private nearest(): Zombie | null {
    let best: Zombie | null = null;
    let bd: number = SURVIVAL.gunRangeM;
    for (const z of this.zombies) {
      const d = Math.hypot(z.x - this.px, z.y - this.py);
      if (d < bd) {
        bd = d;
        best = z;
      }
    }
    return best;
  }

  private hit(z: Zombie, dmg: number): void {
    z.hp -= dmg;
    if (z.hp <= 0) this.kills += 1;
  }

  step(dt: number, input: SurvivalInput): void {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.timeS += dt;
    for (const s of this.shots) s.ageS += dt;
    this.shots = this.shots.filter((s) => s.ageS < 0.12);

    // Move DX07, kept inside the arena.
    const len = Math.hypot(input.mx, input.my);
    const k = len > 1 ? 1 / len : 1;
    this.px = Math.min(SURVIVAL.arena.w - 0.4, Math.max(0.4, this.px + input.mx * k * SURVIVAL.playerSpeedMps * dt));
    this.py = Math.min(SURVIVAL.arena.h - 0.4, Math.max(0.4, this.py + input.my * k * SURVIVAL.playerSpeedMps * dt));

    // Fire at the nearest zombie in range.
    this.gunLeftS = Math.max(0, this.gunLeftS - dt);
    this.burstLeftS = Math.max(0, this.burstLeftS - dt);
    const target = this.nearest();
    if (target) this.facing = Math.atan2(target.y - this.py, target.x - this.px);
    else if (len > 0) this.facing = Math.atan2(input.my, input.mx);
    if (target && this.gunLeftS === 0) {
      this.gunLeftS = SURVIVAL.gunCooldownS;
      this.hit(target, SURVIVAL.gunDamage);
      this.shots.push({ x1: this.px, y1: this.py, x2: target.x, y2: target.y, ageS: 0 });
    }
    if (input.burst && this.burstLeftS === 0) {
      this.burstLeftS = SURVIVAL.burstCooldownS;
      for (let i = 0; i < SURVIVAL.burstPellets; i++) {
        const a = this.facing + (i / (SURVIVAL.burstPellets - 1) - 0.5) * SURVIVAL.burstArcRad;
        let struck = false;
        for (const z of this.zombies) {
          if (z.hp <= 0) continue;
          const dx = z.x - this.px;
          const dy = z.y - this.py;
          const along = dx * Math.cos(a) + dy * Math.sin(a);
          const off = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
          if (along > 0 && along < SURVIVAL.burstRangeM && off < 0.5) {
            this.hit(z, SURVIVAL.burstDamage);
            struck = true;
            break;
          }
        }
        this.shots.push({
          x1: this.px,
          y1: this.py,
          x2: this.px + Math.cos(a) * (struck ? 3 : SURVIVAL.burstRangeM),
          y2: this.py + Math.sin(a) * (struck ? 3 : SURVIVAL.burstRangeM),
          ageS: 0,
        });
      }
    }
    this.zombies = this.zombies.filter((z) => z.hp > 0);

    // Spawn from the queue.
    if (this.phase === 'wave' && this.queue.length > 0) {
      this.spawnLeftS -= dt;
      if (this.spawnLeftS <= 0 && this.zombies.length < SURVIVAL.maxAlive) {
        this.spawnLeftS = SURVIVAL.spawnEveryS;
        const kind = this.queue.shift()!;
        const p = this.spawnPoint();
        this.zombies.push({ id: this.nextId++, kind, x: p.x, y: p.y, hp: ZOMBIES[kind].hp, cooldownS: 0.5 });
      }
    }

    // Zombies: close in, keep apart, bite.
    for (const z of this.zombies) {
      const def = ZOMBIES[z.kind];
      z.cooldownS = Math.max(0, z.cooldownS - dt);
      const dx = this.px - z.x;
      const dy = this.py - z.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > def.reachM * 0.8) {
        z.x += (dx / d) * def.speedMps * dt;
        z.y += (dy / d) * def.speedMps * dt;
      }
      for (const o of this.zombies) {
        if (o === z) continue;
        const ox = z.x - o.x;
        const oy = z.y - o.y;
        const od = Math.hypot(ox, oy);
        if (od > 0 && od < 0.6) {
          z.x += (ox / od) * (0.6 - od) * 0.5;
          z.y += (oy / od) * (0.6 - od) * 0.5;
        }
      }
      if (d <= def.reachM && z.cooldownS === 0) {
        z.cooldownS = def.cooldownS;
        this.hp -= def.damage;
        if (def.knockM > 0) {
          this.px = Math.min(SURVIVAL.arena.w - 0.4, Math.max(0.4, this.px + (dx / d) * def.knockM));
          this.py = Math.min(SURVIVAL.arena.h - 0.4, Math.max(0.4, this.py + (dy / d) * def.knockM));
        }
      }
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.phase = 'lost';
      return;
    }

    // Wave flow.
    if (this.phase === 'wave' && this.queue.length === 0 && this.zombies.length === 0) {
      if (this.wave + 1 >= WAVES.length) this.phase = 'extraction';
      else {
        this.phase = 'intermission';
        this.pauseLeftS = SURVIVAL.intermissionS;
      }
    } else if (this.phase === 'intermission') {
      this.pauseLeftS -= dt;
      if (this.pauseLeftS <= 0) {
        this.wave += 1;
        this.startWave();
      }
    } else if (this.phase === 'extraction') {
      if (Math.hypot(this.px - this.extraction.x, this.py - this.extraction.y) <= SURVIVAL.extractionRadiusM)
        this.phase = 'won';
    }
  }
}
