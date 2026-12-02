import type { PlayerIntents } from '../input/intents';
import type { InputFrame, PressKind } from './protocol';
import { type FighterSnap, type FightSnapshot, SnapshotBuffer } from './snapshot';

/**
 * The client half of an online fight, with no DOM and no engine (TD-188): it samples your controls into numbered input frames (about 20 a second, and a press
 * goes out at once), keeps the snapshot buffer, and each step hands the scene the server's view of both fighters. Your own controls are applied locally the same
 * frame, so the game never waits on the network.
 */
export interface OnlineScene {
  applyOnlineState(me: FighterSnap, them: FighterSnap | null, stepS: number): void;
}

/** One frame every this many 60 Hz steps (20 Hz). */
const SEND_EVERY_STEPS = 3;
/** Never send more often than this many steps apart, whatever is pressed. */
const MIN_GAP_STEPS = 1;

export class OnlineSession {
  private readonly buffer = new SnapshotBuffer();
  private seq = 0;
  private sinceSend = SEND_EVERY_STEPS;
  private pending: PressKind[] = [];
  private lastSent = { mx: 0, my: 0, melee: false, sprint: false };
  private arrivedAtS = 0;
  private clockS = 0;

  constructor(
    private readonly scene: OnlineScene,
    private readonly intents: PlayerIntents,
    private readonly seat: 0 | 1,
    private readonly send: (frame: InputFrame) => void,
  ) {
    intents.onPress = (k) => {
      if (this.pending.length < 6) this.pending.push(k);
    };
  }

  /** A snapshot arrived. */
  onSnapshot(s: FightSnapshot): void {
    this.buffer.push(s);
    this.arrivedAtS = this.clockS;
  }

  /** Call once per fixed step AFTER the local scene has stepped. */
  step(stepS: number): void {
    this.clockS += stepS;
    this.sinceSend++;
    const m = this.intents.move;
    const now = {
      mx: Math.round(m.x * 100) / 100,
      my: Math.round(m.y * 100) / 100,
      melee: this.intents.meleeHeld,
      sprint: this.intents.sprint,
    };
    const changed =
      now.mx !== this.lastSent.mx ||
      now.my !== this.lastSent.my ||
      now.melee !== this.lastSent.melee ||
      now.sprint !== this.lastSent.sprint;
    // Send on the regular beat, or at once when something changed (a press, a stick flick, a release), but never faster than the allowance.
    if (
      this.sinceSend >= SEND_EVERY_STEPS ||
      ((this.pending.length > 0 || changed) && this.sinceSend >= MIN_GAP_STEPS)
    ) {
      this.send({ seq: ++this.seq, ...now, press: this.pending });
      this.pending = [];
      this.lastSent = now;
      this.sinceSend = 0;
    }
    const last = this.buffer.latest;
    if (!last) return;
    const serverT = this.buffer.serverTimeAt(this.clockS, this.arrivedAtS);
    this.scene.applyOnlineState(last.fighters[this.seat], this.buffer.sample((1 - this.seat) as 0 | 1, serverT), stepS);
  }

  dispose(): void {
    this.intents.onPress = null;
  }
}
