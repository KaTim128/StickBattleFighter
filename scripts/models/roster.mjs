/** Builds a fighter's 3D body from the look the game already stores for it (`PREMIUM_SKINS` in `src/rendering/premium-model.ts`). */

import { crystalSuit } from './crystal-suit.mjs';
import { hand, handSize, plainHand } from './hand.mjs';
import { jadePlate, monkDress } from './jade.mjs';
import { monkeyKing } from './monkey-king.mjs';
import { ninjaDress, ninjaHead } from './ninja.mjs';
import {
  arc,
  belt,
  boots,
  cape,
  facet,
  feather,
  feet,
  hangs,
  heels,
  hood,
  kneeGuards,
  SURFACE,
  shell,
  shoulderGuards,
  skirt,
  spike,
  tone,
  tube,
} from './parts.mjs';
import { athlete, B, BELLY_CELL, BONES, belly, rest } from './person.mjs';
import { addv, cap, clamp, cracks, dist, ell, fbm, lerp3, Model, mix, norm, reseed, smooth, sub } from './solid.mjs';

/** Across the view: a flat thing with this width direction is seen full on. */
const ACROSS = [0.83, 0, -0.56];

/** What each body is made of, where the stored look does not say: the skin's surface and the armour's. */
const MADE_OF = {
  muscle: ['plate', 'plate'],
  rotten: ['rot', 'leather'],
  stone: ['stone', 'stone'],
  shambler: ['rot', 'cloth'],
  halfDead: ['rot', 'cloth'],
  mechanic: ['plate', 'steel'],
  crystal: ['crystal', 'crystal'],
  ink: ['ink', 'ink'],
  inkclone: ['ink', 'ink'],
  inkbeast: ['ink', 'ink'],
  weathered: ['bronze', 'plate'],
  solid: ['skin', 'plate'],
  sonic: ['plate', 'steel'],
  temporal: ['plate', 'steel'],
  samurai: ['cloth', 'plate'],
  winged: ['skin', 'steel'],
  soldier: ['cloth', 'leather'],
  cloak: ['cloth', 'leather'],
  psychic: ['ink', 'ink'],
  rift: ['cloth', 'plate'],
  bohemeth: ['rust', 'cloth'],
  magix: ['cloth', 'leather'],
  gunslinger: ['cloth', 'leather'],
  doctor: ['skin', 'cloth'],
  robe: ['cloth', 'leather'],
  sorcerer: ['cloth', 'leather'],
  witch: ['cloth', 'leather'],
  monk: ['skin', 'cloth'],
  ninja: ['cloth', 'cloth'],
};

