import { Container, Graphics } from 'pixi.js';
import { fromBoxFrame } from '../core/oriented-rect';
import type { DoorSpec } from '../data/arenas/arena-layout';
import { drawPrism } from './prism';
import { iso } from './projection';

export interface DoorPiece {
  x: number;
  y: number;
  angle: number;
  /** Height above the floor while flying, metres. */
  heightM: number;
}

// A glass door (owner, 11/11/2026: "the door could be glass") in a dark metal frame.
const GLASS_FRONT = 0x9fd3f2;
const GLASS_TOP = 0xd6eefc;
const GLASS_EDGE = 0x2f3640;
const GLASS_ALPHA = 0.42;
/** What a door is made of: the default glass pane in a metal frame, or solid dark wood (the House of Nightmare). */
interface DoorMaterial {
  readonly front: number;
  readonly top: number;
  readonly edge: number;
  readonly alpha: number;
  readonly frame: number;
  readonly frameTop: number;
  readonly frameEdge: number;
  readonly planks: boolean;
}
const GLASS_DOOR: DoorMaterial = {
  front: GLASS_FRONT,
  top: GLASS_TOP,
  edge: GLASS_EDGE,
  alpha: GLASS_ALPHA,
  frame: 0x4a525e,
  frameTop: 0x5c6470,
  frameEdge: 0x22262c,
  planks: false,
};
const WOOD_DOOR: DoorMaterial = {
  front: 0x7b4f2c,
  top: 0x9a6c40,
  edge: 0x2a1a0e,
  alpha: 1,
  frame: 0x3b2614,
  frameTop: 0x57391e,
  frameEdge: 0x1c1209,
  planks: true,
};
const OAK_DOOR: DoorMaterial = {
  front: 0xd2ab78,
  top: 0xe3c496,
  edge: 0x7a5c3a,
  alpha: 1,
  frame: 0xf4efe6,
  frameTop: 0xffffff,
  frameEdge: 0xb9ad98,
  planks: true,
};
const MAT = 0x8c2f2f;
const ARROW = 0xffd23f;
const HANDLE = 0xffd700;
/** The modern home's light oak doors carry brushed brass. */
const BRASS_HANDLE = 0xb58a45;

/**
 * A door in a wall gap, made easy to find (owner, 11/11/2026, REQ-ENV-13): a
 * bright cream frame that stands out from the grey wall, a warm wooden leaf with
 * a light edge and a brass handle, red mats on both sides and a yellow arrow on
 * the floor pointing through. Walking into it swings the leaf open (`showSwing`);
 * once broken, its planks follow the physics debris (`showBroken`).
 * The closed leaf and frame are short blocks so they depth-sort with fighters.
 */
export class DoorView {
  readonly parts: { node: Container; footOffset: number }[] = [];
  /** Mats and arrow: lie on the floor under everything that stands. */
  readonly floor = new Container();
  private readonly intact: Container[] = [];
  private readonly leaf = new Container();
  private readonly leafG = new Graphics();
  private readonly planks: Container[] = [];
  private broken = false;
  private drawnSwing = -1;
  private drawnSide = 0;
  private readonly mat: DoorMaterial;
  /** The door leaf's own height (the wall around it is `heightM`). */
  private readonly leafH: number;

  constructor(
    private readonly spec: DoorSpec,
    private readonly heightM: number,
  ) {
    this.mat = spec.wooden ? (spec.light ? OAK_DOOR : WOOD_DOOR) : GLASS_DOOR;
    const along = spec.y1 - spec.y0;
    const cx = (spec.x0 + spec.x1) / 2;
    // The door stands as tall as the wall around it (owner, 17/12/2026), so nothing is built over it.
    const h = heightM;
    this.leafH = h;
    if (!spec.plain) this.buildFloor();

    // The shut leaf: one seamless glass pane (owner, 11/11/2026: "a singular door, not 3
    // rectangles"). It is still cut into short pieces along the doorway so it depth-sorts with
    // fighters on either side, but each piece draws only its share of the pane's outer faces and
    // edges, so no joins show.
    const chunks = Math.max(1, Math.round(along / 0.5));
    for (let i = 0; i < chunks; i++) {
      const ya = spec.y0 + (along * i) / chunks;
      const yb = spec.y0 + (along * (i + 1)) / chunks;
      const block = this.paneBlock(spec.x0, ya, spec.x1, yb, h, i === 0, i === chunks - 1);
      block.node.label = `door-${spec.id}`;
      if (i === Math.floor(chunks / 2)) {
        block.node.addChild(
          new Graphics()
            .circle(0, -h * 0.5, 0.07)
            .fill(this.spec.light ? BRASS_HANDLE : HANDLE)
            .stroke({ width: 0.02, color: this.mat.edge }),
        );
      }
      this.intact.push(block.node);
      this.parts.push(block);
    }

    // The swinging leaf: hidden while shut (the blocks above draw it then).
    this.leaf.label = `door-leaf-${spec.id}`;
    this.leaf.addChild(this.leafG);
    const hinge = fromBoxFrame(spec, cx, spec.y0);
    const hingeAt = iso(hinge.x, hinge.y);
    this.leaf.position.set(hingeAt.x, hingeAt.y);
    this.leaf.visible = false;
    this.parts.push({ node: this.leaf, footOffset: 0.2 });

    // Door frame: a dark metal post filling each gap between the leaf and the wall end, exactly
    // as thick and as tall as the wall, so it meets both flush (no clipping, owner 11/11/2026).
    for (const post of spec.posts ?? []) {
      const c = post.corners;
      const centre = {
        x: c.reduce((a, p) => a + p.x, 0) / c.length,
        y: c.reduce((a, p) => a + p.y, 0) / c.length,
      };
      const rel = c.map((p) => iso(p.x - centre.x, p.y - centre.y));
      const node = new Container();
      node.label = `door-frame-${spec.id}`;
      node.addChild(
        drawPrism(new Graphics(), rel, heightM, {
          front: this.mat.frame,
          top: this.mat.frameTop,
          edge: this.mat.frameEdge,
          edgeWidth: 0.025,
        }),
      );
      const at = iso(centre.x, centre.y);
      node.position.set(at.x, at.y);
      this.parts.push({ node, footOffset: Math.max(...rel.map((p) => p.y)) });
    }
  }

