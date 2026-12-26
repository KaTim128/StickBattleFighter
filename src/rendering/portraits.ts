import { type Application, Container, Graphics, Rectangle } from 'pixi.js';
import { idlePose, idleStyleFor } from '../animation/greybox-motion';
import type { HandShape } from '../animation/hands';
import type { Pose } from '../animation/skeleton';
import { solveSkeleton } from '../animation/skeleton';
import { actPose } from '../animation/stance';
import type { BodyStyle } from '../characters/schema';
import type { FighterDef } from '../data/fighters/fighter-def';
import { gunsAt } from '../data/presentation/select-acts';
import type { SelectStance } from '../data/presentation/select-stances';
import { inFullDetail } from './figure3d/figure-mesh';
import { figuresReady } from './figure3d/figure-model';
import { PROPS } from './figure3d/prop-rack';
import { seeded } from './painted-light';
import { drawPortraitProps } from './portrait-props';
import { PREMIUM_SKINS } from './premium-model';
import { drawSelectFx } from './select-fx';
import { StickmanView } from './stickman-view';

/**
 * Fighter portraits (owner, 12/11/2026: "the image should actually represent the stickman's
 * face"): each portrait is the fighter itself, drawn by the same StickmanView the game uses
 * (head, shoulders and chest in its guard), rendered once to an image for the menu and the HUD.
 * Nothing is drawn by hand twice, so a portrait always matches the fighter in the arena.
 */
/** A premium portrait's side, px: sharp on a phone's dense screen at the size the select screen shows it. */
const PORTRAIT_PX = 420;
/** The window is this many metres square, centred a little below the fighter's head. */
const FRAME_M = 0.95;
/** A premium portrait is cut at the waist: head, hands and power fill the card (owner, 25/12/2026: "the portraits don't look too nice"). */
const PREMIUM_FRAME_M = 1.04;

/** Where a fighter sits in the shared sheet, and the head-centred window to cut out. */
interface Slot {
  readonly view: StickmanView;
  readonly cx: number;
  readonly cy: number;
  /** How many metres the square window spans (premium portraits show more of the body). */
  readonly frameM: number;
}

const rad = (d: number): number => (d * Math.PI) / 180;

type PortraitPose = Pick<Pose, 'armFront' | 'armBack' | 'handFront' | 'handBack'> & { readonly lean: number };
/** The near arm's and the far arm's shoulder and elbow angles, and the lean of the back, degrees. */
const hold = (
  f0: number,
  f1: number,
  b0: number,
  b1: number,
  lean: number,
  handFront: HandShape = 'loose',
  handBack: HandShape = 'loose',
): PortraitPose => ({
  handFront,
  handBack,
  armFront: { root: rad(f0), bend: rad(f1) },
  armBack: { root: rad(b0), bend: rad(b1) },
  lean: rad(lean),
});

/**
 * The premium portrait pose: chest up and square, chin raised, hands held low in front of the
 * chest (never across the face), elbows out.
 */
