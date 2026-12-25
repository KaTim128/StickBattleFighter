import type { ArenaLayout, FloorMark } from './arena-layout';

const YELLOW = 0xf0b72e;
const CYAN = 0x35d6ff;
const WHITE = 0xeafaff;

/** The four corner throwing bays (metres): where the throwable kit is kept. */
const BAYS = [
  { x0: 1.2, y0: 1.2, x1: 4.2, y1: 3.6 },
  { x0: 25.8, y0: 1.2, x1: 28.8, y1: 3.6 },
  { x0: 1.2, y0: 16.4, x1: 4.2, y1: 18.8 },
  { x0: 25.8, y0: 16.4, x1: 28.8, y1: 18.8 },
] as const;

/** A neon line: the bright core over two wider, fainter strokes that read as its glow. */
function glow(mark: FloorMark & { widthM: number }, alpha: number): FloorMark[] {
  return [
    { ...mark, widthM: mark.widthM * 5, alpha: alpha * 0.12 },
    { ...mark, widthM: mark.widthM * 2.5, alpha: alpha * 0.25 },
    { ...mark, alpha },
  ];
}

/** Corner brackets just inside the mat's edge. */
function brackets(x0: number, y0: number, x1: number, y1: number, arm: number): FloorMark[] {
  const out: FloorMark[] = [];
  for (const [x, y, dx, dy] of [
    [x0, y0, 1, 1],
    [x1, y0, -1, 1],
    [x0, y1, 1, -1],
    [x1, y1, -1, -1],
  ] as const) {
    out.push(...glow({ kind: 'line', x0: x, y0: y, x1: x + dx * arm, y1: y, colour: CYAN, widthM: 0.06 }, 0.9));
    out.push(...glow({ kind: 'line', x0: x, y0: y, x1: x, y1: y + dy * arm, colour: CYAN, widthM: 0.06 }, 0.9));
  }
  return out;
}

const MARKS: readonly FloorMark[] = [
  // A faint neon walkway round the hall.
  ...glow({ kind: 'box', x0: 0.8, y0: 0.8, x1: 29.2, y1: 19.2, colour: CYAN, widthM: 0.05 }, 0.35),
  // The mat's glowing edge, corner brackets and the centre rings.
  ...glow({ kind: 'box', x0: 9, y0: 5, x1: 21, y1: 15, colour: CYAN, widthM: 0.07 }, 0.95),
  ...brackets(9.5, 5.5, 20.5, 14.5, 1.2),
  ...glow({ kind: 'ring', cx: 15, cy: 10, r: 2.4, colour: CYAN, widthM: 0.07 }, 0.85),
  ...glow({ kind: 'ring', cx: 15, cy: 10, r: 3.6, colour: CYAN, widthM: 0.03 }, 0.4),
  { kind: 'ring', cx: 15, cy: 10, r: 0.5, colour: CYAN, widthM: 0, alpha: 0.18, fill: true },
  { kind: 'ring', cx: 15, cy: 10, r: 0.22, colour: WHITE, widthM: 0, alpha: 0.55, fill: true },
  ...glow({ kind: 'line', x0: 15, y0: 5, x1: 15, y1: 7.6, colour: CYAN, widthM: 0.04 }, 0.5),
  ...glow({ kind: 'line', x0: 15, y0: 12.4, x1: 15, y1: 15, colour: CYAN, widthM: 0.04 }, 0.5),
  // Throwing bays: yellow hazard stripes in a neon frame.
  ...BAYS.flatMap((b): FloorMark[] => [
    { kind: 'hatch', ...b, colour: YELLOW, widthM: 0.14, alpha: 0.55 },
    ...glow({ kind: 'box', ...b, colour: CYAN, widthM: 0.05 }, 0.7),
  ]),
];

/**
 * The Tutorial Zone (owner, 18/12/2026: "make the tutorial zone look much better with some blocks and pillars that look like the flooring theme for throwing … it can also
 * be an arena"). A neon training hall (owner, 18/12/2026: "make the theme look cooler"): a dark sparring mat with a glowing cyan edge, brackets and rings in the middle,
 * gunmetal training pillars and blocks with cyan light strips round it for cover and climbing, and a hatched throwing bay in each corner with light kit anyone can throw (foam blocks, sandbags, crates, barrels). The pillars and big blocks
 * share the floor's gunmetal, neon and yellow hazard paint. It keeps the training yard's id and size, so the menu, the tutorial and saved choices still find it, and, as the testing
 * area, it has no music or ambience (SUP-22). The plain greybox `TRAINING_YARD` stays as the test harness arena.
 */
