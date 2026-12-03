import { DEFENCE } from '../combat/combatant';
import { CLASH } from '../data/combat/clash';

/**
 * The tutorial (owner, 13/11/2026: "Practice mode ... select tutorial"; REQ-TUT; rewritten 03/12/2026): a detailed guided run in the training yard that
 * always uses one fixed fighter. It teaches the screen (health, stamina, the opponent's bar, the abilities), every control, both ways to dodge on a touch screen,
 * every ability, the ultimate meter and how a Punch Clash works (and what makes one easier or harder). Steps are either a tip to read (press Next) or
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
  | 'dodge-swipe'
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
  /** Only on this kind of device (a touch screen has a swipe dodge and a DODGE button; a keyboard has one dodge key). */
  readonly only?: 'touch' | 'desktop';
  /** CSS selectors of the controls or bars this step is about: they pulse so the player knows what to look at or press. */
  readonly highlight?: readonly string[];
  /** Mark the area of the screen where the joystick works: a plain walk, a run (past the ring) or a quick flick. */
  readonly stickHint?: 'move' | 'run' | 'flick';
  /** The training dummy fights back during this step. */
  readonly dummyFights?: boolean;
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
    text: 'The orange strip is STAMINA. Abilities ({a1name}: {a1cost}) and dodges ({dodgeCost}) use it; it refills when you rest. Punches are free.',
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
    text: 'A1 to A4 are your abilities, ULT is your ultimate. Dark = cooling down, grey = not enough stamina. The i button explains each one.',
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
    highlight: ['.heavy-button'],
    text: 'DO IT: use {heavy}. Slow but strong, it knocks down. If it misses, you are open.',
  },
  {
    id: 'block',
    title: 'Block and parry',
    kind: 'action',
    dummyFights: true,
    highlight: ['.melee-button'],
    text: 'DO IT: HOLD {attack} to guard. Blocked hits do only {chip}% damage but drain stamina. Guard just before a hit lands to PARRY it and stun the attacker.',
  },
  {
    id: 'dodge-swipe',
    title: 'Dodge 1: swipe the stick',
    kind: 'action',
    only: 'touch',
    dummyFights: true,
    stickHint: 'flick',
    text: 'DODGE, WAY 1: put your thumb on the glowing area and SWIPE it fast to the edge.',
  },
  {
    id: 'dodge-button',
    title: 'Dodge 2: the DODGE button',
    kind: 'action',
    only: 'touch',
    dummyFights: true,
    highlight: ['.dodge-button'],
    text: 'DODGE, WAY 2: tap the glowing DODGE button.',
  },
  {
    id: 'dodge-key',
    title: 'Dodge',
    kind: 'action',
    only: 'desktop',
    dummyFights: true,
    text: 'DO IT: dodge with {dodge}. For a moment nothing can hurt you.',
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
    text: "Every fighter has FIVE abilities but only FOUR slots (A1 to A4), plus the ultimate. On the fighter select screen you choose which four to equip. This tutorial uses the standard four; the fighter's fifth is {a5name}. Next you will use each of the four.",
  },
  {
    id: 'a1',
    title: 'Ability 1',
    kind: 'action',
    highlight: slot('a1'),
    text: 'DO IT: {a1name} with {a1} ({a1cost} stamina, {a1cd} s cooldown). {a1desc}',
  },
  {
    id: 'a2',
    title: 'Ability 2',
    kind: 'action',
    highlight: slot('a2'),
    text: 'DO IT: {a2name} with {a2} ({a2cost} stamina, {a2cd} s cooldown). {a2desc}',
  },
  {
    id: 'a3',
    title: 'Ability 3',
    kind: 'action',
    highlight: slot('a3'),
    text: 'DO IT: {a3name} with {a3} ({a3cost} stamina, {a3cd} s cooldown). {a3desc} {beam}',
  },
  {
    id: 'a4',
    title: 'Ability 4',
    kind: 'action',
    highlight: slot('a4'),
    text: 'DO IT: {a4name} with {a4} ({a4cost} stamina, {a4cd} s cooldown). {a4desc}',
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
    text: 'DO IT: unleash {ultname} with {ultimate}. {ultdesc}',
  },
  {
    id: 'grab',
    title: 'Grab and throw',
    kind: 'info',
    text: 'Next to furniture, {grabHow} to pick it up; press again to throw. None here: try it in the Open Zone.',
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
    title: 'Punch Clash 2: what changes it',
    kind: 'info',
    text: "Every tap counts for a clash FACTOR made of: STRENGTH (each fighter's own clash power), WEIGHT (heavier fighters push harder: the weight part runs from 0.92 for light fighters up to 1.12 for the heaviest) and FIGHTING STYLE (some martial arts help: Wing Chun parries clash shots, kung fu and karate help a little). Your mashing speed matters most of all. the fighter: {weight} kg, {style}, factor {factor}. The dummy's factor is {foeFactor}. A higher factor tilts the odds but never decides them.",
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
    dummyFights: true,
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
  /** How a dodge that began this frame was asked for (a key or click, a flick of the stick, or the DODGE button), else null. */
  readonly dodged: 'key' | 'flick' | 'button' | null;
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
      case 'dodge-swipe':
        done = o.dodged === 'flick';
        break;
      case 'dodge-button':
        done = o.dodged === 'button';
        break;
      case 'dodge-key':
        done = o.dodged !== null;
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

  /** Next (on a tip) or Skip step (on something to do): go on to the following step. */
  advance(): void {
    if (this.finished) return;
    this.next();
  }

  /** Skip the rest. */
  skip(): void {
    this.index = this.steps.length - 1;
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
