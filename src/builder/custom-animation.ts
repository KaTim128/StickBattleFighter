import { CLIPS, PROCEDURAL_CLIPS, type StrikeClip } from '../animation/clips';
import type { Limb, Pose } from '../animation/skeleton';
import type { AnimationProfile, AnimationState } from '../characters/schema';

/**
 * Animation for custom fighters (plan Phase 4c, owner 09/12/2026): a fighting style (the idle stance), a move mix (any existing strike clip for each move), and
 * hand-edited keyframes (the chamber and strike poses) for the moves worth changing. Pose edits are presentation only: the hit shape and timing still come from the
 * base fighter's move set, so they cannot change balance or break online sync. Edited clips get new names (`custom.<fighter>.<move>`) and are added next to the
 * built-in ones; the built-in clips are never changed.
 */

/** The moves that can be changed (the everyday strikes, kicks and the heavy). */
export const EDITABLE_MOVES = [
  'Jab',
  'StraightPunch',
  'Hook',
  'Uppercut',
  'HeavyPunch',
  'FrontKick',
  'SideKick',
  'RoundhouseKick',
  'BackKick',
  'AxeKick',
  'SpinningKick',
  'HeavyAttack',
] as const satisfies readonly AnimationState[];
export type EditableMove = (typeof EDITABLE_MOVES)[number];

export const IDLE_STYLES: readonly string[] = PROCEDURAL_CLIPS.filter((c) => c.startsWith('proc.idle.'));

export const POSE_KEYS = ['armFront', 'armBack', 'legFront', 'legBack'] as const;
export type PoseKey = (typeof POSE_KEYS)[number];

/** Angles in degrees, so the editor's sliders read naturally. Anything left out follows the fighter's stance. */
export interface PoseEdit {
  readonly lean?: number;
  readonly head?: number;
  readonly armFront?: LimbEdit;
  readonly armBack?: LimbEdit;
  readonly legFront?: LimbEdit;
  readonly legBack?: LimbEdit;
}
export interface LimbEdit {
  readonly root: number;
  readonly bend: number;
}
export interface StrikeEdit {
  readonly chamber: PoseEdit;
  readonly strike: PoseEdit;
}

export interface CustomAnimation {
  /** An idle style from the built-in list, or null for the base fighter's own. */
  readonly idle: string | null;
  /** A built-in strike clip used for a move instead of the base fighter's. */
  readonly mix: Readonly<Partial<Record<EditableMove, string>>>;
  /** Hand-edited keyframes for a move (these win over `mix`). */
  readonly edits: Readonly<Partial<Record<EditableMove, StrikeEdit>>>;
}

export const NO_ANIMATION: CustomAnimation = { idle: null, mix: {}, edits: {} };

const LEAN_RANGE = 60;
const ROOT_RANGE = 180;
const BEND_RANGE = 170;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function cleanLimb(raw: unknown): LimbEdit | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = num((raw as Record<string, unknown>).root);
  const b = num((raw as Record<string, unknown>).bend);
  if (r === null || b === null) return undefined;
  return { root: Math.round(clamp(r, -ROOT_RANGE, ROOT_RANGE)), bend: Math.round(clamp(b, -BEND_RANGE, BEND_RANGE)) };
}

function cleanPose(raw: unknown): PoseEdit {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: { -readonly [K in keyof PoseEdit]: PoseEdit[K] } = {};
  const lean = num(r.lean);
  if (lean !== null) out.lean = Math.round(clamp(lean, -LEAN_RANGE, LEAN_RANGE));
  const head = num(r.head);
  if (head !== null) out.head = Math.round(clamp(head, -LEAN_RANGE, LEAN_RANGE));
  for (const k of POSE_KEYS) {
    const l = cleanLimb(r[k]);
    if (l) out[k] = l;
  }
  return out;
}

const isMove = (m: string): m is EditableMove => (EDITABLE_MOVES as readonly string[]).includes(m);

/** Keep only known moves, real strike clips and in-range angles; anything else is dropped. */
export function cleanAnimation(raw: unknown): CustomAnimation {
  if (typeof raw !== 'object' || raw === null) return NO_ANIMATION;
  const r = raw as Record<string, unknown>;
  const idle = typeof r.idle === 'string' && IDLE_STYLES.includes(r.idle) ? r.idle : null;
  const mix: Partial<Record<EditableMove, string>> = {};
  if (typeof r.mix === 'object' && r.mix !== null)
    for (const [move, id] of Object.entries(r.mix)) {
      const clip = typeof id === 'string' ? CLIPS[id] : undefined;
      if (isMove(move) && clip?.kind === 'strike' && !id.startsWith('custom.')) mix[move] = id;
    }
  const edits: Partial<Record<EditableMove, StrikeEdit>> = {};
  if (typeof r.edits === 'object' && r.edits !== null)
    for (const [move, e] of Object.entries(r.edits)) {
      if (!isMove(move) || typeof e !== 'object' || e === null) continue;
      edits[move] = {
        chamber: cleanPose((e as Record<string, unknown>).chamber),
        strike: cleanPose((e as Record<string, unknown>).strike),
      };
    }
  return { idle, mix, edits };
}

