import type { PropPlacement } from '../objects/props';

/** Where a partner or second foe stands beside the usual start when an arena has no `squadStarts` (metres). */
export const SQUAD_SPREAD_M = 2.4;

/** Red, green and blue shares of the painted colour: 1 leaves it as it is. */
export type Tint = readonly [number, number, number];

/** How an arena is lit (owner, 25/12/2026, TD-418). Purely visual; drawn by `src/rendering/floor-light.ts` and `scene-light.ts`. */
export interface ArenaLight {
  /** The colour of the light lying on the floor, and how strongly it gathers in the middle (1 = usual, 0 = none). */
  readonly glow: number;
  readonly middle: number;
  /** What the floor is made of. */
  readonly grain: 'wood' | 'sand' | 'asphalt' | 'concrete' | 'tile';
  /** Pools of coloured light: where (0..1 of the width and height), how far they reach and how bright they are. */
  readonly pools: readonly {
    readonly at: readonly [number, number];
    readonly reachM: number;
    readonly colour: number;
    readonly power: number;
  }[];
  /** The whole view: where the light falls, away from it, and out at the edges. */
  readonly key: Tint;
  readonly fill: Tint;
  readonly edge: Tint;
}

/**
 * A playable arena as pure data (REQ-ARC-3). The floor spans
 * (0,0)–(widthM, heightM); walls sit just outside it. +x = right, +y = down.
 */
