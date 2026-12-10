/**
 * What the newest update changed (owner, 12/12/2026: a note at the top left of the main menu says what was updated, so it can be checked in the game). Newest
 * entry first; the menu shows the first one. Plain player-facing sentences, no numbers that belong to the ability data (those are read from it).
 */
export interface UpdateNote {
  /** DD/MM/YYYY. */
  readonly date: string;
  readonly title: string;
  readonly items: readonly string[];
}

export const UPDATES: readonly UpdateNote[] = [
  {
    date: '12/12/2026',
    title: 'Quarrion, Gutrot, House',
    items: [
      'Quarrion Ground Step: one solid, continuous rock ridge. Nobody walks through or over it; whoever it rises under is hit, knocked down and thrown clear, and furniture there is knocked aside or broken.',
      'Gutrot: chest no longer rises over his head; thinner outline, narrower loincloth strips.',
      'Titan, Bohemeth and Goliath: outlines now as thin as the rest of the roster.',
      'House: two storeys, a road ring round the building, neighbours standing on the ground, nothing touching the tower.',
      'Carrying furniture that fell on its side again: it now lifts overhead.',
    ],
  },
];

/** The note the menu shows. */
export const LATEST_UPDATE: UpdateNote = UPDATES[0]!;
