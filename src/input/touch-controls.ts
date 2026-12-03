import type { PlayerIntents, Vec2 } from './intents';
import { layoutHeight, layoutWidth, toLayout } from './screen-space';

/** Stick deflection from a finger offset (px): dead zone in the middle, length ≤ 1 at the rim. */
export function joystickVector(dx: number, dy: number, radiusPx: number, deadZone = 0.15): Vec2 {
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || radiusPx <= 0) return { x: 0, y: 0 };
  const raw = Math.min(1, dist / radiusPx);
  if (raw <= deadZone) return { x: 0, y: 0 };
  const scaled = (raw - deadZone) / (1 - deadZone); // smooth ramp after the dead zone
  return { x: (dx / dist) * scaled, y: (dy / dist) * scaled };
}

const RADIUS_PX = 56;

/**
 * Hold-and-drag aiming on an ability button (owner plan D4, 02/12/2026): while an aimed ability is being targeted, dragging the finger off its
 * button moves the target (the offset from where the finger went down, as a stick of `radiusPx`); lifting fires it; dragging back to the
 * middle of the button and lifting cancels. A plain tap still enters targeting the old way (tap again to confirm).
 */
export const DRAG_START_PX = 14;
export function dragAim(dx: number, dy: number, radiusPx: number): { move: Vec2; active: boolean } {
  const dist = Math.hypot(dx, dy);
  if (dist < DRAG_START_PX) return { move: { x: 0, y: 0 }, active: false };
  const k = Math.min(1, dist / radiusPx);
  return { move: { x: (dx / dist) * k, y: (dy / dist) * k }, active: true };
}
/** Dragging the finger this far past the ring (a share of its radius) starts a run; coming back inside this share stops it (owner, 02/12/2026). */
export const RUN_ON = 1.2;
export const RUN_OFF = 1.0;
/** Whether the stick means "run": past the ring, with a little hysteresis so a finger on the rim does not flicker between walking and running. */
export function stickRuns(distPx: number, radiusPx: number, wasRunning: boolean): boolean {
  return distPx > radiusPx * (wasRunning ? RUN_OFF : RUN_ON);
}
/** The left share of the screen where a finger starts the joystick (owner, 01/12/2026: anywhere on the left side); the rest swipes. */
export const STICK_ZONE = 0.5;

/**
 * Where the floating joystick is drawn for a touch at (x, y): under the finger, but kept inside the screen so the whole ring (and its full
 * travel) is visible and reachable even for a touch at the very edge. The finger's offset is still measured from this centre.
 */
export function joystickOrigin(
  x: number,
  y: number,
  width: number,
  height: number,
  radiusPx = RADIUS_PX,
  marginPx = 6,
): Vec2 {
  const m = radiusPx + marginPx;
  const clamp = (v: number, size: number): number => (size <= 2 * m ? size / 2 : Math.min(size - m, Math.max(m, v)));
  return { x: clamp(x, width), y: clamp(y, height) };
}

/**
 * A swipe on the empty part of the screen (owner, 12/11/2026: steer the Fire Beam by swiping).
 * Reports the way the finger is moving: the anchor trails at most `trailPx` behind the finger,
 * so turning the swipe turns the direction at once. Nothing until it has moved `deadPx`.
 */
export class SwipeTracker {
  private anchor: Vec2 | null = null;
  private moved = false;

  constructor(
    private readonly deadPx = 12,
    private readonly trailPx = 40,
  ) {}

  start(x: number, y: number): void {
    this.anchor = { x, y };
    this.moved = false;
  }

  /** The finger is here now: the swipe direction (screen, unit length), or null if not swiping yet. */
  move(x: number, y: number): Vec2 | null {
    const a = this.anchor;
    if (!a) return null;
    const dx = x - a.x;
    const dy = y - a.y;
    const d = Math.hypot(dx, dy);
    if (!this.moved && d < this.deadPx) return null;
    this.moved = true;
    if (d < 1e-6) return null;
    if (d > this.trailPx) {
      a.x = x - (dx / d) * this.trailPx;
      a.y = y - (dy / d) * this.trailPx;
    }
    return { x: dx / d, y: dy / d };
  }

  end(): void {
    this.anchor = null;
  }
}

/**
 * Flick detection for dodge (REQ-CTL-12): the stick goes from near-centre to
 * near-full deflection within a short window. Ordinary steering ramps up more
 * slowly and never triggers it.
 */
export class FlickDetector {
  private lowAtMs: number | null = null;
  private fired = false;

  constructor(
    private readonly windowMs = 120,
    private readonly low = 0.3,
    private readonly high = 0.9,
  ) {}