export function fighter(style, skin, look, bones, { helm = look.head, suit = false } = {}) {
  reseed(style.length * 7 + 3);
  const { palette: P, gear } = skin;
  const c = Object.fromEntries(
    Object.entries(P)
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => [k, tone(v)]),
  );
  const [skinKind, armourKind] = MADE_OF[style] ?? ['skin', 'leather'];
  const S = {
    ...SURFACE,
    /** Metal with rust eating into it. */
    bronze: (col) => {
      const w = skin.wear;
      const [rust, dark] = [tone(w.rust), tone(w.rustDark)];
      return (p) => {
        const k = smooth(0.5, 0.62, fbm(p, 9));
        const d = smooth(0.62, 0.72, fbm(addv(p, [3, 3, 3]), 13));
        return {
          colour: col.map((x, i) => mix(mix(x * 1.15, rust[i], k), dark[i], d)),
          mat: [mix(0.34, 0.85, k), mix(0.8, 0.1, k), 0, 0],
        };
      };
    },
    rust: (col) => (p) => ({
      colour: col.map((x) => x * mix(0.65, 1.3, fbm(p, 12)) * mix(0.55, 1, smooth(0, 0.08, cracks(p, 5)))),
      mat: [0.62, 0, 0, 0],
    }),
  };
  const paintOf = (kind, col) => (S[kind] ?? S.skin)(col);
  const j = rest(bones);
  const m = new Model(BONES);
  // How thick he is, from the stored build: a slim stickman keeps enough body to carry a shape.
  const k = mix(0.42, 1, Math.min(1.5, (look.limbWidthM * skin.bulk) / 0.112)) * (skin.ink === 'beast' ? 1.22 : 1);
  // Weathered skin takes the darker half of its stored shades: the 3D light is brighter than the drawn one was.
  const flesh = paintOf(skinKind, skin.tribal ? lerp3(c.skin, c.skinShade, 0.75) : c.skin);
  const armour = paintOf(armourKind, c.armour);
  const trimMetal = S.steel(c.armourLit);
  const glow = c.seam ? S.glow(c.seam) : null;
  const seam = glow ?? null;
  const cloth = skin.garment?.cloth ?? skin.robe?.cloth;
  const clothPaint = cloth ? S.cloth(tone(cloth[0]).map((x, i) => mix(x, tone(cloth[1])[i], 0.35))) : null;
  const longSkirt = clothPaint && ['tattered', 'robe'].includes(skin.garment?.hem);
  const hemTrim = skin.garment?.trim ?? skin.robe?.trim;
  const hem = hemTrim ? (P.seam === hemTrim ? S.glow(tone(hemTrim)) : S.cloth(tone(hemTrim))) : undefined;
  const clothed = skin.torsoCloth || skin.robe || skin.elder || (skinKind === 'cloth' && !skin.battleCoat);
  const softness = skin.elder ? -1 : clothed || skin.cheer ? Math.min(0.3, skin.muscle) : skin.muscle;
  const parts = athlete(j, skin.cheer ? k * 0.84 : k, 0, softness, skin.arms);
  const hands = handSize(k, skin.arms ?? 1);
  const of = (...names) => parts.filter((q) => names.includes(BONES[q.bone]));
  const cell = 0.0165;
  // The leg narrows into the foot: at the ankle it is never thicker than the heel under it, so nothing hangs out behind it however far the shin leans
  // (owner, 25/12/2026: "make sure the legs for all stickman does not pop behind of the heel").
  const stout = skin.heavyBuild ? 1.25 : skin.muscle > 1.2 ? 1.08 : skin.ink === 'beast' ? 1.12 : 0;
  const footK = gear.feet === 'boots' ? (stout ? 1.4 * stout : mix(0.85, 1.05, k - 0.4)) : stout ? 1.45 * stout : 1;
  const ankleM = (gear.feet === 'boots' ? 0.05 : 0.041) * footK;

  // ---- what covers the body: cloth over the trunk, the legs and the arms
  const trouser = gear.legs !== 'none' || skin.elder || skin.robe;
  // Shorts in the skirt's own colour, so nothing pale shows where a hip or thigh presses against it.
  const shorts = skin.cheer && S.cloth(tone(skin.cheer.skirtShade));
  const legs = shorts
    ? (p, n) => (p[1] > j.pelvis[1] - 0.235 ? shorts : flesh)(p, n)
    : skin.pants
      ? S.cloth(tone(skin.pants.cloth))
      : skin.elder
        ? S.cloth(tone(skin.elder.trousers))
        : skin.robe
          ? S.cloth(tone(skin.robe.panel))
          : trouser && gear.legs === 'trousers'
            ? paintOf(armourKind, c.armour)
            : flesh;
  const topCloth = skin.elder
    ? S.cloth(tone(skin.elder.robe))
    : skin.robe
      ? S.cloth(tone(skin.robe.cloth[0]))
      : skin.torsoCloth
        ? S.cloth(tone(skin.torsoCloth))
        : skin.monkRobe
          ? S.cloth(tone(skin.monkRobe.robe))
          : skin.ninja
            ? S.cloth(tone(skin.ninja.jacket))
            : null;
  const waist = j.pelvis[1] + 0.03;
  const chestY = j.chest[1];
  const front = (p, w) => p[0] > 0.02 && Math.abs(p[2]) < w;
  const trunk = (p, n) => {
    if (skin.cheer) {
      // A crop top over a bare waist.
      const top = p[1] > chestY - 0.165 && p[1] < chestY + 0.045;
      if (p[1] < j.pelvis[1] + 0.05) return shorts(p);
      return top ? S.cloth(tone(p[1] < chestY - 0.15 ? skin.cheer.trim : skin.cheer.top))(p) : flesh(p, n);
    }
    if (skin.elder && front(p, 0.012) && p[1] > waist) return S.cloth(tone(skin.elder.robeShade))(p);
    if (skin.chestPanel && !skin.pelvisBall && p[1] > waist && front(p, 0.012 + (p[1] - waist) * 0.14))
      return S.cloth(tone(skin.chestPanel))(p);
    if (skin.chestPanel && skin.pelvisBall && n[0] > -0.15) {
      // Titan's emblem, as on the title picture: a pale sash from shoulder to shoulder under the neck that narrows down his far side to a point at the ribs.
      const t = (chestY + 0.085 - p[1]) / 0.33;
      const u = p[2] / Math.abs(j.N.shoulder[2]);
      const edge =
        t < 0.2
          ? mix(0.72, 0.42, t / 0.2)
          : t < 0.5
            ? mix(0.42, -0.18, (t - 0.2) / 0.3)
            : mix(-0.18, -0.85, (t - 0.5) / 0.5);
      // Its edge is softened over about one sample, so it runs clean across the uneven grid of the body.
      const share = t > 0 && t < 1 ? smooth(0.06, -0.06, u - edge) * smooth(0, 0.05, t) : 0;
      if (share > 0) {
        const [under, over] = [flesh(p, n), S.cloth(tone(skin.chestPanel))(p)];
        return {
          colour: lerp3(under.colour, over.colour, share),
          mat: under.mat.map((x, i) => mix(x, over.mat[i], share)),
        };
      }
    }
    // A monk's tunic is open at the throat, and so is a ninja's jacket.
    if ((skin.monkRobe || skin.ninja) && p[1] > waist && front(p, (p[1] - chestY + 0.045) * 0.75)) return flesh(p, n);
    if (skin.robe && p[1] > waist && front(p, 0.014)) return S.cloth(tone(skin.robe.trim))(p);
    if (
      skin.riftSuit &&
      c.seam &&
      Math.abs(Math.abs(p[2]) - 0.055 - (chestY - p[1]) * 0.12) < 0.006 &&
      p[0] > 0 &&
      p[1] > waist
    )
      return S.glow(c.seam)(p);
    if (c.seam && skin.fire.veins && smooth(0.02, 0, cracks(p, 4)) > 0.5 && fbm(p, 4) > 0.55) return S.glow(c.seam)(p);
    if (p[1] < waist && trouser) return legs(p, n);
    return (topCloth ?? flesh)(p, n);
  };
  const heavy = skin.belly
    ? [
        // A sagging belly and a hump of shoulders.
        ell(B.pelvis, [0.1, waist + 0.1, 0], [0.2, 0.2, 0.21], 0.08),
        ell(B.chest, addv(j.chest, [-0.06, 0.03, 0]), [0.15, 0.13, 0.22], 0.08),
      ]
    : [];
  const trunkParts = [...of('pelvis', 'chest'), ...heavy];
  if (skin.cheer)
    for (const z of [-1, 1])
      trunkParts.push(ell(B.chest, [0.07, chestY - 0.078, 0.046 * z], [0.064, 0.062, 0.056], 0.03));
  const patch = skin.slimed && tone(skin.slimed.patch);
  // Clothes and a sagging belly hide the muscles of the stomach.
  const stomach = belly(j, k, skin.belly || topCloth ? 0 : softness);
  const skinOf = (p, n) => {
    const q = trunk(p, n);
    if (skin.belly && p[1] > waist) {
      // Split skin over raw flesh, and slime blotches.
      const e = tone(skin.belly.exposed);
      const t = smooth(0.61, 0.66, fbm(addv(p, [2, 1, 5]), 6));
      const s = smooth(0.56, 0.62, fbm(p, 8));
      return {
        colour: q.colour.map((x, i) => mix(mix(x, patch[i], s * 0.6), e[i], t)),
        mat: [mix(q.mat[0], 0.25, Math.max(s, t)), 0, 0, 0],
      };
    }
    return q;
  };
  m.body(trunkParts, stomach.clip ? BELLY_CELL : cell, stomach.shade(skinOf), { clip: stomach.clip });

  const sleeve = skin.elder
    ? S.cloth(tone(skin.elder.robe))
    : skin.robe
      ? S.cloth(tone(skin.robe.cloth[0]))
      : skin.torsoCloth
        ? S.cloth(tone(skin.torsoCloth))
        : flesh;
  const glove = c.hand && !skin.tribal ? paintOf(skin.garment?.hem === 'coat' ? 'skin' : armourKind, c.hand) : null;
  for (const s of [j.N, j.F]) {
    const wrist = s.hand[1] + 0.028;
    const machine = skin.machineArm && s === j.N;
    const fore = skin.straightForearms
      ? [cap(B[`fa${s.k}`], s.elbow, lerp3(s.elbow, s.hand, 0.94), 0.05 * k, 0.041 * k, 0.012)]
      : of(`fa${s.k}`);
    const arm = [...of(`ua${s.k}`), ...fore];
    const armPaint = (p, n) => {
      if (machine) {
        const t = tone(skin.machineArm.steel);
        const y = (s.shoulder[1] - p[1]) * 22;
        return Math.abs((y % 1) - 0.5) > 0.44 ? S.glow(tone(skin.machineArm.stripe))(p) : S.steel(t)(p);
      }
      if (p[1] < wrist) return (glove ?? flesh)(p, n);
      if (skin.riftSuit && Math.abs(p[2] - s.hand[2] - 0.043 * s.z * k) < 0.008 && Math.abs(p[0]) < 0.007)
        return S.glow(c.seam)(p);
      return sleeve(p, n);
    };
    m.body(arm, cell * 0.92, armPaint, skin.straightForearms ? { soft: 150 } : {});
    // Nails show on bare hands only.
    const tint = glove || machine ? undefined : (col) => col.map((x) => Math.min(1, x * 1.16 + 0.03));
    if (skin.fingerless) plainHand(m, s, hands, armPaint);
    else hand(m, s, hands, armPaint, { fan: skin.clawHands ? 1.7 : 1, tint });
    // A very heavy build stands on pillars, not a runner's legs.
    const bulky = stout
      ? [
          cap(B[`th${s.k}`], lerp3(s.hip, s.knee, 0.12), s.knee, 0.125 * stout, 0.108 * stout, 0.05),
          cap(B[`sh${s.k}`], s.knee, s.ankle, 0.108 * stout, ankleM, 0.05),
        ]
      : [];
    if (!skin.noLegs)
      m.body([...of(`th${s.k}`, `sh${s.k}`), ...bulky], cell, (p, n) => {
        // Short trunks stop above the knee.
        if (gear.legs === 'trunks' && !shorts) return p[1] > s.knee[1] + 0.12 ? armour(p, n) : flesh(p, n);
        if (
          skin.riftSuit &&
          p[2] * s.z > s.hip[2] * s.z + 0.03 &&
          Math.abs(p[0] - Math.sin(p[1] * 14) * 0.012) < 0.0075
        )
          return S.glow(c.seam)(p);
        if (gear.feet === 'bare' && gear.legs === 'trousers' && p[1] < 0.13 + 0.05 * fbm(p, 20)) return flesh(p, n);
        // Bare legs are dark under a long closed skirt, so a thigh that presses through it does not show.
        if (longSkirt && p[1] > s.knee[1] + 0.06) return clothPaint(p, n);
        return legs(p, n);
      });
    if (skin.fourArms) {
      const drop = [0, -(bones.lowerArms ?? 0.17), 0];
      const suffix = s.k === 'F' ? 'F' : '';
      const swap = {
        [B[`ua${s.k}`]]: B[`lua${suffix}`],
        [B[`fa${s.k}`]]: B[`lfa${suffix}`],
        [B[`ha${s.k}`]]: B[`lha${suffix}`],
      };
      hand(m, s, hands, flesh, { lower: { drop, bone: swap[B[`ha${s.k}`]] } });
      m.body(
        of(`ua${s.k}`, `fa${s.k}`).map((q) =>
          q.p
            ? { ...q, bone: swap[q.bone], p: addv(q.p, drop) }
            : { ...q, bone: swap[q.bone], a: addv(q.a, drop), b: addv(q.b, drop) },
        ),
        cell,
        flesh,
      );
    }
    if (gear.bracers && !skin.battleCoat)
      shell(m, B[`fa${s.k}`], s.elbow, s.hand, [0.34, 0.9], [0.058 * k, 0.046 * k], armour, seam);
    if (gear.shinGuards && !skin.battleCoat)
      shell(m, B[`sh${s.k}`], s.knee, s.ankle, [0.26, 0.92], [0.064 * k, 0.052 * k], armour, seam);
    if (gear.joints)
      for (const [bone, at, r] of [
        [B[`fa${s.k}`], s.elbow, 0.056],
        [B[`sh${s.k}`], s.knee, 0.066],
      ])
        m.ball(bone, at, r * k, paintOf(armourKind, c.armour), { rows: 9, around: 16 });
  }
  if (gear.shoulder !== 'none') shoulderGuards(m, j, armour, seam ?? trimMetal, k);
  if (gear.kneeGuards) kneeGuards(m, j, armour, seam ?? trimMetal, k);
  if (gear.belt && !skin.robe && !skin.elder && !skin.tribal) belt(m, j, armour, seam ?? trimMetal, k);
  if (!skin.noLegs) {
    if (skin.elder) {
      feet(m, j, S.cloth(tone(skin.elder.sock)), 0.95);
      // Dark sandals: a sole and a strap over the sock.
      for (const s of [j.N, j.F]) {
        const wood = S.leather(tone(skin.elder.sandal));
        const [x, y, z] = s.ankle;
        m.body(
          [cap(B[`ft${s.k}`], [x - 0.045, y - 0.052, z], [x + 0.14, y - 0.052, z], 0.05, 0.05, 0.02)],
          0.0105,
          wood,
          { clip: (d, _x, yy) => Math.max(d, Math.abs(yy - (y - 0.05)) - 0.013) },
        );
        tube(
          m,
          () => B[`ft${s.k}`],
          arc([x + 0.08, y - 0.045, z - 0.055], [x + 0.055, y + 0.055, z], [x + 0.08, y - 0.045, z + 0.055], 8),
          0.0105,
          wood,
        );
      }
    } else if (skin.monkRobe) {
      feet(m, j, flesh, 0.95);
    } else if (skin.ninja) {
      // His split-toed socks are part of his dress.
    } else if (skin.cheer) {
      heels(m, j, S.leather(tone(0xd8184f)), skin.heelM);
    } else if (gear.feet === 'boots') {
      const cuffed = gear.shinGuards || gear.legs === 'trousers' || skin.garment || skin.riftSuit;
      const boot = skin.pelvisBall ? armour : cuffed ? S.leather(c.armour.map((x) => x * 0.8)) : armour;
      boots(m, j, boot, seam ?? S.leather(c.armourEdge), footK);
    } else
      feet(m, j, skin.robe ? S.cloth(tone(skin.robe.panel)) : gear.legs === 'none' || trouser ? flesh : legs, footK);
  }
  if (skin.pelvisBall) m.ball(B.pelvis, addv(j.pelvis, [0, -0.02, 0]), 0.125 * k, armour, { rows: 12 });

  // ---- cloth
  if (skin.robe) {
    const r = skin.robe;
    const stripes = (p, n, u, v) => {
      const front2 = v < 0.045 || v > 0.955;
      if (front2) return S.cloth(tone(r.panel))(p);
      const wave = Math.abs(u - 0.86 - Math.sin(v * 50) * 0.02) < 0.014;
      return S.cloth(tone(wave || v < 0.07 || v > 0.93 ? r.trim : r.cloth[0]))(p);
    };
    const at = skirt(m, j, stripes, { flare: 0.21, k, trim: S.cloth(tone(r.trim)) });
    // A painted wave curl low on each side.
    for (const v0 of [0.22, 0.78]) {
      const curl = Array.from({ length: 34 }, (_, i) => {
        const a = (i / 33) * Math.PI * 4.6;
        const q = 0.012 + 0.0052 * a;
        const p = at(0.74 + (Math.sin(a) * q) / 0.8, v0 + (Math.cos(a) * q) / 2.6);
        return addv(p, norm([p[0], 0, p[2]]), 0.004);
      });
      tube(m, (t) => hangs(0, 0, curl[Math.round(t * 33)]), curl, 0.0085, S.cloth(tone(r.trim)), 'trim', 5);
    }
    // The sash hangs in two tails down the front.
    for (const [z, len] of [
      [0.03, 0.44],
      [-0.035, 0.34],
    ])
      feather(
        m,
        B.clA,
        [0.125 * k, j.pelvis[1] + 0.04, z],
        [0.215, j.pelvis[1] - len, z * 2.2],
        0.036,
        ACROSS,
        S.cloth(tone(r.sash)),
      );
    belt(m, j, S.cloth(tone(r.sash)), S.cloth(tone(r.sashEdge)), k * 1.02, 0.075);
    for (const s of [j.N, j.F]) sleeveOf(m, s, S.cloth(tone(r.cloth[0])), S.cloth(tone(r.trim)), k);
  } else if (skin.elder) {
    const e = skin.elder;
    belt(m, j, S.cloth(tone(e.sash)), S.steel(tone(e.gold)), k * 1.05, 0.07);
    for (const s of [j.N, j.F]) sleeveOf(m, s, S.cloth(tone(e.robe)), S.cloth(tone(e.robeShade)), k * 0.95);
    // Baggy trousers, gathered at the ankle.
    for (const s of [j.N, j.F])
      m.body(
        [
          cap(B[`th${s.k}`], lerp3(s.hip, s.knee, 0.1), s.knee, 0.095, 0.098, 0.05),
          cap(B[`sh${s.k}`], s.knee, lerp3(s.knee, s.ankle, 0.8), 0.098, 0.062, 0.05),
        ],
        cell,
        (p) =>
          S.cloth(
            tone(Math.abs(Math.sin(Math.atan2(p[2] - s.hip[2], p[0]) * 5)) > 0.93 ? e.trousersShade : e.trousers),
          )(p),
      );
  } else if (skin.battleCoat) {
    battleCoat(m, j, S, k, c, tone(skin.battleCoat.gold), trunkParts, clothPaint);
  } else if (skin.garment) {
    const g = skin.garment;
    const base = clothPaint ?? S.cloth(c.armour);
    skirt(m, j, base, {
      flare: g.hem === 'robe' ? 0.2 : 0.18,
      open: g.hem === 'coat' ? 0.75 : 0,
      torn: g.hem === 'tattered' ? 0.1 : 0,
      trim: hem,
      k,
      to: g.hem === 'coat' ? 0.16 : 0.07,
    });
    if (g.hem === 'coat' || skin.robeSleeves) lapels(m, j, base, hem, k);
  }
  if (skin.cheer) {
    const h = skin.cheer;
    skirt(m, j, (p, _n, _u, v) => S.cloth(tone(Math.floor(v * 22) % 2 ? h.skirt : h.skirtShade))(p), {
      to: j.pelvis[1] - 0.26,
      flare: 0.172,
      short: true,
      k: k * 0.98,
      folds: 11,
      depth: 0.12,
      trim: S.cloth(tone(h.trim)),
      top: 0.045,
    });
  }
  if (skin.tassets) {
    const t = skin.tassets;
    // Lacquered plates over the hips, in rows with gilt lines.
    skirt(
      m,
      j,
      (p, _n, u, v) => {
        const row = (u * 4) % 1;
        const line = row > 0.86 || Math.abs(((v * 12) % 1) - 0.5) > 0.46;
        return line ? S.steel(tone(t.trim).map((x) => x * 0.8))(p) : S.plate(tone(t.cloth))(p);
      },
      { to: j.pelvis[1] - 0.24, flare: 0.17, k, folds: 6, depth: 0.05, trim: S.steel(tone(t.trim)) },
    );
  }
  if (skin.tribal) tribal(m, j, skin.tribal, S, k, bones);
  if (skin.monkRobe) monkDress(m, j, skin.monkRobe, S, k, trunkParts);
  if (skin.ninja) ninjaDress(m, j, skin.ninja, S, k, trunkParts, flesh);
  if (skin.jadePlate) jadePlate(m, j, skin.jadePlate, S, k, bones);
  if (skin.monkeyKing) monkeyKing(m, j, skin.monkeyKing, S, k, bones);
  if (skin.cape) cape(m, j, S.cloth(tone(skin.cape.cloth)), { lining: S.cloth(tone(skin.cape.lining)), torn: 0.05, k });
  if (skin.deathCloak)
    cape(m, j, S.cloth(tone(skin.deathCloak.cloth)), {
      lining: S.cloth(tone(skin.deathCloak.lining)),
      hem: S.glow(tone(skin.deathCloak.glow)),
      torn: 0.22,
      flare: 0.4,
      to: 0.05,
      k,
    });
  if (skin.mageRobe) {
    const r = skin.mageRobe;
    cape(m, j, S.cloth(tone(r.cloth)), { lining: S.cloth(tone(r.inside)), flare: 0.4, wide: 1.6, to: 0.05, k });
    belt(m, j, S.cloth(tone(r.sash)), S.glow(tone(r.gem)), k * 1.03, 0.055);
    for (const s of [j.N, j.F]) sleeveOf(m, s, S.cloth(tone(r.cloth)), S.steel(tone(r.trim)), k);
    m.ball(B.chest, [0.115 * k, chestY - 0.01, 0], 0.024, S.glow(tone(r.gem)), { group: 'trim', rows: 8, around: 14 });
    m.ring(B.chest, [0.112 * k, chestY - 0.01, 0], [1, 0.1, 0], 0.031, 0.006, S.steel(tone(r.trim)));
  }

  head(m, j, bones, skin, {
    paintOf: (col) => paintOf(skinKind, col),
    own: skin.head === 'own' ? tone(look.limb) : null,
    c,
    S,
    flesh,
    armour,
    seam,
    trimMetal,
    style,
    helm,
    hem,
  });
  extras(m, j, skin, { c, S, k, seam, bones, hands });
  if (style === 'crystal') {
    // Every vertex of a cut face shines the same way, so the body is all flat planes.
    const cuts = new Map();
    const cutOf = (v) => `${v[4][0]} ${facet(v[0], 0.085).id}`;
    for (const v of m.v) cuts.set(cutOf(v), addv(cuts.get(cutOf(v)) ?? [0, 0, 0], v[1]));
    for (const v of m.v) v[1] = norm(addv(v[1], norm(cuts.get(cutOf(v))), 2.6));
  }
  if (suit) crystalSuit(m, j, k, look.headRadiusM ?? bones.headRadius);
  return m.file({ rest: bones, build: k, ...(!skin.fingerless && { hand: hands }) });
}

