import type { IllusionSnap } from '../abilities/illusion';
import { type Rift, renameRifts } from '../abilities/rift-world';
import { renameShades, type ShadeView } from '../abilities/shade-world';
import { renameSeals, type SoulSealView } from '../abilities/soul-seal-world';
import { renameWitch, type WitchView } from '../abilities/witch-world';
import type { PropSnap } from '../environment/arena-props';
import type { PlayerIntents } from '../input/intents';
import { NetInput } from './net-input';
import type { InputFrame, PressKind } from './protocol';
import { remoteSeats } from './seats';
import { type FighterSnap, type FightSnapshot, LAG_DEADZONE_M, lagDeadzoneM, SnapshotBuffer } from './snapshot';

/**
 * The client half of an online fight, with no DOM and no engine (TD-188, TD-190). It samples your controls into numbered input frames, keeps the newest
 * snapshot, plays the opponent's relayed control frames through the opponent's own controls (so the shared engine animates every walk, attack, dodge and
 * ability exactly as on the server), and each step hands the scene the server's view to correct against. Your own controls are applied locally the same
 * frame, so the game never waits on the network.
 */
export interface OnlineView {
  /** The server's copy of your fighter (always one network trip behind your local one). */
  readonly me: FighterSnap;
  /** Your stamina from the server, only once it has applied every frame you sent; until then your local prediction stands (null). */
  readonly meStamina: number | null;
  /** The server's copy of every other fighter, in `remoteSeats` order (a Duel: the opponent; 2 vs 2: your partner, then the two foes). */
  readonly others: readonly FighterSnap[];
  /** The server has applied every frame you sent: your fighter has no network delay to excuse a gap to the server's copy. */
  readonly caughtUp: boolean;
  /** Illusion Surgery's illusions, their `c` and `found` counted as this screen counts fighters (0 you, then `others`). */
  readonly illusions: readonly IllusionSnap[];
  /** Riftwalker's portals, fighters named the same way. */
  readonly rifts: readonly Rift[];
  /** Soul Tether symbols, fighters named the same way. */
  readonly seals: readonly SoulSealView[];
  readonly witch: readonly WitchView[];
  readonly shades: readonly ShadeView[];
  /** How far the server's copy of you may trail your predicted one before it is eased back (grows with the measured round trip). */
  readonly deadzoneM: number;
  /** The one-way trip, seconds (half the measured round trip, at most 0.4): how stale the server's remaining stun and knockdown times are on arrival. */
  readonly latencyS: number;
  /** Seconds of the server's fight so far (the countdown before the fight follows it). */
  readonly timeS: number;
  /** Furniture the server changed since the last step (every piece listed in the snapshots that arrived meanwhile, the newest word on each). */
  readonly props: readonly PropSnap[];
  /** The doors and wall sections the server says are down (null until it says anything). */
  readonly broken: FightSnapshot['broken'] | null;
  /** A snapshot arrived since the last step: correct the opponent toward it (between snapshots the opponent moves on its own controls). */
  readonly fresh: boolean;
  /** Tag Team: who is in the arena on each side and every member's health, from this phone's side (null in every other mode). */
  readonly team: {
    readonly me: { readonly active: number; readonly hp: readonly number[] };
    readonly foe: { readonly active: number; readonly hp: readonly number[] };
  } | null;
}

export interface OnlineScene {
  applyOnlineState(view: OnlineView, stepS: number): void;
  /** Your beam's direction while it pours (radians), or null. */
  ownBeamAngle?(): number | null;
}

/** A changed stick or held button goes out at most this many 60 Hz steps apart (20 Hz); a press goes out at once. */
const CHANGE_EVERY_STEPS = 3;
/** With nothing changing, one frame this often keeps the server's acknowledgement moving (4 Hz instead of a steady 20). */
const HEARTBEAT_STEPS = 15;
/** Stick values are sent in steps of 0.05: finer wobble of a thumb would send frames that change nothing you can see. */
const STICK_STEP = 0.05;