  /** Feed the stick magnitude (0..1) with a timestamp; returns true once per flick. */
  sample(magnitude: number, nowMs: number): boolean {
    if (magnitude < this.low) {
      this.lowAtMs = nowMs;
      this.fired = false;
      return false;
    }
    if (!this.fired && magnitude >= this.high && this.lowAtMs !== null && nowMs - this.lowAtMs <= this.windowMs) {
      this.fired = true;
      return true;
    }
    return false;
  }

  reset(): void {
    this.lowAtMs = null;
    this.fired = false;
  }
}

/**
 * Mobile and tablet controls (CONTROL_SCHEME §3): a floating joystick in the
 * left 40% of the screen and the contextual utility button (jump for now).
 * Hidden until the first touch, so desktop never shows them (REQ-CTL-2).
 * Combat buttons (REQ-CTL-1; owner 12/11/2026 added a fourth ability, SUP-20): MELEE plus A1–A4 and ULT in an arc; JUMP sits apart.
 */
/*
 * Targeting (owner, 12/11/2026): tapping an aimed ability (Teleport, the leaping ultimate) enters
 * targeting; while it lasts the joystick moves the target instead of the fighter, tapping the same
 * button again confirms, and the ✕ button (shown only while targeting) cancels.
 */

export function attachTouchControls(root: HTMLElement, intents: PlayerIntents): () => void {
  const layer = document.createElement('div');
  layer.className = 'touch-controls';
  layer.hidden = true;
  layer.innerHTML = `
    <div class="joystick" hidden><div class="joystick-knob"></div></div>
    <button class="util-button" type="button" aria-label="Jump">JUMP</button>
    <button class="dodge-button" type="button" aria-label="Dodge">DODGE</button>
    <button class="tag-button" type="button" aria-label="Tag teammate">TAG</button>
    <button class="melee-button" type="button" aria-label="Melee">MELEE</button>
    <button class="heavy-button" type="button" aria-label="Heavy attack">HEAVY</button>
    <button class="ability-button" data-slot="a1" type="button" aria-label="Ability 1">A1</button>
    <button class="ability-button" data-slot="a2" type="button" aria-label="Ability 2">A2</button>
    <button class="ability-button" data-slot="a3" type="button" aria-label="Ability 3">A3</button>
    <button class="ability-button" data-slot="a4" type="button" aria-label="Ability 4">A4</button>
    <button class="ability-button ult" data-slot="ult" type="button" aria-label="Ultimate">ULT</button>
    <button class="aim-cancel-button" type="button" aria-label="Cancel targeting">✕</button>`;
  root.appendChild(layer);
  const stick = layer.querySelector<HTMLElement>('.joystick')!;
  const knob = layer.querySelector<HTMLElement>('.joystick-knob')!;
  const util = layer.querySelector<HTMLButtonElement>('.util-button')!;
  const dodge = layer.querySelector<HTMLButtonElement>('.dodge-button')!;
  const melee = layer.querySelector<HTMLButtonElement>('.melee-button')!;
  const abilityButtons = [...layer.querySelectorAll<HTMLButtonElement>('.ability-button')];

  let stickPointer: number | null = null;
  let running = false;
  const flick = new FlickDetector();
  let origin = { x: 0, y: 0 };

  const reveal = (): void => {
    layer.hidden = false;
    document.body.classList.add('touch-mode'); // the HUD shows cooldowns on the buttons instead of the desktop bar
  };
  const showForTouch = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') reveal();
  };
  // A phone or tablet has its controls from the start. They used to appear only once a touch reached the page, and a touch on a button that
  // stops the event (the ability-info "i", for one) never did: the controls stayed hidden and the game could not be played.
  if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) reveal();
  // Any touch reveals them too, even one a button keeps from bubbling (capture phase, before anything can stop it).
  window.addEventListener('pointerdown', showForTouch, true);
  // A finger on the empty right part of the screen swipes (steers a beam).
  let swipePointer: number | null = null;
  const swipe = new SwipeTracker();
  const onDown = (e: PointerEvent): void => {
    showForTouch(e);
    // A finger that lands on any button (or something inside one) belongs to that button, never to the stick or the swipe.
    if (e.pointerType !== 'touch' || (e.target as Element | null)?.closest?.('button')) return;
    const at = toLayout(e.clientX, e.clientY);
    if (at.x > layoutWidth() * STICK_ZONE) {
      if (swipePointer === null && !(e.target as Element | null)?.closest?.('.settings-panel, .main-menu')) {
        swipePointer = e.pointerId;
        swipe.start(at.x, at.y);
      }
      return;
    }
    if (stickPointer !== null) return;
    stickPointer = e.pointerId;
    origin = joystickOrigin(at.x, at.y, layoutWidth(), layoutHeight());
    stick.style.left = `${origin.x}px`;
    stick.style.top = `${origin.y}px`;
    stick.hidden = false;
    knob.style.transform = 'translate(-50%, -50%)';
    flick.reset();
    flick.sample(0, e.timeStamp);
  };
  const onMove = (e: PointerEvent): void => {
    if (abilityDrag && e.pointerId === abilityDrag.id) {
      // Dragging off the button while an aimed ability is being targeted moves the target.
      if (document.body.classList.contains('aiming') || abilityDrag.dragged) {
        const a = dragAim(e.clientX - abilityDrag.x, e.clientY - abilityDrag.y, RADIUS_PX);
        if (a.active) abilityDrag.dragged = true;
        if (abilityDrag.dragged) intents.setMoveFromScreen('touch', a.move);
      }
      return;
    }
    const at = toLayout(e.clientX, e.clientY);
    if (e.pointerId === swipePointer) {
      const v = swipe.move(at.x, at.y);
      if (v) intents.setSwipeFromScreen(v);
      return;
    }
    if (e.pointerId !== stickPointer) return;
    const dx = at.x - origin.x;
    const dy = at.y - origin.y;
    const v = joystickVector(dx, dy, RADIUS_PX);
    const k = Math.min(1, Math.hypot(dx, dy) / RADIUS_PX) / (Math.hypot(dx, dy) || 1);
    knob.style.transform = `translate(calc(-50% + ${dx * k * RADIUS_PX}px), calc(-50% + ${dy * k * RADIUS_PX}px))`;
    intents.setMoveFromScreen('touch', v);
    running = stickRuns(Math.hypot(dx, dy), RADIUS_PX, running);
    intents.sprint = running;
    stick.classList.toggle('running', running);
    if (flick.sample(Math.hypot(v.x, v.y), e.timeStamp)) intents.pressDodge('flick');
  };
  const onUp = (e: PointerEvent): void => {
    if (abilityDrag && e.pointerId === abilityDrag.id) {
      const d = abilityDrag;
      abilityDrag = null;
      if (d.dragged) {
        intents.setMove('touch', { x: 0, y: 0 });
        // Lifting over the button's own middle cancels; anywhere else fires the aimed ability.
        const back = dragAim(e.clientX - d.x, e.clientY - d.y, RADIUS_PX).active === false;
        if (back) intents.pressAimCancel();
        else intents.pressAbility(d.slot);
      }
      return;
    }
    if (e.pointerId === swipePointer) {
      swipePointer = null;
      swipe.end();
      intents.setSwipeFromScreen(null);
      return;
    }
    if (e.pointerId !== stickPointer) return;
    stickPointer = null;
    stick.hidden = true;
    running = false;
    intents.sprint = false;
    stick.classList.remove('running');
    intents.setMove('touch', { x: 0, y: 0 });
  };
  // A lifted finger must never leave the stick or swipe stuck on (a missed pointerup, a notification, the app losing focus): once no finger
  // is down, or the page is hidden, both are released and the fighter stops.
  const releaseAll = (): void => {
    if (stickPointer !== null) {
      stickPointer = null;
      stick.hidden = true;
      running = false;
      intents.sprint = false;
      stick.classList.remove('running');
      intents.setMove('touch', { x: 0, y: 0 });
    }
    if (swipePointer !== null) {
      swipePointer = null;
      swipe.end();
      intents.setSwipeFromScreen(null);
    }
  };
  const onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length === 0) releaseAll();
  };
  const onHidden = (): void => releaseAll();
  window.addEventListener('touchend', onTouchEnd);
  window.addEventListener('touchcancel', onTouchEnd);
  window.addEventListener('blur', onHidden);
  document.addEventListener('visibilitychange', onHidden);
  // The contextual utility button: jump, or pick up / throw when there is something to grab or carry.
  const onUtil = (e: PointerEvent): void => {
    e.preventDefault();
    intents.interactPress(true);
  };
  const onUtilUp = (): void => intents.interactRelease();
  // Dodge: always a back-step away from where the fighter faces (owner, 12/11/2026).
  const onDodge = (e: PointerEvent): void => {
    e.preventDefault();
    intents.pressDodge('button');
  };
  const onMelee = (e: PointerEvent): void => {
    e.preventDefault();
    intents.meleePress(); // tap = attack, hold = block
  };
  const onMeleeUp = (): void => intents.meleeRelease();
  /** The finger holding an ability button, for hold-and-drag aiming. */
  let abilityDrag: {
    id: number;
    slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult';
    x: number;
    y: number;
    dragged: boolean;
  } | null = null;
  const onAbility = (e: PointerEvent): void => {
    e.preventDefault();
    const slot = (e.currentTarget as HTMLElement).dataset.slot;
    if (slot === 'a1' || slot === 'a2' || slot === 'a3' || slot === 'a4' || slot === 'ult') {
      intents.pressAbility(slot);
      abilityDrag = { id: e.pointerId, slot, x: e.clientX, y: e.clientY, dragged: false };
    }
  };
  for (const b of abilityButtons) b.addEventListener('pointerdown', onAbility);

  const heavy = layer.querySelector<HTMLButtonElement>('.heavy-button')!;
  const onHeavy = (e: PointerEvent): void => {
    e.preventDefault();
    intents.pressHeavy();
  };
  heavy.addEventListener('pointerdown', onHeavy);
  const cancel = layer.querySelector<HTMLButtonElement>('.aim-cancel-button')!;
  const onCancel = (e: PointerEvent): void => {
    e.preventDefault();
    intents.pressAimCancel();
  };
  cancel.addEventListener('pointerdown', onCancel);
  const noDefault = (e: Event): void => e.preventDefault();
  layer.addEventListener('contextmenu', noDefault);
  layer.addEventListener('selectstart', noDefault);

  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  util.addEventListener('pointerdown', onUtil);
  dodge.addEventListener('pointerdown', onDodge);
  // 3 vs 3 (owner, 13/11/2026): swap in the next teammate (the button only shows in team fights).
  const tag = layer.querySelector<HTMLButtonElement>('.tag-button')!;
  const onTag = (e: PointerEvent): void => {
    e.preventDefault();
    intents.pressTag();
  };
  tag.addEventListener('pointerdown', onTag);
  util.addEventListener('pointerup', onUtilUp);
  util.addEventListener('pointercancel', onUtilUp);
  melee.addEventListener('pointerdown', onMelee);
  melee.addEventListener('pointerup', onMeleeUp);
  melee.addEventListener('pointercancel', onMeleeUp);
  melee.addEventListener('pointerleave', onMeleeUp);
  return () => {
    cancel.removeEventListener('pointerdown', onCancel);
    heavy.removeEventListener('pointerdown', onHeavy);
    for (const b of abilityButtons) b.removeEventListener('pointerdown', onAbility);
    layer.removeEventListener('contextmenu', noDefault);
    layer.removeEventListener('selectstart', noDefault);
    melee.removeEventListener('pointerdown', onMelee);
    melee.removeEventListener('pointerup', onMeleeUp);
    melee.removeEventListener('pointercancel', onMeleeUp);
    melee.removeEventListener('pointerleave', onMeleeUp);
    window.removeEventListener('pointerdown', showForTouch, true);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    window.removeEventListener('blur', onHidden);
    document.removeEventListener('visibilitychange', onHidden);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    util.removeEventListener('pointerdown', onUtil);
    dodge.removeEventListener('pointerdown', onDodge);
    tag.removeEventListener('pointerdown', onTag);
    util.removeEventListener('pointerup', onUtilUp);
    util.removeEventListener('pointercancel', onUtilUp);
    layer.remove();
  };
}

