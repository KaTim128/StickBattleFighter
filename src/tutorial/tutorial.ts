import { DEFENCE } from '../combat/combatant';
import { CLASH } from '../data/combat/clash';

/**
 * The tutorial (owner, 13/11/2026: "Practice mode ... select tutorial"; REQ-TUT; rewritten 03/12/2026): a detailed guided run in the training yard that
 * always uses one fixed fighter. It teaches the screen (health, stamina, the opponent's bar, the abilities), every control, the dodge button,
 * every ability, grabbing and throwing a crate, the ultimate meter and how a Punch Clash works (and what makes one easier or harder). Steps are either a tip to read (press Next) or
 * something to do; the page highlights the control or bar a step is about. Pure rules: the page feeds in what the player did each frame
 * (`TutorialObservation`), the overlay shows the step.
 */
export type TutorialStepId =
  | 'welcome'
  | 'hud-health'
  | 'hud-stamina'
  | 'hud-foe'
  | 'hud-abilities'
  | 'move'
  | 'sprint'
  | 'jump'
  | 'punch'
  | 'combo'
  | 'heavy'
  | 'block'
  | 'dodge-button'
  | 'dodge-key'
  | 'dodge-fatigue'
  | 'loadout'
  | 'a1'
  | 'a2'
  | 'a3'
  | 'a4'
  | 'ult-meter'
  | 'ult'
  | 'grab'
  | 'throw'
  | 'clash-what'
  | 'clash-factors'
  | 'clash-result'
  | 'clash-practice'
  | 'rules'
  | 'finish';

export interface TutorialStep {
  readonly id: TutorialStepId;
  readonly title: string;
  /** What to know or do, with `{key}` placeholders filled in for the player's device, keys and the fighter's own numbers. */
  readonly text: string;
  /** A tip to read (the player presses Next) or something to do (finishes by itself when done). */
  readonly kind: 'info' | 'action';
  /** Only on this kind of device (a touch screen has a DODGE button; a keyboard has a dodge key). */
  readonly only?: 'touch' | 'desktop';
  /** CSS selectors of the controls or bars this step is about: they pulse so the player knows what to look at or press. */
  readonly highlight?: readonly string[];
  /** Mark the area of the screen where the joystick works: a plain walk or a run (past the ring). */
  readonly stickHint?: 'move' | 'run';
  /** The training dummy holds its guard during this step (it never attacks anywhere in the tutorial, owner 04/12/2026). */
  readonly dummyGuards?: boolean;
  /** The ultimate meter is filled for this step (and stays full until the ultimate is used). */
  readonly fillMeter?: boolean;
  /** A Punch Clash is started for the player to practise on. */
  readonly startClash?: boolean;
}

