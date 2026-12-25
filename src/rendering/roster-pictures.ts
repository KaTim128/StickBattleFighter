import type { FighterDef } from '../data/fighters/fighter-def';
import ready from '../data/presentation/roster-pictures.json';
import { SELECT_STANCES } from '../data/presentation/select-stances';
import type { StanceFilm } from '../interface/front-end';
import { stripKey } from './strip-cache';

/**
 * The fighters' cards and select-screen loops, drawn ahead of time (owner, 25/12/2026: they must be there the moment the screen opens). The game's own renderer
 * makes them (`node scripts/roster/bake.mjs`), so they are the same pictures a device would draw, without the wait. Each belongs to one exact look: a fighter
 * whose look was changed in the Admin Panel has a different key and is drawn on the device instead.
 */
export interface RosterPictures {
  /** The card: face and hands on the fighter's backdrop. */
  readonly face: string;
  /** The select-screen routine; only for fighters a player can pick. */
  readonly film: StanceFilm | null;
}

const FILES = import.meta.glob<string>('../../assets/roster/*.{webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const fileOf = (id: string, kind: 'face' | 'still' | 'loop'): string | undefined =>
  FILES[`../../assets/roster/${id}-${kind}.${kind === 'loop' ? 'avif' : 'webp'}`];

/** Everything that changes how a fighter is drawn, and nothing else: its numbers and abilities may change without a new picture. */
export function lookKey(def: FighterDef): string | null {
  return stripKey(def.id, {
    bones: def.bones,
    look: def.look,
    effects: def.effects,
    fire: def.capabilities.usesFireEffects,
    idle: def.animation.clips.Idle[0],
    stance: SELECT_STANCES[def.id],
  });
}

const READY: Readonly<Record<string, string>> = ready.looks;

/** The pictures made ahead for this fighter, or null when its look is not the one they were drawn from. */
export function rosterPictures(def: FighterDef): RosterPictures | null {
  if (READY[def.id] === undefined || READY[def.id] !== lookKey(def)) return null;
  const [face, still, loop] = [fileOf(def.id, 'face'), fileOf(def.id, 'still'), fileOf(def.id, 'loop')];
  if (!face) return null;
  return { face, film: still && loop ? { still, loop, cellW: ready.cellW, cellH: ready.cellH } : null };
}