  /**
   * One piece of the glass pane, in the door's unturned frame: the long faces and the top are
   * filled without outlines; edges are stroked only along the pane's outside (its long top and
   * bottom edges, and the vertical edges at the pane's two ends).
   */
  private paneBlock(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    heightM: number,
    first: boolean,
    last: boolean,
  ): { node: Container; footOffset: number } {
    const s = this.spec;
    const centre = fromBoxFrame(s, (x0 + x1) / 2, (y0 + y1) / 2);
    // Corners in order: (x0,y0) (x1,y0) (x1,y1) (x0,y1); edges 0 and 2 are the pane's ends, 1 and 3 its long sides.
    const rel = [
      fromBoxFrame(s, x0, y0),
      fromBoxFrame(s, x1, y0),
      fromBoxFrame(s, x1, y1),
      fromBoxFrame(s, x0, y1),
    ].map((p) => iso(p.x - centre.x, p.y - centre.y));
    const g = new Graphics();
    let area = 0;
    for (let i = 0; i < 4; i++) {
      const p = rel[i]!;
      const q = rel[(i + 1) % 4]!;
      area += p.x * q.y - q.x * p.y;
    }
    const outward = area > 0 ? 1 : -1;
    const fill = { color: this.mat.front, alpha: this.mat.alpha };
    const line = { width: 0.025, color: this.mat.edge, alpha: this.mat.planks ? 0.95 : 0.7 };
    for (let i = 0; i < 4; i++) {
      const p = rel[i]!;
      const q = rel[(i + 1) % 4]!;
      if (-(q.x - p.x) * outward <= 1e-6) continue; // faces away from the camera
      const end = i === 0 || i === 2;
      const outerEnd = (i === 0 && first) || (i === 2 && last);
      if (end && !outerEnd) continue; // a join inside the pane: not drawn
      g.poly([p.x, p.y, q.x, q.y, q.x, q.y - heightM, p.x, p.y - heightM]).fill(fill);
      if (this.mat.planks && !end) {
        // Solid boards: seams between three planks and a darker lower rail, so it reads as a wooden door, not a pane.
        for (const k of [0.33, 0.66]) {
          g.moveTo(p.x, p.y - heightM * k)
            .lineTo(q.x, q.y - heightM * k)
            .stroke({ width: 0.02, color: this.mat.edge, alpha: 0.8 });
        }
        g.poly([p.x, p.y, q.x, q.y, q.x, q.y - heightM * 0.12, p.x, p.y - heightM * 0.12]).fill({
          color: 0x000000,
          alpha: 0.18,
        });
      }
      if (end) {
        g.poly([p.x, p.y, q.x, q.y, q.x, q.y - heightM, p.x, p.y - heightM]).stroke(line);
      } else {
        g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke(line);
        g.moveTo(p.x, p.y - heightM)
          .lineTo(q.x, q.y - heightM)
          .stroke(line);
        if (first)
          g.moveTo(i === 1 ? p.x : q.x, i === 1 ? p.y : q.y)
            .lineTo(i === 1 ? p.x : q.x, (i === 1 ? p.y : q.y) - heightM)
            .stroke(line);
        if (last)
          g.moveTo(i === 1 ? q.x : p.x, i === 1 ? q.y : p.y)
            .lineTo(i === 1 ? q.x : p.x, (i === 1 ? q.y : p.y) - heightM)
            .stroke(line);
      }
    }
    // The top of the pane: filled, outlined only along its long sides (and its outer ends).
    const top = rel.map((p) => ({ x: p.x, y: p.y - heightM }));
    g.poly(top.flatMap((p) => [p.x, p.y])).fill({ color: this.mat.top, alpha: this.mat.alpha });
    for (let i = 0; i < 4; i++) {
      const end = i === 0 || i === 2;
      if (end && !((i === 0 && first) || (i === 2 && last))) continue;
      const p = top[i]!;
      const q = top[(i + 1) % 4]!;
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke(line);
    }
    const node = new Container();
    node.addChild(g);
    const at = iso(centre.x, centre.y);
    node.position.set(at.x, at.y);
    return { node, footOffset: Math.max(...rel.map((p) => p.y)) };
  }