/** A wide sleeve that hangs open at the wrist. */
function sleeveOf(m, s, paint, trim, k) {
  const at = (u, v) => {
    const a = v * Math.PI * 2;
    const r = mix(0.052 * k + 0.012, 0.088, u ** 1.6);
    const y = mix(s.elbow[1] + 0.06, s.hand[1] + 0.045, u);
    return [Math.cos(a) * r - 0.035 * u * u, y, s.elbow[2] + Math.sin(a) * r * 0.8];
  };
  m.sheet(
    at,
    8,
    16,
    (u) => (u < 0.25 ? [B[`ua${s.k}`], B[`fa${s.k}`], 0.6 - u * 2] : [B[`fa${s.k}`], B[`fa${s.k}`], 1]),
    (p, _n, u) => (u > 0.88 ? trim(p) : paint(p)),
    { flip: true },
  );
}

/** Where the front of the trunk is at a height and a distance to the side: a strap laid there rests on him. */
function onChest(parts, y, z) {
  for (let x = 0.4; x > -0.2; x -= 0.004) if (parts.some((q) => dist(q, x, y, z) < 0.022)) return [x, y, z];
  return [0, y, z];
}

/** Hexon's battle coat (owner's concept art, 26/12/2026): layered black cloth and leather with a line of antique gold on every edge. */
function battleCoat(m, j, S, k, c, goldTone, trunk, cloth) {
  const gold = S.steel(goldTone);
  const hide = S.leather(c.armour);
  const dark = S.cloth(c.skin);
  // The long tails: ragged points from hip to shin, open in front so the banded legs show, over a shorter lining.
  skirt(m, j, cloth, { to: 0.17, flare: 0.27, open: 0.62, torn: 0.2, trim: gold, k: k * 1.04, folds: 7, depth: 0.12 });
  // The front points: two long flaps from the belt, and one narrow tabard between them. They lie over the tails, on the same curve and hung from the same
  // cloth, so the layers swing as one.
  const flap = (mid, half, len, out, paint) => {
    const at = (u, v) => {
      const w = (v - 0.5) * 2;
      const a = mid + w * half * (1 - u * 0.25);
      const drop = u * (len + (1 - Math.abs(w)) * 0.13);
      const down = drop / (j.pelvis[1] + 0.05 - 0.17);
      const r = mix(0.129 * k, 0.27, down ** 0.62) + out + 0.034 * down;
      return [Math.cos(a) * r, j.pelvis[1] + 0.05 - drop, Math.sin(a) * r * 1.08];
    };
    m.sheet(at, 12, 12, hangs, (p, n, u, v) => (u > 0.93 || v < 0.09 || v > 0.91 ? gold(p, n) : paint(p, n)), {
      flip: true,
    });
  };
  for (const z of [-1, 1]) flap(0.82 * z, 0.42, 0.27, 0.014, cloth);
  flap(0.12, 0.24, 0.3, 0.024, dark);
  // Straps crossed on the chest, laid on the body, and the coat's two edges running up to the shoulders.
  const [top, low] = [j.chest[1] + 0.005, j.pelvis[1] + 0.085];
  const strap = (z0, z1, r, y0 = top, y1 = low) =>
    tube(
      m,
      (t) => [B.chest, B.pelvis, 1 - Math.max(0, t - 0.55) * 1.6],
      Array.from({ length: 15 }, (_, i) => onChest(trunk, mix(y0, y1, i / 14), mix(z0, z1, i / 14))),
      r,
      gold,
      'trim',
      6,
    );
  strap(0.115 * k, -0.075 * k, 0.0085);
  strap(-0.115 * k, 0.075 * k, 0.0085);
  strap(0.035 * k, 0.085 * k, 0.005, j.pelvis[1] + 0.19);
  strap(-0.035 * k, -0.085 * k, 0.005, j.pelvis[1] + 0.19);
  // A second line round the belt.
  for (const y of [0.026, 0.082])
    m.ring(B.pelvis, addv(j.pelvis, [0, y, 0]), [0, 1, 0], 0.119 * k, 0.005, gold, { around: 34 });
  for (const s of [j.N, j.F]) {
    // The shoulder pad: two stiff plates that rise off the shoulder and come to a point outside it. Riveted to the coat beside the hood, they tip up with
    // the arm only toward their point, so nothing swings into the hood.
    for (const [lift, reach, half] of [
      [0.034, 0.262, 1.34],
      [0.068, 0.205, 1.06],
    ]) {
      const at = (u, v) => {
        const w = (v - 0.5) * 2;
        const wide = 0.098 * k * half * (1 - u ** 2.2 * 0.92);
        const over = Math.sqrt(Math.max(0, 1 - w * w * 0.72));
        return [
          w * wide,
          s.shoulder[1] + lift + 0.074 * k * over - 0.085 * u ** 2 + 0.03 * Math.sin(u * Math.PI),
          s.shoulder[2] + s.z * (-0.045 + u * (reach - 0.025)),
        ];
      };
      m.sheet(
        at,
        10,
        12,
        (u) => [B.chest, B[`ua${s.k}`], 1 - 0.85 * smooth(0.12, 0.65, u)],
        (p, n, u, v) => (u > 0.88 || v < 0.1 || v > 0.9 ? gold(p, n) : hide(p, n)),
        { flip: s.z > 0 },
      );
    }
    // Banded gauntlets and boots: leather with wide rolled bands of gold, and a flared cuff at the top.
    const fa = B[`fa${s.k}`];
    const sh = B[`sh${s.k}`];
    const cuff = (bone, a, b, t, r, tall) => {
      const d = norm(sub(b, a));
      m.lathe(
        bone,
        lerp3(a, b, t),
        d,
        [
          [0, r - 0.012],
          [0, r + 0.008],
          [tall * 0.25, r + 0.013],
          [tall * 0.75, r + 0.011],
          [tall, r + 0.004],
          [tall, r - 0.012],
        ],
        gold,
        { around: 22 },
      );
    };
    shell(m, fa, s.elbow, s.hand, [0.2, 0.94], [0.07 * k, 0.054 * k], hide);
    cuff(fa, s.elbow, s.hand, 0.2, 0.073 * k, 0.022);
    cuff(fa, s.elbow, s.hand, 0.5, 0.066 * k, 0.012);
    cuff(fa, s.elbow, s.hand, 0.82, 0.058 * k, 0.022);
    shell(m, sh, s.knee, s.ankle, [0.1, 0.96], [0.081 * k, 0.062 * k], hide);
    cuff(sh, s.knee, s.ankle, 0.09, 0.084 * k, 0.03);
    cuff(sh, s.knee, s.ankle, 0.5, 0.074 * k, 0.012);
    cuff(sh, s.knee, s.ankle, 0.8, 0.067 * k, 0.026);
    // A gilt point running up the boot's front.
    tube(
      m,
      () => sh,
      [0.5, 0.62, 0.8].map((t) => addv(lerp3(s.knee, s.ankle, t), [mix(0.076, 0.07, t) * k, 0, 0])),
      (t) => 0.004 + t * 0.008,
      gold,
      'trim',
      6,
    );
  }
  // The scarf wound round his neck under the hood.
  for (const [y, r, q] of [
    [0.052, 0.088, 0.03],
    [0.022, 0.108, 0.03],
  ])
    m.ring(B.chest, addv(j.chest, [0.004, y, 0]), [0.16, 1, 0], r * k, q, dark, { group: 'solid', around: 26 });
}

/** The fronts of a coat over the chest and its collar. */
function lapels(m, j, paint, trim, k) {
  const y = j.chest[1];
  const at = (u, v) => {
    // Round the back from one front edge to the other.
    const open = mix(0.34, 0.5, 1 - u);
    const a = mix(open, Math.PI * 2 - open, v);
    const rx = mix(0.075, mix(0.128, 0.118, u), smooth(0, 0.24, u)) * k + 0.012;
    const rz = mix(0.075, mix(0.168, 0.135, u), smooth(0, 0.24, u)) * k + 0.012;
    return [Math.cos(a) * rx, mix(y + 0.085, j.pelvis[1] + 0.045, u), Math.sin(a) * rz];
  };
  m.sheet(
    at,
    12,
    32,
    (u) => (u < 0.55 ? [B.chest, B.chest, 1] : [B.chest, B.pelvis, 1 - (u - 0.55) * 1.9]),
    (p, _n, _u, v) => (trim && (v < 0.035 || v > 0.965) ? trim(p) : paint(p)),
    { flip: true },
  );
}