const ULT = ['.ability-button.ult', '.ability-slot.ult'] as const;
const slot = (s: 'a1' | 'a2' | 'a3' | 'a4') =>
  [`.ability-button[data-slot="${s}"]`, `.ability-slot[data-slot="${s}"]`] as const;

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'welcome',
    title: 'Welcome',
    kind: 'info',
    text: 'This tutorial always uses {fighterName} ({weight} kg, {style}). Read each tip and press NEXT. When it says DO IT, use the glowing control.',
  },
  {
    id: 'hud-health',
    title: 'Health bar',
    kind: 'info',
    highlight: ['.th-left .th-hp'],
    text: 'The green bar is YOUR health. It drops when you are hit (the red trail is what you lost). At 0 you are knocked out.',
  },
  {
    id: 'hud-stamina',
    title: 'Stamina strip',
    kind: 'info',
    highlight: ['.th-left .th-st'],
    text: 'The orange strip is STAMINA. Abilities (like {a1name}: {a1cost}) and dodges ({dodgeCost}) use it; it refills when you rest. Punches are free.',
  },
  {
    id: 'hud-foe',
    title: 'The rest of the top bar',
    kind: 'info',
    highlight: ['.th-right', '.th-centre'],
    text: 'The right side is your OPPONENT: health, stamina and status tags (BURNING, STUNNED, GUARD, DOWN, KO). The middle is the timer.',
  },
  {
    id: 'hud-abilities',
    title: 'Ability buttons',
    kind: 'info',
    highlight: ['.ability-bar', '.ability-button', '.ability-info-button'],
    text: 'The round ABILITY buttons are your abilities, ULT is your ultimate. Dark = cooling down, grey = not enough stamina. The i button explains each one.',
  },
  {
    id: 'move',
    title: 'Move',
    kind: 'action',
    stickHint: 'move',
    text: 'DO IT: {moveHow}. Walk about 3 metres.',
  },
  {
    id: 'sprint',
    title: 'Sprint',
    kind: 'action',
    stickHint: 'run',
    text: 'DO IT: {sprintHow}. Sprinting is much faster.',
  },
  {
    id: 'jump',
    title: 'Jump',
    kind: 'action',
    highlight: ['.util-button'],
    text: 'DO IT: {jumpHow}. Jumping clears low obstacles.',
  },
  {
    id: 'punch',
    title: 'Punch',
    kind: 'action',
    highlight: ['.melee-button'],
    text: 'DO IT: walk to the dummy and tap {attack}. Punches cost no stamina.',
  },
  {
    id: 'combo',
    title: 'Combo',
    kind: 'action',
    highlight: ['.melee-button'],
    text: "DO IT: keep tapping {attack} in a steady rhythm. Each tap chains the next move of the fighter's combo, and the last one hits hardest. Land 4 hits.",
  },
  {
    id: 'heavy',
    title: 'Heavy attack',
    kind: 'action',
    dummyGuards: true,
    highlight: ['.heavy-button'],
    text: 'DO IT: the dummy is guarding. Use {heavy} on it: slow but strong, it breaks a guard and knocks down. If it misses, you are open.',
  },
  {
    id: 'block',
    title: 'Block and parry',
    kind: 'action',
    highlight: ['.melee-button'],
    text: 'DO IT: HOLD {attack} to guard. Blocked hits do only {chip}% damage but drain stamina. Guard just before a hit lands to PARRY it and stun the attacker.',
  },
  {
    id: 'dodge-button',
    title: 'Dodge',
    kind: 'action',
    only: 'touch',
    highlight: ['.dodge-button'],
    text: 'DO IT: tap the glowing DODGE button. For a moment nothing can hurt you. Only this button dodges: the stick only walks.',
  },
  {
    id: 'dodge-key',
    title: 'Dodge',
    kind: 'action',
    only: 'desktop',
    text: 'DO IT: dodge with {dodge}. For a moment nothing can hurt you. Only this key dodges: the movement keys only walk.',
  },
  {
    id: 'dodge-fatigue',
    title: 'Dodge tiredness',
    kind: 'info',
    highlight: ['.th-left .th-st'],
    text: 'A dodge costs {dodgeCost} stamina. Spamming it costs more, waits longer and protects less. Rest to reset.',
  },
  {
    id: 'loadout',
    title: 'Five abilities, four slots',
    kind: 'info',
    text: "Every fighter has FIVE abilities but only FOUR ability buttons, plus the ultimate. On the fighter select screen you choose which four to equip. This tutorial uses the standard four; the fighter's fifth is {a5name}. Next you will use each of the four.",
  },
  {
    id: 'a1',
    title: 'Ability 1',
    kind: 'action',
    highlight: slot('a1'),
    text: 'DO IT: use {a1name} ({a1how}). Costs {a1cost} stamina, {a1cd} s cooldown. {a1desc}',
  },
  {
    id: 'a2',
    title: 'Ability 2',
    kind: 'action',
    highlight: slot('a2'),
    text: 'DO IT: use {a2name} ({a2how}). Costs {a2cost} stamina, {a2cd} s cooldown. {a2desc}',
  },
  {
    id: 'a3',
    title: 'Ability 3',
    kind: 'action',
    highlight: slot('a3'),
    text: 'DO IT: use {a3name} ({a3how}). Costs {a3cost} stamina, {a3cd} s cooldown. {a3desc} {beam}',
  },
  {
    id: 'a4',
    title: 'Ability 4',
    kind: 'action',
    highlight: slot('a4'),
    text: 'DO IT: use {a4name} ({a4how}). Costs {a4cost} stamina, {a4cd} s cooldown. {a4desc}',
  },
  {
    id: 'ult-meter',
    title: 'The ultimate meter',
    kind: 'info',
    fillMeter: true,
    highlight: ULT,
    text: 'ULT is your ultimate. No stamina: its METER fills as you deal and take damage, and it glows when READY. We filled it for you.',
  },
  {
    id: 'ult',
    title: 'Ultimate',
    kind: 'action',
    fillMeter: true,
    highlight: ULT,
    text: 'DO IT: unleash {ultname} ({ulthow}). {ultdesc}',
  },
  {
    id: 'grab',
    title: 'Pick up a crate',
    kind: 'action',
    highlight: ['.util-button'],
    text: 'DO IT: walk up to one of the practice crates on the floor, then {grabHow} to pick it up.',
  },
  {
    id: 'throw',
    title: 'Throw it',
    kind: 'action',
    highlight: ['.util-button'],
    text: 'DO IT: {throwHow} to throw the crate at the dummy.',
  },
  {
    id: 'clash-what',
    title: 'Punch Clash 1: what it is',
    kind: 'info',
    highlight: ['.melee-button'],
    text: 'CLASH: when two fighters keep trading hits up close ({contacts} in {window} s), fists lock. Then MASH {attack} for {mashS} s: tap as fast as you can!',
  },
  {
    id: 'clash-factors',
    title: 'Punch Clash 2: who wins',
    kind: 'info',
    text: 'Tap faster than your rival. Heavier fighters get a small bonus. You: factor {factor}. Dummy: {foeFactor}.',
  },
  {
    id: 'clash-result',
    title: 'Punch Clash 3: the result',
    kind: 'info',
    text: 'Higher power wins and lands a big FINISHER. Within {tie}% is a STALEMATE: both are thrown back and stunned.',
  },
  {
    id: 'clash-practice',
    title: 'Punch Clash: try it',
    kind: 'action',
    startClash: true,
    highlight: ['.melee-button', '.clash-hud'],
    text: 'DO IT: a clash started! MASH {attack} as fast as you can!',
  },
  {
    id: 'rules',
    title: 'How a fight is won',
    kind: 'info',
    text: 'Knock the opponent out (health 0) before the timer ends, or have more health when it does. In the Open Zone nobody wins: a KO gets up again after {koS} s.',
  },
  { id: 'finish', title: 'Finish', kind: 'info', text: '' },
];