/** Beam direction step, radians (about 2 degrees). */
const AIM_STEP = 0.035;

const quantise = (v: number): number => Math.round(Math.round(v / STICK_STEP) * STICK_STEP * 100) / 100;

/** The snapshot's Tag Team data read from one seat's side (a Duel: seat 0 and 1 are the two sides). */
function teamView(team: FightSnapshot['team'], seat: number): OnlineView['team'] {
  if (!team) return null;
  const mine = Math.min(1, seat);
  const side = (i: number) => ({ active: team.active[i] ?? 0, hp: team.hp[i] ?? [] });
  return { me: side(mine), foe: side(1 - mine) };
}

export class OnlineSession {
  private readonly buffer = new SnapshotBuffer();
  /** The other players' controls, in `remoteSeats` order (each plays its fighter's own controls from the relayed frames). */
  private readonly remotes: NetInput[];
  private readonly remoteSeatList: number[];
  private seq = 0;
  /** The newest frame that changed something or pressed a button (a heartbeat repeats the last state and changes nothing). */
  private changedSeq = 0;
  private sinceSend = HEARTBEAT_STEPS;
  private pending: PressKind[] = [];
  private lastSent: { mx: number; my: number; melee: boolean; sprint: boolean; aim?: number } = {
    mx: 0,
    my: 0,
    melee: false,
    sprint: false,
  };
  private fresh = false;
  /** Furniture changes from the snapshots received, by piece, until the next step hands them to the scene. */
  private readonly pendingProps = new Map<number, PropSnap>();
  private pendingBroken: FightSnapshot['broken'] | null = null;
  /** Seconds of play so far, and when each recent frame was sent: the gap to its acknowledgement is the round trip. */
  private clockS = 0;
  private readonly sentAt = new Map<number, number>();
  private rttS = 0;
  private meleeDowns = 0;

  constructor(
    private readonly scene: OnlineScene,
    private readonly intents: PlayerIntents,
    remoteIntents: readonly PlayerIntents[],
    private readonly seat: number,
    private readonly send: (frame: InputFrame) => void,
    seatTotal = 2,
  ) {
    this.remoteSeatList = remoteSeats(seat, seatTotal);
    this.remotes = remoteIntents.map((i) => new NetInput(i));
    intents.onPress = (k) => {
      if (this.pending.length < 6) this.pending.push(k);
    };
  }

  /**
   * A snapshot arrived, with the other players' new control frames (oldest first; each is played once, a repeat or late one never). A Duel sends one list
   * (`relay`); a 2 vs 2 sends one list per other seat (`relays`, in `remoteSeats` order).
   */
  onSnapshot(s: FightSnapshot, relay: readonly InputFrame[] = [], relays?: readonly (readonly InputFrame[])[]): void {
    const before = this.buffer.latest;
    // Furniture changes are deltas: keep every one even if a newer snapshot arrives before the next step.
    for (const p of s.props ?? []) this.pendingProps.set(p[0], p);
    if (s.broken) this.pendingBroken = s.broken;
    this.buffer.push(s);
    if (this.buffer.latest === before) return; // late or duplicate snapshot
    this.measureRtt(s.acked[this.seat] ?? 0);
    const lists = relays ?? [relay];
    this.remotes.forEach((r, i) => {
      for (const f of lists[i] ?? []) r.apply(f);
    });
    this.fresh = true;
  }

  /** The round trip, from the time the newest frame the server has applied was sent (smoothed; ignores a frame sent long ago, e.g. a stalled link). */
  private measureRtt(acked: number): void {
    let sent: number | undefined;
    for (const [seq, at] of this.sentAt) {
      if (seq <= acked) {
        sent = at;
        this.sentAt.delete(seq);
      }
    }
    if (sent === undefined) return;
    const rtt = Math.min(1.5, Math.max(0, this.clockS - sent));
    this.rttS = this.rttS === 0 ? rtt : this.rttS * 0.8 + rtt * 0.2;
  }

