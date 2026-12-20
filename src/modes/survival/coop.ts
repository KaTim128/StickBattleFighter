import { COOP_BOSSES, COOP_KINDS, COOP_RULES, type CoopZombieKind } from '../../data/modes/coop-rules';

/**
 * Pure rules of Zombie Survival co-op (TD-330): scaling with the number of players, the weighted choice of zombie kinds, the boss of each wave, who a zombie hunts, and
 * the down / revive / out life of a player. No drawing, no networking, no physics: the server's scene feeds it positions and calls it each step.
 */
const clampPlayers = (n: number): number => Math.min(COOP_RULES.maxPlayers, Math.max(1, Math.round(n)));

/** Multiplier on how many zombies a wave sends. */
export const countScale = (players: number): number => 1 + COOP_RULES.countPerExtra * (clampPlayers(players) - 1);

/** Multiplier on an ordinary zombie's hit points. */
export const zombieHpScale = (players: number): number => 1 + COOP_RULES.hpPerExtra * (clampPlayers(players) - 1);

/** Multiplier on a boss's hit points. */
export const bossHpScale = (players: number): number => 1 + COOP_RULES.bossHpPerExtra * (clampPlayers(players) - 1);

/** Most ordinary zombies alive at once for this squad and device. */
export function maxAliveFor(players: number, lite: boolean): number {
  const cap = clampPlayers(players) > 1 ? COOP_RULES.maxAliveSquad : COOP_RULES.maxAliveSolo;
  return Math.max(6, Math.round(lite ? cap * COOP_RULES.liteCapScale : cap));
}

/** The weight of a kind in a wave; 0 before its first wave. */
export function kindWeight(kind: CoopZombieKind, wave: number): number {
  const r = COOP_KINDS[kind];
  return wave < r.from ? 0 : Math.max(0.2, r.base + r.perWave * (wave - r.from));
}

/**
 * The next zombie's kind: a weighted draw over the kinds open this wave, skipping any kind already at its own cap in `alive`. `random` is the scene's seeded
 * generator, so the server and tests agree.
 */
export function pickKind(
  wave: number,
  alive: Readonly<Partial<Record<CoopZombieKind, number>>>,
  random: () => number,
): CoopZombieKind {
  const open = (Object.keys(COOP_KINDS) as CoopZombieKind[]).filter(
    (k) => kindWeight(k, wave) > 0 && (alive[k] ?? 0) < COOP_KINDS[k].maxAlive,
  );
  if (open.length === 0) return 'walker';
  const total = open.reduce((a, k) => a + kindWeight(k, wave), 0);
  let roll = random() * total;
  for (const k of open) {
    roll -= kindWeight(k, wave);
    if (roll < 0) return k;
  }
  return open[open.length - 1]!;
}

/** The boss of a wave (every wave has one). */
export function bossForWave(wave: number): { readonly id: string; readonly base: string; readonly tier: number } {
  let pick = COOP_BOSSES[0]!;
  for (const b of COOP_BOSSES) if (wave >= b.fromWave) pick = b;
  return { id: pick.id, base: pick.base, tier: wave };
}

export interface Hunter {
  readonly x: number;
  readonly y: number;
  /** The player index it hunts now, or null. */
  readonly target: number | null;
}

export interface Prey {
  readonly x: number;
  readonly y: number;
  /** Standing and fighting: not down, out or gone. */
  readonly standing: boolean;
  /** How many zombies are already on this player (touching range). */
  readonly attackers: number;
}

/**
 * Which player a zombie hunts: the nearest standing one, but a pack spreads (a player already swarmed looks further away) and it keeps its current target unless another is
 * clearly closer, so it does not flip between two players. Null when nobody is standing.
 */
export function chooseTarget(hunter: Hunter, prey: readonly Prey[]): number | null {
  const dist = (p: Prey, own: boolean): number =>
    Math.hypot(p.x - hunter.x, p.y - hunter.y) + (own ? 0 : p.attackers * COOP_RULES.crowdPenaltyM);
  let best: number | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  prey.forEach((p, i) => {
    if (!p.standing) return;
    const d = dist(p, i === hunter.target);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  });
  const cur = hunter.target;
  if (cur !== null && cur !== best && prey[cur]?.standing) {
    const curD = dist(prey[cur]!, true);
    if (curD - bestD < COOP_RULES.retargetGainM) return cur;
  }
  return best;
}

export type LifeState = 'up' | 'down' | 'out';

/** One player's life in a run. */
export interface PlayerLife {
  state: LifeState;
  /** Seconds of revive already given by a teammate (reset when nobody is helping). */
  reviveS: number;
  /** Revives used this wave. */
  revives: number;
}

export const newLife = (): PlayerLife => ({ state: 'up', reviveS: 0, revives: 0 });

/**
 * One step of a squad's lives. `fallen[i]` says player i's health reached 0; `helpers[i]` says a standing teammate is within revive range of downed player i. Returns the
 * players revived this step (back up at `returnHpShare`) and whether the run is lost (nobody is up).
 */
export function stepLives(
  lives: PlayerLife[],
  fallen: readonly boolean[],
  helpers: readonly boolean[],
  dtS: number,
): { revived: number[]; lost: boolean } {
  const revived: number[] = [];
  lives.forEach((l, i) => {
    if (l.state === 'up' && fallen[i]) {
      l.state = 'down';
      l.reviveS = 0;
    } else if (l.state === 'down') {
      if (helpers[i] && l.revives < COOP_RULES.revivesPerWave) {
        l.reviveS += dtS;
        if (l.reviveS >= COOP_RULES.reviveS) {
          l.state = 'up';
          l.reviveS = 0;
          l.revives++;
          revived.push(i);
        }
      } else l.reviveS = 0;
    }
  });
  return { revived, lost: lives.length > 0 && lives.every((l) => l.state !== 'up') };
}

/** The wave ended (or begins): the unrevived come back at the next wave, and every player's revive allowance is renewed. Returns who returns. */
export function nextWaveLives(lives: PlayerLife[]): number[] {
  const back: number[] = [];
  lives.forEach((l, i) => {
    if (l.state !== 'up') {
      l.state = 'up';
      back.push(i);
    }
    l.reviveS = 0;
    l.revives = 0;
  });
  return back;
}

/** A downed or out player spectates the next standing teammate after `current`; null when nobody stands. */
export function spectateTarget(lives: readonly PlayerLife[], current: number): number | null {
  for (let k = 1; k <= lives.length; k++) {
    const i = (current + k) % lives.length;
    if (lives[i]!.state === 'up') return i;
  }
  return null;
}
