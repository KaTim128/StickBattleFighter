/**
 * Device-independent player intents (INV-6, CONTROL_SCHEME §5). Devices write
 * here; gameplay reads here and never touches keyboards or touchscreens.
 * Phase 2 covers movement and jump; combat intents arrive in Phase 5+.
 */
export interface Vec2 {
  x: number;
  y: number;
}

/** Clamp a stick/keyboard vector to length ≤ 1 so diagonals are never faster. */
export function clampToUnit(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  return len > 1 ? { x: v.x / len, y: v.y / len } : { x: v.x, y: v.y };
}

/** Up to three taps can wait for the fixed step. */
const MAX_QUEUED_MELEE_EDGES = 6;

/** Which ability button was pressed (the same ids as the ability framework's slots). */
/** How long a dodge pressed too early is remembered, seconds (master plan B16). */
export const DODGE_BUFFER_S = 0.18;

export type AbilityPress = 'a1' | 'a2' | 'a3' | 'a4' | 'ult';

export class PlayerIntents {
  private readonly sources = new Map<string, Vec2>();
  private jumpQueued = false;

  /** Online play (TD-188): told of every one-shot button press as it happens, so it can be sent to the server. */
  onPress: ((kind: 'heavy' | 'dodge' | 'jump' | 'interact' | 'interactJump' | 'tag' | AbilityPress) => void) | null =
    null;

  /**
   * How a direction on screen maps to the world. Movement intents are WORLD directions (what the
   * simulation uses); devices report SCREEN directions through `setMoveFromScreen`, which this
   * maps. Identity for a top-down view; the 2.5D view turns it (TD-045) so W walks up the screen.
   */
  screenToWorld: (v: Vec2) => Vec2 = (v) => v;

  /** A device's stick or keys, as a screen direction (+x right, +y down the screen). */
  setMoveFromScreen(source: string, v: Vec2): void {
    this.setMove(source, this.screenToWorld(clampToUnit(v)));
  }

  /** Each source's movement as a world direction (devices use `setMoveFromScreen`; tests may set this directly). */
  setMove(source: string, v: Vec2): void {
    if (v.x === 0 && v.y === 0) this.sources.delete(source);
    else this.sources.set(source, clampToUnit(v));
  }

  /** One device's movement (world direction), or null when it is idle. */
  moveFrom(source: string): Vec2 | null {
    return this.sources.get(source) ?? null;
  }

  /** Combined movement from every device except `source` (Fire Beam: the touch stick aims instead of walking). */
  moveExcluding(source: string): Vec2 {
    let x = 0;
    let y = 0;
    for (const [k, v] of this.sources) {
      if (k === source) continue;
      x += v.x;
      y += v.y;
    }
    return clampToUnit({ x, y });
  }

  /** Combined movement from all devices, never longer than 1. */
  get move(): Vec2 {
    let x = 0;
    let y = 0;
    for (const v of this.sources.values()) {
      x += v.x;
      y += v.y;
    }
    return clampToUnit({ x, y });
  }

  /** A press is remembered until one simulation step consumes it, so short taps are never lost. */
  pressJump(): void {
    this.jumpQueued = true;
    this.onPress?.('jump');
  }

  consumeJump(): boolean {
    const queued = this.jumpQueued;
    this.jumpQueued = false;
    return queued;
  }

  // ---- Button 1 (melee). Tap = attack, hold = block (CONTROL_SCHEME, REQ-CTL-11).
  // Devices report press and release; the game decides tap vs hold on its fixed step.
  // Edges are queued, not flags, so two quick taps landing between two steps (a slow frame
  // or hit-stop) are both kept: each step consumes at most one press-and-release.
  private meleeDown = false;
  private meleeEdges: ('down' | 'up')[] = [];

  /** Melee presses so far (online play sends a tap that began and ended between two frames, TD-190). */
  meleeDowns = 0;

  meleePress(): void {
    if (!this.meleeDown) {
      this.queueEdge('down');
      this.meleeDowns++;
    }
    this.meleeDown = true;
  }

  meleeRelease(): void {
    if (this.meleeDown) this.queueEdge('up');
    this.meleeDown = false;
  }

