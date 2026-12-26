import { Container } from 'pixi.js';
import type { Loadout } from '../abilities/loadout';
import { FightArenaScene } from '../app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../arenas/house-fight';
import { useLocalConfig } from '../characters/overrides';
import { applyPublishedSettings, publishedLibrary } from '../config/published-library';
import { SceneManager } from '../core/scene';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { CHAIN_CAGE } from '../data/arenas/chain-cage';
import { COLOSSEUM } from '../data/arenas/colosseum';
import { OFFICE } from '../data/arenas/office';
import { SHAOLIN_GARDEN } from '../data/arenas/shaolin-garden';
import { TOKYO_STREETS } from '../data/arenas/tokyo-streets';
import { PlayerIntents } from '../input/intents';
import { initPhysics } from '../physics/physics-world';
import { NetInput } from './net-input';
import type { InputFrame, OnlineArena } from './protocol';
import { layoutForSeat, type OnlineMode, seatCount } from './seats';
import { type FightSnapshot, PROP_KEYFRAME_TICKS } from './snapshot';
import { SERVER_TICK_HZ } from './tick';

/**
 * The server's fight (TD-188): the REAL fight scene, headless, with both seats played by networked humans through the ordinary player controls. One shared
 * combat engine, no second implementation. The same class runs in the Cloudflare Worker and in unit tests. Online arenas have no loose furniture yet (it
 * would have to be synchronised); walls, floors and the rest are the real arena.
 */
export interface FightSetup {
  readonly arena: OnlineArena;
  /** Defaults to a Duel. */
  readonly mode?: OnlineMode;
  /** In fight-seat order: 2 for a Duel; 4 for a 2 vs 2 (seats 0 and 1 are one team, 2 and 3 the other). */
  readonly seats: readonly {
    readonly fighter: string;
    readonly crew?: readonly string[];
    /** The four abilities on this seat's buttons (absent: the fighter's standard four). */
    readonly equipped?: readonly string[];
    readonly bot?: boolean;
  }[];
  /** How smart the AI seats are (2 vs 2 with bots). */
  readonly difficulty?: string;
  /** Boss Battle (a 2 vs 2 room with a boss): seat 2 is the boss, an AI, and seat 3 is empty. */
  readonly boss?: boolean;
  /**
   * The server: hold the fight in its 3, 2, 1, FIGHT countdown, and do not start that clock until every human seat has sent its first controls, i.e. until every phone has
   * loaded the arena (owner, 03/12/2026: both players are frozen until the countdown ends). Gives up after `HOLD_MAX_S`. Absent: starts at once (tests).
   */
  readonly holdForPlayers?: boolean;
}

export interface FightResult {
  /** p1 is the team of seat 0 (in a 2 vs 2 the team of seats 0 and 1), p2 the other. */
  readonly winner: 'p1' | 'p2';
  readonly by: 'ko' | 'time';
}

const STEP_S = 1 / 60;
const STEPS_PER_TICK = Math.round(60 / SERVER_TICK_HZ);
/** A stalled host never replays more than this much at once (the fight just resumes). */
const MAX_ADVANCE_S = 0.25;
/** At most this many frames wait to be relayed per seat (about 1.5 s at the busiest input rate). */
const MAX_RELAY = 30;
/**
 * A player whose frames stop (a backgrounded or stalled phone, a dropped link) is let go of after this long, so their fighter stops instead of running on in the
 * last direction held. A live client sends at least four frames a second.
 */
const STALE_INPUT_S = 1.5;

/** The longest the fight waits for a phone that never arrives, seconds; then it starts for whoever is there. */
const HOLD_MAX_S = 25;

const LAYOUTS: Readonly<Record<OnlineArena, ArenaLayout>> = {
  colosseum: COLOSSEUM,
  office: OFFICE,
  house: HOUSE_FIGHT,
  'tokyo-streets': TOKYO_STREETS,
  'chain-cage': CHAIN_CAGE,
  'shaolin-garden': SHAOLIN_GARDEN,
};

export class FightSim {
  private tick = 0;
  private steps = 0;
  private carryS = 0;
  private done: FightResult | null = null;
  /** Each seat's applied frames not yet relayed to the other player (bounded: a stalled reader never grows it). */
  private readonly relay: InputFrame[][];
  private clockS = 0;
  private readonly lastFrameS: number[];
  /** Seats that have sent controls (the arena is loaded on their phone), and how many human seats the fight waits for. */
  private readonly seen = new Set<number>();
  private waitingFor = 0;
  private waitedS = 0;

