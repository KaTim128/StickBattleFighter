import { describe, expect, it } from 'vitest';
import {
  stepText,
  TUTORIAL_NUMBERS,
  TUTORIAL_STEPS,
  type TutorialObservation,
  TutorialRun,
} from '../../../src/tutorial/tutorial';

const idle: TutorialObservation = {
  movedM: 0,
  hits: 0,
  heavy: false,
  guarding: false,
  dodged: null,
  sprinting: false,
  jumped: false,
  slot: null,
  clashDone: false,
  carrying: false,
};
/** Press Next until `id` is the current step. */
const goTo = (run: TutorialRun, id: string) => {
  while (run.step?.id !== id && !run.finished) run.advance();
};
const frames = (run: TutorialRun, o: Partial<TutorialObservation>, n: number) => {
  for (let i = 0; i < n; i++) run.update({ ...idle, ...o }, 1 / 60);
};
const settle = (run: TutorialRun) => frames(run, {}, 70); // the pause between steps
const ids = (touch: boolean) => {
  const out: string[] = [];
  const run = new TutorialRun(touch);
  while (!run.finished) {
    out.push(run.step!.id);
    run.advance();
  }
  return out;
};

/** The tutorial (owner, 13/11/2026; rewritten 03/12/2026: detailed, Inferno only, highlights, clash, two dodges). */
describe('tutorial', () => {
  it('a tip waits for Next and an action step finishes only when it is really done', () => {
    const run = new TutorialRun(true);
    expect(run.step?.id).toBe('welcome');
    frames(run, { hits: 5, movedM: 5 }, 200);
    expect(run.step?.id).toBe('welcome'); // nothing the player does moves a tip on
    run.advance();
    expect(run.step?.kind).toBe('info');
    while (run.step?.kind === 'info') run.advance();
    expect(run.step?.id).toBe('move');
    frames(run, { movedM: 0.02 }, 100); // 2 m: not yet
    expect(run.stepDone).toBe(false);
    expect(run.progress).toBeGreaterThan(0.5);
    frames(run, { movedM: 0.02 }, 60);
    expect(run.stepDone).toBe(true);
    settle(run);
    expect(run.step?.id).toBe('sprint');
    frames(run, { movedM: 0.1 }, 60); // walking is not sprinting
    expect(run.stepDone).toBe(false);
    frames(run, { movedM: 0.1, sprinting: true }, 40);
    settle(run);
    expect(run.step?.id).toBe('jump');
    frames(run, { jumped: true }, 1);
    settle(run);
    expect(run.step?.id).toBe('punch');
    frames(run, { hits: 1 }, 1);
    settle(run);
    expect(run.step?.id).toBe('combo');
    frames(run, { hits: 1 }, 3);
    expect(run.stepDone).toBe(false);
    frames(run, { hits: 1 }, 1);
    settle(run);
    expect(run.step?.id).toBe('heavy');
    frames(run, { hits: 3 }, 5); // punches are not a heavy attack
    expect(run.stepDone).toBe(false);
    frames(run, { heavy: true }, 1);
    settle(run);
    expect(run.step?.id).toBe('block');
    frames(run, { guarding: true }, 70);
    settle(run);
    expect(run.step?.id).toBe('dodge-button');
  });

  it('a touch screen teaches the DODGE button only, and nothing else counts (the stick never dodges)', () => {
    const run = new TutorialRun(true);
    goTo(run, 'dodge-button');
    expect(run.step?.highlight).toContain('.dodge-button');
    expect(run.step?.text).not.toMatch(/swipe|flick/i);
    frames(run, { dodged: 'key' }, 3);
    expect(run.stepDone).toBe(false);
    frames(run, { dodged: 'button' }, 1);
    expect(run.stepDone).toBe(true);
    settle(run);
    expect(run.step?.id).toBe('dodge-fatigue');
  });

  it('grabbing and throwing are practised for real: pick the crate up, then throw it', () => {
    const run = new TutorialRun(true);
    goTo(run, 'grab');
    expect(run.step?.kind).toBe('action');
    frames(run, { hits: 3, movedM: 1 }, 20);
    expect(run.stepDone).toBe(false); // walking about is not grabbing
    frames(run, { carrying: true }, 1);
    expect(run.stepDone).toBe(true);
    frames(run, { carrying: true }, 70); // still holding it through the pause
    expect(run.step?.id).toBe('throw');
    frames(run, { carrying: true }, 30);
    expect(run.stepDone).toBe(false); // still holding it
    frames(run, { carrying: false }, 1);
    expect(run.stepDone).toBe(true);
  });

  it('the dummy never fights back in the tutorial and only guards where a lesson needs it', () => {
    for (const s of TUTORIAL_STEPS) expect('dummyFights' in s).toBe(false);
    expect(TUTORIAL_STEPS.filter((s) => s.dummyGuards).map((s) => s.id)).toEqual(['heavy']);
  });

  it('the texts speak plainly: ABILITY, not A1 to A4, and no step tells you to dodge with the stick', () => {
    const all = TUTORIAL_STEPS.map((s) => s.text).join(' ');
    expect(all).not.toMatch(/\bA[1-4]\b/);
    expect(all).not.toMatch(/swipe|flick/i);
    const clash2 = TUTORIAL_STEPS.find((s) => s.id === 'clash-factors')!;
    expect(clash2.text.length).toBeLessThan(120);
  });

  it('a keyboard has one dodge step and no swipe or DODGE button lesson', () => {
    expect(ids(false)).toContain('dodge-key');
    expect(ids(false)).not.toContain('dodge-button');
    expect(ids(true)).not.toContain('dodge-key');
    const run = new TutorialRun(false);
    goTo(run, 'dodge-key');
    frames(run, { dodged: 'key' }, 1);
    expect(run.stepDone).toBe(true);
  });

  it('every ability is used in its own slot, then the ultimate, then the clash', () => {
    const run = new TutorialRun(true);
    goTo(run, 'a1');
    for (const s of ['a1', 'a2', 'a3', 'a4'] as const) {
      expect(run.step?.id).toBe(s);
      frames(run, { slot: s === 'a1' ? 'a2' : 'a1' }, 3); // another slot does not count
      expect(run.stepDone).toBe(false);
      frames(run, { slot: s }, 1);
      expect(run.stepDone).toBe(true);
      settle(run);
    }
    goTo(run, 'ult');
    expect(run.step?.fillMeter).toBe(true);
    frames(run, { slot: 'a1' }, 3);
    expect(run.stepDone).toBe(false);
    frames(run, { slot: 'ult' }, 1);
    settle(run);
    goTo(run, 'clash-practice');
    expect(run.step?.startClash).toBe(true);
    frames(run, { hits: 3 }, 10);
    expect(run.stepDone).toBe(false);
    frames(run, { clashDone: true }, 1);
    settle(run);
    expect(run.step?.id).toBe('rules');
    run.advance();
    expect(run.finished).toBe(true);
  });

  it('covers the whole fight: the HUD, stamina, abilities, loadout, the meter, grab, and a full clash lesson', () => {
    const all = ids(true);
    for (const id of [
      'hud-health',
      'hud-stamina',
      'hud-foe',
      'hud-abilities',
      'move',
      'sprint',
      'jump',
      'punch',
      'combo',
      'heavy',
      'block',
      'dodge-fatigue',
      'loadout',
      'ult-meter',
      'grab',
      'clash-what',
      'clash-factors',
      'clash-result',
      'clash-practice',
      'rules',
    ])
      expect(all).toContain(id);
    // The second clash tip is short and plain: tap faster, heavier fighters get a small bonus, and the two factors.
    const factors = TUTORIAL_STEPS.find((s) => s.id === 'clash-factors')!.text.toLowerCase();
    for (const word of ['faster', 'heavier', '{factor}', '{foefactor}']) expect(factors).toContain(word);
    // The first lessons teach the bars the player must watch, with those bars highlighted.
    expect(TUTORIAL_STEPS.find((s) => s.id === 'hud-health')!.highlight?.join()).toContain('.th-hp');
    expect(TUTORIAL_STEPS.find((s) => s.id === 'hud-stamina')!.highlight?.join()).toContain('.th-st');
  });

  it('every action step points at what to press (a glowing control or the stick area)', () => {
    for (const s of TUTORIAL_STEPS.filter((t) => t.kind === 'action' && t.only !== 'desktop'))
      expect(Boolean(s.highlight?.length) || Boolean(s.stickHint), s.id).toBe(true);
  });

  it('the numbers in the texts come from the game data, and the placeholders are filled in', () => {
    expect(TUTORIAL_NUMBERS.dodgeCost).toBe(25);
    expect(TUTORIAL_NUMBERS.contacts).toBe(6);
    const s = TUTORIAL_STEPS.find((t) => t.id === 'heavy')!;
    expect(stepText(s, { heavy: 'K' })).toContain('Use K ');
    expect(stepText(TUTORIAL_STEPS[0]!, { fighterName: 'Inferno', weight: '70', style: 'taekwondo' })).toContain(
      'Inferno (70 kg, taekwondo)',
    );
  });

  it('Next goes on one tip at a time, to the end; there is no skip', () => {
    const run = new TutorialRun(true);
    run.advance();
    expect(run.step?.id).toBe('hud-health');
    expect('skip' in run).toBe(false);
    while (!run.finished) run.advance();
    expect(run.finished).toBe(true);
  });
});