/** What the contextual utility button does right now (CONTROL_SCHEME: its icon changes). */
export type UtilityAction = 'jump' | 'pickup' | 'throw';

const UTILITY_LABELS: Readonly<Record<UtilityAction, string>> = { jump: 'JUMP', pickup: 'GRAB', throw: 'THROW' };

/**
 * While a beam pours (owner, 12/11/2026) the joystick aims instead of moving: it turns orange and
 * reads AIM, and goes back to normal the moment the beam ends (cheap: only on change).
 */
export function showStickAiming(root: ParentNode, aiming: boolean): void {
  const stick = root.querySelector<HTMLElement>('.joystick');
  if (!stick || stick.classList.contains('aiming') === aiming) return;
  stick.classList.toggle('aiming', aiming);
}

/** Relabel the utility button (cheap: touches the DOM only when the action changes). */
export function showUtilityAction(root: ParentNode, action: UtilityAction): void {
  const util = root.querySelector<HTMLButtonElement>('.util-button');
  if (!util || util.dataset.action === action) return;
  util.dataset.action = action;
  util.textContent = UTILITY_LABELS[action];
  util.setAttribute('aria-label', action === 'jump' ? 'Jump' : action === 'pickup' ? 'Pick up' : 'Throw');
}

/** Show the dodge cooldown on the DODGE button: 1 = ready, 0 = just used (cheap: only on change). */
export function showDodgeReady(root: ParentNode, ready: number): void {
  const button = root.querySelector<HTMLButtonElement>('.dodge-button');
  if (!button) return;
  const pct = `${Math.round(Math.max(0, Math.min(1, ready)) * 100)}%`;
  if (button.style.getPropertyValue('--fill') !== pct) button.style.setProperty('--fill', pct);
}
