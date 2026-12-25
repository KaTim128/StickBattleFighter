import { egg, eye, onSkin } from './beast.mjs';
import { arc, SURFACE as S, spike, tube } from './parts.mjs';
import { addv, cap, clamp, cracks, ell, fbm, Model, mix, reseed, smooth } from './solid.mjs';

/**
 * The head of Kurojin's ink snake (its body is laid out along its path by the game, `figure3d/snake-mesh.ts`): a horned viper in wet black ink, looking along +x
 * from where the neck joins it. The jaw and the tongue turn about [-0.06, -0.03, 0].
 */
export function snake() {
  reseed(11);
  const m = new Model(['head', 'jaw', 'tongue']);
  const ink = (dark, light) => (p, n) => {
    // Plates and scales, each with a dark seam.
    const seam = smooth(0.035, 0.012, cracks(p, 17) / 17 / 0.06);
    const c = mix(dark, light, smooth(-0.1, 0.75, n[1]) * mix(0.5, 1, fbm(p, 14))) * mix(1, 0.3, seam);
    return { colour: [c, c, c * 1.22].map((x) => clamp(x)), mat: [0.36, 0, 0, 0] };
  };
  const hide = ink(0.03, 0.15);
  const skull = [
    // Broad at the venom glands, flat on top, narrowing to a blunt snout.
    ell(0, [-0.1, 0.03, 0], [0.14, 0.085, 0.12], 0.06),
    ell(0, [0.0, 0.035, 0], [0.16, 0.08, 0.14], 0.06),
    ...[1, -1].map((s) => ell(0, [-0.06, 0.01, 0.105 * s], [0.12, 0.06, 0.062], 0.05)),
    cap(0, [0.08, 0.04, 0], [0.26, 0.02, 0], 0.075, 0.052, 0.05),
    ell(0, [0.29, 0.018, 0], [0.055, 0.045, 0.062], 0.04),
    // Hard ridges over the eyes, running down to the nose.
    ...[1, -1].map((s) => cap(0, [-0.06, 0.1, 0.095 * s], [0.17, 0.075, 0.05 * s], 0.026, 0.014, 0.03)),
  ];
  m.body(skull, 0.017, hide);
  const jaw = [
    cap(1, [-0.08, -0.045, 0], [0.1, -0.05, 0], 0.07, 0.055, 0.05),
    ...[1, -1].map((s) => cap(1, [-0.09, -0.04, 0.09 * s], [0.24, -0.035, 0.03 * s], 0.04, 0.026, 0.04)),
    ell(1, [0.25, -0.035, 0], [0.045, 0.024, 0.045], 0.03),
  ];
  m.body(jaw, 0.016, ink(0.05, 0.12));
  // The inside of the mouth.
  const red = (p) => ({ colour: [mix(0.3, 0.5, fbm(p, 20)), 0.05, 0.07], mat: [0.3, 0, 0, 0] });
  egg(m, 0, [0.09, -0.018, 0], [0.18, 0.022, 0.085], red, 'trim', 7, 14);
  egg(m, 1, [0.08, -0.012, 0], [0.17, 0.02, 0.07], red, 'trim', 7, 14);
  const bone = S.bone([0.93, 0.9, 0.82]);
  for (const s of [1, -1]) {
    // Two long curved fangs, small teeth behind them and along the jaw.
    spike(m, 0, [0.24, -0.005, 0.042 * s], [0.255, -0.09, 0.043 * s], [0.215, -0.155, 0.04 * s], 0.017, bone);
    for (const x of [0.06, 0.12, 0.17])
      spike(m, 0, [x, -0.015, 0.068 * s], [x, -0.04, 0.068 * s], [x - 0.012, -0.056, 0.066 * s], 0.009, bone);
    for (const x of [0.1, 0.16, 0.22])
      spike(m, 1, [x, -0.025, 0.05 * s], [x, 0.01, 0.05 * s], [x - 0.015, 0.034, 0.048 * s], 0.01, bone);
    // Horns swept back off the brow, black at the root and pale at the tip, a short one below each.
    for (const [from, via, to, r] of [
      [[-0.08, 0.1, 0.09 * s], [-0.2, 0.2, 0.13 * s], [-0.4, 0.2, 0.12 * s], 0.036],
      [[-0.13, 0.04, 0.13 * s], [-0.23, 0.07, 0.2 * s], [-0.33, 0.05, 0.22 * s], 0.026],
    ])
      tube(
        m,
        () => 0,
        arc(from, via, to, 14),
        (t) => r * (1 - t) ** 0.75 + 0.0015,
        (p, _n, t = 0) => {
          const k = mix(0.05, 0.92, smooth(0.45, 0.9, t)) * (1 - 0.35 * (Math.sin(t * 60) > 0.4 && t < 0.6 ? 1 : 0));
          return { colour: [k, k * 0.98, k * 0.92], mat: [0.4, 0, 0, 0] };
        },
        'solid',
        10,
      );
    eye(m, 0, onSkin(skull, 0, [0.09, 0.055, 0.075 * s], 0.026), 0.027, [1, 1, 1], hide);
    egg(m, 0, [0.325, 0.03, 0.026 * s], [0.012, 0.009, 0.008], () => ({ colour: [0, 0, 0], mat: [0.4, 0, 0, 0] }));
  }
  // A crest of three spines down the back of the skull.
  for (const [x, h] of [
    [0.02, 0.05],
    [-0.06, 0.075],
    [-0.14, 0.07],
  ])
    spike(m, 0, [x, 0.09, 0], [x - 0.03, 0.09 + h, 0], [x - 0.09, 0.1 + h, 0], 0.02, hide);
  const tongue = () => ({ colour: [0.72, 0.06, 0.1], mat: [0.3, 0, 0, 0] });
  const root = [0.05, -0.02, 0];
  const fork = [0.4, -0.035, 0];
  tube(
    m,
    () => 2,
    arc(root, [0.22, 0.0, 0], fork, 8),
    () => 0.011,
    tongue,
    'solid',
    6,
  );
  for (const s of [1, -1])
    tube(
      m,
      () => 2,
      arc(fork, addv(fork, [0.05, 0, 0.012 * s]), addv(fork, [0.1, 0.02, 0.04 * s]), 5),
      (t) => 0.009 * (1 - t) + 0.001,
      tongue,
      'solid',
      6,
    );
  return m;
}
