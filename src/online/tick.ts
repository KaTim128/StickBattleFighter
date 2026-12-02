/**
 * Server tick pacing and message batching (owner, 02/12/2026: stay inside the Cloudflare free plan). The fight simulation (slice B) runs at a fixed
 * 20 Hz, inside the owner's 20 to 30 per second range, and everything that changed in a tick leaves as ONE frame per player, never one message per event.
 */
export const SERVER_TICK_HZ = 20;
export const SERVER_TICK_S = 1 / SERVER_TICK_HZ;
/** Largest catch-up after a stall: a long pause never replays a burst of steps. */
export const MAX_CATCH_UP_STEPS = 5;

/** Turns elapsed real time into whole fixed steps. */
export class TickClock {
  private carryS = 0;
  /** How many fixed steps are due after `dtS` more seconds (0 to MAX_CATCH_UP_STEPS). */
  advance(dtS: number): number {
    this.carryS += Math.max(0, dtS);
    const steps = Math.min(MAX_CATCH_UP_STEPS, Math.floor(this.carryS / SERVER_TICK_S + 1e-9));
    this.carryS = steps === MAX_CATCH_UP_STEPS ? 0 : this.carryS - steps * SERVER_TICK_S;
    return steps;
  }
}

/** Collects the events of one tick per recipient and hands each recipient a single JSON frame (null when nothing happened). */
export class FrameBatcher<E> {
  private readonly pending = new Map<string, E[]>();
  add(to: string, event: E): void {
    const list = this.pending.get(to);
    if (list) list.push(event);
    else this.pending.set(to, [event]);
  }
  /** One frame per recipient that has something, then empty. */
  flush(): Map<string, string> {
    const out = new Map<string, string>();
    for (const [to, events] of this.pending) out.set(to, JSON.stringify({ t: 'batch', events }));
    this.pending.clear();
    return out;
  }
}