const deg = (rad: number): number => Math.round((rad * 180) / Math.PI);
const rad = (d: number): number => (d * Math.PI) / 180;

function poseToEdit(p: Partial<Pose>): PoseEdit {
  const out: { -readonly [K in keyof PoseEdit]: PoseEdit[K] } = {};
  if (p.lean !== undefined) out.lean = deg(p.lean);
  if (p.head !== undefined) out.head = deg(p.head);
  for (const k of POSE_KEYS) {
    const l = p[k] as Limb | undefined;
    if (l) out[k] = { root: deg(l.root), bend: deg(l.bend) };
  }
  return cleanPose(out);
}

/** A starting point for editing: the angles of an existing clip (an unknown or non-strike id gives an empty edit). */
export function editFromClip(clipId: string): StrikeEdit {
  const clip = CLIPS[clipId];
  if (clip?.kind !== 'strike') return { chamber: {}, strike: {} };
  return { chamber: poseToEdit(clip.chamber), strike: poseToEdit(clip.strike) };
}

export function editToPose(e: PoseEdit): Partial<Pose> {
  const out: { -readonly [K in keyof Pose]?: Pose[K] } = {};
  if (e.lean !== undefined) out.lean = rad(e.lean);
  if (e.head !== undefined) out.head = rad(e.head);
  for (const k of POSE_KEYS) {
    const l = e[k];
    if (l) out[k] = { root: rad(l.root), bend: rad(l.bend) };
  }
  return out;
}

export const editedClipId = (fighterId: string, move: EditableMove): string => `custom.${fighterId}.${move}`;

/** The strike clip an edit plays. */
export function editToClip(e: StrikeEdit): StrikeClip {
  return { kind: 'strike', chamber: editToPose(e.chamber), strike: editToPose(e.strike) };
}

/** The animation profile of a custom fighter: the base fighter's profile with the idle style, mixed clips and edited clips laid over it. */
export function customProfile(fighterId: string, baseProfile: string, a: CustomAnimation): AnimationProfile {
  const states: { -readonly [S in AnimationState]?: string } = {};
  if (a.idle) {
    states.Idle = a.idle;
    states.FightingStance = a.idle;
  }
  for (const [move, id] of Object.entries(a.mix)) states[move as EditableMove] = id;
  for (const move of Object.keys(a.edits)) states[move as EditableMove] = editedClipId(fighterId, move as EditableMove);
  return { id: `${fighterId}-anim`, extends: baseProfile, states };
}

/** Put the edited clips where the animator finds them, and remove those of fighters that no longer exist. Built-in clips are never replaced. */
export function registerCustomClips(list: readonly { id: string; animation: CustomAnimation }[]): void {
  const table = CLIPS as Record<string, StrikeClip | (typeof CLIPS)[string]>;
  for (const k of Object.keys(table)) if (k.startsWith('custom.')) delete table[k];
  for (const f of list)
    for (const [move, e] of Object.entries(f.animation.edits))
      table[editedClipId(f.id, move as EditableMove)] = editToClip(e);
}

/** What the editor's sliders show for a joint the edit leaves alone: a relaxed fighting stance. */
export const NEUTRAL_EDIT: Required<Omit<PoseEdit, PoseKey>> & Record<PoseKey, LimbEdit> = {
  lean: 0,
  head: 0,
  armFront: { root: 20, bend: 30 },
  armBack: { root: 10, bend: 30 },
  legFront: { root: 10, bend: 0 },
  legBack: { root: -10, bend: 0 },
};

/** The full pose an edit draws (for the editor's picture): the edit laid over the neutral stance. */
export function previewPose(e: PoseEdit): Pose {
  const n = NEUTRAL_EDIT;
  const l = (k: PoseKey): Limb => {
    const v = e[k] ?? n[k];
    return { root: rad(v.root), bend: rad(v.bend) };
  };
  return {
    lean: rad(e.lean ?? n.lean),
    head: rad(e.head ?? n.head),
    armFront: l('armFront'),
    armBack: l('armBack'),
    legFront: l('legFront'),
    legBack: l('legBack'),
  };
}
