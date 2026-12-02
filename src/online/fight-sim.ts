import { Container } from 'pixi.js';
import { FightArenaScene } from '../app/scenes/fight-arena-scene';
import { HOUSE_FIGHT } from '../arenas/house-fight';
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

  private constructor(
    private readonly scene: FightArenaScene,
    private readonly scenes: SceneManager,
    private readonly inputs: readonly [NetInput, NetInput],
  ) {}

  static async create(setup: FightSetup): Promise<FightSim> {
    await initPhysics();
    const one = new PlayerIntents();
    const two = new PlayerIntents();
    const layout = { ...LAYOUTS[setup.arena], props: [] };
    const scene = new FightArenaScene(layout, new Container(), one, () => ({ width: 1280, height: 720 }), false, {
      player: setup.seats[0].fighter,
      opponent: setup.seats[1].fighter,
      difficulty: 'hard',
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

  /** A player's controls; returns whether the frame was new. */
  input(seat: 0 | 1, frame: InputFrame): boolean {
    return this.inputs[seat].apply(frame);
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