  /** Red mats either side of the doorway and a yellow arrow pointing through it, turned with the door. */
  private buildFloor(): void {
    const s = this.spec;
    const length = s.y1 - s.y0;
    const matW = 0.85;
    const g = new Graphics();
    // Drawn about the door's centre in its own frame; the container turns it into place.
    for (const side of [-1, 1]) {
      const x = side < 0 ? -0.2 - matW - 0.05 : 0.2 + 0.05;
      g.roundRect(x, -length / 2 + 0.08, matW, length - 0.16, 0.08)
        .fill(MAT)
        .stroke({ width: 0.03, color: 0xd9a441 });
    }
    g.rect(-0.2, -length / 2, 0.4, length).fill({ color: 0xd9a441, alpha: 0.85 }); // threshold
    const ax = -0.2 - matW / 2 - 0.05;
    const r = Math.min(0.32, length * 0.3);
    g.poly([ax - 0.22, -r, ax + 0.18, 0, ax - 0.22, r, ax - 0.08, 0]).fill(ARROW);
    this.floor.label = `door-floor-${s.id}`;
    this.floor.addChild(g);
    this.floor.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2);
    this.floor.rotation = s.angleRad ?? 0;
  }

  get isBroken(): boolean {
    return this.broken;
  }

  /**
   * Swing the leaf about its hinge (the y0 end): 0 = shut, 1 = open, flat
   * against the wall on `side` (+1 towards +x, the far room for a push from the left).
   */
  showSwing(swing: number, side: number): void {
    if (this.broken) return;
    const open = swing > 0.001;
    for (const n of this.intact) n.visible = !open;
    this.leaf.visible = open;
    if (!open || (Math.abs(swing - this.drawnSwing) < 1e-4 && side === this.drawnSide)) return;
    this.drawnSwing = swing;
    this.drawnSide = side;
    const sp = this.spec;
    const length = sp.y1 - sp.y0;
    const cx = (sp.x0 + sp.x1) / 2;
    const angle = (swing * Math.PI) / 2;
    const h = this.leafH;
    const t = 0.07; // leaf thickness
    // The leaf in the door's own frame: from the hinge (cx, y0), turned towards the side it opens to.
    const dir = { x: side * Math.sin(angle), y: Math.cos(angle) };
    const perp = { x: dir.y, y: -dir.x };
    const hinge = fromBoxFrame(sp, cx, sp.y0);
    const local = [
      [cx, sp.y0],
      [cx + dir.x * length, sp.y0 + dir.y * length],
      [cx + dir.x * length + perp.x * t, sp.y0 + dir.y * length + perp.y * t],
      [cx + perp.x * t, sp.y0 + perp.y * t],
    ] as const;
    const corners = local.map(([x, y]) => {
      const p = fromBoxFrame(sp, x, y);
      return iso(p.x - hinge.x, p.y - hinge.y);
    });
    this.leafG.clear();
    drawPrism(this.leafG, corners, h, {
      front: this.mat.front,
      top: this.mat.top,
      edge: this.mat.edge,
      edgeWidth: 0.025,
      alpha: this.mat.alpha,
    });
    const tip = corners[1]!;
    this.leafG.circle(tip.x * 0.82, tip.y * 0.82 - h * 0.5, 0.06).fill(this.spec.light ? BRASS_HANDLE : HANDLE);
  }

  /** Replace the door with planks at the given debris positions (called every frame once broken). */
  showBroken(pieces: readonly DoorPiece[], addPlank: (node: Container) => void): void {
    if (!this.broken) {
      this.broken = true;
      for (const n of this.intact) n.visible = false;
      this.leaf.visible = false;
      for (let i = 0; i < pieces.length; i++) {
        const plank = new Container();
        plank.label = `door-plank-${this.spec.id}`;
        const len = 0.45 + (i % 3) * 0.12;
        plank.addChild(
          new Graphics().ellipse(0, 0.05, len * 0.5, 0.07).fill({ color: 0x000000, alpha: 0.25 }),
          new Graphics()
            .rect(-len / 2, -0.06, len, 0.12)
            .fill(i % 2 ? this.mat.top : this.mat.front)
            .stroke({ width: 0.015, color: this.mat.edge }),
        );
        this.planks.push(plank);
        addPlank(plank);
      }
    }
    pieces.forEach((p, i) => {
      const plank = this.planks[i];
      if (!plank) return;
      const at = iso(p.x, p.y);
      plank.position.set(at.x, at.y);
      const body = plank.children[1];
      if (body) {
        body.rotation = p.angle;
        body.y = -p.heightM;
      }
    });
  }

  destroy(): void {
    this.planks.length = 0;
    this.intact.length = 0;
  }
}