export interface ArenaLayout {
  readonly id: string;
  readonly name: string;
  readonly widthM: number;
  readonly heightM: number;
  readonly wallThicknessM: number;
  readonly props: readonly PropPlacement[];
  readonly playerStart: { readonly x: number; readonly y: number };
  readonly dummyStart: { readonly x: number; readonly y: number };
  /** 2 vs 2 starts (owner spec 7.3): you and your partner against the two opponents. Absent = beside the normal two. */
  /** How far apart the two fighters are set down before a fight (metres); absent: the usual short gap. The Colosseum's is large (owner, 17/12/2026). */
  readonly fightStartGapM?: number;
  /** An online 4 vs 4: each side's four starts as the scene lists its fighters (you and your teammates, then the foes), so every phone stands everyone where the server did. */
  readonly crowdStarts?: {
    readonly left: readonly { readonly x: number; readonly y: number }[];
    readonly right: readonly { readonly x: number; readonly y: number }[];
  };
  readonly squadStarts?: {
    readonly player: { readonly x: number; readonly y: number };
    readonly ally: { readonly x: number; readonly y: number };
    readonly foe: { readonly x: number; readonly y: number };
    readonly foe2: { readonly x: number; readonly y: number };
  };
  /** Window strips along the top wall: start and end x in metres. */
  readonly windows?: readonly { readonly x0: number; readonly x1: number }[];
  readonly look: {
    readonly background: number;
    readonly floor: number;
    /** Floor grid or tile lines; null = none. */
    readonly floorLines: number | null;
    /** Spacing of floor lines in metres. */
    readonly floorLineSpacingM: number;
    readonly wall: number;
    readonly wallEdge: number;
    /**
     * A cut-away dolls'-house view (the House of Nightmare, owner image 01/12/2026): all four outer walls are cut down to this height (metres)
     * so the whole room shows, with no tall back walls and no windows.
     */
    readonly cutawayM?: number;
    /** A bright daytime setting (owner, 10/12/2026, the penthouse): a blue sky, sunshine through the glass and a city skyline behind and below the arena. */
    readonly daylight?: boolean;
    /** The floor that carries on beyond the arena over the whole view (owner, 02/12/2026): sky round the Office tower, or sand round the Colosseum. */
    readonly ground?: 'sky' | 'sand';
    /**
     * A neon night street in light rain (Tokyo Streets, owner, 18/12/2026): lit Japanese shopfronts and signs along the back walls, a wet reflective road, puddles
     * with ripples, falling rain and a dark city beyond. Drawn and animated by `src/rendering/tokyo-view.ts`; purely visual.
     */
    readonly neonStreet?: boolean;
    /**
     * A muted daytime street of an abandoned city taken back by nature (the Ruined City, owner, 20/12/2026): a pale hazy sky, tall ruined buildings, a cracked road
     * with faded paint and grass through every crack. Drawn by `src/rendering/ruined-city-view.ts`; purely visual.
     */
    readonly ruinedCity?: boolean;
    /**
     * A chain-link cage in an underground hall with spectators (the Chain Cage, owner, 22/12/2026): it replaces the outer walls, and the camera frames
     * the whole cage. Drawn by `src/rendering/cage-view.ts`; purely visual.
     */
    readonly cage?: boolean;
    /**
     * A mountain monastery's training garden by day (the Shaolin Training Garden, owner, 26/12/2026): it brings its own walls, temple, mountains, water and
     * planting. Drawn and animated by `src/rendering/shaolin-view.ts`; purely visual.
     */
    readonly monastery?: boolean;
    /** A modern home (The House, owner, 26/12/2026): it brings its own walls, windows, floors and garden. Drawn by `src/rendering/home-view.ts`; purely visual. */
    readonly modernHome?: boolean;
    /** The arena's own light, glow and floor texture; without it, plain warm light. */
    readonly light?: ArenaLight;
  };
  /**
   * Full-height glass on the back (north and west) outer walls: floor-to-ceiling panes in slim frames over the low rim, with solid cream
   * wall between them. Spans are in metres along the wall. Purely visual: the outer boundary stays the collider.
   */
  readonly glass?: {
    readonly heightM: number;
    readonly north: readonly (readonly [number, number])[];
    readonly west: readonly (readonly [number, number])[];
  };
  /**
   * Framed pictures and wall lights hung on an interior wall's room face (the south face of an east-west wall, the east face of a north-south one). `at` is
   * the wall's centre line (y or x), `u0..u1` the span along it and `z0..z1` the height range, all in metres. Purely visual: no collider.
   */
  readonly wallArt?: readonly {
    readonly face: 'south' | 'east';
    readonly at: number;
    readonly u0: number;
    readonly u1: number;
    readonly z0: number;
    readonly z1: number;
    readonly kind: 'canvas' | 'sconce' | 'fitted';
    /** What a `fitted` piece is (`paintHomeWall` in `src/rendering/home-view.ts`). */
    readonly finish?: string;
    /** Three colours: the picture's field and its two shapes (unused by a sconce). */
    readonly palette?: readonly [number, number, number];
  }[];
  /** Greybox until final art (REQ-ENV-6). */
  readonly greybox: boolean;
  /** Areas with their own floor (e.g. a room with wood instead of carpet), drawn over the base floor. */
  readonly floorZones?: readonly FloorZone[];
  /** Painted floor markings over the floor zones (lines, rings, boxes and hatched bays): flat paint only, no collider. */
  readonly floorMarks?: readonly FloorMark[];
  /** Solid walls inside the arena (rect, metres). Drawn as wall blocks and given colliders. */
  readonly interiorWalls?: readonly WallRect[];
  /** Background ambience: a soundscape id from src/data/audio/ambiences.ts (each map its own; no music). Every fighting arena sets one (owner, 02/12/2026), like the Office and the Colosseum; the training yard is the one exception. */
  readonly ambience?: string;
  /**
   * Battle music (owner, 12/11/2026): a track id from src/data/audio/music.ts, looping from FIGHT!
   * for the whole fight. Every fighting arena sets one (owner, 02/12/2026); the training yard (Testing Area) has none (SUP-22).
   */
  readonly music?: string;
  /**
   * A round arena (the Colosseum): the fighting floor is a circle inside the width/height box. Its tiered wall is the interior
   * walls laid along the circle; the box's own rectangular outer walls are not drawn.
   */
  readonly round?: { readonly cx: number; readonly cy: number; readonly radiusM: number };
  /** Doors in gaps of the interior walls. */
  readonly doors?: readonly DoorSpec[];
}