export function heroPose(def: FighterDef): Pose {
  const base = idlePose(0.2, def.bones);
  const body = def.effects.body ?? '';
  // Every fighter strikes a pose of its own, from how it fights (owner, 25/12/2026: no generic standing poses).
  const poses: Record<string, PortraitPose> = {
    // A fireball raised in one open hand, the other waiting.
    magma: hold(32, 104, 58, 96, -2, 'cup'),
    // One great arm flexed, chest out.
    muscle: hold(62, 88, -46, 66, 10, 'fist'),
    // Leaning back with open hands: hit me if you dare.
    weathered: hold(56, 58, 74, 56, 12, 'open', 'open'),
    // The walking dead: bent forward from the hips, both arms held out limp in front, one sagging below the other.
    rotten: hold(46, 26, 70, 24, -20, 'claw', 'claw'),
    // A fist raised out of broken ground.
    stone: hold(34, 96, 60, 80, 2, 'fist'),
    // One pom-pom high, one on the hip. The far arm is the raised one, so nothing crosses her face (owner, 25/12/2026).
    cheer: hold(-42, 104, 112, 34, 5),
    // Two straight fingers striking for the point, needles ready by his shoulder.
    doctor: hold(-6, 112, 84, 84, -4, 'point'),
    // The open hand thrust out at you with the chain running from it, the other at his hip.
    witch: hold(78, 44, -40, 80, 6, 'open'),
    // Tiger style: one claw reaching out of the frame, the other raised beside his face.
    monk: hold(74, 40, 42, 104, -3, 'claw', 'claw'),
    // One open hand feeling for you out of the dark, the bound fist close to his chest.
    ninja: hold(66, 46, 16, 108, -7, 'claw', 'fist'),
    // Bent over the staff in his hands, face clear of them.
    elder: hold(34, 48, 26, 66, -7),
    // Water drawn from the low hand to the high one.
    tide: hold(22, 84, 82, 72, 2, 'cup', 'open'),
    // The staff held aside.
    robe: hold(95, 35, 28, 62, 4),
    // The knife raised beside the mask.
    cloak: hold(92, 74, -30, 60, -8),
    // A textbook guard.
    solid: hold(55, 110, 30, 120, 4, 'fist', 'fist'),
    // Tomahawk low and out, so the blade stays clear of his face.
    hunter: hold(45, 52, -25, 110, 4),
    // Both hands on the hilt at the end of the cut.
    samurai: hold(52, 58, 38, 72, -4),
    // Shards called up out of an open hand, the other drawn back (owner, 25/12/2026: no big weapon in his portrait).
    crystal: hold(46, 66, -38, 82, 5, 'cup'),
    // Both palms open under the stones he lifts.
    psychic: hold(26, 92, 64, 84, 6, 'cup', 'cup'),
    // Time in the palm of his hand.
    temporal: hold(34, 100, -30, 40, 3, 'cup', 'loose'),
    // The rocket arm fired.
    mechanic: hold(70, 22, -34, 104, 2, 'fist'),
    // A hand raised into the turning wind, wings wide.
    winged: hold(-34, 34, 100, 72, 8, 'loose', 'open'),
    // A toxic jar held up, the other hand back for the next.
    soldier: hold(34, 92, -34, 84, -3),
    // Lightning held between two open hands.
    storm: hold(22, 86, 82, 78, -3, 'open', 'open'),
    // An open palm letting the wave go.
    sonic: hold(60, 34, -32, 96, -6, 'palm'),
    // One pistol up, one at the hip.
    gunslinger: hold(66, 72, 34, 92, 5),
    // The great brush across the body.
    ink: hold(48, 54, 30, 70, -3),
    // A fan of cards up, the wand pointed at you.
    magix: hold(62, 34, 104, 36, 5),
    // A clawed hand lifted, the cape hand back.
    vampire: hold(86, 82, -50, 54, 5, 'claw', 'claw'),
    // Sickle up, roots answering.
    kelp: hold(58, 72, -40, 60, -8, 'fist', 'claw'),
    // Palm out to open a portal.
    rift: hold(72, 28, 20, 112, -2, 'palm', 'chop'),
    // Upper fists brought together in a thunderclap, lower pair braced.
    bohemeth: hold(70, 74, 86, 60, -6, 'chop', 'chop'),
  };
  const own = poses[body];
  return {
    ...base,
    lean: own?.lean ?? rad(4),
    head: rad(-6),
    ...(own && { handFront: own.handFront, handBack: own.handBack }),
    armFront: own?.armFront ?? { root: rad(38), bend: rad(95) },
    armBack: own?.armBack ?? { root: rad(-25), bend: rad(110) },
    ...(body === 'bohemeth'
      ? { armFront2: { root: rad(54), bend: rad(60) }, armBack2: { root: rad(-14), bend: rad(50) } }
      : {}),
  };
}

/** The body style a fighter is drawn with. */
const bodyStyleOf = (def: FighterDef): BodyStyle =>
  (def.effects.body === 'flame' || def.effects.body === 'magma') && !def.capabilities.usesFireEffects
    ? 'solid'
    : (def.effects.body ?? 'solid');

/** The fighter's own view, drawn as in the arena. */
function makeView(def: FighterDef): StickmanView {
  const view = new StickmanView(
    def.bones,
    def.look,
    def.effects.head === 'flame' && !def.capabilities.usesFireEffects ? 'round' : (def.effects.head ?? 'round'),
    bodyStyleOf(def),
    1,
    def.effects.held ?? null,
  );
  return view;
}