export const TUTORIAL_ZONE: ArenaLayout = {
  id: 'training-yard',
  name: 'Tutorial Zone',
  widthM: 30,
  heightM: 20,
  wallThicknessM: 0.5,
  props: [
    // Training pillars round the mat and at the middle of each side.
    { kind: 'training-pillar', x: 6, y: 4 },
    { kind: 'training-pillar', x: 24, y: 4 },
    { kind: 'training-pillar', x: 6, y: 16 },
    { kind: 'training-pillar', x: 24, y: 16 },
    { kind: 'training-pillar', x: 3, y: 10 },
    { kind: 'training-pillar', x: 27, y: 10 },
    // Concrete blocks along the long sides: cover and a step up.
    { kind: 'training-block', x: 10, y: 2.6 },
    { kind: 'training-block', x: 20, y: 2.6 },
    { kind: 'training-block', x: 10, y: 17.4 },
    { kind: 'training-block', x: 20, y: 17.4 },
    // North-west bay: foam blocks.
    { kind: 'practice-block', x: 2, y: 2 },
    { kind: 'practice-block', x: 3.2, y: 2 },
    { kind: 'practice-block', x: 2.6, y: 3 },
    // North-east bay: crates and a foam block.
    { kind: 'training-crate', x: 26.6, y: 2.2 },
    { kind: 'training-crate', x: 28, y: 2.2 },
    { kind: 'practice-block', x: 27.3, y: 3.1 },
    // South-west bay: barrels and a sandbag.
    { kind: 'barrel', x: 2, y: 17.2 },
    { kind: 'barrel', x: 3.3, y: 17.2 },
    { kind: 'sandbag', x: 2.6, y: 18.2 },
    // South-east bay: sandbags.
    { kind: 'sandbag', x: 26.6, y: 17.2 },
    { kind: 'sandbag', x: 27.8, y: 17.2 },
    { kind: 'sandbag', x: 27.2, y: 18.1 },
    // A foam block beside each side pillar.
    { kind: 'practice-block', x: 3, y: 12 },
    { kind: 'practice-block', x: 27, y: 8 },
  ],
  playerStart: { x: 15, y: 10 },
  // Diagonally ahead, off the player's starting row.
  dummyStart: { x: 19, y: 13 },
  look: {
    background: 0x070a12,
    floor: 0x1a2130,
    floorLines: 0x242e42,
    floorLineSpacingM: 2,
    wall: 0x161c28,
    wallEdge: 0x1f7f9c,
    light: {
      glow: 0x4fc8ff,
      middle: 1.1,
      grain: 'tile',
      pools: [
        { at: [0.5, 0.5], reachM: 6, colour: 0x2fc4ff, power: 0.8 },
        { at: [0.06, 0.1], reachM: 5, colour: 0x7a5cff, power: 0.8 },
        { at: [0.94, 0.1], reachM: 5, colour: 0x2fc4ff, power: 0.7 },
        { at: [0.06, 0.9], reachM: 5, colour: 0x2fc4ff, power: 0.7 },
        { at: [0.94, 0.9], reachM: 5, colour: 0xffb030, power: 0.6 },
      ],
      key: [1.16, 1.14, 1.12],
      fill: [1.02, 1.04, 1.1],
      edge: [0.84, 0.9, 1.08],
    },
  },
  floorZones: [
    // A yellow safety edge, then the dark sparring mat with a faint cyan grid inside it.
    { x0: 8.75, y0: 4.75, x1: 21.25, y1: 15.25, floor: YELLOW, lines: null, lineSpacingM: 1 },
    { x0: 8.9, y0: 4.9, x1: 21.1, y1: 15.1, floor: 0x0e1522, lines: null, lineSpacingM: 1 },
    { x0: 9, y0: 5, x1: 21, y1: 15, floor: 0x13223a, lines: 0x1c4566, lineSpacingM: 1 },
  ],
  floorMarks: MARKS,
  greybox: false,
};