/** What the player did since the last frame (built by the page from the fight). */
export interface TutorialObservation {
  /** Metres moved this frame. */
  readonly movedM: number;
  /** Hits the player landed this frame. */
  readonly hits: number;
  readonly heavy: boolean;
  readonly guarding: boolean;
  /** How a dodge that began this frame was asked for (a key or click, or the DODGE button), else null. */
  readonly dodged: 'key' | 'button' | null;
  /** The player is holding a crate (or other object) up. */
  readonly carrying: boolean;
  /** Running this frame (moving with sprint on). */
  readonly sprinting: boolean;
  /** A jump began this frame. */
  readonly jumped: boolean;
  /** The ability slot being cast now (the ultimate is `ult`), or null. */
  readonly slot: 'a1' | 'a2' | 'a3' | 'a4' | 'ult' | null;
  /** A Punch Clash has ended since the last frame. */
  readonly clashDone: boolean;
}

/** How much of each step is needed. */
const NEED = { moveM: 3, sprintM: 3, comboHits: 4, blockS: 1 } as const;

/** The numbers the texts quote, straight from the game's own data so they never go out of date. */
export const TUTORIAL_NUMBERS = {
  dodgeCost: DEFENCE.dodgeCost,
  guardS: DEFENCE.blockHoldS,
  chip: Math.round(DEFENCE.chipFraction * 100),
  parryMs: Math.round(DEFENCE.parryWindowS * 1000),
  iframeMs: Math.round(DEFENCE.dodgeInvulnS * 1000),
  contacts: CLASH.triggerContacts,
  window: CLASH.triggerWindowS,
  minEach: CLASH.minEachSide,
  range: CLASH.triggerRangeM,
  mashS: CLASH.mashS,
  tie: Math.round(CLASH.tieFraction * 100),
  clashCd: CLASH.cooldownS,
  koS: DEFENCE.koRespawnS,
} as const;