function placeFighter(def: FighterDef): Slot {
  const view = makeView(def);
  const look = lookFor(def.effects.body);
  const premium = look !== undefined;
  const roomK = look?.roomK ?? 1;
  // Bigger rigs get a bigger window; a four-armed fighter's second pair of arms needs a wider one to fit the way the others' do.
  // A wide, bulky build (Gutrot's belly and shoulders) needs a wider window too, or it fills the frame (owner, 11/12/2026).
  const skin = def.effects.body ? PREMIUM_SKINS[def.effects.body] : undefined;
  const girth = skin?.heavyBuild ? skin.bulk * 0.72 : 1;
  const bodyK = Math.max(def.bones.spine / 0.5, skin?.heavyBuild ? 1.05 : 0) * (def.bones.lowerArms ? 1.22 : 1) * girth;
  // Premium portraits: a relaxed, open stance so the face and chest are not hidden by the guard,
  // framed wider so the head, its crest and the shoulders all fit (head in the upper third).
  const pose = premium ? heroPose(def) : idlePose(0.2, def.bones);
  const style = bodyStyleOf(def);
  if (style === 'doctor') view.fingerSize = 1.05;
  if (style === 'winged') view.wingSpread = 1;
  view.draw(pose, 1, 0);
  let lead = 0;
  if (premium) {
    const [behind, front] = [new Graphics(), new Graphics()];
    lead = drawPortraitProps(style, behind, front, view.handsAt);
    view.root.addChildAt(behind, 0);
    view.root.addChild(front);
  }
  // Read off the view, which bends an old back further than the pose does.
  const head = view.headAt;
  if (!premium) return { view, cx: head.x + 0.08, cy: head.y + 0.2, frameM: FRAME_M };
  // The card holds his head and shoulders on one side and his hands with their power on the other, whatever the pose.
  const { near, far } = view.handsAt;
  const k = bodyK * roomK;
  const left = Math.min(head.x - 0.34 * k, Math.min(near.x, far.x) - 0.12);
  const right = Math.max(head.x + 0.4 * k, Math.max(near.x, far.x) + 0.12 + lead);
  const top = Math.min(head.y - 0.3 * k, Math.min(near.y, far.y) - (look?.overHandM ?? 0.18));
  const frameM = Math.max(PREMIUM_FRAME_M * k, right - left);
  return { view, cx: (left + right) / 2, cy: top + frameM / 2, frameM };
}

/**
 * Render several portraits with ONE read-back from the GPU (each read-back stalls the frame, which
 * matters on slow phones and in CI): the fighters stand side by side in one sheet, which is cut into
 * squares on a 2D canvas.
 */
/** Start fetching the bodies these fighters' portraits need, all at once. */
export const preparePortraits = (defs: readonly FighterDef[]): Promise<void> =>
  figuresReady([...defs.map(bodyStyleOf), PROPS]);

export async function renderPortraits(app: Application, defs: readonly FighterDef[]): Promise<string[]> {
  if (defs.length === 0) return [];
  await figuresReady([...defs.map(bodyStyleOf), PROPS]);
  const cell = PORTRAIT_PX;
  const pitch = cell * 3; // gaps between windows keep a neighbour's staff or arm out of a portrait
  const sheet = new Container();
  defs.forEach((def, i) => {
    const slot = placeFighter(def);
    const px = cell / slot.frameM; // pixels per metre for this window
    slot.view.root.scale.set(px);
    // Put this fighter's window at (i * cell, 0) in the sheet.
    slot.view.root.position.set(i * pitch - (slot.cx - slot.frameM / 2) * px, -(slot.cy - slot.frameM / 2) * px);
    sheet.addChild(slot.view.root);
  });
  try {
    // Read the sheet back a few fighters at a time: the whole sheet grows with the roster, and one read wider than the GPU's
    // largest texture comes back blank (every portrait missing on phones and in some browsers).
    const perRead = Math.max(1, Math.floor(MAX_READ_PX / pitch));
    const urls: string[] = [];
    for (let f0 = 0; f0 < defs.length; f0 += perRead) {
      const n = Math.min(perRead, defs.length - f0);
      // Only the fighters of this read are drawn for it.
      sheet.children.forEach((c, i) => {
        c.visible = i >= f0 && i < f0 + n;
      });
      const canvas = inFullDetail(() =>
        app.renderer.extract.canvas({
          target: sheet,
          frame: new Rectangle(f0 * pitch, 0, pitch * n, cell),
          resolution: 1,
        }),
      ) as HTMLCanvasElement;
      for (let k = 0; k < n; k++) {
        const out = document.createElement('canvas');
        out.width = cell;
        out.height = cell;
        const ctx = out.getContext('2d');
        const premium = lookFor(defs[f0 + k]!.effects.body);
        if (ctx && premium) {
          premiumBackdrop(ctx, cell, premium);
          placeFigure(ctx, canvas, k * pitch, cell, premium);
          premiumFinish(ctx, cell, premium);
          urls.push(out.toDataURL('image/webp', 0.92));
        } else {
          ctx?.drawImage(canvas, k * pitch, 0, cell, cell, 0, 0, cell, cell);
          urls.push(out.toDataURL('image/png'));
        }
      }
    }
    return urls;
  } finally {
    sheet.destroy({ children: true });
  }
}

