import { Container } from 'pixi.js';
import { FightArenaScene } from '../app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../arenas/house-fight';
import { useLocalConfig } from '../characters/overrides';
import { applyPublishedSettings, publishedLibrary } from '../config/published-library';
import { SceneManager } from '../core/scene';
import type { ArenaLayout } from '../data/arenas/arena-layout';
import { COLOSSEUM } from '../data/arenas/colosseum';
import { OFFICE } from '../data/arenas/office';
import { PlayerIntents } from '../input/intents';
import { initPhysics } from '../physics/physics-world';
import { NetInput } from './net-input';
import type { InputFrame, OnlineArena } from './protocol';
import type { FightSnapshot } from './snapshot';
import { SERVER_TICK_HZ } from './tick';

/**
 * The server's fight (TD-188): the REAL fight scene, headless, with both seats played by networked humans through the ordinary player controls. One shared
 * combat engine, no second implementation. The same class runs in the Cloudflare Worker and in unit tests. Online arenas have no loose furniture yet (it
 * would have to be synchronised); walls, floors and the rest are the real arena.
 */
export interface FightSetup {
  readonly arena: OnlineArena;
  readonly seats: readonly [{ readonly fighter: string }, { readonly fighter: string }];
}

export interface FightResult {
  readonly winner: 'p1' | 'p2';
  readonly by: 'ko' | 'time';
}

const STEP_S = 1 / 60;
const STEPS_PER_TICK = Math.round(60 / SERVER_TICK_HZ);
/** A stalled host never replays more than this much at once (the fight just resumes). */
const MAX_ADVANCE_S = 0.25;
/** At most this many frames wait to be relayed per seat (about 1.5 s at the busiest input rate). */
const MAX_RELAY = 30;

const LAYOUTS: Readonly<Record<OnlineArena, ArenaLayout>> = {
  colosseum: COLOSSEUM,
  office: OFFICE,
  house: HOUSE_FIGHT,
};

export class FightSim {
  private tick = 0;
  private steps = 0;
  private carryS = 0;
  private done: FightResult | null = null;
  /** Each seat's applied frames not yet relayed to the other player (bounded: a stalled reader never grows it). */
  private readonly relay: [InputFrame[], InputFrame[]] = [[], []];

  private constructor(
    private readonly scene: FightArenaScene,
    private readonly scenes: SceneManager,
    private readonly inputs: readonly [NetInput, NetInput],
  ) {}

  static async create(setup: FightSetup): Promise<FightSim> {
    await initPhysics();
    // The server fights with the public config only (TD-194): no browser's local test changes, and every published setting.
    useLocalConfig(false);
    applyPublishedSettings();
    const one = new PlayerIntents();
    const two = new PlayerIntents();
    const layout = { ...LAYOUTS[setup.arena], props: [] };
    const scene = new FightArenaScene(layout, new Container(), one, () => ({ width: 1280, height: 720 }), false, {
      player: setup.seats[0].fighter,
      opponent: setup.seats[1].fighter,
      difficulty: 'hard',
      library: publishedLibrary(),
      match: { spectate: false },
      humanOpponent: two,
    });
    const scenes = new SceneManager();
    await scenes.switchTo(() => scene);
    const sim = new FightSim(scene, scenes, [new NetInput(one), new NetInput(two)]);
    scene.onMatchEnd = (w) => {
      sim.done = { winner: w === 'player' ? 'p1' : 'p2', by: scene.matchResult?.by ?? 'ko' };
    };
    return sim;
  }

  /** A player's controls; returns whether the frame was new. A new frame that changes something is kept to relay to the other player. */
  input(seat: 0 | 1, frame: InputFrame): boolean {
    const held = this.inputs[seat].held;
    if (!this.inputs[seat].apply(frame)) return false;
    const same =
      frame.press.length === 0 &&
      held !== null &&
      held.mx === frame.mx &&
      held.my === frame.my &&
      held.melee === frame.melee &&
      held.sprint === frame.sprint &&
      held.aim === frame.aim;
    const q = this.relay[seat];
    if (!same) {
      q.push(frame);
      if (q.length > MAX_RELAY) q.splice(0, q.length - MAX_RELAY);
    }
    return true;
  }

  /** The frames `seat` applied since the last call (to send to the OTHER player with the next snapshot), oldest first. */
  takeRelay(seat: 0 | 1): InputFrame[] {
    const q = this.relay[seat];
    this.relay[seat] = [];
    return q;
  }

  /** A player left the fight: hands off their controls. */
  release(seat: 0 | 1): void {
    this.inputs[seat].release();
  }

  /** Run `dtS` of real time (fixed 60 Hz steps) and return one snapshot per server tick that completed. */
  advance(dtS: number): FightSnapshot[] {
    if (this.done) return [];
    this.carryS += 1e-9 + Math.min(MAX_ADVANCE_S, Math.max(0, dtS));
    const out: FightSnapshot[] = [];
    while (this.carryS >= STEP_S) {
      this.carryS -= STEP_S;
      this.scenes.update(STEP_S);
      if (++this.steps % STEPS_PER_TICK === 0) {
        out.push(this.scene.onlineSnapshot(++this.tick, [this.inputs[0].acked, this.inputs[1].acked]));
      }
    }
    return out;
  }

  get result(): FightResult | null {
    return this.done;
  }

  dispose(): void {
    this.scenes.clear();
  }
}