/** A hunter's dress: headband, feathers, a mantle and a loincloth. */
function tribal(m, j, t, S, k, bones) {
  const c = j.head;
  const R = bones.headRadius;
  // The headband, with a pale zigzag woven through it.
  const band = [0.08, 1, 0];
  m.lathe(
    B.head,
    addv(c, [0, R * 0.3, 0]),
    band,
    [
      [-0.026, R * 0.97],
      [-0.024, R * 1.035],
      [0, R * 1.03],
      [0.024, R * 0.985],
      [0.026, R * 0.93],
    ],
    (p) => {
      const y = (p[1] - c[1] - R * 0.3) / 0.026;
      const a = (Math.atan2(p[2] - c[2], p[0] - c[0]) / Math.PI) * 9;
      const zig = Math.abs(a - Math.floor(a) - 0.5) * 2 - 0.5;
      return S.cloth(tone(Math.abs(y - zig) < 0.28 ? t.feathers[1] : t.band))(p);
    },
    { around: 120, group: 'trim' },
  );
  const n = t.junior ? 3 : 9;
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * (t.junior ? 1 : 2.6);
    const from = addv(c, [-R * 0.55, R * 0.42, Math.sin(a) * R * 0.75]);
    const to = addv(from, [
      -0.12 - 0.05 * Math.cos(a),
      (t.junior ? 0.22 : 0.25) * Math.cos(a * 0.62) + 0.03,
      Math.sin(a) * 0.2,
    ]);
    const col = tone(t.feathers[i % 3]);
    feather(m, B.head, from, to, 0.034, ACROSS, (p, _n, u) => S.cloth(u > 0.8 ? tone(0x2a1a12) : col)(p));
  }
  // Knotted ends of the band.
  for (const z of [-1, 1])
    tube(
      m,
      () => B.head,
      arc(
        addv(c, [-R * 0.95, R * 0.26, 0.012 * z]),
        addv(c, [-R * 1.5, R * 0.1, 0.03 * z]),
        addv(c, [-R * 1.6, -R * 0.5, 0.05 * z]),
        8,
      ),
      (u) => 0.012 * (1.1 - u * 0.6),
      S.cloth(tone(t.band)),
    );
  if (!t.junior) {
    // Two rows of long feathers, laid from the neck out over the shoulders.
    for (const [row, r0, r1, y0, y1] of [
      [0, 0.1, 0.3, 0.05, -0.2],
      [1, 0.055, 0.235, 0.095, -0.06],
    ])
      for (let i = 0; i < 20 - row * 5; i++) {
        const a = (i / (20 - row * 5)) * Math.PI * 2 + row * 0.2;
        const at = (r, y) => [Math.cos(a) * r * 0.74 * k ** 0.3, j.chest[1] + y, Math.sin(a) * r * 1.08];
        const col = tone(i % 3 === 1 ? t.mantleShade : t.mantle);
        feather(
          m,
          B.chest,
          at(r0, y0),
          at(r1, y1 - 0.02 * (i % 2)),
          0.044,
          [-Math.sin(a), 0, Math.cos(a)],
          (p, _n, u) => S.cloth(u > 0.82 ? tone(0x4a2c18) : col)(p),
        );
      }
  }
  // The hide loincloth: a patterned front flap turned toward the near hip, where the picture shows it, and a plain one behind.
  const waistY = j.pelvis[1] + 0.05;
  for (const [mid, half, len, bone] of [
    [0.95, 0.54, 0.5, B.clA],
    [0.95 + Math.PI, 0.55, 0.32, B.clB],
  ]) {
    const main = bone === B.clA;
    const at = (u, v) => {
      const a = mid + (v - 0.5) * 2 * half * (1 + 0.12 * u);
      // It clears the thighs, so a striding leg swings under it.
      const r = 0.13 * k + 0.02 + 0.11 * Math.min(1, u * 3.5) + u * 0.03 + Math.sin(v * 19) * 0.004 * u;
      return [Math.cos(a) * r, waistY - u * len * (1 - 0.36 * Math.abs(v - 0.5)), Math.sin(a) * r * 1.12];
    };
    const paint = (p, _n, u, v) => {
      const w = Math.abs(v - 0.5) * 2;
      const [red, dark] = [tone(t.clothTrim), tone(0x4a2a14)];
      const bend = u - (0.42 - 0.2 * w);
      const mark = Math.abs(u - 0.2) * 3.2 + w * 1.5;
      const col =
        u > 0.9
          ? tone(Math.floor(v * 26) % 3 === 1 ? 0x8a5a2a : Math.floor(v * 26) % 3 === 2 ? 0x5a3a1c : t.cloth)
          : main && bend > 0.06 && bend < 0.17
            ? red
            : main && bend > 0.21 && bend < 0.25
              ? dark
              : main && mark < 0.34 && mark > 0.12
                ? red
                : w > 0.86 && Math.floor(u * 16) % 2
                  ? tone(0x6a4018)
                  : tone(t.cloth).map((x) => x * (main ? 1 : 0.8));
      return S.cloth(col)(p);
    };
    m.sheet(at, 26, 26, (u) => [B.pelvis, bone, 1 - u * 0.75], paint);
  }
  // A rope belt: two strands twisted round the waist, knotted at the near hip with two frayed tails.
  const rope = S.cloth(tone(0xb98a4e));
  const round = (a, lift, r = 0.142 * k) => [Math.cos(a) * r, waistY + lift, Math.sin(a) * r * 1.1];
  for (const f of [0, Math.PI])
    tube(
      m,
      () => B.pelvis,
      Array.from({ length: 73 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return round(a, Math.sin(a * 11 + f) * 0.011, 0.142 * k + Math.cos(a * 11 + f) * 0.008);
      }),
      0.0125,
      rope,
      'solid',
      6,
    );
  m.ball(B.pelvis, round(1.5, 0, 0.158 * k), 0.027, rope, { rows: 7, around: 10 });
  for (const [d, len] of [
    [-0.12, 0.17],
    [0.14, 0.13],
  ])
    tube(
      m,
      (u) => [B.pelvis, B.clA, 1 - u * 0.7],
      arc(round(1.5, 0, 0.165 * k), round(1.5 + d, -len * 0.5, 0.19 * k), round(1.5 + d * 1.6, -len, 0.2 * k), 5),
      (u) => 0.01 + u * 0.004,
      rope,
      'solid',
      6,
    );
  // Leather wraps with crossed straps round the forearms and shins, and one fitted leather guard over each shoulder with feathers under its edge.
  const wrap = (from, d, L) => (p) => {
    const y = ((p[1] - from[1]) / (d[1] * L)) * 3;
    const a = Math.atan2(p[2] - from[2], p[0] - from[0]) / Math.PI;
    const near = (x) => Math.abs((((x % 1) + 1) % 1) - 0.5) < 0.11;
    return near(y + a) || near(y - a) ? S.leather(tone(0x1d1008))(p) : S.leather(tone(0x5e3a1b))(p);
  };
  for (const s of [j.N, j.F]) {
    for (const [bone, a, b, t0, t1, r0, r1] of [
      [B[`fa${s.k}`], s.elbow, s.hand, 0.2, 0.86, 0.056, 0.045],
      [B[`sh${s.k}`], s.knee, s.ankle, 0.42, 0.94, 0.062, 0.05],
    ])
      shell(
        m,
        bone,
        a,
        b,
        [t0, t1],
        [r0 * k ** 0.6, r1 * k ** 0.6],
        wrap(a, norm(sub(b, a)), Math.hypot(...sub(b, a))),
      );
    if (t.junior) continue;
    const upper = B[`ua${s.k}`];
    const down = lerp3(s.shoulder, s.elbow, 0.42);
    for (let i = 0; i < 7; i++) {
      const a = s.z * Math.PI * (0.5 + (i / 6 - 0.5) * 1.15);
      const out = [Math.cos(a), 0, Math.sin(a)];
      feather(
        m,
        upper,
        addv(addv(down, out, 0.05 * k), [0, 0.02, 0]),
        addv(addv(down, out, 0.075 * k), [0, -0.12 - 0.015 * (i % 2), 0]),
        0.027,
        [-out[2], 0, out[0]],
        (p, _n, u) => S.cloth(u > 0.84 ? tone(0x4a2c18) : tone(i % 3 === 1 ? 0xd98f6c : t.mantle))(p),
      );
    }
    m.body(
      [
        ell(upper, addv(s.shoulder, [0, 0.002, 0.012 * s.z]), [0.082 * k, 0.078 * k, 0.078 * k], 0.03),
        cap(upper, s.shoulder, lerp3(s.shoulder, s.elbow, 0.4), 0.074 * k, 0.056 * k, 0.03),
      ],
      0.013,
      (p) => S.leather(tone(Math.abs(p[1] - down[1] - 0.012) < 0.007 ? 0x1d1008 : 0x553418))(p),
    );
  }
}

/** The ink monster's dragon head: long snout, hinged jaw full of teeth, great swept-back horns, white eyes and whiskers. */
function beastHead(m, S, at, R) {
  const [ink, lit, pale] = [S.ink([0.045, 0.045, 0.06]), S.ink([0.17, 0.17, 0.22]), S.bone([0.95, 0.93, 0.87])];
  const r = (...v) => v.map((x) => x * R);
  m.body(
    [
      ell(B.head, at(0, 0.05, 0), r(1.1, 1.0, 0.92), 0.03),
      cap(B.head, at(0.55, 0.02, 0), at(1.55, 0.0, 0), 0.5 * R, 0.27 * R, 0.05),
      ell(B.head, at(1.62, 0.12, 0), r(0.28, 0.24, 0.3), 0.03),
      // Heavy brows over the eyes, and cheeks behind the jaw.
      ...[-1, 1].flatMap((z) => [
        cap(B.head, at(0.05, 0.55, 0.62 * z), at(0.95, 0.36, 0.42 * z), 0.2 * R, 0.13 * R, 0.02),
        ell(B.head, at(0.15, -0.35, 0.55 * z), r(0.42, 0.34, 0.28), 0.04),
      ]),
    ],
    0.012,
    (p, n) => (n[1] > 0.75 && p[0] > at(0.1, 0, 0)[0] ? lit(p, n) : ink(p, n)),
  );
  m.body(
    [
      cap(B.jaw, at(0.1, -0.5, 0), at(1.45, -0.62, 0), 0.32 * R, 0.17 * R, 0.04),
      ell(B.jaw, at(1.45, -0.55, 0), r(0.2, 0.16, 0.24), 0.02),
    ],
    0.011,
    ink,
  );
  m.ball(B.head, at(0.75, -0.3, 0), 0.34 * R, S.skin(tone(0x5a1212)), { rows: 8, around: 14 });
  for (const z of [-1, 1]) {
    // Long fangs among shorter teeth, in both rows.
    for (let i = 0; i < 6; i++) {
      const x = 0.68 + i * 0.19;
      const w = (0.36 - i * 0.027) * z;
      const long = i % 2 === 0;
      const up = at(x, -0.24, w);
      spike(
        m,
        B.head,
        up,
        addv(up, r(0.03, long ? -0.22 : -0.12, 0)),
        addv(up, r(0, long ? -0.46 : -0.24, 0)),
        0.075 * R,
        pale,
      );
      const low = at(x + 0.09, -0.46, w * 0.86);
      spike(
        m,
        B.jaw,
        low,
        addv(low, r(-0.02, long ? 0.18 : 0.1, 0)),
        addv(low, r(0, long ? 0.36 : 0.2, 0)),
        0.065 * R,
        pale,
      );
    }
    // The great horns with a pale ridge, and a smaller pair in front of them.
    const horn = arc(at(-0.2, 0.75, 0.4 * z), at(-1.3, 2.7, 0.75 * z), at(-3.0, 1.35, 1.0 * z), 16);
    tube(
      m,
      () => B.head,
      horn,
      (t) => R * 0.28 * (1 - t) ** 0.75 + 0.002,
      ink,
      'solid',
      10,
    );
    tube(
      m,
      () => B.head,
      horn.map((p, i) => addv(p, r(0.02, 0.27 * (1 - i / 16) ** 0.75, 0.06 * z))),
      (t) => R * 0.05 * (1 - t),
      lit,
      'trim',
      6,
    );
    spike(m, B.head, at(0.1, 0.7, 0.5 * z), at(-0.25, 1.1, 0.66 * z), at(-0.65, 1.3, 0.8 * z), 0.13 * R, lit);
    // The eye: white, narrow and angry, with no pupil.
    tube(
      m,
      () => B.head,
      [at(0.42, 0.14, 0.82 * z), at(0.68, 0.2, 0.7 * z), at(0.93, 0.13, 0.52 * z)],
      (t) => R * 0.125 * Math.sin(Math.PI * Math.min(0.96, 0.1 + t * 0.86)),
      S.glow(tone(0xe4f1ff)),
      'trim',
    );
    m.ball(B.head, at(1.78, 0.22, 0.16 * z), 0.06 * R, lit, { group: 'trim', rows: 6, around: 10 });
    // Whiskers, long and drifting.
    for (const y of [0, 1])
      tube(
        m,
        (t) => [B.hair, B.head, Math.min(1, t * 2)],
        arc(at(1.1, -0.15 - y * 0.15, 0.4 * z), at(0.2, 0.1 - y * 0.7, 1.35 * z), at(-1.5, 0.6 - y * 1.9, 1.5 * z), 14),
        (t) => R * 0.075 * (1 - t) + 0.0015,
        ink,
        'solid',
        6,
      );
  }
}

