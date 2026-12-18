import type { ArenaLayout } from './arenas/arena-layout';
import { TUTORIAL_ZONE } from './arenas/tutorial-zone';

/** The tutorial is always played as this fighter (owner, 03/12/2026: it cannot be any other stickman). */
export const TUTORIAL_FIGHTER = 'inferno';

/**
 * The tutorial's yard: the Tutorial Zone with three wooden crates on the floor near the start, to practise picking up and throwing (owner, 04/12/2026). They are
 * ordinary movable props, so the real pickup, carry and throw rules apply.
 */
export const TUTORIAL_YARD: ArenaLayout = {
  ...TUTORIAL_ZONE,
  props: [
    ...TUTORIAL_ZONE.props,
    { kind: 'training-crate', x: 12, y: 9 },
    { kind: 'training-crate', x: 12, y: 10.8 },
    { kind: 'training-crate', x: 17.4, y: 8.4 },
  ],
};