  /** A quick tap (press and release), e.g. from tests or a tap faster than one step. */
  pressMelee(): void {
    this.meleePress();
    this.meleeRelease();
  }

  get meleeHeld(): boolean {
    return this.meleeDown;
  }

  /** The next press and/or release edge, one tap per step; later taps wait for later steps. */
  consumeMeleeEdges(): { pressed: boolean; released: boolean } {
    const pressed = this.meleeEdges[0] === 'down';
    if (pressed) this.meleeEdges.shift();
    const released = this.meleeEdges[0] === 'up';
    if (released) this.meleeEdges.shift();
    return { pressed, released };
  }

  private queueEdge(edge: 'down' | 'up'): void {
    if (this.meleeEdges.length >= MAX_QUEUED_MELEE_EDGES) return; // ignore mashing beyond a few taps
    this.meleeEdges.push(edge);
  }

  // ---- Buttons 2–5: abilities 1–3 and the ultimate (CONTROL_SCHEME §3–4). Queued so a press
  // between steps is never lost; at most two wait (no buffering a whole rotation).
  private readonly abilityQueue: AbilityPress[] = [];

  pressAbility(slot: AbilityPress): void {
    this.onPress?.(slot);
    if (this.abilityQueue.length < 2) this.abilityQueue.push(slot);
  }

  /** The press about to be taken. */
  get nextAbility(): AbilityPress | null {
    return this.abilityQueue[0] ?? null;
  }

  consumeAbility(): AbilityPress | null {
    return this.abilityQueue.shift() ?? null;
  }

  private early: AbilityPress | null = null;
  private earlyS = 0;

  /**
   * The ability pressed this step. `rising`: he is just getting up and cannot start it yet, so the press waits as long as an early dodge does. Online this
   * also keeps a phone and the server together: without it a press in the last moments is refused on the one and accepted, a few frames later, on the other.
   */
  bufferedAbility(stepS: number, rising: boolean): AbilityPress | null {
    const fresh = this.consumeAbility();
    if (fresh) {
      this.early = fresh;
      this.earlyS = DODGE_BUFFER_S;
    } else this.earlyS -= stepS;
    if (this.earlyS <= 0) this.early = null;
    if (rising) return null;
    const slot = this.early;
    this.early = null;
    return slot;
  }

  // ---- Heavy Attack (owner, 12/11/2026): each fighter's own heavy blow. One press queued at most.
  private heavyQueued = false;

  pressHeavy(): void {
    this.heavyQueued = true;
    this.onPress?.('heavy');
  }

  consumeHeavy(): boolean {
    const queued = this.heavyQueued;
    this.heavyQueued = false;
    return queued;
  }

  // ---- Fire Beam rotation (owner, 12/11/2026): while a beam pours, held keys sweep it left (−1)
  // or right (+1). Outside a beam these keys do their normal jobs.
  beamTurnLeft = false;
  beamTurnRight = false;

  /** −1 sweeping left, +1 right, 0 neither or both. */
  get beamTurn(): number {
    return (this.beamTurnRight ? 1 : 0) - (this.beamTurnLeft ? 1 : 0);
  }

  // ---- Cancel targeting (owner, 12/11/2026): Escape on desktop, the ✕ button on touch. While an
  // ability is being aimed this calls it off without casting; otherwise it is ignored.
  private aimCancelQueued = false;

  pressAimCancel(): void {
    this.aimCancelQueued = true;
  }

  consumeAimCancel(): boolean {
    const queued = this.aimCancelQueued;
    this.aimCancelQueued = false;
    return queued;
  }

  // ---- Swipe on the empty part of the screen (touch, owner 12/11/2026): steers a beam. The
  // direction the finger is moving, as a world direction, or null with no swipe.
  private swipeValue: Vec2 | null = null;

  setSwipeFromScreen(v: Vec2 | null): void {
    const len = v ? Math.hypot(v.x, v.y) : 0;
    this.swipeValue = v && len > 0 ? this.screenToWorld({ x: v.x / len, y: v.y / len }) : null;
  }

  get swipe(): Vec2 | null {
    return this.swipeValue;
  }

  // ---- Mouse pointer (desktop): where the cursor is over the game, in CSS pixels of the game
  // area. `pointerMoves` counts moves so the game can tell a fresh hover from a stale one.
  private pointerAt: Vec2 | null = null;
  private pointerMoveCount = 0;