  /** Call once per fixed step AFTER the local scene has stepped. */
  step(stepS: number): void {
    this.clockS += stepS;
    this.sinceSend++;
    const m = this.intents.move;
    const beam = this.scene.ownBeamAngle?.() ?? null;
    const now: { mx: number; my: number; melee: boolean; sprint: boolean; aim?: number } = {
      mx: quantise(m.x),
      my: quantise(m.y),
      melee: this.intents.meleeHeld,
      sprint: this.intents.sprint,
    };
    // A beam's direction goes out in steps of about 2 degrees, and only while it pours.
    if (beam !== null) now.aim = Math.round(Math.round(beam / AIM_STEP) * AIM_STEP * 100) / 100;
    // A melee press since the last frame whose held state looks unchanged was a whole tap between frames: send it as a press so it is not lost.
    const downs = this.intents.meleeDowns;
    if (downs > this.meleeDowns && now.melee === this.lastSent.melee && this.pending.length < 6)
      this.pending.push('melee');
    this.meleeDowns = downs;
    const changed =
      now.mx !== this.lastSent.mx ||
      now.my !== this.lastSent.my ||
      now.melee !== this.lastSent.melee ||
      now.sprint !== this.lastSent.sprint ||
      now.aim !== this.lastSent.aim;
    if (
      this.pending.length > 0 ||
      now.melee !== this.lastSent.melee ||
      (changed && this.sinceSend >= CHANGE_EVERY_STEPS) ||
      this.sinceSend >= HEARTBEAT_STEPS
    ) {
      this.send({ seq: ++this.seq, ...now, press: this.pending });
      this.sentAt.set(this.seq, this.clockS);
      if (this.sentAt.size > 120) this.sentAt.delete(this.sentAt.keys().next().value as number);
      if (changed || this.pending.length > 0) this.changedSeq = this.seq;
      this.pending = [];
      this.lastSent = now;
      this.sinceSend = 0;
    }
    const last = this.buffer.latest;
    const mine = last?.fighters[this.seat];
    if (!last || !mine) return;
    const acked = last.acked[this.seat] ?? 0;
    this.scene.applyOnlineState(
      {
        me: mine,
        meStamina: acked >= this.changedSeq ? mine.stamina : null,
        caughtUp: acked >= this.changedSeq,
        deadzoneM: this.rttS > 0 ? lagDeadzoneM(this.rttS) : LAG_DEADZONE_M,
        latencyS: Math.min(0.4, this.rttS / 2),
        others: this.remoteSeatList.flatMap((o) => last.fighters[o] ?? []),
        illusions: (last.ill ?? []).map((i) => {
          const local = (seat: number) => (seat === this.seat ? 0 : 1 + this.remoteSeatList.indexOf(seat));
          return { ...i, c: local(i.c), found: i.found.map(local) };
        }),
        rifts: renameRifts(last.rift ?? [], (n) => {
          const seat = Number(n);
          return String(seat === this.seat ? 0 : 1 + this.remoteSeatList.indexOf(seat));
        }),
        seals: renameSeals(last.seals ?? [], (n) => {
          const seat = Number(n);
          return String(seat === this.seat ? 0 : 1 + this.remoteSeatList.indexOf(seat));
        }),
        witch: renameWitch(last.witch ?? [], (n) => {
          const seat = Number(n);
          return String(seat === this.seat ? 0 : 1 + this.remoteSeatList.indexOf(seat));
        }),
        shades: renameShades(last.shades ?? [], (n) => {
          const seat = Number(n);
          return String(seat === this.seat ? 0 : 1 + this.remoteSeatList.indexOf(seat));
        }),
        timeS: last.timeS,
        props: [...this.pendingProps.values()],
        broken: this.pendingBroken,
        fresh: this.fresh,
        team: teamView(last.team, this.seat),
      },
      stepS,
    );
    this.fresh = false;
    this.pendingProps.clear();
    this.pendingBroken = null;
  }

  dispose(): void {
    this.intents.onPress = null;
    for (const r of this.remotes) r.release();
  }
}