/**
 * Rawa's hair (owner, 25/12/2026: the old cap with strings under it "looks like a cover up"): heavy swamp-weed locks that part along the top of the
 * skull, lie over it, fall past the ears and the nape and hang to the shoulders in slow waves, dark at the root and fresh green at the tip. Three layers
 * overlap, so the scalp never shows and no edge runs across it; the face stays clear.
 */
function kelpLocks(m, { at, R, tone, S, hair }) {
  const dyes = [hair.shade, hair.colour, 0x6f9a4a].map((c) => S.cloth(tone(c)));
  const paint = (own) => (p, n, t) => {
    const lock = dyes[own](p, n);
    // Wet and dark at the root, fresher toward the tip, with streaks along the lock.
    const k = 0.6 + 0.55 * t + 0.35 * (fbm([p[0] * 5, p[1] * 0.8, p[2] * 5], 26) - 0.5);
    return { colour: lock.colour.map((x) => Math.min(1, x * k)), mat: [0.55, 0, 0, 0] };
  };
  m.ball(B.head, at(0, 0, 0), R * 1.02, (p, n) => paint(0)(p, n, 0), {
    dir: [-0.75, 0.8, 0],
    from: 0.6,
    rows: 10,
    around: 24,
  });
  const LAYERS = [
    { n: 9, lift: 1.03, wide: 0.17, drop: 1.95, own: 0, off: 0.5 },
    { n: 8, lift: 1.1, wide: 0.165, drop: 1.6, own: 1, off: 0 },
    { n: 5, lift: 1.17, wide: 0.125, drop: 1.15, own: 2, off: 0.3 },
  ];
  LAYERS.forEach((l, row) => {
    for (const z of [-1, 1])
      for (let i = 0; i < l.n; i++) {
        const k = (i + l.off) / l.n;
        const seed = i * 2.7 + row * 1.9 + z;
        const jitter = Math.sin(seed * 3.1);
        // From the parting (brow to crown) to where it leaves the skull: beside the cheek at the front, round to the nape at the back.
        const root = norm([0.5 - k * 1.15, 1, 0.05 * z]);
        const yaw = z * (1.02 + k * 2.05);
        const side = [Math.cos(yaw), -0.12, Math.sin(yaw)];
        const on = Array.from({ length: 8 }, (_, q) => {
          const t = q / 7;
          const d = norm(lerp3(root, side, t));
          // Rounded over the parting, so the two sides roll into it instead of meeting in a ridge.
          const r = l.lift - 0.07 * (1 - t) ** 3;
          return at(d[0] * r, d[1] * r, d[2] * r);
        });
        const drop = l.drop * (0.86 + 0.16 * jitter) * (k < 0.15 ? 0.82 : 1);
        const hang = Array.from({ length: 9 }, (_, q) => {
          const t = (q + 1) / 9;
          const wave = 0.075 * Math.sin(t * 6.5 + seed) * t;
          const r = l.lift + 0.02 - 0.1 * t;
          return at((Math.cos(yaw + wave) - 0.1 * t) * r, -0.12 - drop * t, Math.sin(yaw + wave) * r);
        });
        const points = [...on, ...hang];
        tube(
          m,
          (t) => (t < 0.5 ? B.head : [B.hair, B.head, (t - 0.5) * 0.7]),
          points,
          (t) => R * l.wide * lockWidth(t),
          paint(l.own),
          'solid',
          7,
        );
      }
  });
}

/** How full a lock of hair is along its length: slim at the parting, full over the ear, a drawn-out point at the tip. */
const lockWidth = (t) =>
  0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.25)) - 0.52 * Math.max(0, (t - 0.55) / 0.45) ** 1.6;

/**
 * Kenshiro's helmet (owner, 26/12/2026: "make sure helmet are done well"): a ridged bowl with a gilt knob and band, a brim over the brow, a crescent standing on
 * a boss at its middle, laced neck plates with their front corners turned back, and a cord under the chin. The face is open.
 */
function kabuto(m, h, R, S, around, g) {
  const [plate, gilt] = [S.plate(tone(g.armour)), S.steel(tone(g.trim))];
  const [red, lace] = [S.leather(tone(0x8a1824)), S.cloth(tone(0xc23a44))];
  const on = () => [B.head, B.head, 1];
  const at = (x, y, z) => addv(h, [x * R, y * R, z * R]);
  // The bowl: sixteen plates, their raised seams catching the light.
  m.ball(
    B.head,
    at(0, 0.1, 0),
    R * 1.13,
    (p, n) => {
      const q = plate(p, n);
      const seam = Math.abs((((Math.atan2(p[2] - h[2], p[0] - h[0]) / Math.PI) * 8 + 16.5) % 1) - 0.5);
      return seam < 0.06 ? { ...q, colour: q.colour.map((x) => x * 1.4 + 0.075) } : q;
    },
    { dir: [-0.05, 1, 0], from: 0.5, rows: 14, around: 64 },
  );
  m.ball(B.head, at(-0.05, 1.23, 0), 0.02, gilt, { group: 'trim', rows: 7, around: 14 });
  m.ring(B.head, at(0, 0.12, 0), [-0.05, 1, 0], R * 1.13, 0.012, gilt);
  // Three neck plates, each flaring over the next, laced in red, the last with a gilt hem.
  const OPEN = 1.3;
  for (let i = 0; i < 3; i++)
    m.sheet(
      (u, v) => {
        const a = mix(OPEN, Math.PI * 2 - OPEN, v);
        const r = 1.11 + i * 0.12 + u * 0.15;
        return at(Math.cos(a) * r, 0.12 - i * 0.2 - u * 0.25, Math.sin(a) * r);
      },
      4,
      48,
      on,
      (p, n, u, v) =>
        (u > 0.8 ? (i === 2 ? gilt : plate) : Math.abs(((v * 26) % 1) - 0.5) < 0.17 && u > 0.2 ? lace : red)(p, n),
      { flip: true },
    );
  // The front corners of the top plate, turned back on themselves.
  for (const z of [-1, 1])
    m.sheet(
      (u, v) => {
        const a = OPEN + v * 0.34;
        const r = 1.13 + 0.3 * Math.sin((v * Math.PI) / 2);
        return at(Math.cos(a) * r, 0.17 - u * (0.34 - 0.1 * v), z * Math.sin(a) * r);
      },
      5,
      6,
      on,
      (p, n, u, v) => (u < 0.18 || u > 0.82 || v > 0.8 ? gilt : red)(p, n),
      { flip: z > 0 },
    );
  // The brim, a gilt lip at its edge.
  m.sheet(
    (u, v) => {
      const a = (v - 0.5) * 2.3;
      const r = 1.11 + u * 0.3 * Math.cos(a * 0.9);
      return at(Math.cos(a) * r, 0.18 - u * 0.05, Math.sin(a) * r);
    },
    6,
    26,
    on,
    (p, n, u) => (u > 0.8 ? gilt : plate)(p, n),
    { group: 'trim' },
  );
  // The crescent: one piece, broad where it stands on the boss and drawn out to two points.
  const horn = Array.from({ length: 29 }, (_, i) => {
    const t = (i / 28 - 0.5) * 2;
    const a = t * 1.9;
    return at(1.17 + 0.12 * t * t, 1.52 - Math.cos(a) * 1.02, Math.sin(a) * 1.02);
  });
  tube(
    m,
    () => B.head,
    horn,
    (t) => 0.003 + 0.022 * Math.sin(Math.PI * t) ** 0.8,
    gilt,
    'solid',
    8,
  );
  m.ball(B.head, at(1.19, 0.5, 0), 0.03, gilt, { rows: 8, around: 16 });
  // The cord, from under each corner down to a knot below the chin.
  const cord = Array.from({ length: 25 }, (_, i) => {
    const t = (i / 24 - 0.5) * 2;
    return around(1.32 * t, -0.95 + 0.95 * Math.abs(t) ** 1.6, 1.02);
  });
  tube(m, () => B.head, cord, 0.0062, lace, 'trim');
}

/**
 * Vexoris's respirator: a steel helmet with a rolled brim, a moulded rubber face with a nose ridge and cheek pads, two big round lenses in bolted steel
 * rims, a breathing valve with a grille, a filter drum on each cheek and the straps that hold it all on.
 */
function gasMask(m, h, R, S, around) {
  const rubber = S.leather([0.115, 0.125, 0.11]);
  const pad = S.leather([0.17, 0.185, 0.16]);
  const steel = S.steel([0.42, 0.44, 0.4]);
  const dark = S.steel([0.2, 0.22, 0.19]);
  const shell = S.leather(tone(0x46582e));
  const ell3 = (c, r) => ({ ...ell(B.head, c, r, 0.02) });
  // The face, moulded in one piece: forehead, cheeks, the ridge down the nose and the chin cup.
  m.body(
    [
      ell3(around(0, -0.12, 0.42), [R * 0.72, R * 0.74, R * 0.9]),
      cap(B.head, around(0, 0.22, 1), around(0, -0.42, 1.12), 0.02, 0.034, 0.03),
      ell3(around(0, -0.56, 0.98), [0.05, 0.05, 0.062]),
      ell3(around(0.62, -0.38, 0.96), [0.036, 0.046, 0.046]),
      ell3(around(-0.62, -0.38, 0.96), [0.036, 0.046, 0.046]),
    ],
    0.0115,
    rubber,
  );
  // The helmet and its rolled brim.
  m.ball(B.head, h, R * 1.12, shell, { dir: [-0.14, 1, 0], from: 0.5, rows: 12, around: 34 });
  m.ring(B.head, addv(h, norm([-0.14, 1, 0]), R * 0.02), [-0.14, 1, 0], R * 1.13, 0.0125, S.leather(tone(0x33421f)), {
    around: 40,
  });
  tube(
    m,
    () => B.head,
    Array.from({ length: 13 }, (_, i) => around(0, 0.24 + (i / 12) * 2.5, 1.125)),
    0.0085,
    S.leather(tone(0x33421f)),
    'trim',
  );
  for (const z of [-1, 1]) {
    // A lens: a deep steel cup, the lit glass bulging from it, a bright inner rim and bolts.
    const e = around(0.5 * z, 0.0, 0.98);
    const d = norm(addv(around(0.42 * z, -0.02, 1), h, -1));
    const cup = [
      [0, 0.03],
      [0, 0.05],
      [0.018, 0.053],
      [0.026, 0.05],
      [0.026, 0.04],
      [0.012, 0.036],
    ];
    m.lathe(B.head, e, d, cup, steel, { around: 24, worn: true });
    m.ball(B.head, addv(e, d, -0.006), 0.042, S.glow(tone(0x6df02e)), {
      dir: d,
      from: 0.62,
      group: 'trim',
      rows: 6,
      around: 18,
    });
    m.ring(B.head, addv(e, d, 0.026), d, 0.041, 0.0035, S.glow(tone(0xd6ffb0)), { around: 22 });
    const [a, b] = [norm([-d[2], 0, d[0]]), [0, 1, 0]];
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * Math.PI * 2 + 0.5;
      const at = addv(addv(addv(e, d, 0.022), a, Math.cos(t) * 0.05), b, Math.sin(t) * 0.05);
      m.ball(B.head, at, 0.0058, dark, { group: 'trim', rows: 4, around: 6 });
    }
    // A filter drum on the cheek, ribbed, with a dark face and a steel hub.
    const f = around(0.62 * z, -0.52, 0.98);
    const fd = norm([0.62, -0.42, 0.66 * z]);
    m.lathe(
      B.head,
      f,
      fd,
      [
        [0, 0.03],
        [0.012, 0.045],
        [0.022, 0.047],
        [0.027, 0.042],
        [0.034, 0.042],
        [0.039, 0.047],
        [0.054, 0.047],
        [0.06, 0.042],
        [0.06, 0],
      ],
      pad,
      { around: 22 },
    );
    m.ring(B.head, addv(f, fd, 0.06), fd, 0.036, 0.004, steel, { around: 20 });
    m.ball(B.head, addv(f, fd, 0.058), 0.013, steel, { group: 'trim', rows: 5, around: 10 });
    for (const y of [-0.05, -0.5])
      tube(
        m,
        () => B.head,
        [0.95, 1.4, 1.9, 2.4].map((w) => around(w * z, y * (1 - (w - 0.95) * 0.25), 1.03)),
        0.0095,
        pad,
        'trim',
      );
  }
  // The valve under the nose, with its slotted grille.
  const v = around(0, -0.52, 1.18);
  const vd = norm([0.86, -0.5, 0]);
  m.lathe(
    B.head,
    v,
    vd,
    [
      [-0.03, 0.03],
      [0.01, 0.034],
      [0.02, 0.03],
      [0.022, 0],
    ],
    steel,
    { around: 18 },
  );
  for (const k of [-0.013, 0, 0.013])
    tube(
      m,
      () => B.head,
      [-0.021, 0.021].map((z) => addv(addv(v, vd, 0.0225), [0.5 * k, 0.86 * k, z])),
      0.0032,
      S.leather([0.04, 0.05, 0.04]),
      'trim',
    );
}