/**
 * Premium portraits (owner, 13/11/2026: the visual-redesign prototype): the in-game model lit
 * against an atmospheric backdrop in the fighter's element, with a rim of light, a vignette and a
 * frame. Keyed by body style: every redesigned fighter has one (Inferno: `magma`).
 */
interface PremiumLook {
  readonly deep: string;
  readonly mid: string;
  readonly glow: string;
  readonly spark: string;
  readonly frame: string;
  /** Extra room round a figure that would otherwise crowd the card (hood and staff, pom-poms, headdress); 1 where none is needed. */
  readonly roomK?: number;
  /** Room kept above the higher hand, metres, when it holds something big up (0.18 otherwise). */
  readonly overHandM?: number;
}
const PREMIUM: Readonly<Record<string, PremiumLook>> = {
  magma: { deep: '#120403', mid: '#5a1306', glow: '#ff6a1a', spark: '#ffc24a', frame: '#ffb347' },
  muscle: { deep: '#05080d', mid: '#16263c', glow: '#3aa8ff', spark: '#cfeaff', frame: '#7fd4ff' },
  robe: { deep: '#030205', mid: '#180a24', glow: '#4f1d85', spark: '#d9b8ff', frame: '#7b3fc4', roomK: 1.24 },
  cloak: { deep: '#040304', mid: '#2a0608', glow: '#c0141e', spark: '#ff8a8a', frame: '#e5242e', roomK: 1.12 },
  solid: { deep: '#0b0d12', mid: '#2b3240', glow: '#ffb000', spark: '#fff0b0', frame: '#ffc83a' },
  soldier: { deep: '#050a04', mid: '#14310c', glow: '#4fd81c', spark: '#d5ff9a', frame: '#7dff3a' },
  winged: { deep: '#06101c', mid: '#1c3a5c', glow: '#8fc4f4', spark: '#ffffff', frame: '#bfe2ff' },
  crystal: { deep: '#050218', mid: '#1a1470', glow: '#2f7dff', spark: '#d6f0ff', frame: '#9f8cff', roomK: 1.12 },
  temporal: { deep: '#070c10', mid: '#1c2a33', glow: '#19b8d6', spark: '#f0fdff', frame: '#b98a4a' },
  sonic: { deep: '#04090c', mid: '#0f2a33', glow: '#19c4e0', spark: '#eafcff', frame: '#7ae8ff' },
  mechanic: { deep: '#0b0c0e', mid: '#2a2d33', glow: '#ff7a1a', spark: '#ffd9a0', frame: '#ff9a3c' },
  psychic: { deep: '#07040f', mid: '#1f1040', glow: '#8a4fe0', spark: '#e4d2ff', frame: '#c7a1ff' },
  // Inkmaster, Magix and Bohemeth join the premium portraits (owner, 25/11/2026: the same size and framing as the fighters before them).
  ink: { deep: '#040405', mid: '#1c1c24', glow: '#6d6d78', spark: '#f2eee3', frame: '#cfcabb' },
  elder: { deep: '#0b0712', mid: '#2f2140', glow: '#c99a4a', spark: '#f2ead8', frame: '#b89a6a', roomK: 1.04 },
  sorcerer: { deep: '#05061a', mid: '#1c1f56', glow: '#2ee6d6', spark: '#ffdc7a', frame: '#e0b552' },
  // Hexon (26/12/2026): dusk violet ruins behind him, lit by his gold, as on the owner's picture.
  witch: { deep: '#0c0714', mid: '#43325e', glow: '#ffae34', spark: '#ffe6a6', frame: '#d9a441' },
  // The Spiritual Monk (26/12/2026): a dark temple green lit by jade.
  monk: { deep: '#04110c', mid: '#124a35', glow: '#2fe39a', spark: '#eafff4', frame: '#7fdcae' },
  // Zanei (23/12/2026): charcoal dark with only a breath of violet in it.
  ninja: { deep: '#07060c', mid: '#262233', glow: '#6d55a6', spark: '#d9ccf2', frame: '#a08bd0' },
  magix: { deep: '#07040f', mid: '#2a1450', glow: '#b3263a', spark: '#ffe08a', frame: '#d9a6ff' },
  bohemeth: { deep: '#0a0402', mid: '#3a1a10', glow: '#e8540f', spark: '#ffc890', frame: '#c8855a' },
  gunslinger: { deep: '#140808', mid: '#5a2a14', glow: '#ff8a3a', spark: '#fff0c0', frame: '#ffb070' },
  // Voltar (owner, 26/11/2026): a bright yellow backdrop, like the lightning it throws.
  storm: { deep: '#2a1d02', mid: '#9a6f08', glow: '#ffd21f', spark: '#fffbd0', frame: '#ffe066' },
  // Rawa (02/12/2026): a deep swamp green with pale moss light.
  kelp: { deep: '#05100a', mid: '#1c3a14', glow: '#8fd04a', spark: '#e6ffb0', frame: '#8fd04a' },
  // Vesper (02/12/2026): a deep wine backdrop with crimson light.
  vampire: { deep: '#0a0306', mid: '#3a0a18', glow: '#d1263a', spark: '#ffc0c8', frame: '#e5566a' },
  // Goliath (04/12/2026): a rusted bronze backdrop, so its portrait is not left without colour like the other fighters' have.
  weathered: { deep: '#2a1808', mid: '#8c5622', glow: '#f0a43c', spark: '#fff0c8', frame: '#ffc070' },
  // Gutrot (10/12/2026): a murky grey-green backdrop with sickly yellow-green light.
  rotten: { deep: '#0b0f0a', mid: '#3c4636', glow: '#d6f23a', spark: '#f3ffc0', frame: '#9eab92', roomK: 1.3 },
  // Brock (11/12/2026): a dusty stone backdrop with warm sand-gold light.
  stone: { deep: '#14110d', mid: '#5a4f42', glow: '#e2c887', spark: '#fff0c8', frame: '#b3a692' },
  // Crazella (11/12/2026): a hot pink stage backdrop with a soft rose spotlight.
  // Aquaris (16/12/2026): a deep ocean backdrop with cyan light.
  tide: { deep: '#020c1c', mid: '#0b3a78', glow: '#3fb8ff', spark: '#e6fbff', frame: '#5fd0ff' },
  cheer: {
    deep: '#14040c',
    mid: '#6a1d44',
    glow: '#ff6fa8',
    spark: '#fff0f6',
    frame: '#ff9ec7',
    roomK: 1.24,
    overHandM: 0.36,
  },
  // Kahrok and Dr. Puncture (owner, 22/12/2026): coloured backdrops like every other fighter; earth for the hunter, clinic teal for the doctor.
  hunter: { deep: '#140a03', mid: '#5a3414', glow: '#d98a3c', spark: '#ffe6c0', frame: '#e8a85a', roomK: 1.28 },
  doctor: { deep: '#03100f', mid: '#0f3d3a', glow: '#2fbfa5', spark: '#d8fff4', frame: '#8ff0d8' },
  // Riftwalker (owner's reference sheet, 23/12/2026): a slate backdrop with electric cyan light.
  rift: { deep: '#070b18', mid: '#1c2c52', glow: '#12f0ff', spark: '#bfe8ff', frame: '#3fb8ff' },
  samurai: { deep: '#080204', mid: '#3a0a12', glow: '#d02438', spark: '#ffb0b8', frame: '#e5434f' },
};