export interface Rect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Turned about its centre (walls and doors only; see src/core/oriented-rect.ts). */
  readonly angleRad?: number;
}

/** An interior wall: a (possibly turned) box, optionally in its own colour. */
export interface WallRect extends Rect {
  readonly colour?: number;
  /** A breakable section's hit points (owner, 11/11/2026); none = an unbreakable wall. */
  readonly durability?: number;
  /** How tall it stands, metres (default `INTERIOR_WALL_HEIGHT_M`): the Colosseum's near wall is low so it never hides the fight. */
  readonly heightM?: number;
  /** Collision only: the arena draws this wall itself (the Colosseum's tiered ring). */
  readonly hidden?: boolean;
}

export interface FloorZone extends Rect {
  readonly floor: number;
  /** Line colour (tiles or planks); null = plain. */
  readonly lines: number | null;
  readonly lineSpacingM: number;
  /** Planks run along x only (wood floor); otherwise a square tile grid. */
  readonly planks?: boolean;
  /** Wall colour for interior walls bordering this zone (rooms look different). */
  readonly wall?: number;
  /** The zone's real outline when it is not the whole rect (x, y pairs, metres); the rect is its bounds. */
  readonly polygon?: readonly number[];
}

/** One painted floor marking (metres). A ring or box with `fill` is painted solid; `hatch` paints diagonal stripes inside a box. */
export type FloorMark =
  | {
      readonly kind: 'line';
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
      readonly colour: number;
      readonly widthM: number;
      readonly alpha?: number;
    }
  | {
      readonly kind: 'ring';
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
      readonly colour: number;
      readonly widthM: number;
      readonly alpha?: number;
      readonly fill?: boolean;
    }
  | {
      readonly kind: 'box';
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
      readonly colour: number;
      readonly widthM: number;
      readonly alpha?: number;
      readonly fill?: boolean;
    }
  | {
      readonly kind: 'hatch';
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
      readonly colour: number;
      readonly widthM: number;
      readonly alpha?: number;
    };

/**
 * A breakable door (owner request, 11/11/2026). Closed at the start and blocks
 * the way; only a kick or a heavy knockback impact against it breaks it.
 */
export interface DoorSpec extends Rect {
  /** A solid wooden door with a dark wooden frame (the House of Nightmare), instead of the default glass one. */
  readonly wooden?: boolean;
  /** Draw no mats, threshold or arrow on the floor at the doorway (a clean, natural doorway). Default: the marked doorway. */
  readonly plain?: boolean;
  /** A wooden door in pale natural oak with a light frame (the bright penthouse), instead of the dark walnut. */
  readonly light?: boolean;
  /**
   * How tall the walls on either side stand, metres (default: the standard interior wall). The door itself (leaf and frame) rises to this: there is no wall over a
   * doorway (owner, 17/12/2026), so the door is as tall as the wall around it.
   */
  readonly wallHeightM?: number;
  /** The wall's colour (default: the standard interior wall colour). */
  readonly wallColour?: number;
  readonly id: string;
  /** Impact strength needed to break it (kick ≈ 600, a knocked-back dummy ≈ mass × speed). */
  readonly breakStrength: number;
  /**
   * Frame posts between the leaf and each wall end (owner, 11/11/2026: no clipping into the
   * wall). `corners` is the post's exact floor outline (4 points, metres) filling the gap from
   * the leaf's end to the wall's end face, so the post meets both flush; `rect` is the solid box
   * used for collision and navigation. The posts stay standing when the leaf opens or breaks.
   */
  readonly posts?: readonly DoorPost[];
}

export interface DoorPost {
  readonly corners: readonly { readonly x: number; readonly y: number }[];
  readonly rect: Rect;
}