function head(m, j, bones, skin, { paintOf, own, c, S, flesh, armour, seam, style }) {
  const h = j.head;
  // The old man is small and bent: at the size of his other bones his head looks shrunken.
  const R = bones.headRadius * (skin.elder ? 1.14 : 0.97);
  const at = (x, y, z) => [h[0] + x * R, h[1] + y * R, h[2] + z * R];
  const around = (yaw, pitch, r = 1) =>
    at(Math.cos(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.sin(yaw) * Math.cos(pitch) * r);
  if (style === 'cloak' || skin.head === 'cowl' || skin.mageRobe) {
    const cloth = S.cloth(tone(skin.mageRobe?.cloth ?? skin.garment.cloth?.[1] ?? 0x1e1e24));
    const gilt = skin.mageRobe && S.steel(tone(skin.mageRobe.trim));
    hood(
      m,
      j,
      cloth,
      skin.battleCoat
        ? S.steel(tone(skin.battleCoat.gold))
        : (gilt ?? (seam ? S.glow(tone(skin.garment.trim)) : cloth)),
      {
        cut: skin.battleCoat
          ? 'warlock'
          : skin.head === 'stalker'
            ? 'assassin'
            : skin.mageRobe
              ? 'regal'
              : 'necromancer',
        headRadius: bones.headRadius,
        wide: skin.head === 'stalker' ? 1.02 : skin.mageRobe ? 0.8 : 0.95,
        band: gilt,
      },
    );
    // The stone that closes the gold band at the brow.
    if (gilt)
      m.ball(B.head, at(1.12, 0.93, 0), R * 0.13, S.glow(tone(skin.mageRobe.gem)), {
        group: 'trim',
        rows: 6,
        around: 12,
      });
    // Nothing shows inside a hood: no face and no mask (Shroud's was taken off, owner 25/12/2026).
    m.ball(B.head, h, R * 0.82, () => ({ colour: [0.006, 0.004, 0.012], mat: [1, 0, 0.8, 0] }), { rows: 12 });
    return;
  }
  // A closed helm is the whole of his head, and the Monkey King's has its own face.
  if (skin.jadePlate || skin.monkeyKing) return;
  const mark = skin.palette;
  const headPaint =
    skin.magic === 'magician'
      ? S.bone([0.97, 0.96, 0.93])
      : style === 'gunslinger'
        ? S.skin(tone(mark.hand))
        : style === 'hunter' || skin.tribal
          ? flesh
          : skin.surgeon || skin.elder || skin.helm || skin.monkRobe
            ? S.skin(skin.helm ? tone(skin.helm.face) : c.skin)
            : own
              ? paintOf(own)
              : flesh;
  const drip = skin.slimed && tone(skin.slimed.drip);
  const headFrom = m.v.length;
  m.ball(
    B.head,
    h,
    R,
    (p, n) => {
      const q = headPaint(p, n);
      if (drip) {
        const a = Math.atan2(p[2] - h[2], p[0] - h[0]);
        const t = smooth(-0.02, 0.02, (p[1] - h[1]) / R - 0.15 + 0.35 * Math.sin(a * 5) * Math.sin(a * 3 + 1));
        return { colour: q.colour.map((x, i) => mix(x, drip[i], t)), mat: [mix(q.mat[0], 0.18, t), 0, 0, 0] };
      }
      if (skin.riftSuit && Math.abs(p[2] - h[2] - Math.sin((p[1] - h[1]) * 40) * 0.012 - 0.03) < 0.016 && p[0] > h[0])
        return S.glow(c.seam)(p);
      return q;
    },
    { rows: 24, around: 36 },
  );
  // A mannequin's head is an egg, not a ball.
  if (skin.head === 'egg')
    for (let i = headFrom; i < m.v.length; i++) {
      const q = m.v[i][0];
      q[1] = h[1] + (q[1] - h[1]) * 1.2;
      q[0] = h[0] + (q[0] - h[0]) * (1 + ((q[1] - h[1]) / R) * 0.07);
      q[2] *= 0.94;
    }
  if (skin.ninja) ninjaHead(m, j, h, R, skin.ninja, S);
  if (skin.head === 'gasmask') gasMask(m, h, R, S, around);
  if (skin.glasses) {
    // Fitted shades: one dark visor bent round the face, straight along the brow, cut away over the nose and swept back to a point at each side.
    const [lens, frame] = [tone(skin.glasses.lens), S.steel(tone(skin.glasses.frame))];
    const WIDE = 1.12;
    const brow = (yaw) => 0.27 + 0.06 * Math.abs(yaw);
    const under = (yaw) => {
      const a = Math.abs(yaw) / WIDE;
      return mix(-0.16 + 0.24 * smooth(0.16, 0, a), brow(yaw) - 0.09, smooth(0.62, 1, a));
    };
    const across = (v) => (v - 0.5) * 2 * WIDE;
    m.sheet(
      (u, v) => around(across(v), mix(brow(across(v)), under(across(v)), u), 1.035),
      8,
      40,
      () => [B.head, B.head, 1],
      (_p, _n, u, v) => {
        // A slanted gleam on each lens.
        const g = Math.abs(across(v)) - 0.5 - 0.22 * u;
        const gleam = Math.abs(g) < 0.045 || Math.abs(g - 0.12) < 0.018;
        return { colour: gleam ? [0.62, 0.7, 0.86] : lens.map((x) => x + 0.03 * (1 - u)), mat: [0.08, 0.3, 0, 0] };
      },
      { group: 'trim', flip: true },
    );
    const edge = (at, r) =>
      tube(
        m,
        () => B.head,
        Array.from({ length: 33 }, (_, i) => at(across(i / 32))),
        r,
        frame,
        'trim',
      );
    edge((yaw) => around(yaw, brow(yaw), 1.045), 0.0062);
    edge((yaw) => around(yaw, under(yaw), 1.04), 0.0038);
    for (const z of [-1, 1])
      tube(
        m,
        () => B.head,
        [WIDE - 0.04, 1.4, 1.8].map((yaw) => around(yaw * z, 0.26 - (yaw - WIDE) * 0.12, 1.035)),
        0.006,
        frame,
        'trim',
      );
  }
  if (skin.surgeon) {
    const g = skin.surgeon;
    // The pleated mask over the lower face, its straps, and the round mirror on its band.
    const mask = (u, v) =>
      around(mix(-0.95, 0.95, v), mix(0.02, -0.92, u), 1.035 + 0.05 * Math.sin(Math.PI * u) * Math.cos((v - 0.5) * 3));
    m.sheet(
      mask,
      10,
      14,
      () => [B.head, B.head, 1],
      (p, _n, u) => S.cloth(tone(Math.abs(((u * 4) % 1) - 0.5) > 0.42 ? 0x3d9a93 : 0x5cc4bb))(p),
      { flip: true },
    );
    for (const z of [-1, 1])
      for (const y of [-0.02, -0.62])
        tube(
          m,
          () => B.head,
          [around(0.95 * z, y, 1.02), around(1.35 * z, y * 0.6, 1.02), around(1.75 * z, -0.1, 1.02)],
          0.0045,
          S.cloth(tone(g.maskShade)),
          'trim',
        );
    m.ring(B.head, addv(h, [0, R * 0.48, 0]), [0.1, 1, 0], R * 0.9, 0.0125, S.leather(tone(g.band)), {
      group: 'solid',
    });
    const e = around(0.32, 0.55, 1.08);
    const d = norm([1, 0.35, 0.3]);
    m.ball(B.head, addv(e, d, 0.03), 0.06, S.steel(tone(g.mirror)), { dir: d, from: 0.62, rows: 5, around: 22 });
    m.ring(B.head, addv(e, d, 0.068), d, 0.05, 0.006, S.steel(tone(g.band)));
  }
  if (skin.helm) kabuto(m, h, R, S, around, skin.helm);
  if (skin.crown) {
    const cr = S.crystal(tone(skin.crown.body));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const tall = i % 2 ? 0.1 : 0.16;
      const d = [Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62];
      const from = addv(h, d, R * 0.95);
      prism(m, B.head, from, addv(from, norm([d[0] * 0.8, 1, d[2] * 0.8]), tall), 0.024, cr);
    }
  }
  if (skin.hair) kelpLocks(m, { at, R, tone, S, hair: skin.hair });
  if (skin.cheer) {
    const g = skin.cheer;
    const hair = (p) => S.cloth(tone(fbm([p[0] * 3, p[1], p[2] * 3], 24) > 0.5 ? g.hair : g.hairShade))(p);
    m.ball(B.head, h, R * 1.05, hair, { dir: [-0.62, 1, 0], from: 0.42, rows: 12, around: 28 });
    for (const z of [-1, 1]) {
      const root = around(Math.PI - 0.62 * -z, 0.78, 1.04);
      const tail = arc(root, addv(root, [-0.2, 0.15, 0.06 * z]), addv(root, [-0.2, -0.42, 0.09 * z]), 14);
      tube(
        m,
        (t) => [B.hair, B.head, Math.min(1, t * 6)],
        tail,
        (t) => 0.016 + 0.034 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.82)),
        hair,
        'solid',
        9,
      );
      for (const s of [-1, 1])
        m.ball(B.head, addv(root, [0.002, 0.012, 0.027 * s]), 0.024, S.cloth(tone(g.ribbon)), { rows: 7, around: 12 });
    }
  }
  if (skin.magic === 'magician') {
    const [felt, band] = [S.cloth([0.07, 0.07, 0.09]), S.cloth(tone(0xb3263a))];
    const top = addv(h, [-0.01, R * 0.62, 0]);
    m.lathe(
      B.head,
      top,
      [-0.08, 1, 0],
      [
        [0, 0],
        [0, R * 1.42],
        [0.012, R * 1.44],
        [0.018, R * 1.38],
        [0.02, R * 0.86],
        [0.06, R * 0.84],
        [0.24, R * 0.92],
        [0.25, R * 0.88],
        [0.25, 0],
      ],
      felt,
      { around: 32 },
    );
    m.lathe(
      B.head,
      top,
      [-0.08, 1, 0],
      [
        [0.022, R * 0.87],
        [0.024, R * 0.885],
        [0.062, R * 0.87],
        [0.064, R * 0.85],
      ],
      band,
      { around: 32 },
    );
    for (const z of [-1, 1])
      tube(
        m,
        () => B.head,
        arc(around(0.02 * z, -0.24, 1.02), around(0.3 * z, -0.34, 1.1), around(0.58 * z, -0.05, 1.06), 8),
        (t) => 0.017 * (1 - t) + 0.003,
        felt,
      );
    // A bow tie.
    for (const z of [-1, 1])
      m.ball(B.chest, addv(j.chest, [0.085, 0.045, 0.026 * z]), 0.022, band, { rows: 7, around: 12 });
  }
  if (skin.ink === 'master') {
    const ink = S.ink([0.06, 0.06, 0.08]);
    const pale = S.cloth(tone(0xf2eee3));
    m.ball(B.head, h, R * 1.04, ink, { dir: [-0.5, 1, 0], from: 0.52, rows: 8, around: 24 });
    // The topknot, bound with a white band and a long pale pin through it.
    m.ball(B.head, at(-0.12, 1.22, 0), R * 0.4, ink, { rows: 10, around: 18 });
    m.ring(B.head, at(-0.1, 0.99, 0), [-0.1, 1, 0], R * 0.3, R * 0.085, pale, { group: 'solid' });
    tube(m, () => B.head, [at(-0.85, 1.2, 0.12), at(0.6, 1.32, 0.12)], R * 0.045, pale, 'solid', 7);
    // Two long ribbons streaming behind his head.
    for (const z of [-1, 1])
      tube(
        m,
        (t) => [B.hair, B.head, Math.min(1, t * 5)],
        arc(at(-0.7, 0.85, 0.1 * z), at(-2.2, 1.0, 0.35 * z), at(-3.6, -0.7 - 0.25 * z, 0.5 * z), 14),
        (t) => R * (0.05 + 0.1 * Math.sin(Math.PI * Math.min(1, t + 0.08))) * (1 - t * 0.7),
        ink,
      );
  }
  if (skin.ink === 'clone') {
    // Faceless ink under a ragged crest streaming back.
    const ink = S.ink([0.05, 0.05, 0.07]);
    for (const [y, z] of [
      [0.75, 0],
      [0.55, 0.4],
      [0.55, -0.4],
      [0.25, 0.15],
    ])
      tube(
        m,
        (t) => [B.hair, B.head, Math.min(1, t * 3)],
        arc(at(-0.3, y, z), at(-1.4, y + 0.35, z * 1.4), at(-2.5, y + 1.0 - Math.abs(z), z * 2), 12),
        (t) => R * 0.21 * (1 - t) ** 0.8 + 0.002,
        ink,
      );
  }
  if (skin.ink === 'beast') beastHead(m, S, (x, y, z) => at(x * 1.2, y * 1.2, z * 1.2), R * 1.2);
  if (skin.elder) {
    const e = skin.elder;
    const hair = (p) => S.cloth(tone(fbm([p[0] * 2, p[1] * 0.5, p[2] * 2], 30) > 0.5 ? e.hair : e.hairShade))(p);
    // His neck, held by the shoulders at one end and the head at the other, so the two never part however far he bends.
    tube(
      m,
      (t) => [B.chest, B.head, 1 - t],
      arc([-0.035, j.chest[1] - 0.05, 0], [-0.02, (j.chest[1] + h[1]) / 2, 0], at(0, -0.35, 0), 10),
      (t) => 0.078 - 0.018 * t,
      flesh,
      'solid',
      16,
    );
    // A plain round head with nothing on it but a full white beard: locks that grow from ear to ear, fall over one another and gather to a point on his chest.
    // He carries his head bowed, so the beard sits that much further round under his chin.
    const chin = (yaw, pitch, r) => around(yaw, pitch - 0.32, r);
    const tip = addv(chin(0, -0.8, 1.3), [0.06, -0.2, 0]);
    const falls = (t) => (t > 0.6 ? [B.head, B.chest, 1 - (t - 0.6) * 0.6] : B.head);
    m.body(
      [
        cap(B.head, chin(0, -0.8, 0.84), addv(tip, [-0.02, 0.1, 0]), 0.085, 0.02, 0.05),
        cap(B.head, chin(-1.0, -0.55, 0.88), chin(0, -0.72, 0.9), 0.05, 0.075, 0.06),
        cap(B.head, chin(1.0, -0.55, 0.88), chin(0, -0.72, 0.9), 0.05, 0.075, 0.06),
      ],
      0.012,
      S.cloth(tone(e.hair)),
    );
    const lock = (from, over, to, r, k) => {
      const paint = (p) => S.cloth(tone(fbm([p[0] * 3, p[1] * 0.5, p[2] * 3], 22 + k) > 0.4 ? e.hair : e.hairShade))(p);
      const thick = (t) => r * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.7)) ** 0.8 + 0.002;
      tube(m, falls, arc(from, over, to, 12), thick, paint, 'solid', 10);
    };
    // Three rows, the longest underneath; at the sides they climb to the ears.
    for (const [row, n, spread, root, long] of [
      [0, 9, 0.75, -0.8, 1.2],
      [1, 9, 0.95, -0.72, 0.86],
      [2, 11, 1.35, -0.55, 0.62],
    ])
      for (let i = 0; i < n; i++) {
        const w = (i / (n - 1)) * 2 - 1;
        const from = chin(w * spread, root + Math.abs(w) ** 2 * 0.55, 0.95);
        const reach = long * (1 - Math.abs(w) * 0.3);
        const end = lerp3(chin(w * spread * 0.8, -0.95, 1.12), addv(tip, [0, 0, w * 0.06]), reach);
        const out = chin(w * spread, -0.72, 1.4 + row * 0.03);
        lock(
          from,
          lerp3(lerp3(from, end, 0.45), out, 0.55),
          addv(end, [0.012 * Math.sin(i * 2.4), -0.02 * ((i * 5) % 3), 0]),
          0.042,
          i + row * 13,
        );
      }
    // The moustache, parted in the middle and sweeping down over it.
    for (const z of [-1, 1])
      lock(chin(0.02 * z, -0.42, 1.0), chin(0.42 * z, -0.4, 1.3), chin(0.62 * z, -1.0, 1.42), 0.04, 40);
  }
}