/** The premium portrait look for a body style (every redesigned fighter, owner 13/11/2026). */
function lookFor(body: string | undefined): PremiumLook | undefined {
  return body ? PREMIUM[body] : undefined;
}

/** '#rrggbb' at an alpha, as a CSS colour. */
function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Behind the fighter: his element's light burning low behind his shoulders, with broad brush strokes of it across the dark. */
function premiumBackdrop(ctx: CanvasRenderingContext2D, size: number, look: PremiumLook): void {
  const bg = ctx.createLinearGradient(0, 0, size * 0.35, size);
  bg.addColorStop(0, look.mid);
  bg.addColorStop(1, look.deep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  const glow = ctx.createRadialGradient(size * 0.52, size * 0.42, 0, size * 0.52, size * 0.42, size * 0.66);
  glow.addColorStop(0, rgba(look.glow, 0.8));
  glow.addColorStop(0.35, rgba(look.glow, 0.42));
  glow.addColorStop(1, rgba(look.glow, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  // The strokes: slanted, ragged at the ends, a few light ones over a few dark (the same every time).
  const rng = seeded(7);
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.rotate(-0.62);
  for (let i = 0; i < 16; i++) {
    const [y, h, l] = [(rng() - 0.5) * 1.5 * size, (0.012 + rng() * 0.05) * size, (0.3 + rng() * 0.6) * size];
    const x = (rng() - 0.5) * size - l / 2;
    ctx.fillStyle = i % 3 ? rgba(look.deep, 0.24) : rgba(look.spark, 0.12);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + l * 0.94, y - h * 0.3);
    ctx.lineTo(x + l, y + h * 0.35);
    ctx.lineTo(x + l * 0.9, y + h);
    ctx.lineTo(x - l * 0.05, y + h * 0.7);
    ctx.fill();
  }
  ctx.restore();
}

const layer = (size: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
};

/**
 * The fighter on his card, as the drawing he is in a fight (owner, 25/12/2026: portraits in 2.5D, never as a lit model): a flat band of his colour round the
 * ink line, like a sticker, so a dark body stands off a dark card.
 */
function placeFigure(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLCanvasElement,
  sx: number,
  size: number,
  look: PremiumLook,
): void {
  const [figure, f] = layer(size);
  f.drawImage(sheet, sx, 0, size, size, 0, 0, size, size);
  const [band, g] = layer(size);
  g.drawImage(figure, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = look.glow;
  g.fillRect(0, 0, size, size);
  const wide = size * 0.012;
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.drawImage(band, Math.cos(a) * wide, Math.sin(a) * wide);
  }
  ctx.globalAlpha = 1;
  ctx.drawImage(figure, 0, 0);
}

/** Over the fighter: the light falls away at the corners and under the name, inside a thin frame in the element's colour. */
function premiumFinish(ctx: CanvasRenderingContext2D, size: number, look: PremiumLook): void {
  const v = ctx.createRadialGradient(size * 0.52, size * 0.42, size * 0.42, size * 0.5, size * 0.5, size * 0.82);
  v.addColorStop(0, rgba(look.deep, 0));
  v.addColorStop(1, rgba(look.deep, 0.8));
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, size, size);
  const under = ctx.createLinearGradient(0, size * 0.68, 0, size);
  under.addColorStop(0, rgba(look.deep, 0));
  under.addColorStop(1, rgba(look.deep, 0.75));
  ctx.fillStyle = under;
  ctx.fillRect(0, size * 0.68, size, size * 0.32);
  const b = size * 0.012;
  ctx.lineWidth = b;
  ctx.strokeStyle = look.frame;
  ctx.strokeRect(b / 2, b / 2, size - b, size - b);
}

export async function renderPortrait(app: Application, def: FighterDef): Promise<string> {
  return (await renderPortraits(app, [def]))[0]!;
}

/**
 * The select screen's window, metres: tall enough for the giant and a planted staff, wide enough for every kick, wing and drifting spark (owner,
 * 26/12/2026: "expand the width ... so wide animations don't clip"), feet on a floor line. Only the height sets how large a fighter is drawn.
 */
export const SELECT_WINDOW = { heightM: 2.75, widthM: 3.3, floorM: 0.14 } as const;

/** How long a select-screen routine takes, seconds. */
const ACT_S = 4.8;

/** A fighter's idle animation as a strip of frames (the title screen and fighter select). */
export interface IdleStrip {
  /** PNG of `frames` frames, `cols` to a row, each `cellW` × `cellH` px (an object URL, or a data URL where blobs are unavailable). */
  readonly url: string;
  /** The PNG itself, when it was encoded as a blob: what the strip cache keeps (an object URL lives only as long as the page). */
  readonly blob?: Blob;
  readonly frames: number;
  readonly cols: number;
  readonly cellW: number;
  readonly cellH: number;
  /** Seconds the strip spans: played forwards on a loop, its last frame leads back into its first. */
  readonly spanS: number;
}

/** The widest read-back of a select strip at once, px (well inside every GPU's texture limit). */
const MAX_READ_PX = 4096;

/** The GPU's colours are already multiplied by their alpha; a canvas wants them plain, or every glow and soft edge comes out dark. */
function straightAlpha(px: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(px);
  for (let i = 0; i < out.length; i += 4) {
    const a = out[i + 3]!;
    if (a === 0 || a === 255) continue;
    const k = 255 / a;
    out[i] = out[i]! * k;
    out[i + 1] = out[i + 1]! * k;
    out[i + 2] = out[i + 2]! * k;
  }
  return out;
}

/** The canvas as a PNG blob, encoded asynchronously; null where `toBlob` is missing or fails (the caller falls back to a data URL). */
function encodePng(canvas: HTMLCanvasElement): Promise<Blob | null> {
  if (typeof canvas.toBlob !== 'function' || typeof URL.createObjectURL !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

/**
 * Each fighter's select-screen loop, full body, drawn by the game's own rig and view: its routine and the air round it (`select-acts.ts`), or its own
 * idle breathing. A few GPU read-backs per fighter, PNG-encoded off the main thread.
 */
export async function renderIdleStrips(
  app: Application,
  defs: readonly FighterDef[],
  /** The fighter's select stance, if it has one (owner, 13/11/2026); otherwise its idle is used. */
  stanceFor: (def: FighterDef) => SelectStance | undefined = () => undefined,
  frames = 30,
  cellH = 440,
  /** Called with each strip the moment it is drawn, and the page gets a turn between fighters (the select screen stays usable). */
  onStrip?: (index: number, strip: IdleStrip) => void,
): Promise<IdleStrip[]> {
  const out: IdleStrip[] = [];
  for (const [defIndex, def] of defs.entries()) {
    await figuresReady([bodyStyleOf(def), PROPS]);
    const stance = stanceFor(def);
    let poseAt: (k: number, phase: number) => Pose;
    let spanS: number;
    let breathsOf = 1;
    if (stance) {
      // Its routine, with one full breath in and out (played forward on a loop).
      poseAt = (k, phase) => actPose(stance, def.bones, k, phase);
      spanS = ACT_S;
    } else {
      const clip = def.animation.clips.Idle[0];
      const style = idleStyleFor(clip?.kind === 'procedural' ? clip.id : undefined);
      const headY = (t: number) => solveSkeleton(idlePose(t, def.bones, style), def.bones).head.y;
      // The half-cycle: the head's lowest point in the first 3 s, then its next highest point.
      const step = 1 / 60;
      let t0 = 0;
      for (let t = 0; t < 3; t += step) if (headY(t) > headY(t0)) t0 = t;
      let t1 = t0 + step;
      while (t1 < t0 + 3 && headY(t1 + step) <= headY(t1)) t1 += step;
      const half = Math.max(0.4, t1 - t0);
      // As many whole breaths as fit the loop best.
      const breaths = Math.max(1, Math.round(ACT_S / (half * 2)));
      spanS = half * 2 * breaths;
      breathsOf = breaths;
      poseAt = (k) => idlePose(t0 + half * k, def.bones, style);
    }
    // Every fighter in the same window at the same scale (so sizes compare), the giant larger by
    // its stance's `scale`, all facing the same diagonal: towards the screen's left, turned towards
    // the camera by the stance's `turn` (owner, 13/11/2026).
    const k = stance?.scale ?? 1;
    const px = (cellH / SELECT_WINDOW.heightM) * k;
    const cellW = Math.round((SELECT_WINDOW.widthM * cellH) / SELECT_WINDOW.heightM);
    const floorY = cellH - SELECT_WINDOW.floorM * (cellH / SELECT_WINDOW.heightM);
    const pitch = cellW * 2; // a gap so a staff or knife never reaches into the next frame
    const frameAt = (i: number): Container => {
      const phase = i / frames;
      const view = makeView(def);
      view.turn = stance?.turn ?? 0;
      view.shoulderSpread = stance?.shoulderSpread ?? 1;
      view.riftCharge = (stance?.portal ?? 0) * (0.92 + 0.08 * Math.sin(4 * Math.PI * phase));
      view.riftShowcase = stance?.showcase ? phase : null;
      // Each frame is its own moment at real speed, so flames and glows keep burning forward, never in reverse (owner, 13/11/2026).
      view.clockOverrideS = phase * spanS;
      if (stance?.guns) {
        const { spin, flash } = gunsAt(stance.guns, phase);
        view.gunSpin = spin;
        view.gunFlash = flash;
      }
      view.draw(poseAt(0.5 - 0.5 * Math.cos(2 * Math.PI * phase * breathsOf), phase), -1, 0);
      view.root.scale.set(px);
      // A floating fighter hangs above the floor and bobs a little with the breath.
      const lift = (stance?.floatM ?? 0) * (1 + 0.14 * Math.sin(2 * Math.PI * phase)) * px;
      view.root.position.set(cellW / 2 + (stance?.backM ?? 0) * px, floorY - lift);
      const cell = new Container();
      if (stance?.fx) {
        const [behind, before] = [new Graphics(), new Graphics()];
        drawSelectFx(behind, before, stance.fx, phase, (cellW / 2 - Math.abs(view.root.x - cellW / 2)) / px);
        for (const g of [behind, before]) {
          g.scale.set(px);
          g.position.set(view.root.x, floorY);
        }
        cell.addChild(behind, view.root, before);
      } else cell.addChild(view.root);
      return cell;
    };
    // A turn for the page before the drawing starts.
    if (onStrip) await new Promise<void>((r) => setTimeout(r, 0));
    const strip = document.createElement('canvas');
    // Several rows: one long row would be wider than a phone's largest texture. Every row is full, so playing them never shows a gap.
    let cols = Math.min(frames, Math.floor(MAX_READ_PX / cellW));
    while (frames % cols !== 0) cols--;
    strip.width = cellW * cols;
    strip.height = cellH * (frames / cols);
    const ctx = strip.getContext('2d');
    // A few frames at a time, for the same reason.
    const perRead = Math.max(1, Math.floor(MAX_READ_PX / pitch));
    for (let f0 = 0; f0 < frames; f0 += perRead) {
      const n = Math.min(perRead, frames - f0);
      const sheet = new Container();
      for (let i = 0; i < n; i++) {
        const cell = frameAt(f0 + i);
        cell.x = i * pitch;
        sheet.addChild(cell);
      }
      try {
        const read = inFullDetail(() =>
          app.renderer.extract.pixels({
            target: sheet,
            frame: new Rectangle(0, 0, pitch * n, cellH),
            resolution: 1,
          }),
        );
        const image = new ImageData(straightAlpha(read.pixels), read.width, read.height);
        for (let i = 0; i < n; i++) {
          const f = f0 + i;
          const [x, y] = [(f % cols) * cellW, Math.floor(f / cols) * cellH];
          ctx?.putImageData(image, x - i * pitch, y, i * pitch, 0, cellW, cellH);
        }
      } finally {
        sheet.destroy({ children: true });
      }
      // The page gets a turn between read-backs, so one fighter's strip is several short tasks, not one long freeze.
      if (onStrip && f0 + perRead < frames) await new Promise<void>((r) => setTimeout(r, 0));
    }
    // Encoded off the main thread: a synchronous toDataURL was a 130 ms+ freeze per fighter (plan 1C).
    const blob = await encodePng(strip);
    const shape = { frames, cols, cellW, cellH, spanS };
    const made: IdleStrip = blob
      ? { url: URL.createObjectURL(blob), blob, ...shape }
      : { url: strip.toDataURL('image/png'), ...shape };
    out.push(made);
    onStrip?.(defIndex, made);
    if (onStrip) await new Promise<void>((r) => setTimeout(r, 0));
  }
  return out;
}
