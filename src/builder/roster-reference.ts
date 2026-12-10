import { playableFighters } from '../characters/roster';
import type { CharacterDefinition, CharacterLibrary, HeadStyle } from '../characters/schema';
import { HEAD_STYLES } from '../characters/schema';

/**
 * The permanent visual reference for every new stickman (owner, 10/12/2026). A fighter made in the Stickman Builder or by the AI Stickman Generator is never
 * drawn from scratch: it always starts from a roster fighter (its rig, outline, shading and textures), and this module studies the whole roster so the Builder
 * can show which fighters it is modelled on and can check that the result still belongs in the same game.
 *
 * The rules, in one place:
 *  - Every new fighter's head is plain and featureless: no eyes, mouth, nose or mask. (Drawn so by `StickmanLook.featureless`; the Builder also never offers a
 *    head style that carries a face.)
 *  - Body proportions, head size, outline thickness and overall height stay inside what the existing roster does.
 */
/** Head styles that draw facial features (Shroud's mask has an eye slit and a mouth slit); new fighters are never given one. */
export const FACED_HEADS: readonly HeadStyle[] = ['mask'];

export const FEATURELESS_HEADS: readonly HeadStyle[] = HEAD_STYLES.filter((h) => !FACED_HEADS.includes(h));

export const isFeaturelessHead = (head: HeadStyle | null): boolean => head === null || !FACED_HEADS.includes(head);

/** The span a measure covers across the roster. */
export interface Span {
  readonly min: number;
  readonly max: number;
}

export interface RosterMeasures {
  /** How many fighters were studied. */
  readonly fighters: number;
  /** Drawn height multiplier (rig scale). */
  readonly scale: Span;
  /** Head radius as a share of the standing height (spine + neck + legs). */
  readonly headShare: Span;
  /** Outline thickness over limb thickness. */
  readonly outlineRatio: Span;
}

/** A fighter's proportions, as plain numbers independent of its size. */
export function measure(c: CharacterDefinition): { scale: number; headShare: number; outlineRatio: number } {
  const b = c.rig.bones;
  const standing = b.spine + b.neck + b.thigh + b.shin;
  return {
    scale: c.rig.scale ?? 1,
    headShare: b.headRadius / standing,
    outlineRatio: c.rig.outlineWidthM / c.rig.limbWidthM,
  };
}

const span = (values: readonly number[]): Span => ({ min: Math.min(...values), max: Math.max(...values) });

/** What the existing roster does (the built-in playable fighters, never other custom ones). */
export function rosterMeasures(lib: CharacterLibrary): RosterMeasures {
  const all = playableFighters(lib).map(measure);
  return {
    fighters: all.length,
    scale: span(all.map((m) => m.scale)),
    headShare: span(all.map((m) => m.headShare)),
    outlineRatio: span(all.map((m) => m.outlineRatio)),
  };
}

const distance = (a: ReturnType<typeof measure>, b: ReturnType<typeof measure>): number =>
  Math.abs(a.scale - b.scale) * 2 +
  Math.abs(a.headShare - b.headShare) * 20 +
  Math.abs(a.outlineRatio - b.outlineRatio);

/**
 * The roster fighters a new fighter is modelled on: its base first (it supplies the construction, outline and shading), then the other fighters closest to it
 * in proportion, so the Builder can name the references it used.
 */
export function referencesFor(c: CharacterDefinition, lib: CharacterLibrary, count = 3): CharacterDefinition[] {
  const roster = playableFighters(lib);
  const base = roster.find((r) => r.id === c.id);
  const target = measure(c);
  const others = roster
    .filter((r) => r.id !== c.id)
    .sort((a, b) => distance(target, measure(a)) - distance(target, measure(b)));
  return [...(base ? [base] : []), ...others].slice(0, count);
}

/** Why a character does not belong with the roster; empty when it does. Tolerant: a small margin outside the span is allowed. */
export function rosterIssues(c: CharacterDefinition, head: HeadStyle | null, lib: CharacterLibrary): string[] {
  const roster = rosterMeasures(lib);
  const m = measure(c);
  const issues: string[] = [];
  if (!isFeaturelessHead(head)) issues.push('The head must be plain: no eyes, mouth, nose or mask.');
  if (m.scale > roster.scale.max + 1e-6) issues.push('Taller than the tallest roster fighter.');
  const slack = 0.15;
  if (m.headShare < roster.headShare.min * (1 - slack) || m.headShare > roster.headShare.max * (1 + slack))
    issues.push('The head is out of proportion with the roster fighters.');
  if (m.outlineRatio < roster.outlineRatio.min * (1 - slack) || m.outlineRatio > roster.outlineRatio.max * (1 + slack))
    issues.push('The outline is thicker or thinner than the roster fighters use.');
  return issues;
}