  private constructor(
    private readonly scene: FightArenaScene,
    private readonly scenes: SceneManager,
    private readonly inputs: readonly NetInput[],
  ) {
    this.relay = inputs.map(() => []);
    this.lastFrameS = inputs.map(() => 0);
  }

  static async create(setup: FightSetup): Promise<FightSim> {
    await initPhysics();
    // The server fights with the public config only (TD-194): no browser's local test changes, and every published setting.
    useLocalConfig(false);
    applyPublishedSettings();
    const count = seatCount(setup.mode ?? 'duel');
    const intents = Array.from({ length: count }, () => new PlayerIntents());
    const fighter = (seat: number): string => setup.seats[seat]?.fighter ?? '';
    const loadoutOf = (seat: number): Loadout | undefined => {
      const e = setup.seats[seat]?.equipped;
      return e && setup.mode !== 'tag' ? { equipped: e } : undefined;
    };
    const isBot = (seat: number): boolean => setup.seats[seat]?.bot === true;
    const layout = layoutForSeat(LAYOUTS[setup.arena], 0, count);
    const [one, two, three, four] = intents as [PlayerIntents, PlayerIntents, PlayerIntents, PlayerIntents];
    // 4 vs 4: seats 0 to 3 are one side (you, three teammates), 4 to 7 the other: the scene's player, ally, two more allies, then the first foe, the second, and two more.
    const crowd = count === 8;
    // Seat 0 is the scene's own player; in a Duel seat 1 is the opponent. In a 2 vs 2 seat 1 is the partner, seat 2 the first foe and seat 3 the second.
    const scene = new FightArenaScene(layout, new Container(), one, () => ({ width: 1280, height: 720 }), false, {
      player: fighter(0),
      opponent: fighter(count === 2 ? 1 : crowd ? 4 : 2),
      loadouts: {
        player: loadoutOf(0),
        opponent: loadoutOf(count === 2 ? 1 : crowd ? 4 : 2),
        ...(count === 4 ? { ally: loadoutOf(1), foe: loadoutOf(3) } : {}),
        ...(crowd ? { ally: loadoutOf(1), foe: loadoutOf(5) } : {}),
      },
      difficulty: setup.seats.some((x) => x.bot) ? (setup.difficulty ?? 'normal') : 'hard',
      library: publishedLibrary(),
      // The Open Zone has no match to win: nobody is out for good, a KO gets back up, and the session runs until a player ends it.
      ...(setup.mode === 'open' ? {} : { match: { spectate: false } }),
      humanOpponent: isBot(count === 2 ? 1 : crowd ? 4 : 2)
        ? undefined
        : count === 2
          ? two
          : crowd
            ? intents[4]
            : three,
      // Tag Team: each seat brings a team of three; the scene's team rules do the tagging, the KO replacement and the end of the match.
      ...(setup.mode === 'tag' && setup.seats[0]?.crew && setup.seats[1]?.crew
        ? { teams: { player: setup.seats[0].crew, opponent: setup.seats[1].crew } }
        : {}),
      // A seat the AI plays gets no human controls: the scene's own fighter AI drives it.
      ...(crowd
        ? {
            squad: {
              ally: fighter(1),
              foe: fighter(5),
              more: { allies: [fighter(2), fighter(3)], foes: [fighter(6), fighter(7)] },
            },
            // Every other seat a human holds plays its fighter through its own controls, in `remoteSeats` order (seats 1 to 7).
            humanCrowd: intents.slice(1).map((i, k) => (isBot(k + 1) ? undefined : i)),
          }
        : {}),
      ...(count === 4
        ? setup.boss
          ? { boss: true, squad: { ally: fighter(1) }, humanSquad: isBot(1) ? {} : { ally: two } }
          : {
              squad: { ally: fighter(1), foe: fighter(3) },
              humanSquad: { ...(isBot(1) ? {} : { ally: two }), ...(isBot(3) ? {} : { foe: four }) },
            }
        : {}),
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const sim = new FightSim(
      scene,
      scenes,
      intents.map((i) => new NetInput(i)),
    );
    // Everyone stands still, facing each other from the shared starts, until FIGHT (the phones follow this clock).
    if (setup.holdForPlayers) {
      scene.startIntro({ fixedStarts: true });
      sim.waitingFor = setup.seats.filter((x) => !x.bot).length;
    }
    scene.onMatchEnd = (w) => {
      sim.done = { winner: w === 'player' ? 'p1' : 'p2', by: scene.matchResult?.by ?? 'ko' };
    };
    return sim;
  }

  /** A player's controls; returns whether the frame was new. A new frame that changes something is kept to relay to the other player. */
  input(seat: number, frame: InputFrame): boolean {
    const net = this.inputs[seat];
    const q = this.relay[seat];
    if (!net || !q) return false;
    const held = net.held;
    this.seen.add(seat);
    if (!net.apply(frame)) return false;
    this.lastFrameS[seat] = this.clockS;
    const same =
      frame.press.length === 0 &&
      held !== null &&
      held.mx === frame.mx &&
      held.my === frame.my &&
      held.melee === frame.melee &&
      held.sprint === frame.sprint &&
      held.aim === frame.aim;
    if (!same) {
      q.push(frame);
      if (q.length > MAX_RELAY) q.splice(0, q.length - MAX_RELAY);
    }
    return true;
  }

  /** The frames `seat` applied since the last call (to send to the OTHER player with the next snapshot), oldest first. */
  takeRelay(seat: number): InputFrame[] {
    const q = this.relay[seat] ?? [];
    this.relay[seat] = [];
    return q;
  }

  /** A player left the fight: hands off their controls. */
  release(seat: number): void {
    this.inputs[seat]?.release();
  }

  /** Open Zone: the player in `seat` changes fighter on the spot. Returns whether it changed. */
  swap(seat: number, fighter: string, equipped?: readonly string[]): boolean {
    return this.scene.replaceFighter(seat === 0 ? 'player' : 'opponent', fighter, equipped ? { equipped } : undefined);
  }

  /** The player in `seat` left for good in a 2 vs 2: their fighter is out and their controls are released (a Duel is forfeited instead). */
  eliminate(seat: number): void {
    this.release(seat);
    this.scene.eliminateSeat(seat);
  }

  /** Run `dtS` of real time (fixed 60 Hz steps) and return one snapshot per server tick that completed. */
  advance(dtS: number): FightSnapshot[] {
    if (this.done) return [];
    const dt = Math.min(MAX_ADVANCE_S, Math.max(0, dtS));
    if (this.waitingFor > 0 && this.seen.size < this.waitingFor && this.waitedS < HOLD_MAX_S) {
      this.waitedS += dt;
      return [];
    }
    this.clockS += dt;
    this.releaseStale();
    this.carryS += 1e-9 + dt;
    const out: FightSnapshot[] = [];
    while (this.carryS >= STEP_S) {
      this.carryS -= STEP_S;
      this.scenes.update(STEP_S);
      if (++this.steps % STEPS_PER_TICK === 0) {
        out.push(
          this.scene.onlineSnapshot(
            ++this.tick,
            this.inputs.map((i) => i.acked),
          ),
        );
      }
    }
    // The furniture changes ride on the newest snapshot of the batch only (a late tick sends just that one), so none is ever dropped.
    const last = out[out.length - 1];
    if (last) {
      const props = this.scene.onlineProps(last.tick % PROP_KEYFRAME_TICKS === 0);
      const broken = this.scene.onlineBroken(last.tick % PROP_KEYFRAME_TICKS === 0);
      if (props.length > 0 || broken)
        out[out.length - 1] = { ...last, ...(props.length > 0 ? { props } : {}), ...(broken ? { broken } : {}) };
    }
    return out;
  }

  /** A seat that went quiet while holding a direction or a button: send itself (and everyone's copy of it) a neutral frame. */
  private releaseStale(): void {
    this.inputs.forEach((net, seat) => {
      const h = net.held;
      if (!h || this.clockS - (this.lastFrameS[seat] ?? 0) < STALE_INPUT_S) return;
      if (h.mx === 0 && h.my === 0 && !h.melee && !h.sprint && h.aim === undefined) return;
      this.input(seat, { seq: net.acked + 1, mx: 0, my: 0, melee: false, sprint: false, press: [] });
    });
  }

  get result(): FightResult | null {
    return this.done;
  }

  dispose(): void {
    this.scenes.clear();
  }
}