/** A crystal: a six-sided spar with a point. */
function prism(m, bone, a, b, r, paint) {
  const d = norm(addv(b, a, -1));
  const L = Math.hypot(...addv(b, a, -1));
  m.lathe(
    bone,
    a,
    d,
    [
      [-0.01, r * 0.8],
      [L * 0.62, r],
      [L, 0.001],
    ],
    paint,
    { around: 6 },
  );
}

/** Things carried on the body: packs, wings, dials, rings, holsters. */
function extras(m, j, skin, { S, k, seam, c, bones, hands }) {
  const y = j.chest[1];
  if (skin.wings) {
    const w = skin.wings;
    const [a, b] = [S.cloth(tone(w.feather)), S.cloth(tone(w.featherShade))];
    for (const z of [-1, 1]) {
      const wing = z > 0 ? B.wgN : B.wgF;
      const root = [-0.1, y - 0.03, 0.06 * z];
      const elbow = [-0.36, y + 0.26, 0.24 * z];
      const tip = [-0.62, y + 0.1, 0.42 * z];
      tube(
        m,
        () => wing,
        [
          ...arc(root, addv(root, [-0.12, 0.2, 0.06 * z]), elbow, 7),
          ...arc(elbow, addv(elbow, [-0.12, 0.05, 0.08 * z]), tip, 6).slice(1),
        ],
        (t) => 0.034 * (1 - t * 0.5),
        a,
      );
      const along = (t) => (t < 0.55 ? lerp3(root, elbow, t / 0.55) : lerp3(elbow, tip, (t - 0.55) / 0.45));
      for (const [n, len, wide, off, paint] of [
        [13, 0.72, 0.052, 0, b],
        [11, 0.44, 0.046, 0.016, a],
        [9, 0.22, 0.04, 0.03, a],
      ])
        for (let i = 0; i < n; i++) {
          const t = 0.08 + (i / (n - 1)) * 0.92;
          const from = addv(along(t), [0.01, 0, off * z]);
          const reach = len * (0.62 + 0.45 * t);
          feather(
            m,
            wing,
            from,
            addv(from, norm([-0.25 - t * 0.75, -1 + t * 0.35, 0.22 * z]), reach),
            wide,
            [1, -0.3, 0.2 * z],
            paint,
          );
        }
    }
  }
  if (skin.backpack) {
    const b = skin.backpack;
    const from = m.v.length;
    m.body(
      [
        {
          bone: B.chest,
          a: [-0.17, y - 0.02, -0.06],
          b: [-0.17, y - 0.02, 0.06],
          ra: 0.06,
          rb: 0.06,
          k: 0.03,
          paint: 0,
        },
        {
          bone: B.chest,
          a: [-0.17, y - 0.24, -0.06],
          b: [-0.17, y - 0.24, 0.06],
          ra: 0.065,
          rb: 0.065,
          k: 0.03,
          paint: 0,
        },
        ell(B.chest, [-0.17, y - 0.13, 0], [0.07, 0.16, 0.115], 0.03),
      ],
      0.014,
      S.plate(tone(b.shell)),
    );
    for (const z of [-1, 1])
      m.lathe(
        B.chest,
        [-0.24, y - 0.24, 0.045 * z],
        [0, 1, 0],
        [
          [0, 0],
          [0, 0.026],
          [0.2, 0.026],
          [0.22, 0.012],
          [0.22, 0],
        ],
        S.glow(tone(b.trim)),
        { around: 12 },
      );
    tube(
      m,
      () => B.chest,
      [
        [-0.18, y + 0.02, 0.07],
        [-0.2, y + 0.16, 0.08],
        [-0.21, y + 0.3, 0.085],
      ],
      0.006,
      S.steel([0.4, 0.42, 0.45]),
    );
    m.ball(B.chest, [-0.21, y + 0.31, 0.085], 0.016, S.glow(tone(b.light)), { group: 'trim', rows: 7, around: 12 });
    // Worn high and square, set toward the near shoulder so it is seen past his back.
    for (let n = from; n < m.v.length; n++) {
      const q = m.v[n][0];
      q[0] = -0.12 + (q[0] + 0.12) * 1.35 - 0.02;
      q[1] = y - 0.13 + (q[1] - y + 0.13) * 1.3;
      q[2] = q[2] * 1.25 + 0.05;
    }
  }
  if (skin.gauntlets)
    for (const s of [j.N, j.F]) {
      const at = lerp3(s.elbow, s.hand, 0.62);
      const out = [0, 0, s.z];
      const fa = B[`fa${s.k}`];
      m.lathe(
        fa,
        addv(at, out, 0.03),
        out,
        [
          [0, 0],
          [0, 0.062],
          [0.026, 0.066],
          [0.032, 0.056],
          [0.03, 0],
        ],
        S.steel(tone(skin.gauntlets.steel)),
        { around: 24 },
      );
      m.ring(fa, addv(at, out, 0.062), out, 0.046, 0.007, S.glow(tone(skin.gauntlets.ring)));
      m.ball(fa, addv(at, out, 0.056), 0.022, S.glow(tone(skin.soundGear.glow)), {
        group: 'trim',
        rows: 8,
        around: 14,
      });
    }
  if (skin.soundGear)
    for (const s of [j.N, j.F]) {
      const at = addv(s.shoulder, [0, 0.04, 0.055 * s.z]);
      const d = norm([0.1, 0.55, 0.85 * s.z]);
      m.lathe(
        B.chest,
        at,
        d,
        [
          [0, 0],
          [0, 0.072],
          [0.024, 0.078],
          [0.034, 0.062],
          [0.03, 0],
        ],
        S.plate(tone(skin.soundGear.plate)),
        { around: 6 },
      );
      m.ring(B.chest, addv(at, d, 0.034), d, 0.044, 0.006, S.glow(tone(skin.soundGear.glow)));
    }
  if (skin.clockDisc) {
    const [bz, cy] = [S.steel(tone(skin.clockDisc.bronze)), S.glow(tone(skin.clockDisc.cyan))];
    const at = [-0.26, y + 0.02, -0.12];
    const d = norm([0.75, 0.1, 0.66]);
    const [sx, sz] = [-0.66, 0.75].map((x) => x / Math.hypot(0.66, 0.75));
    m.ring(B.chest, at, d, 0.37, 0.018, bz, { group: 'solid', around: 48 });
    m.lathe(
      B.chest,
      addv(at, d, -0.012),
      d,
      [
        [0, 0],
        [0, 0.365],
        [0.006, 0.365],
        [0.006, 0],
      ],
      S.ink([0.07, 0.13, 0.13]),
      { around: 48 },
    );
    m.ring(B.chest, at, d, 0.29, 0.006, cy, { around: 40 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const q = [sx * Math.sin(a), Math.cos(a), sz * Math.sin(a)];
      tube(m, () => B.chest, [addv(at, q, 0.3), addv(at, q, 0.35)], i % 3 ? 0.006 : 0.012, i % 3 ? bz : cy, 'trim', 6);
    }
    for (const [a, len] of [
      [0.5, 0.25],
      [2.4, 0.17],
    ])
      tube(
        m,
        () => B.chest,
        [at, addv(at, [sx * Math.sin(a), Math.cos(a), sz * Math.sin(a)], len)],
        (t) => 0.012 * (1 - t * 0.7),
        cy,
        'trim',
        6,
      );
  }
  if (skin.dial) {
    const s = j.N;
    const at = addv(lerp3(s.elbow, s.hand, 0.6), [0, 0, 0.04]);
    m.lathe(
      B.faN,
      at,
      [0, 0, 1],
      [
        [0, 0],
        [0, 0.058],
        [0.022, 0.06],
        [0.028, 0.05],
        [0.026, 0],
      ],
      S.steel(tone(skin.dial.bronze)),
      { around: 24 },
    );
    m.ring(B.faN, addv(at, [0, 0, 0.029]), [0, 0, 1], 0.04, 0.005, S.glow(tone(skin.dial.cyan)));
    tube(
      m,
      () => B.faN,
      [addv(at, [0, 0.03, 0.03]), addv(at, [0, 0, 0.032]), addv(at, [0.02, -0.012, 0.03])],
      0.004,
      S.glow(tone(skin.dial.cyan)),
      'trim',
      6,
    );
  }
  if (skin.halo) {
    const at = [-0.22, y + 0.1, -0.12];
    const [sx, sz] = [-0.66, 0.75];
    m.ring(B.chest, at, [0.75, 0, 0.66], 0.4, 0.014, S.glow(tone(skin.halo.ring)), { around: 48 });
    m.ring(B.chest, at, [0.72, 0.12, 0.66], 0.32, 0.007, S.glow(tone(skin.halo.glow)), { around: 44 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      prism(
        m,
        B.chest,
        addv(at, [sx * Math.sin(a), Math.cos(a), sz * Math.sin(a)], 0.4),
        addv(at, [sx * Math.sin(a), Math.cos(a), sz * Math.sin(a)], 0.47),
        0.016,
        S.glow(tone(skin.halo.ring)),
      );
    }
  }
  if (skin.fragments)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const at = [Math.cos(a) * 0.36, j.pelvis[1] - 0.05 + 0.18 * Math.sin(i * 2.2), Math.sin(a) * 0.36];
      prism(m, B.pelvis, at, addv(at, [0.01, 0.075, 0]), 0.022, S.crystal(tone(skin.fragments.colour)));
      prism(m, B.pelvis, at, addv(at, [-0.01, -0.05, 0]), 0.022, S.crystal(tone(skin.fragments.colour)));
    }
  if (skin.holsters)
    for (const s of [j.N, j.F]) {
      const h = addv(s.hip, [0.01, -0.02, 0.095 * s.z * k]);
      const th = B[`th${s.k}`];
      m.body(
        [cap(th, h, addv(h, [-0.015, -0.13, 0]), 0.036, 0.024, 0.02)],
        0.011,
        S.leather(tone(skin.holsters.leather)),
      );
      m.body(
        [cap(th, addv(h, [0.0, 0.03, 0]), addv(h, [-0.045, 0.075, 0]), 0.017, 0.019, 0.01)],
        0.009,
        S.steel(tone(skin.holsters.metal)),
      );
    }
  if (skin.cape?.collar) {
    // The stand-up collar: one solid piece round the back of the head, rising to a tall point at each front edge. The near edge stops short of his face.
    const R = bones.headRadius;
    const at = (thick) => (u, v) => {
      const a = mix(1.85, Math.PI * 2 - 0.85, v);
      const point = Math.abs(v * 2 - 1) ** 1.5;
      const r = mix(0.115, R * (1.15 + 0.4 * point), u ** 0.8) + thick;
      return [Math.cos(a) * r - 0.02, y + 0.03 + u * (0.14 + 0.29 * point), Math.sin(a) * r];
    };
    // White cuffs show at the wrists.
    for (const s of [j.N, j.F]) {
      shell(
        m,
        B[`fa${s.k}`],
        s.elbow,
        s.hand,
        [0.7, 0.98],
        [0.062 * k + 0.012, 0.066 * k + 0.012],
        S.bone([0.96, 0.95, 0.93]),
      );
    }
    const hang = () => [B.chest, B.chest, 1];
    m.sheet(at(0.012), 8, 30, hang, S.cloth(tone(skin.cape.cloth)));
    // Deep red: a paler lining reads as see-through against the arena.
    m.sheet(at(0), 8, 30, hang, S.cloth(tone(skin.cape.lining).map((x) => x * 0.55)), { flip: true });
    // A thick, stiff edge joins the two layers, so it stands as cloth and not as paper.
    const lip = [
      ...Array.from({ length: 8 }, (_, i) => at(0.006)(i / 8, 0)),
      ...Array.from({ length: 31 }, (_, i) => at(0.006)(1, i / 30)),
      ...Array.from({ length: 8 }, (_, i) => at(0.006)(1 - (i + 1) / 8, 1)),
    ];
    tube(m, () => B.chest, lip, 0.0105, S.cloth(tone(skin.cape.cloth)), 'solid', 8);
    for (const z of [-1, 1])
      m.ball(B.chest, addv(j.chest, [0.088, 0.035, 0.02 * z]), 0.021, S.cloth([0.95, 0.95, 0.95]), {
        rows: 7,
        around: 10,
      });
  }
  if (skin.crown)
    for (const s of [j.N, j.F])
      for (let i = 0; i < 3; i++) {
        const from = addv(s.shoulder, [0.02 - i * 0.03, 0.03, 0.04 * s.z]);
        prism(
          m,
          B.chest,
          from,
          addv(from, norm([-0.2 + i * 0.15, 0.8, 0.8 * s.z]), 0.13 - i * 0.02),
          0.024,
          S.crystal(tone(skin.crown.body)),
        );
      }
  if (skin.ink === 'beast') {
    const ink = S.ink([0.045, 0.045, 0.06]);
    // A short, heavy tail that sweeps down and curls up behind it, with spines along the top and a barbed tip.
    const hip = j.pelvis[1];
    const tail = [
      ...arc([-0.06, hip + 0.04, 0], [-0.34, hip - 0.04, 0], [-0.52, hip - 0.24, 0], 10),
      ...arc([-0.52, hip - 0.24, 0], [-0.74, hip - 0.46, 0], [-0.98, hip - 0.2, 0], 12).slice(1),
    ];
    const girth = (t) => 0.115 * (1 - t) ** 0.8 + 0.012;
    // Three parts that turn where they join (`TAIL_AT` in `figure-pose.ts`), the skin stretched over each joint.
    const swing = (t) => {
      const [i, k] = t < 0.27 ? [0, (t - 0.03) / 0.12] : t < 0.56 ? [1, (t - 0.32) / 0.12] : [2, (t - 0.6) / 0.12];
      const chain = [B.pelvis, B.lua, B.lfa, B.lha];
      return [chain[i + 1], chain[i], clamp(k)];
    };
    tube(m, swing, tail, girth, ink, 'solid', 14);
    for (let i = 3; i < tail.length - 2; i += 3) {
      const [t, p, q] = [i / (tail.length - 1), tail[i], tail[i + 1]];
      const d = norm([q[0] - p[0], q[1] - p[1], 0]);
      const up = [d[1], -d[0], 0];
      const long = 0.13 * (1 - t * 0.5);
      const root = addv(p, up, girth(t) * 0.8);
      tube(
        m,
        () => swing(t),
        arc(root, addv(root, up, long * 0.6), addv(addv(root, up, long), d, long * 0.6), 6),
        (v) => 0.032 * (1 - t * 0.4) * (1 - v) + 0.001,
        ink,
        'solid',
        8,
      );
    }
    const end = tail.at(-1);
    for (const [dx, dy, dz] of [
      [-0.12, 0.1, 0],
      [-0.03, 0.13, 0.06],
      [-0.03, 0.13, -0.06],
    ])
      tube(
        m,
        () => swing(1),
        arc(end, addv(end, [dx * 0.7, dy * 0.3, dz]), addv(end, [dx, dy, dz]), 6),
        (v) => 0.018 * (1 - v) + 0.001,
        ink,
        'solid',
        8,
      );
    // Spines standing up from the shoulders and down the back.
    for (let i = 0; i < 8; i++)
      for (const z of i < 4 ? [-0.09, 0, 0.09] : [0]) {
        const from = [-0.11 * k - 0.01, y + 0.06 - i * 0.075, z];
        const tall = 0.24 * (1 - i * 0.08) * (z ? 0.8 : 1);
        spike(
          m,
          i < 5 ? B.chest : B.pelvis,
          from,
          addv(from, [-tall * 0.45, tall * 0.35, z * 0.4]),
          addv(from, [-tall * 0.75, tall, z]),
          0.045,
          ink,
        );
      }
    // Curved, pale claws on each finger and foot.
    for (const s of [j.N, j.F])
      for (const q of [-1, 0, 1]) {
        const from = addv(
          s.hand,
          [-0.036 * q, -0.142, 0].map((v) => v * hands),
        );
        spike(
          m,
          B[`${q < 1 ? 'f2' : 'g2'}${s.k}`],
          from,
          addv(from, [0, -0.035, 0.006 * s.z]),
          addv(from, [0, -0.085, -0.014 * s.z]),
          0.014,
          S.bone(tone(0xcfd6e2)),
        );
        const toe = [0.17, 0.0, s.hip[2] + 0.034 * q];
        spike(
          m,
          B[`ft${s.k}`],
          toe,
          addv(toe, [0.05, 0.012, 0]),
          addv(toe, [0.1, -0.035, 0]),
          0.017,
          S.bone(tone(0xcfd6e2)),
        );
      }
  }
  if (skin.riftSuit && seam) {
    m.ring(B.chest, [0.108 * k, y - 0.09, 0], [1, 0, 0], 0.034, 0.008, seam);
    for (const s of [j.N, j.F])
      for (let i = 0; i < 2; i++) {
        const from = addv(s.shoulder, [-0.02, 0.05, 0.05 * s.z]);
        spike(
          m,
          B.chest,
          from,
          addv(from, [-0.06, 0.07, 0.05 * s.z]),
          addv(from, [-0.13 - i * 0.05, 0.1 - i * 0.09, 0.07 * s.z]),
          0.022,
          S.plate(tone(0x1c3a66)),
        );
      }
  }
}