export class TutorialRun {
  private index = 0;
  private movedM = 0;
  private sprintM = 0;
  private hits = 0;
  private guardS = 0;
  /** Seconds since the current step was finished (a short pause before the next). */
  private doneS = -1;
  private readonly steps: readonly TutorialStep[];

  /** `touch`: a touch screen (swipe dodge and DODGE button) or a keyboard (one dodge key). */
  constructor(touch: boolean) {
    this.steps = TUTORIAL_STEPS.filter((s) => !s.only || s.only === (touch ? 'touch' : 'desktop'));
  }

  get step(): TutorialStep | null {
    return this.steps[this.index] ?? null;
  }

  get stepNumber(): number {
    return this.index + 1;
  }

  /** Steps before the closing card. */
  get total(): number {
    return this.steps.length - 1;
  }

  get finished(): boolean {
    return this.index >= this.steps.length - 1;
  }

  /** The current step is done and the next one is about to show. */
  get stepDone(): boolean {
    return this.doneS >= 0;
  }

  /** 0..1 progress through the current step (move distance, combo hits, block time). */
  get progress(): number {
    const id = this.step?.id;
    if (this.stepDone) return 1;
    if (id === 'move') return Math.min(1, this.movedM / NEED.moveM);
    if (id === 'sprint') return Math.min(1, this.sprintM / NEED.sprintM);
    if (id === 'combo') return Math.min(1, this.hits / NEED.comboHits);
    if (id === 'block') return Math.min(1, this.guardS / NEED.blockS);
    return 0;
  }

  update(o: TutorialObservation, dtS: number): void {
    if (this.finished) return;
    if (this.doneS >= 0) {
      this.doneS += dtS;
      if (this.doneS >= 1) this.next();
      return;
    }
    const step = this.step!;
    if (step.kind === 'info') return; // waits for Next
    let done = false;
    switch (step.id) {
      case 'move':
        this.movedM += o.movedM;
        done = this.movedM >= NEED.moveM;
        break;
      case 'sprint':
        if (o.sprinting) this.sprintM += o.movedM;
        done = this.sprintM >= NEED.sprintM;
        break;
      case 'jump':
        done = o.jumped;
        break;
      case 'punch':
        done = o.hits > 0;
        break;
      case 'combo':
        this.hits += o.hits;
        done = this.hits >= NEED.comboHits;
        break;
      case 'heavy':
        done = o.heavy;
        break;
      case 'block':
        this.guardS = o.guarding ? this.guardS + dtS : Math.max(0, this.guardS - dtS * 0.5);
        done = this.guardS >= NEED.blockS;
        break;
      case 'dodge-button':
        done = o.dodged === 'button';
        break;
      case 'dodge-key':
        done = o.dodged !== null;
        break;
      case 'grab':
        done = o.carrying;
        break;
      case 'throw':
        done = !o.carrying;
        break;
      case 'a1':
      case 'a2':
      case 'a3':
      case 'a4':
      case 'ult':
        done = o.slot === step.id;
        break;
      case 'clash-practice':
        done = o.clashDone;
        break;
      default:
        break;
    }
    if (done) this.doneS = 0;
  }

  /** Next (on a tip): go on to the following step. There is no skip: Settings has Leave (owner, 03/12/2026). */
  advance(): void {
    if (this.finished) return;
    this.next();
  }

  private next(): void {
    this.index++;
    this.movedM = 0;
    this.sprintM = 0;
    this.hits = 0;
    this.guardS = 0;
    this.doneS = -1;
  }
}

/** Fill a step's `{key}` placeholders. */
export function stepText(step: TutorialStep, keys: Readonly<Record<string, string>>): string {
  return step.text.replace(/\{(\w+)\}/g, (_, k: string) => keys[k] ?? k);
}