  setPointer(p: Vec2 | null): void {
    this.pointerAt = p ? { x: p.x, y: p.y } : null;
    if (p) this.pointerMoveCount++;
  }

  get pointer(): Vec2 | null {
    return this.pointerAt;
  }

  get pointerMoves(): number {
    return this.pointerMoveCount;
  }

  /** Online (TD-190): a networked player's beam direction in radians, from their input frames; null when their beam is not pouring. */
  netAim: number | null = null;

  // ---- Sprint (hold Shift by default): faster running while held.
  sprint = false;

  /** Peek (Hide and Seek): held with the heavy-attack key; the view leans, the body stays put. */
  peek = false;

  // ---- Dodge: only the dedicated control (the key, a right click or the DODGE button), never the movement stick (owner, 04/12/2026).
  private dodgeQueued = false;
  private dodgeBufferS = 0;

  /** How the last dodge was asked for (the tutorial checks it): a key or click, or the DODGE button. */
  lastDodgeVia: 'key' | 'button' = 'key';

  pressDodge(via: 'key' | 'button' = 'key'): void {
    this.lastDodgeVia = via;
    this.dodgeQueued = true;
    this.onPress?.('dodge');
  }

  consumeDodge(): boolean {
    const queued = this.dodgeQueued;
    this.dodgeQueued = false;
    this.dodgeBufferS = 0;
    return queued;
  }

  /**
   * Input buffer (master plan B16): a dodge pressed a moment too early (still recovering, the
   * cooldown almost over, stamina about to be enough) is remembered for `DODGE_BUFFER_S` and tried
   * every step, so it fires as soon as it can instead of being dropped. Call once per step; it is
   * true while a press is waiting. `clearDodgeBuffer` ends the wait once the dodge has started.
   */
  bufferedDodge(stepS: number): boolean {
    if (this.dodgeQueued) {
      this.dodgeQueued = false;
      this.dodgeBufferS = DODGE_BUFFER_S;
    } else this.dodgeBufferS = Math.max(0, this.dodgeBufferS - stepS);
    return this.dodgeBufferS > 0;
  }

  clearDodgeBuffer(): void {
    this.dodgeBufferS = 0;
  }

  // ---- Tag (3 vs 3, owner 13/11/2026): swap in the next teammate.
  private tagQueued = false;

  pressTag(): void {
    this.tagQueued = true;
    this.onPress?.('tag');
  }

  consumeTag(): boolean {
    const queued = this.tagQueued;
    this.tagQueued = false;
    return queued;
  }

  // ---- Pick up / throw (REQ-CTL-13, TD-016): one contextual button. Desktop G or U is a pure
  // interact key; the touch utility button also jumps when there is nothing to pick up or throw.
  // Press = pick up or (on release) throw; hold while carrying = put down. Edges are queued.
  private interactDown = false;
  private readonly interactEdges: { down: boolean; orJump: boolean }[] = [];

  interactPress(orJump = false): void {
    if (!this.interactDown) this.onPress?.(orJump ? 'interactJump' : 'interact');
    if (!this.interactDown && this.interactEdges.length < 4) this.interactEdges.push({ down: true, orJump });
    this.interactDown = true;
  }

  interactRelease(): void {
    if (this.interactDown && this.interactEdges.length < 4) this.interactEdges.push({ down: false, orJump: false });
    this.interactDown = false;
  }

  get interactHeld(): boolean {
    return this.interactDown;
  }

  /** The next press or release, one per step. */
  consumeInteract(): { down: boolean; orJump: boolean } | null {
    return this.interactEdges.shift() ?? null;
  }

  clear(): void {
    this.interactDown = false;
    this.interactEdges.length = 0;
    this.sources.clear();
    this.jumpQueued = false;
    this.meleeDown = false;
    this.meleeEdges.length = 0;
    this.dodgeQueued = false;
    this.dodgeBufferS = 0;
    this.early = null;
    this.aimCancelQueued = false;
    this.heavyQueued = false;
    this.beamTurnLeft = false;
    this.beamTurnRight = false;
    this.netAim = null;
    this.sprint = false;
    this.peek = false;
    this.abilityQueue.length = 0;
  }
}
