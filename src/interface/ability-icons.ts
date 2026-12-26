import { images } from '../assets/image-store';

/**
 * Ability icons (owner, 12/11/2026), styled after the owner's reference sheets: round, full-bleed
 * painted emblems. Each icon fills its circle with a glowing backdrop in its element's colours
 * (fire, earth, soul, blood, shadow), lit from a bright core with soft light rays or a swirl, and a
 * single strong subject painted on top with shaded forms, a crisp dark edge and a highlight. A
 * vignette darkens the rim and a gloss catches the top. No thin stray strokes: every mark is a
 * deliberate shape. Original artwork; one per icon id (`AbilityDef.icon`, `AbilityKit.comboIcon`,
 * `AbilityKit.heavyIcon`).
 */
type Theme =
  | 'hex'
  | 'magic'
  | 'fire'
  | 'earth'
  | 'soul'
  | 'blood'
  | 'shade'
  | 'decay'
  | 'blue'
  | 'toxin'
  | 'wind'
  | 'steel'
  | 'psi'
  | 'gear'
  | 'sonic'
  | 'time'
  | 'crystal'
  | 'ink'
  | 'love'
  | 'water'
  | 'clinic'
  | 'plains'
  | 'jade'
  | 'rift'
  | 'umbra';

/** Backdrop colours per element: core, mid, edge. */
const THEME: Readonly<Record<Theme, readonly [string, string, string]>> = {
  fire: ['#ffe9a3', '#e8540f', '#3a0802'],
  earth: ['#f3e3c2', '#8c6a45', '#22170c'],
  love: ['#ffe0ee', '#e0357f', '#2a0414'],
  clinic: ['#e6fff9', '#2fbfa5', '#06201e'],
  plains: ['#fff1d6', '#b9824a', '#2a1608'],
  rift: ['#eaffff', '#1668ff', '#031433'],
  jade: ['#eafff4', '#12805a', '#03160f'],
  umbra: ['#d9ccf2', '#4a3872', '#0a0812'],
  water: ['#e6fbff', '#1f8fe6', '#04203f'],
  soul: ['#ecdcff', '#7a35d0', '#170622'],
  blood: ['#ffb0a8', '#b3121c', '#1a0204'],
  hex: ['#ffe7a0', '#9a6008', '#140c02'],
  shade: ['#b9bfcc', '#383a48', '#060609'],
  decay: ['#e2f7b8', '#4f7a1c', '#0f1608'],
  blue: ['#d8f0ff', '#1f6fe8', '#020a22'],
  toxin: ['#e8ffc8', '#2f8a12', '#06140a'],
  wind: ['#ffffff', '#3a78b8', '#06121f'],
  steel: ['#ffe9e9', '#a01826', '#1a0508'],
  psi: ['#f4eaff', '#7a3fd0', '#0d0618'],
  gear: ['#fff1d6', '#d9650f', '#15171b'],
  sonic: ['#eafcff', '#0e8fa8', '#04141a'],
  time: ['#fff4cf', '#1f4fa8', '#07142a'],
  crystal: ['#e9e2ff', '#5a4bbf', '#0e0a2c'],
  ink: ['#f2eee3', '#45454f', '#050507'],
  magic: ['#fff4c2', '#7a3fc4', '#150a26'],
};

const MATERIALS = `
<radialGradient id="fc" cx="42%" cy="38%" r="60%"><stop offset="0" stop-color="#fffef2"/><stop offset=".22" stop-color="#ffe680"/><stop offset=".5" stop-color="#ff9a1f"/><stop offset=".8" stop-color="#e2410e"/><stop offset="1" stop-color="#8a1704"/></radialGradient>
<linearGradient id="fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#b8230a"/><stop offset=".45" stop-color="#ff7a1a"/><stop offset=".8" stop-color="#ffcf4a"/><stop offset="1" stop-color="#fff6c8"/></linearGradient>
<linearGradient id="st" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#d3dae4"/><stop offset=".52" stop-color="#7c8696"/><stop offset=".58" stop-color="#c3cbd6"/><stop offset=".85" stop-color="#eef2f7"/><stop offset="1" stop-color="#596273"/></linearGradient>
<radialGradient id="gr" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#e2e5ec"/><stop offset=".45" stop-color="#8f929d"/><stop offset=".85" stop-color="#4b4d57"/><stop offset="1" stop-color="#2e3038"/></radialGradient>
<radialGradient id="sl" cx="38%" cy="35%" r="65%"><stop offset="0" stop-color="#fbf6ff"/><stop offset=".3" stop-color="#c9a6ff"/><stop offset=".65" stop-color="#7a35d0"/><stop offset="1" stop-color="#26093a"/></radialGradient>
<radialGradient id="dc" cx="38%" cy="35%" r="65%"><stop offset="0" stop-color="#f4ffd8"/><stop offset=".3" stop-color="#b6e05a"/><stop offset=".65" stop-color="#4f7a1c"/><stop offset="1" stop-color="#16200a"/></radialGradient>
<linearGradient id="bn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffcf2"/><stop offset=".5" stop-color="#e3d8bf"/><stop offset="1" stop-color="#9e9178"/></linearGradient>
<radialGradient id="bd" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#ffc2c2"/><stop offset=".35" stop-color="#ec2a34"/><stop offset=".8" stop-color="#7a0a10"/><stop offset="1" stop-color="#3a0306"/></radialGradient>
<radialGradient id="sh" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="#5d5d70"/><stop offset=".5" stop-color="#22222c"/><stop offset="1" stop-color="#07070a"/></radialGradient>
<filter id="ds" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="1.4" stdDeviation="1" flood-color="#000" flood-opacity=".7"/></filter>
<filter id="gl" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="bl" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
<radialGradient id="vg" cx="50%" cy="50%" r="50%"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>
<linearGradient id="gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="cp"><circle cx="24" cy="24" r="23.5"/></clipPath>`;

/** Soft light rays fanning out from (cx, cy). */
const rays = (cx: number, cy: number, n: number, colour: string, opacity: number, spin = 0) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + spin;
    const w = Math.PI / n / 2.2;
    const r = 40;
    d += `M${cx} ${cy} L${(cx + Math.cos(a - w) * r).toFixed(1)} ${(cy + Math.sin(a - w) * r).toFixed(1)} L${(cx + Math.cos(a + w) * r).toFixed(1)} ${(cy + Math.sin(a + w) * r).toFixed(1)} Z `;
  }
  return `<path d="${d}" fill="${colour}" opacity="${opacity}"/>`;
};

/** Broad swirling arcs of light (a vortex backdrop). */
const swirl = (colour: string, opacity: number) =>
  `<g fill="none" stroke="${colour}" stroke-linecap="round" opacity="${opacity}" filter="url(#bl)"><path d="M6 30 C6 12 30 4 40 16" stroke-width="5"/><path d="M42 18 C44 36 22 46 10 34" stroke-width="4"/><path d="M14 16 C22 10 34 14 34 24" stroke-width="3"/></g>`;

/** The round emblem: backdrop, a subject, vignette and gloss. */
const icon = (theme: Theme, backdrop: string, subject: string) => {
  const [core, mid, edge] = THEME[theme];
  return `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" class="ab-icon-svg"><defs>${MATERIALS}<radialGradient id="bg" cx="50%" cy="46%" r="60%"><stop offset="0" stop-color="${core}"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></radialGradient></defs><g clip-path="url(#cp)"><circle cx="24" cy="24" r="24" fill="url(#bg)"/>${backdrop}${subject}<circle cx="24" cy="24" r="24" fill="url(#vg)"/><ellipse cx="20" cy="9" rx="15" ry="7" fill="url(#gs)"/></g><circle cx="24" cy="24" r="23" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1.2"/></svg>`;
};

/** Zanei seen small: a hooded head with its empty eye slit, over `body` (one path, drawn in his dark cloth). */
const ninja = (x: number, y: number, s: number, body: string, opacity = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" opacity="${opacity}" filter="url(#ds)"><path d="${body}" fill="none" stroke="#07070c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="${body}" fill="none" stroke="#3b3f52" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="0" cy="-9" r="6.2" fill="#3b3f52" stroke="#07070c" stroke-width="1.6"/><path d="M-6 -11.4 C-2 -13 3 -13 6 -11.2 L6 -9 C2 -10.4 -2 -10.4 -6 -9 Z" fill="#5b607a"/><path d="M-1 -9.2 C2 -9.8 4.5 -9.6 6 -8.8 C5 -6.6 1 -6.6 -1 -9.2 Z" fill="#05050a"/></g>`;
/** A curl of shadow: a dark stroke with a violet edge inside it. */
const wisp = (d: string, w = 4) =>
  `<path d="${d}" fill="none" stroke="#0b0912" stroke-width="${w + 2}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#6d55a6" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#c9b6f0" stroke-width="${(w * 0.28).toFixed(1)}" stroke-linecap="round" opacity=".8"/>`;

/** A shaded fist, knuckles toward +x, at (x, y), size `s`. */
const fist = (x: number, y: number, s: number, fill = 'url(#gr)', line = '#17181d') =>
  `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#ds)"><rect x="-14" y="-4" width="7" height="11" rx="3.4" fill="${fill}" stroke="${line}" stroke-width="1.6"/><rect x="-11" y="-9" width="22" height="18" rx="7" fill="${fill}" stroke="${line}" stroke-width="2"/><path d="M-4 -8 V2 M2 -8 V2 M8 -7 V1" stroke="${line}" stroke-width="1.3" opacity=".6"/><path d="M-8 -6 C-3 -8.5 4 -8.5 8 -6" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".55"/></g>`;

/** A flame tongue from (x, y) upward. */
const tongue = (x: number, y: number, h: number, w: number) =>
  `<path d="M${x} ${y} C${x - w} ${y - h * 0.35} ${x - w * 0.2} ${y - h * 0.65} ${x + w * 0.15} ${y - h} C${x + w * 0.35} ${y - h * 0.6} ${x + w} ${y - h * 0.4} ${x} ${y}Z" fill="url(#fl)"/>`;

/** A knife along +x from (0,0), length ~34, inside a transform. */
/** A six-sided seal of two rings. */
const HEX = (x: number, y: number, r: number, stroke = '#ffd25a') => {
  const ring = (k: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return `${(x + Math.cos(a) * r * k).toFixed(1)},${(y + Math.sin(a) * r * k).toFixed(1)}`;
    }).join(' ');
  return `<g fill="none" stroke="${stroke}" stroke-linejoin="round" filter="url(#gl)"><polygon points="${ring(1)}" stroke-width="2.4"/><polygon points="${ring(0.55)}" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="${(r * 0.2).toFixed(1)}" stroke-width="1.4"/></g>`;
};

/** A run of chain links from (x1, y1) to (x2, y2). */
const LINKS = (x1: number, y1: number, x2: number, y2: number, n: number) => {
  const turn = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const long = Math.hypot(x2 - x1, y2 - y1) / n;
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 0.5) / n;
    const x = (x1 + (x2 - x1) * k).toFixed(1);
    const y = (y1 + (y2 - y1) * k).toFixed(1);
    return `<ellipse cx="${x}" cy="${y}" rx="${(long * 0.68).toFixed(1)}" ry="${i % 2 ? 1.1 : 2.7}" transform="rotate(${turn.toFixed(0)} ${x} ${y})" fill="none" stroke="#f2b63c" stroke-width="1.8"/>`;
  }).join('');
};

/** A hooked reaper blade at the end of a chain, its point curling from (x, y). */
const HOOK = (x: number, y: number, turn: number, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" filter="url(#ds)"><path d="M0 -3 C10 -9 20 -4 19 9 C16 2 10 0 0 3 Z" fill="#f7c85a" stroke="#3a2206" stroke-width="1.3" stroke-linejoin="round"/></g>`;

/** The barrier's round seal: two rings with strokes between them and an eight-pointed star. */
const SEAL = (x: number, y: number, r: number) => {
  const at = (a: number, k: number) =>
    `${(x + Math.cos(a) * r * k).toFixed(1)} ${(y + Math.sin(a) * r * k).toFixed(1)}`;
  const spoke = (n: number, a: number, b: number, turn: number) =>
    Array.from({ length: n }, (_, i) => `M${at((i / n) * 6.283, a)} L${at((i / n) * 6.283 + turn, b)}`).join(' ');
  return `<g fill="none" stroke="#8cf5c4" filter="url(#gl)"><circle cx="${x}" cy="${y}" r="${r}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${(r * 0.78).toFixed(1)}" stroke-width="1.1"/><path d="${spoke(14, 0.8, 0.96, 0.12)}" stroke-width="1.2"/><path d="${spoke(8, 0.76, 0.76, 2.356)}" stroke-width="1" opacity=".8"/></g>`;
};

/** An open hand of jade, fingers up, its palm at (x, y). */
const PALM = (x: number, y: number, s: number, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" filter="url(#ds)"><path d="M-7 9 L-8 1 L-13 -4 C-15 -7 -12 -9 -10 -7 L-7 -3 L-8 -14 C-8 -17 -4.6 -17 -4.4 -14 L-3.6 -6 L-3 -18 C-3 -21 .8 -21 .8 -18 L1 -6 L2.6 -16 C3 -19 6.4 -18.6 6 -15.6 L5 -5 L8 -11 C9.4 -13.6 12 -12 11 -9.6 L8 1 L7 9 Z" fill="#5fe8ad" stroke="#032016" stroke-width="1.5" stroke-linejoin="round"/><circle cx="0" cy="1" r="4.4" fill="none" stroke="#f0fff8" stroke-width="1.2"/><circle cx="0" cy="1" r="1.4" fill="#f0fff8"/></g>`;

/** The Monkey King's face from the front: ears, bare heart-shaped face, circlet and two long plumes. */
const MONKEY = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#ds)"><path d="M-4 -9 C-9 -19 -17 -20 -21 -13 C-16 -16 -10 -14 -7 -8 Z M4 -9 C9 -19 17 -20 21 -13 C16 -16 10 -14 7 -8 Z" fill="#d6ffe8" stroke="#032016" stroke-width="1.1" stroke-linejoin="round"/><circle cx="-11" cy="1" r="4" fill="#5fe8ad" stroke="#032016" stroke-width="1.3"/><circle cx="11" cy="1" r="4" fill="#5fe8ad" stroke="#032016" stroke-width="1.3"/><path d="M0 -11 C8 -11 11 -5 10 2 L12 6 L8 7 L8 11 L4 10 L0 13 L-4 10 L-8 11 L-8 7 L-12 6 L-10 2 C-11 -5 -8 -11 0 -11 Z" fill="#1f8f63" stroke="#032016" stroke-width="1.5" stroke-linejoin="round"/><path d="M0 -2 C2 -6 8 -5 7.4 0 C7.2 3 5.6 4 5.6 6.4 C5 9.6 2.6 10.4 0 10.4 C-2.6 10.4 -5 9.6 -5.6 6.4 C-5.6 4 -7.2 3 -7.4 0 C-8 -5 -2 -6 0 -2 Z" fill="#bff7dc" stroke="#032016" stroke-width="1"/><path d="M-5.6 -.6 L-1.8 .8 L-4.6 1.6 Z M5.6 -.6 L1.8 .8 L4.6 1.6 Z M-3 6.8 C-1 8 1 8 3 6.8" fill="#032016" stroke="#032016" stroke-width=".8" stroke-linejoin="round"/><path d="M-9.6 -5.2 C-5 -8.4 -2 -7 0 -5 C2 -7 5 -8.4 9.6 -5.2" fill="none" stroke="#ffd98a" stroke-width="2.2" stroke-linecap="round"/></g>`;

/** A closed helm of jade seen from the front, its face a slit of light. */
const HELM = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#ds)"><path d="M-9 9 L-10 -3 C-9 -12 9 -12 10 -3 L9 9 L0 13 Z" fill="#2fb880" stroke="#032016" stroke-width="1.5" stroke-linejoin="round"/><path d="M0 -10 V13 M-9 4 L-3 6 M9 4 L3 6" stroke="#032016" stroke-width="1.1" fill="none"/><path d="M-7 -1 L-1.4 .6 V2.6 L-7 1.4 Z M7 -1 L1.4 .6 V2.6 L7 1.4 Z" fill="#f0fff8"/></g>`;

/** The guardian's tall shield. */
const SHIELD = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#ds)"><path d="M0 -14 L10 -10 V4 C9 11 4 15 0 17 C-4 15 -9 11 -10 4 V-10 Z" fill="#35c78b" stroke="#032016" stroke-width="1.6" stroke-linejoin="round"/><path d="M0 -10 V12 M-7 -2 H7" stroke="#d6ffe8" stroke-width="1.8"/></g>`;

const KNIFE = `<path d="M10 -3.4 H26 L36 0 L26 3.4 H10 Z" fill="url(#st)" stroke="#20242c" stroke-width="1.1" stroke-linejoin="round"/><path d="M12 -1.8 H26 L33 0" stroke="#fff" stroke-width=".9" fill="none" opacity=".9"/><rect x="7.5" y="-5.2" width="3" height="10.4" rx="1.2" fill="#9aa3b2" stroke="#20242c" stroke-width=".8"/><rect x="-3" y="-3" width="11" height="6" rx="2.6" fill="url(#sh)" stroke="#000" stroke-width="1"/>`;

/** Shroud's empty hood centred at (x, y), scale s. */
const HOOD = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#ds)"><path d="M-11 12 L-11.5 0 L-7 -9 L-1 -14.5 L7 -10 L11.5 -1 L11 12 Z" fill="#3a0c16" stroke="#000" stroke-width="1" stroke-linejoin="round"/><path d="M-7 -9 L-1 -14.5 L7 -10 L0 -8.5 Z" fill="#64182a"/><path d="M0 -8.5 L6 -5 L7.5 2 L4 9 L-3 9 L-6.5 3 L-5.5 -4 Z" fill="#050307" stroke="#ff3a46" stroke-width="1.3" stroke-linejoin="round"/></g>`;

/** A small bat silhouette (Vesper's icons): body, two scalloped wings, ears. */
const bat = (x: number, y: number, k: number, rot = 0, fill = '#1a0610'): string =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"><path d="M0 -3 L-2 -8 L0 -6 L2 -8 Z M0 -4 C-4 -8 -11 -6 -15 -1 C-11 -2 -9 -1 -8 2 C-6 0 -3 0 -2 3 L0 6 L2 3 C3 0 6 0 8 2 C9 -1 11 -2 15 -1 C11 -6 4 -8 0 -4 Z" fill="${fill}" stroke="#ff8a9a" stroke-width="0.9" stroke-linejoin="round"/></g>`;

export const ABILITY_ICONS: Readonly<Record<string, string>> = {
  // ---- Kahrok (21/12/2026): plains tan and leather brown with bone white.
  'sharp-boomerang': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M24 12 L10 34 L14 36 L24 20 L34 36 L38 34 Z" fill="#5a3418" stroke="#1c0e05" stroke-width="1.8" stroke-linejoin="round"/><path d="M23 13 L10 33 M25 13 L38 33" stroke="#e6e0d0" stroke-width="1.6" stroke-linecap="round"/><circle cx="24" cy="15" r="2.4" fill="#b3261e" stroke="#1c0e05" stroke-width=".8"/></g><path d="M8 14 C14 6 34 6 40 14" stroke="#ffe9c2" stroke-width="2" fill="none" stroke-dasharray="3 3" stroke-linecap="round"/><path d="M40 14 L35 13 M40 14 L39 9" stroke="#ffe9c2" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'hunters-net': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M6 10 L42 10 L40 40 L8 40 Z" fill="none" stroke="#6b4a2a" stroke-width="2.6" stroke-linejoin="round"/></g><path d="M6 10 L40 40 M42 10 L8 40 M16 10 L26 40 M32 10 L22 40 M6 25 H42" stroke="#b98a58" stroke-width="1.6" stroke-linecap="round"/><circle cx="24" cy="25" r="2.6" fill="#3b2814"/><circle cx="14" cy="17" r="2" fill="#3b2814"/><circle cx="34" cy="17" r="2" fill="#3b2814"/><circle cx="14" cy="33" r="2" fill="#3b2814"/><circle cx="34" cy="33" r="2" fill="#3b2814"/>`,
  ),
  'spear-throw': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M4 42 L38 8" stroke="#2a1608" stroke-width="4.2" stroke-linecap="round"/><path d="M4 42 L38 8" stroke="#b9824a" stroke-width="2.2" stroke-linecap="round"/><path d="M36 6 L46 2 L42 12 Z" fill="#dfe3ea" stroke="#2a1608" stroke-width="1.4" stroke-linejoin="round"/></g><path d="M6 34 L14 26 M10 40 L18 32" stroke="#ffe9c2" stroke-width="2" stroke-linecap="round" opacity=".7"/>`,
  ),
  'heavy-club': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M10 42 L30 18" stroke="#2a1608" stroke-width="5" stroke-linecap="round"/><path d="M10 42 L30 18" stroke="#8a5a30" stroke-width="3" stroke-linecap="round"/><path d="M26 22 C26 10 36 4 42 8 C46 14 42 24 34 28 Z" fill="#8a5a30" stroke="#2a1608" stroke-width="1.8" stroke-linejoin="round"/></g><path d="M30 12 L34 16 M36 10 L38 16" stroke="#3b2814" stroke-width="1.6" stroke-linecap="round"/><path d="M6 14 L12 18 M4 24 L12 24" stroke="#ffe9c2" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'tribal-spear-warriors': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M8 42 L36 8 M40 42 L12 8" stroke="#2a1608" stroke-width="4.6" stroke-linecap="round"/><path d="M8 42 L36 8 M40 42 L12 8" stroke="#8a5a30" stroke-width="2.4" stroke-linecap="round"/><path d="M36 8 L44 3 L41 13 Z M12 8 L4 3 L7 13 Z" fill="#9a958c" stroke="#2a1608" stroke-width="1.6" stroke-linejoin="round"/><circle cx="24" cy="33" r="7" fill="#a9703f" stroke="#2a1608" stroke-width="1.8"/></g><path d="M17 31 Q24 27 31 31" stroke="#c4281f" stroke-width="3" fill="none"/><path d="M24 27 L21 18 M26 28 L30 20" stroke="#f1e6d0" stroke-width="2.6" stroke-linecap="round"/>`,
  ),
  'call-of-the-ancients': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M6 34 C6 22 14 16 24 16 C34 16 42 22 42 34 L42 40 L34 40 L34 34 L16 34 L16 40 L6 40 Z" fill="#4a3020" stroke="#1f1208" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 18 C2 16 2 8 8 6 M40 18 C46 16 46 8 40 6" fill="none" stroke="#f1e6d0" stroke-width="3" stroke-linecap="round"/></g><circle cx="16" cy="25" r="2" fill="#ffd27a"/><path d="M14 20 C20 14 28 14 34 20" stroke="#8a6140" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  ),
  'kahrok-club': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M8 40 L28 20" stroke="#2a1608" stroke-width="4.6" stroke-linecap="round"/><path d="M8 40 L28 20" stroke="#8a5a30" stroke-width="2.6" stroke-linecap="round"/><path d="M24 24 C24 12 34 8 40 12 C44 18 40 26 32 30 Z" fill="#8a5a30" stroke="#2a1608" stroke-width="1.8" stroke-linejoin="round"/></g>`,
  ),
  'kahrok-smash': icon(
    'plains',
    rays(24, 24, 14, '#ffe9c2', 0.18),
    `<g filter="url(#ds)"><path d="M8 44 L24 16" stroke="#2a1608" stroke-width="5" stroke-linecap="round"/><path d="M8 44 L24 16" stroke="#8a5a30" stroke-width="3" stroke-linecap="round"/><path d="M18 18 C16 6 28 0 36 4 C42 10 38 22 28 26 Z" fill="#8a5a30" stroke="#2a1608" stroke-width="1.8" stroke-linejoin="round"/></g><path d="M34 34 L44 40 M30 40 L36 46 M40 28 L47 30" stroke="#ffd27a" stroke-width="2.2" stroke-linecap="round"/>`,
  ),
  // ---- Dr. Puncture (21/12/2026): clinic teal, white and a red pressure point.
  'nerve-pin': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><path d="M8 40 L38 10" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 40 L38 10" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/></g><circle cx="38" cy="10" r="4.2" fill="#ff5c6a" stroke="#5a0f1a" stroke-width="1.2"/><path d="M14 40 L22 30" stroke="#7fe0c8" stroke-width="1.6" stroke-dasharray="2 3" stroke-linecap="round"/>`,
  ),
  'dead-arm': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><path d="M6 30 C14 26 22 28 30 24 L36 30 C28 36 16 36 6 38 Z" fill="#cfc2b2" stroke="#0f3d3a" stroke-width="1.6"/></g><path d="M40 8 L30 24" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M40 8 L30 24" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 20 L12 14 M14 18 L19 12" stroke="#9aa6b2" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'forced-reflex': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><path d="M10 12 C14 22 14 28 10 36" stroke="#eadfd2" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M10 36 C20 34 28 36 38 40" stroke="#eadfd2" stroke-width="6" fill="none" stroke-linecap="round"/></g><path d="M40 16 L16 30" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M40 16 L16 30" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M30 8 L34 4 M36 12 L42 10 M28 14 L30 8" stroke="#ffe27a" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'critical-point': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="12" r="5" fill="#eadfd2" stroke="#0f3d3a" stroke-width="1.4"/><path d="M15 40 C15 24 19 19 24 19 C29 19 33 24 33 40 Z" fill="#eef2f4" stroke="#0f3d3a" stroke-width="1.6"/></g><path d="M40 40 L25 26" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M40 40 L25 26" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><circle cx="24" cy="25" r="3.4" fill="#ff3d5a" stroke="#fff" stroke-width="1.2"/><circle cx="24" cy="25" r="7.5" fill="none" stroke="#ff3d5a" stroke-width="1.2" opacity=".7"/>`,
  ),
  'needle-fan': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><path d="M8 40 L40 8" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 40 L40 8" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 40 L42 18" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 40 L42 18" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 40 L42 30" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 40 L42 30" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 40 L34 4" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 40 L34 4" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 40 L42 40" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 40 L42 40" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/></g>`,
  ),
  'critical-intervention': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="12" r="5" fill="#eadfd2" stroke="#0f3d3a" stroke-width="1.4"/><path d="M15 40 C15 24 19 19 24 19 C29 19 33 24 33 40 Z" fill="#eef2f4" stroke="#0f3d3a" stroke-width="1.6"/></g><path d="M6 30 L22 24" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M6 30 L22 24" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M42 30 L26 24" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M42 30 L26 24" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M8 14 L21 20" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M8 14 L21 20" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M40 14 L27 20" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M40 14 L27 20" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><path d="M24 44 L24 30" stroke="#0f3d3a" stroke-width="3.6" stroke-linecap="round"/><path d="M24 44 L24 30" stroke="#eef6f6" stroke-width="1.8" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#ff3d5a" stroke="#fff" stroke-width="1.2"/>`,
  ),
  'shadow-veil': icon(
    'umbra',
    rays(38, 22, 12, '#d9ccf2', 0.16),
    `${wisp('M3 16 C12 10 18 20 28 15', 4)}${wisp('M2 26 C12 20 20 30 30 23', 6)}${wisp('M5 36 C13 31 20 38 29 31', 4)}${ninja(34, 23, 0.95, 'M0 -3 L-1 6 L5 14 M-1 6 L-9 12 M0 -1 L9 1 M0 -1 L-8 3')}`,
  ),
  'shadow-jutsu': icon(
    'umbra',
    rays(24, 26, 16, '#d9ccf2', 0.16),
    `${ninja(11, 26, 0.72, 'M0 -3 L1 6 L-5 15 M1 6 L6 14 M0 -1 L10 -3 M0 -1 L-6 4', 0.85)}${ninja(37, 26, 0.72, 'M0 -3 L-1 6 L-6 14 M-1 6 L5 15 M0 -1 L-10 -4 M0 -1 L6 4', 0.85)}${ninja(24, 22, 1.05, 'M0 -3 L0 7 L-7 16 M0 7 L7 16 M0 -1 L-7 4 L0 2 M0 -1 L7 4 L0 2')}`,
  ),
  'shadow-substitution': icon(
    'umbra',
    rays(16, 24, 12, '#d9ccf2', 0.14),
    `<g opacity=".95" filter="url(#ds)"><path d="M10 42 L12 24 C9 22 9 10 17 10 C25 10 25 22 22 24 L25 42 Z" fill="url(#sh)" stroke="#07070c" stroke-width="1.6"/><path d="M12 15 C15 13 20 13 22.5 15" stroke="#8f74c8" stroke-width="1.6" fill="none"/><path d="M17 24 L14 31 L19 34 L16 42 M22 28 L19 34" stroke="#c9b6f0" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>${wisp('M24 14 C29 8 34 10 37 15', 2.6)}${ninja(37, 28, 0.72, 'M0 -3 L-1 5 L-6 13 M-1 5 L6 12 M0 -1 L-8 2 M0 -1 L7 3')}`,
  ),
  'shadow-orb': icon(
    'umbra',
    rays(24, 24, 16, '#d9ccf2', 0.2),
    `${wisp('M6 34 C8 14 26 6 38 12', 3.4)}${wisp('M42 14 C41 34 24 43 10 37', 3.4)}<g filter="url(#ds)"><circle cx="24" cy="24" r="11.5" fill="#07060c" stroke="#8f74c8" stroke-width="2.2"/><path d="M16 24 C17 17 25 15 30 19 M32 25 C30 31 23 33 18 30" stroke="#6d55a6" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#efe8ff"/></g>`,
  ),
  'shadow-zone': icon(
    'umbra',
    rays(24, 26, 12, '#d9ccf2', 0.12),
    `<g filter="url(#ds)"><path d="M4 35 C4 12 44 12 44 35 Z" fill="#0b0912" stroke="#6d55a6" stroke-width="2"/><ellipse cx="24" cy="35" rx="20" ry="7" fill="#17121f" stroke="#8f74c8" stroke-width="1.8"/></g>${wisp('M9 33 C15 26 18 35 25 29 C31 24 34 32 40 28', 2.6)}<path d="M18 22 L22.5 24.2 M30 22 L25.5 24.2" stroke="#efe8ff" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'shadow-storm': icon(
    'umbra',
    rays(24, 24, 14, '#d9ccf2', 0.14),
    `<g filter="url(#ds)"><path d="M3 9 C10 5 20 5 25 9 C24 20 17 26 16 43 C12 30 5 22 3 9 Z" fill="#0b0912" stroke="#6d55a6" stroke-width="1.6"/><path d="M27 14 C32 11 41 11 45 14 C44 23 39 28 38 42 C34 32 29 25 27 14 Z" fill="#0b0912" stroke="#6d55a6" stroke-width="1.6"/></g><path d="M5 12 C11 15 19 15 24 11 M7 19 C12 22 18 21 21 18 M10 26 C13 28 17 27 18.5 25 M29 17 C33 20 40 20 44 16 M31 24 C34 26 39 26 41 23 M34 31 C36 32 38 32 39.5 30" stroke="#b9a4e6" stroke-width="1.7" fill="none" stroke-linecap="round"/>`,
  ),
  'shadow-step-feint': icon(
    'umbra',
    rays(24, 24, 12, '#d9ccf2', 0.14),
    `${ninja(13, 22, 0.8, 'M0 -3 L-2 6 L-8 13 M-2 6 L5 13 M0 -1 L8 1 M0 -1 L-8 -6', 0.28)}${ninja(23, 22, 0.86, 'M0 -3 L-2 6 L-8 13 M-2 6 L5 13 M0 -1 L8 1 M0 -1 L-8 -6', 0.5)}${ninja(33, 22, 0.95, 'M0 -3 L-2 6 L-9 13 M-2 6 L5 14 M0 -1 L9 1 M0 -1 L-8 -7')}<path d="M4 41 H36" stroke="#c9b6f0" stroke-width="1.8" stroke-dasharray="5 4" stroke-linecap="round" opacity=".8"/>`,
  ),
  'shadow-impale': icon(
    'umbra',
    rays(24, 34, 14, '#d9ccf2', 0.16),
    `<ellipse cx="24" cy="39" rx="20" ry="6" fill="#0b0912" stroke="#6d55a6" stroke-width="1.6"/><g filter="url(#ds)" stroke="#07070c" stroke-width="1.4" stroke-linejoin="round"><path d="M8 38 L7 20 L15 38 Z" fill="#2a2140"/><path d="M40 38 L42 21 L32 38 Z" fill="#2a2140"/><path d="M14 40 L15 14 L23 40 Z" fill="#3a2a5c"/><path d="M18 41 L27 3 L34 41 Z" fill="#4a3872"/></g><path d="M27 5 L25 40 M15.4 16 L17.5 39 M41.6 23 L36 37" stroke="#c9b6f0" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>`,
  ),
  'shadow-realm': icon(
    'umbra',
    rays(24, 32, 18, '#d9ccf2', 0.2),
    `<g filter="url(#ds)"><path d="M0 30 C8 20 13 31 20 22 C27 13 34 27 48 17 V48 H0 Z" fill="#0b0912" stroke="#8f74c8" stroke-width="2"/></g>${wisp('M3 40 C13 32 20 43 30 35 C36 31 41 37 46 33', 3)}${ninja(24, 25, 0.9, 'M0 -3 L-4 7 L5 9 L4 15 M-4 7 L-9 14 M-1 0 L7 8 L9 14 M-1 0 L-9 4')}`,
  ),
  'zanei-combo': icon(
    'umbra',
    rays(30, 24, 14, '#d9ccf2', 0.16),
    `${wisp('M3 33 C10 22 14 32 21 26', 4)}<g filter="url(#ds)"><path d="M4 28 L24 24" stroke="#07070c" stroke-width="13" stroke-linecap="round"/><path d="M4 28 L22 24.4" stroke="#d8c8a2" stroke-width="10" stroke-linecap="round"/><path d="M7 22 L10 33 M13 21 L16 32 M19 20 L22 31" stroke="#9c8a62" stroke-width="1.6"/></g>${fist(32, 23, 0.95, '#3b3f52', '#07070c')}`,
  ),
  'zanei-heavy': icon(
    'umbra',
    rays(26, 22, 14, '#d9ccf2', 0.16),
    `${wisp('M8 38 C2 20 16 4 34 8 C42 10 45 18 43 26', 4.4)}<g filter="url(#ds)"><path d="M10 40 L24 28 L40 30" stroke="#07070c" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 40 L24 28 L30 28.8" stroke="#3b3f52" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 28.4 L39 30" stroke="#7a5230" stroke-width="8.4" stroke-linecap="round"/><path d="M29 24.6 L30 32.6 M34 25.2 L35 33.4" stroke="#c99a62" stroke-width="1.5"/></g>`,
  ),
  'infinite-drop': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="24" cy="10" rx="13" ry="4.5" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="24" cy="10" rx="7.2" ry="2.5" fill="none" stroke="#1668ff" stroke-width="1.4"/><circle cx="24" cy="17" r="2.6" fill="#eaffff"/><path d="M24 20 v7 M24 27 l-3 5 M24 27 l3 5 M20 22 l8 0" stroke="#eaffff" stroke-width="2.2" stroke-linecap="round" fill="none"/><ellipse cx="24" cy="39" rx="13" ry="4.5" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="24" cy="39" rx="7.2" ry="2.5" fill="none" stroke="#1668ff" stroke-width="1.4"/></g>`,
  ),
  'dimensional-return': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="24" cy="36" rx="15" ry="6" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="24" cy="36" rx="8.2" ry="3.3" fill="none" stroke="#1668ff" stroke-width="1.4"/><circle cx="24" cy="11" r="2.6" fill="#eaffff"/><path d="M24 14 v7 M24 21 l-3 5 M24 21 l3 5 M20 16 l8 0" stroke="#eaffff" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M36 16 C40 24 36 30 30 33" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M36 33 L30 33 L31 27" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  ),
  'reverse-dimension': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="12" cy="24" rx="7" ry="14" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="12" cy="24" rx="3.9" ry="7.7" fill="none" stroke="#1668ff" stroke-width="1.4"/><ellipse cx="36" cy="24" rx="7" ry="14" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="36" cy="24" rx="3.9" ry="7.7" fill="none" stroke="#1668ff" stroke-width="1.4"/><circle cx="27" cy="24" r="4.6" fill="#1b6fd8" stroke="#eaffff" stroke-width="1.6"/><path d="M14 24 L22 24" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M19 20 L23 24 L19 28" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  ),
  'dimensional-kick': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="36" cy="24" rx="7" ry="14" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="36" cy="24" rx="3.9" ry="7.7" fill="none" stroke="#1668ff" stroke-width="1.4"/><path d="M8 14 L18 26 L32 24" stroke="#eaffff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 24 L33 18" stroke="#eaffff" stroke-width="4" stroke-linecap="round"/></g>`,
  ),
  'dimensional-reflect': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="16" cy="26" rx="6" ry="13" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="16" cy="26" rx="3.3" ry="7.2" fill="none" stroke="#1668ff" stroke-width="1.4"/><ellipse cx="32" cy="16" rx="9" ry="6" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="32" cy="16" rx="5.0" ry="3.3" fill="none" stroke="#1668ff" stroke-width="1.4"/><path d="M3 26 L13 26" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M9 22 L13 26 L9 30" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 16 L43 30" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M43 24 L43 30 L37 30" stroke="#eaffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  ),
  'rift-emergence': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="24" cy="38" rx="15" ry="6" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="24" cy="38" rx="8" ry="3.2" fill="none" stroke="#1668ff" stroke-width="1.4"/><path d="M24 38 V22" stroke="#eaffff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M24 24 L30 16 L31 8 M24 25 L17 29" stroke="#eaffff" stroke-width="2.8" stroke-linecap="round" fill="none"/><circle cx="21" cy="17" r="3.6" fill="#1b6fd8" stroke="#eaffff" stroke-width="1.6"/><circle cx="31" cy="7" r="3" fill="#eaffff"/></g>`,
  ),
  'rift-jab': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="34" cy="24" rx="8" ry="14" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="34" cy="24" rx="4.4" ry="7.7" fill="none" stroke="#1668ff" stroke-width="1.4"/><path d="M8 28 L28 24" stroke="#eaffff" stroke-width="4" stroke-linecap="round"/><circle cx="31" cy="24" r="4.6" fill="#1b6fd8" stroke="#eaffff" stroke-width="1.6"/></g>`,
  ),
  'rift-heavy': icon(
    'rift',
    rays(24, 24, 14, '#22e6ff', 0.18),
    `<g filter="url(#ds)"><ellipse cx="24" cy="12" rx="14" ry="6" fill="#04204f" stroke="#22e6ff" stroke-width="2.6"/><ellipse cx="24" cy="12" rx="7.7" ry="3.3" fill="none" stroke="#1668ff" stroke-width="1.4"/><path d="M24 14 L24 32" stroke="#eaffff" stroke-width="6" stroke-linecap="round"/><circle cx="24" cy="36" r="4.6" fill="#1b6fd8" stroke="#eaffff" stroke-width="1.6"/></g>`,
  ),
  'arcane-bolt': icon(
    'magic',
    rays(24, 24, 16, '#8cc8ff', 0.22),
    `<g filter="url(#ds)"><path d="M6 36 C12 31 18 31 24 33 L26 39 C18 42 10 42 6 36 Z" fill="#141a33" stroke="#d9ac4a" stroke-width="1.6"/><path d="M12 28 L28 18 M16 34 L32 24" stroke="#8cc8ff" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="33" cy="16" r="9" fill="#2f6bff" stroke="#f0f8ff" stroke-width="1.4"/><circle cx="30.3" cy="13.3" r="2.7" fill="#ffffff"/></g>`,
  ),
  'triple-orb': icon(
    'magic',
    rays(24, 24, 16, '#d3a8ff', 0.22),
    `<g filter="url(#ds)"><circle cx="13" cy="33" r="6" fill="#8a46e8" stroke="#fbf2ff" stroke-width="1.4"/><circle cx="11.2" cy="31.2" r="1.8" fill="#ffffff"/><circle cx="24" cy="23" r="7" fill="#8a46e8" stroke="#fbf2ff" stroke-width="1.4"/><circle cx="21.9" cy="20.9" r="2.1" fill="#ffffff"/><circle cx="36" cy="12" r="8" fill="#8a46e8" stroke="#fbf2ff" stroke-width="1.4"/><circle cx="33.6" cy="9.6" r="2.4" fill="#ffffff"/></g>`,
  ),
  'charged-cataclysm': icon(
    'magic',
    rays(24, 24, 16, '#ffa8d0', 0.22),
    `<g filter="url(#ds)"><circle cx="24" cy="23" r="13" fill="#e04a8c" stroke="#fff0f7" stroke-width="1.4"/><circle cx="20.1" cy="19.1" r="3.9" fill="#ffffff"/><path d="M6 40 C10 32 14 30 16 30 M42 40 C38 32 34 30 32 30 M8 8 L15 14 M40 8 L33 14" stroke="#ffa8d0" stroke-width="3" stroke-linecap="round" fill="none"/></g>`,
  ),
  'mystic-barrage': icon(
    'magic',
    rays(24, 24, 16, '#ffdc7a', 0.22),
    `<g filter="url(#ds)"><path d="M6 36 C12 31 18 31 24 33 L26 39 C18 42 10 42 6 36 Z" fill="#141a33" stroke="#d9ac4a" stroke-width="1.6"/><circle cx="16" cy="22" r="3.4" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="15.0" cy="21.0" r="1.0" fill="#ffffff"/><circle cx="26" cy="26" r="3.4" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="25.0" cy="25.0" r="1.0" fill="#ffffff"/><circle cx="24" cy="14" r="3.4" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="23.0" cy="13.0" r="1.0" fill="#ffffff"/><circle cx="34" cy="19" r="3.4" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="33.0" cy="18.0" r="1.0" fill="#ffffff"/><circle cx="33" cy="32" r="3.4" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="32.0" cy="31.0" r="1.0" fill="#ffffff"/><circle cx="40" cy="9" r="3.4" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="39.0" cy="8.0" r="1.0" fill="#ffffff"/></g>`,
  ),
  'arcane-rift': icon(
    'magic',
    rays(24, 24, 16, '#7ff5e4', 0.22),
    `<g filter="url(#ds)"><ellipse cx="15" cy="24" rx="8" ry="15" fill="#04403f" stroke="#7ff5e4" stroke-width="2.6"/><ellipse cx="15" cy="24" rx="4" ry="9" fill="none" stroke="#e0b552" stroke-width="1.4"/><path d="M16 24 L44 24" stroke="#14b8a6" stroke-width="10" stroke-linecap="round"/><path d="M16 24 L44 24" stroke="#effffc" stroke-width="4" stroke-linecap="round"/></g>`,
  ),
  'celestial-annihilation': icon(
    'magic',
    rays(24, 24, 16, '#fffbe8', 0.22),
    `<g filter="url(#ds)"><circle cx="24" cy="18" r="15" fill="none" stroke="#ffdc7a" stroke-width="1.6" stroke-dasharray="3 3"/><circle cx="24" cy="18" r="10" fill="#e8a524" stroke="#fffbe8" stroke-width="1.4"/><circle cx="21.0" cy="15.0" r="3.0" fill="#ffffff"/><path d="M14 42 L19 31 M34 42 L29 31" stroke="#141a33" stroke-width="4.4" stroke-linecap="round"/><path d="M14 42 L19 31 M34 42 L29 31" stroke="#8cc8ff" stroke-width="2" stroke-linecap="round"/></g>`,
  ),
  'sorcerer-palm': icon(
    'magic',
    rays(24, 24, 16, '#8cc8ff', 0.22),
    `<g filter="url(#ds)"><path d="M6 36 C12 31 18 31 24 33 L26 39 C18 42 10 42 6 36 Z" fill="#141a33" stroke="#d9ac4a" stroke-width="1.6"/><path d="M28 34 C34 32 40 28 42 22" stroke="#141a33" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="34" cy="18" r="4" fill="#2f6bff" stroke="#f0f8ff" stroke-width="1.4"/><circle cx="32.8" cy="16.8" r="1.2" fill="#ffffff"/></g>`,
  ),
  'sorcerer-impulse': icon(
    'magic',
    rays(24, 24, 16, '#d3a8ff', 0.22),
    `<g filter="url(#ds)"><path d="M6 36 C12 31 18 31 24 33 L26 39 C18 42 10 42 6 36 Z" fill="#141a33" stroke="#d9ac4a" stroke-width="1.6"/><path d="M26 32 L38 22" stroke="#141a33" stroke-width="6" stroke-linecap="round"/><path d="M36 8 A18 18 0 0 1 44 30 M32 13 A12 12 0 0 1 39 27" stroke="#d3a8ff" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>`,
  ),
  'cane-tap': icon(
    'earth',
    '',
    `<g filter="url(#ds)" fill="none" stroke-linecap="round"><path d="M12 40 L32 16 C36 11 42 14 40 20" stroke="#1c1208" stroke-width="6"/><path d="M12 40 L32 16 C36 11 42 14 40 20" stroke="#a9743c" stroke-width="3.4"/><path d="M8 30 L14 33 M11 24 L16 29" stroke="#f2ead8" stroke-width="2"/></g>`,
  ),
  'cane-chop': icon(
    'earth',
    rays(24, 34, 14, '#f2ead8', 0.2),
    `<g filter="url(#ds)" fill="none" stroke-linecap="round"><path d="M36 8 C28 14 20 24 16 34" stroke="#1c1208" stroke-width="6"/><path d="M36 8 C28 14 20 24 16 34" stroke="#a9743c" stroke-width="3.4"/><path d="M6 40 L42 40 M12 36 L8 31 M22 36 L24 30" stroke="#f2ead8" stroke-width="2.4"/></g>`,
  ),
  'primal-leap': icon(
    'fire',
    rays(24, 36, 16, '#ff8a70', 0.25),
    `<g filter="url(#ds)"><path d="M10 30 C8 18 16 12 24 12 C32 12 40 18 38 30 L34 30 L33 22 L29 27 L19 27 L15 22 L14 30 Z" fill="#2b2a31" stroke="#0b0a10" stroke-width="1.6"/><circle cx="24" cy="17" r="6" fill="#3a3942" stroke="#0b0a10" stroke-width="1.4"/><circle cx="22" cy="17" r="1.3" fill="#ff5a4a"/><circle cx="26" cy="17" r="1.3" fill="#ff5a4a"/><path d="M6 38 L18 34 L24 40 L30 34 L42 38" stroke="#ffd0c0" stroke-width="2.6" fill="none"/></g>`,
  ),
  'predator-pounce': icon(
    'magic',
    rays(24, 24, 14, '#c79bff', 0.2),
    `<g filter="url(#ds)"><path d="M10 14 L17 17 C21 15 27 15 31 17 L38 14 L36 24 C38 32 30 39 24 39 C18 39 10 32 12 24 Z" fill="#1b1822" stroke="#c79bff" stroke-width="1.4"/><path d="M16 24 L22 26 M32 24 L26 26" stroke="#e8d8ff" stroke-width="2.4" stroke-linecap="round"/><path d="M19 33 L21 37 L23 33 M25 33 L27 37 L29 33" fill="#fff"/></g>`,
  ),
  'chop-and-roll': icon(
    'clinic',
    rays(24, 24, 14, '#9ae6a8', 0.2),
    `<g filter="url(#ds)"><path d="M6 22 C16 12 30 12 42 18 L40 23 L36 21 L33 26 L29 21 L25 26 L21 21 L17 26 L13 22 Z" fill="#35523f" stroke="#10210f" stroke-width="1.4"/><path d="M8 32 L13 29 L17 33 L21 29 L25 33 L29 29 L33 33 L37 29 L40 32 C30 40 18 40 8 32 Z" fill="#b4b88a" stroke="#10210f" stroke-width="1.4"/><circle cx="32" cy="16" r="2" fill="#d8ff6a"/></g>`,
  ),
  'falcon-dive': icon(
    'earth',
    rays(24, 20, 14, '#ffd75a', 0.22),
    `<g filter="url(#ds)"><path d="M24 30 C16 26 8 18 4 8 C14 12 20 14 24 20 C28 14 34 12 44 8 C40 18 32 26 24 30 Z" fill="#3b2a1c" stroke="#ffd75a" stroke-width="1.4"/><circle cx="24" cy="30" r="5" fill="#efe6d2"/><path d="M22 33 L24 40 L26 33 Z" fill="#f2b632" stroke="#5a3a05" stroke-width="1"/></g>`,
  ),
  'bear-maul': icon(
    'earth',
    rays(24, 26, 16, '#ffb066', 0.22),
    `<g filter="url(#ds)"><ellipse cx="24" cy="30" rx="12" ry="10" fill="#503525" stroke="#1d1008" stroke-width="1.6"/><circle cx="12" cy="18" r="4.4" fill="#503525"/><circle cx="20" cy="13" r="4.4" fill="#503525"/><circle cx="29" cy="13" r="4.4" fill="#503525"/><circle cx="37" cy="18" r="4.4" fill="#503525"/><path d="M11 13 L9 7 M20 8 L19 2 M29 8 L30 2 M38 13 L40 7" stroke="#e8dcc0" stroke-width="2.4" stroke-linecap="round"/></g>`,
  ),
  fistCrush: icon(
    'fire',
    rays(24, 24, 16, '#ff8a70', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M12 6 L15 20 M36 6 L33 20" stroke="#ffb7a4" stroke-width="3"/><rect x="8" y="17" width="14" height="13" rx="5" fill="#34323c" stroke="#0b0a10" stroke-width="1.6"/><rect x="26" y="17" width="14" height="13" rx="5" fill="#34323c" stroke="#0b0a10" stroke-width="1.6"/><path d="M11 30 V25 M15 30 V25 M19 30 V25 M29 30 V25 M33 30 V25 M37 30 V25" stroke="#0b0a10" stroke-width="1.2"/><path d="M4 41 L13 35 L19 41 L24 35 L29 41 L35 35 L44 41" stroke="#ffd0c0" stroke-width="2.6"/></g>`,
  ),
  primalCrash: icon(
    'fire',
    rays(24, 24, 16, '#ff8a70', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M7 34 C9 14 26 6 36 22" stroke="#ffb7a4" stroke-width="2.4" stroke-dasharray="4 4"/><path d="M29 20 L37 25 L40 16" stroke="#ffd0c0" stroke-width="3"/><circle cx="35" cy="32" r="6" fill="#34323c" stroke="#0b0a10" stroke-width="1.6"/><path d="M25 41 L45 41 M28 36 L23 32 M42 36 L46 31" stroke="#ffd0c0" stroke-width="2.4"/></g>`,
  ),
  haymaker: icon(
    'fire',
    rays(24, 24, 16, '#ff8a70', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M6 32 C10 10 32 6 40 18" stroke="#ffb7a4" stroke-width="6" opacity="0.55"/><path d="M8 38 C16 20 26 16 32 18" stroke="#2b2a31" stroke-width="8"/><rect x="28" y="12" width="15" height="14" rx="5" fill="#3f3d49" stroke="#0b0a10" stroke-width="1.6"/><path d="M43 30 L46 36 M37 31 L38 39 M31 31 L28 38" stroke="#ffd0c0" stroke-width="2.4"/></g>`,
  ),
  predatorRush: icon(
    'magic',
    rays(24, 24, 16, '#c79bff', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M4 34 H20 M4 27 H15 M4 41 H14" stroke="#c79bff" stroke-width="2"/><path d="M20 10 C25 18 26 26 22 36 M28 8 C34 17 35 27 30 38 M36 10 C42 18 43 27 39 36" stroke="#f4ecff" stroke-width="3.4"/></g>`,
  ),
  rendingClaws: icon(
    'magic',
    rays(24, 24, 16, '#c79bff', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M10 8 L24 38 M18 6 L31 36 M26 6 L38 32" stroke="#f4ecff" stroke-width="3"/><path d="M38 10 L12 34 M41 18 L20 40" stroke="#9a5fe8" stroke-width="3"/></g>`,
  ),
  huntersLeap: icon(
    'magic',
    rays(24, 24, 16, '#c79bff', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M6 36 C12 4 36 4 42 30" stroke="#c79bff" stroke-width="2.6" stroke-dasharray="5 4"/><path d="M36 26 L42 34 L46 25" stroke="#c79bff" stroke-width="2.6"/><path d="M17 18 L21 32 M24 16 L26 32 M31 18 L31 31" stroke="#f4ecff" stroke-width="3.4"/></g>`,
  ),
  deathRoll: icon(
    'clinic',
    rays(24, 24, 16, '#9ae6a8', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M39 14 A17 17 0 1 0 41 28" stroke="#9ae6a8" stroke-width="3"/><path d="M33 13 L40 15 L42 7" stroke="#9ae6a8" stroke-width="3"/><path d="M12 22 L36 19 L34 23 L30 21 L27 25 L23 21 L20 25 L16 22 Z M12 27 L36 30 L33 27 L29 30 L26 26 L22 30 L19 26 L15 29 Z" fill="#3c5e48" stroke="#0e1d10" stroke-width="1.4"/></g>`,
  ),
  tailSweep: icon(
    'clinic',
    rays(24, 24, 16, '#9ae6a8', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M8 40 C6 16 28 6 42 16" stroke="#0e1d10" stroke-width="9"/><path d="M8 40 C6 16 28 6 42 16" stroke="#3c5e48" stroke-width="6"/><path d="M8 27 L2 25 M11 19 L6 14 M18 13 L15 6 M26 10 L26 3" stroke="#9ae6a8" stroke-width="2.4"/><path d="M20 38 C22 28 30 23 40 26" stroke="#eefff0" stroke-width="2" stroke-dasharray="4 4"/></g>`,
  ),
  predatorLunge: icon(
    'clinic',
    rays(24, 24, 16, '#9ae6a8', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M3 20 H12 M3 27 H10 M3 34 H12" stroke="#9ae6a8" stroke-width="2.2"/><path d="M13 20 L42 11 L44 17 L39 16 L36 21 L32 18 L28 23 L24 20 L16 25 Z M13 30 L42 39 L44 33 L39 34 L36 29 L32 32 L28 28 L24 31 L16 26 Z" fill="#3c5e48" stroke="#0e1d10" stroke-width="1.5"/></g>`,
  ),
  wingBlast: icon(
    'earth',
    rays(24, 24, 16, '#ffd75a', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M4 38 C4 20 10 10 22 6 C20 12 21 15 24 18 C19 19 18 22 19 26 C14 26 12 30 12 34 Z" fill="#4a3524" stroke="#ffd75a" stroke-width="1.4"/><path d="M26 16 C34 12 40 14 40 19 C40 23 35 23 34 20 M24 26 C36 24 44 26 44 31 C44 35 39 35 38 32 M20 36 H34" stroke="#fff8e0" stroke-width="2.6"/></g>`,
  ),
  aerialRake: icon(
    'earth',
    rays(24, 24, 16, '#ffd75a', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M24 5 V16 M24 16 C16 17 12 24 13 32 M24 16 C23 24 23 30 24 36 M24 16 C32 17 36 24 35 32" stroke="#5a3a05" stroke-width="6"/><path d="M24 5 V16 M24 16 C16 17 12 24 13 32 M24 16 C23 24 23 30 24 36 M24 16 C32 17 36 24 35 32" stroke="#f2b632" stroke-width="3.4"/><path d="M13 31 L16 39 M24 35 L24 44 M35 31 L32 39" stroke="#1c1208" stroke-width="3.2"/></g>`,
  ),
  skyReposition: icon(
    'earth',
    rays(24, 24, 16, '#ffd75a', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M8 40 C6 22 14 12 24 9 C38 6 42 22 34 36" stroke="#ffd75a" stroke-width="2.6" stroke-dasharray="5 4"/><path d="M28 32 L33 39 L39 32" stroke="#ffd75a" stroke-width="2.8"/><path d="M24 22 C19 19 14 15 12 9 C18 12 22 13 24 17 C26 13 30 12 36 9 C34 15 29 19 24 22 Z" fill="#4a3524" stroke="#fff8e0" stroke-width="1.4"/></g>`,
  ),
  crushingBite: icon(
    'earth',
    rays(24, 24, 16, '#ffb066', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M6 8 H42 V16 L38 25 L33 16 L28 22 L24 16 L20 22 L15 16 L10 25 L6 16 Z" fill="#fff4e4" stroke="#1d1008" stroke-width="1.6"/><path d="M6 41 H42 V34 L37 27 L32 34 L28 29 L24 34 L20 29 L16 34 L11 27 L6 34 Z" fill="#fff4e4" stroke="#1d1008" stroke-width="1.6"/></g>`,
  ),
  rampage: icon(
    'earth',
    rays(24, 24, 16, '#ffb066', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M3 16 H13 M2 24 H11 M3 32 H13" stroke="#ffb066" stroke-width="2.4"/><circle cx="20" cy="13" r="4" fill="#503525" stroke="#1d1008" stroke-width="1.4"/><circle cx="34" cy="11" r="4" fill="#503525" stroke="#1d1008" stroke-width="1.4"/><circle cx="28" cy="24" r="13" fill="#6a4731" stroke="#1d1008" stroke-width="1.6"/><ellipse cx="32" cy="29" rx="6.5" ry="5" fill="#a07a58" stroke="#1d1008" stroke-width="1.2"/><circle cx="35" cy="26.5" r="2" fill="#1d1008"/><path d="M23 19 L28 21 M37 18 L33 21" stroke="#1d1008" stroke-width="2.4"/></g>`,
  ),
  groundPound: icon(
    'earth',
    rays(24, 24, 16, '#ffb066', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><ellipse cx="15" cy="22" rx="8" ry="7" fill="#6a4731" stroke="#1d1008" stroke-width="1.6"/><ellipse cx="33" cy="22" rx="8" ry="7" fill="#6a4731" stroke="#1d1008" stroke-width="1.6"/><path d="M10 28 V33 M15 29 V34 M20 28 V33 M28 28 V33 M33 29 V34 M38 28 V33" stroke="#e8dcc0" stroke-width="2.4"/><path d="M15 4 V11 M33 4 V11" stroke="#ffb066" stroke-width="2.6"/><path d="M3 42 C12 35 36 35 45 42" stroke="#fff0e0" stroke-width="2.6"/></g>`,
  ),
  'form-end': icon(
    'magic',
    rays(24, 24, 16, '#d8d0c0', 0.2),
    `<g filter="url(#ds)" stroke-linecap="round" stroke-linejoin="round" fill="none"><circle cx="22" cy="12" r="6" fill="#cdb294" stroke="#1c1208" stroke-width="1.4"/><path d="M24 17 L23 28" stroke="#c9c6c4" stroke-width="3"/><path d="M17 19 C11 26 11 34 13 41 H29 C31 33 30 25 25 19 Z" fill="#e4e8ea" stroke="#1c1208" stroke-width="1.4"/><path d="M13 33 H30 L31 42 H12 Z" fill="#46315a" stroke="#1c1208" stroke-width="1.4"/><path d="M35 20 V43" stroke="#6b5a45" stroke-width="3.4"/><circle cx="35" cy="20" r="3.2" fill="#6b5a45"/><path d="M27 25 H35" stroke="#cdb294" stroke-width="3"/></g>`,
  ),
  'stolen-persona': icon(
    'magic',
    rays(24, 24, 18, '#d8d0c0', 0.2),
    `<g filter="url(#ds)"><circle cx="17" cy="16" r="6" fill="#5d5750" stroke="#f2ead8" stroke-width="1.4"/><path d="M17 22 C13 26 14 32 16 40 M17 26 L10 32 M10 30 L10 42" stroke="#d8d0c0" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="32" cy="14" r="6" fill="#14121c" stroke="#c79bff" stroke-width="1.4"/><path d="M32 20 L32 32 L27 40 M32 32 L37 40 M32 24 L40 28" stroke="#c79bff" stroke-width="3" fill="none" stroke-linecap="round"/></g>`,
  ),
  'puncture-poke': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><path d="M6 30 C10 26 16 26 22 28 L22 36 C14 38 8 38 6 30 Z" fill="#f1e7da" stroke="#0f3d3a" stroke-width="1.6"/></g><path d="M22 29 L42 22 M22 33 L42 28" stroke="#0f3d3a" stroke-width="4.6" stroke-linecap="round"/><path d="M22 29 L42 22 M22 33 L42 28" stroke="#f1e7da" stroke-width="2.6" stroke-linecap="round"/>`,
  ),
  'puncture-thrust': icon(
    'clinic',
    rays(24, 24, 14, '#d8fff4', 0.18),
    `<g filter="url(#ds)"><path d="M6 36 C10 30 18 28 26 30 L26 38 C16 42 8 42 6 36 Z" fill="#f1e7da" stroke="#0f3d3a" stroke-width="1.6"/></g><path d="M26 31 L44 16 M26 35 L44 22" stroke="#0f3d3a" stroke-width="4.6" stroke-linecap="round"/><path d="M26 31 L44 16 M26 35 L44 22" stroke="#f1e7da" stroke-width="2.6" stroke-linecap="round"/><path d="M36 6 L40 12 M44 8 L42 14" stroke="#7fe0c8" stroke-width="2" stroke-linecap="round"/>`,
  ),
  // ---- Aquaris (16/12/2026): deep blue water with cyan light.
  surf: icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><path d="M4 34 C12 22 22 30 28 20 C32 14 40 14 44 8 C42 20 38 30 28 36 C18 42 8 40 4 34 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.6" stroke-linejoin="round"/></g><path d="M10 36 C18 32 26 34 34 28" stroke="#e6fbff" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M36 38 L42 44 M30 42 L34 46" stroke="#bdf0ff" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'water-cannon': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><path d="M4 18 L30 22 L30 28 L4 32 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.6" stroke-linejoin="round"/></g><path d="M30 25 C36 22 40 24 46 20 M30 25 H47 M30 25 C36 28 40 27 46 31" stroke="#e6fbff" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="40" cy="14" r="2" fill="#bdf0ff"/><circle cx="44" cy="36" r="2" fill="#bdf0ff"/>`,
  ),
  'water-vortex': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="24" r="16" fill="none" stroke="#2ba4f2" stroke-width="5"/></g><path d="M24 12 C34 12 38 22 32 30 C28 34 20 34 17 28 C15 22 20 18 25 20" stroke="#e6fbff" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M8 24 H4 M44 24 H40" stroke="#bdf0ff" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'water-orb': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="24" r="13" fill="#2ba4f2" stroke="#04203f" stroke-width="1.8"/></g><path d="M16 24 C16 18 24 14 30 18 M20 30 C26 32 32 28 32 22" stroke="#e6fbff" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="19" cy="18" rx="3.4" ry="2" fill="#fff" opacity=".7"/><path d="M6 10 L10 15 M42 10 L38 15 M24 3 V8" stroke="#bdf0ff" stroke-width="2.2" stroke-linecap="round"/>`,
  ),
  'rising-currents': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><path d="M8 42 V22 Q8 12 14 12 Q20 12 20 22 V42 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.6"/><path d="M20 42 V16 Q20 6 27 6 Q34 6 34 16 V42 Z" fill="#5fc6ff" stroke="#04203f" stroke-width="1.6"/><path d="M34 42 V26 Q34 18 39 18 Q44 18 44 26 V42 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.6"/></g><path d="M4 44 H46" stroke="#e6fbff" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'oceans-wrath': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><path d="M2 40 C4 20 16 8 30 8 C40 8 44 16 42 22 C38 16 30 16 28 24 C26 32 34 36 46 36 L46 44 L2 44 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.8" stroke-linejoin="round"/></g><path d="M8 36 C14 28 22 24 30 26" stroke="#e6fbff" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M36 10 L40 4 M42 14 L47 10" stroke="#bdf0ff" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'aquaris-palm': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><path d="M10 30 C10 20 14 14 22 14 L30 18 L38 20 C40 24 36 28 30 28 L26 34 C20 38 12 38 10 30 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.6" stroke-linejoin="round"/></g><path d="M34 12 A12 12 0 0 1 44 22 M38 6 A18 18 0 0 1 48 20" stroke="#e6fbff" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  ),
  'aquaris-torrent': icon(
    'water',
    rays(24, 24, 14, '#bdf0ff', 0.18),
    `<g filter="url(#ds)"><path d="M6 20 H26 L30 26 L26 32 H6 Z" fill="#2ba4f2" stroke="#04203f" stroke-width="1.6" stroke-linejoin="round"/></g><path d="M30 26 H46 M30 22 L44 16 M30 30 L44 36" stroke="#e6fbff" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="26" r="3" fill="#bdf0ff"/>`,
  ),
  // ---- Crazella (11/12/2026): hot pink and rose light.
  heartbreaker: icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)"><path d="M8 40 L34 12" stroke="#5a0f2e" stroke-width="7" stroke-linecap="round"/><path d="M8 40 L34 12" stroke="#e9c28a" stroke-width="4.6" stroke-linecap="round"/><path d="M10 38 L18 29" stroke="#8a5a2a" stroke-width="4.8" stroke-linecap="round"/></g><g transform="translate(34 30) scale(0.9)"><path d="M0 8 C-14 -2 -10 -13 -4 -12 C-1 -12 0 -9 0 -8 C0 -9 1 -12 4 -12 C10 -13 14 -2 0 8 Z" fill="#ff5c9a" stroke="#5a0f2e" stroke-width="1.6" stroke-linejoin="round"/><path d="M-6 -8 C-8 -6 -8 -4 -7 -3" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/></g><path d="M30 34 L34 28 L32 24 L36 20" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  ),
  'sweet-kiss': icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g transform="translate(24 24) scale(1.7)"><path d="M0 8 C-14 -2 -10 -13 -4 -12 C-1 -12 0 -9 0 -8 C0 -9 1 -12 4 -12 C10 -13 14 -2 0 8 Z" fill="#ff5c9a" stroke="#5a0f2e" stroke-width="1.6" stroke-linejoin="round"/><path d="M-6 -8 C-8 -6 -8 -4 -7 -3" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/></g><path d="M10 8 L14 14 M38 8 L34 14" stroke="#5a0f2e" stroke-width="3" stroke-linecap="round"/><path d="M4 38 C12 34 16 36 18 34" stroke="#ffd0e2" stroke-width="2" fill="none" stroke-dasharray="2 3" stroke-linecap="round"/>`,
  ),
  'jealous-rage': icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="26" r="12" fill="#ff3d6a" stroke="#5a0f2e" stroke-width="1.8"/></g><path d="M15 18 L22 22 M33 18 L26 22" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M16 32 C20 28 28 28 32 32" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M10 8 L14 14 M38 8 L34 14 M24 3 V10" stroke="#ffd0e2" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  showstopper: icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)"><path d="M8 14 C8 10 14 10 18 16 L30 24 C34 26 38 26 42 25 L42 30 C36 32 28 32 22 28 L14 26 C10 24 8 20 8 14 Z" fill="#ff3d6a" stroke="#5a0f2e" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 16 L6 36 L9 36 L14 22 Z" fill="#e6e9f0" stroke="#5a0f2e" stroke-width="1.4" stroke-linejoin="round"/></g><path d="M30 8 A12 12 0 0 1 42 18 M34 4 A16 16 0 0 1 46 16" stroke="#ffd0e2" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M38 34 L42 40 M44 30 L47 34" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'flying-handbag': icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)" transform="rotate(-14 24 26)"><path d="M15 20 C15 8 33 8 33 20" stroke="#5a0f2e" stroke-width="2.6" fill="none"/><rect x="8" y="20" width="32" height="20" rx="4" fill="#ff5c9a" stroke="#5a0f2e" stroke-width="1.8"/><rect x="21" y="26" width="6" height="6" rx="1.4" fill="#ffd36a" stroke="#5a0f2e" stroke-width="1"/></g><path d="M32 8 L40 2 M35 12 L44 8 M40 14 L46 14" stroke="#e6e9f0" stroke-width="2" stroke-linecap="round"/><path d="M10 42 C12 46 14 46 14 42" stroke="#d1263a" stroke-width="2" fill="none"/>`,
  ),
  'ex-boyfriend': icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="13" r="6" fill="#cfd2dc" stroke="#2a1830" stroke-width="1.6"/><path d="M14 40 C14 24 18 21 24 21 C30 21 34 24 34 40 Z" fill="#8a8fa8" stroke="#2a1830" stroke-width="1.8"/></g><path d="M6 10 L10 16 M42 10 L38 16 M24 2 V6" stroke="#ffd0e2" stroke-width="2.4" stroke-linecap="round"/><text x="19" y="34" font-size="13" font-weight="800" fill="#ffd0e2">?</text>`,
  ),
  'crazella-pompoms': icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)"><circle cx="16" cy="22" r="9" fill="#ff6fa8" stroke="#5a0f2e" stroke-width="1.6"/><circle cx="33" cy="20" r="9" fill="#ffd0e2" stroke="#5a0f2e" stroke-width="1.6"/></g><path d="M10 18 L6 12 M16 14 V6 M22 18 L26 10 M30 14 L28 6 M37 14 L42 8 M40 22 L46 22" stroke="#fff0f6" stroke-width="2" stroke-linecap="round"/><path d="M16 31 L20 42 M33 29 L30 42" stroke="#5a0f2e" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'crazella-kick': icon(
    'love',
    rays(24, 24, 14, '#ffd0e2', 0.18),
    `<g filter="url(#ds)"><path d="M10 40 L24 30 L40 8" stroke="#5a0f2e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M10 40 L24 30 L40 8" stroke="#f2b6c8" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="40" cy="8" rx="4.6" ry="3" fill="#ff3d8b" stroke="#5a0f2e" stroke-width="1.4" transform="rotate(-48 40 8)"/></g><path d="M30 36 L40 38 M26 42 L38 44" stroke="#fff0f6" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  ),
  // ---------------- Inferno (fire) ----------------
  // Fireball: a molten sphere with a white-hot heart, its comet tail curling behind it.
  fireball: icon(
    'fire',
    rays(24, 24, 14, '#fff3c0', 0.18),
    `<path d="M4 33 C10 24 16 31 22 22 C19 33 27 36 33 26 L32 35 C22 43 9 42 4 33Z" fill="url(#fl)" filter="url(#gl)"/><circle cx="30" cy="22" r="11" fill="url(#fc)" stroke="#5a1003" stroke-width="1.4" filter="url(#gl)"/><ellipse cx="26.5" cy="17.5" rx="4" ry="2.6" fill="#fff" opacity=".75"/>`,
  ),
  // Flame Dash: a body of flame streaking forward into a burning arrowhead.
  'flame-dash': icon(
    'fire',
    rays(30, 24, 12, '#fff3c0', 0.14),
    `<path d="M3 24 C10 14 22 16 30 20 L30 28 C22 32 10 34 3 24 Z" fill="url(#fl)" filter="url(#gl)"/><path d="M8 24 C14 19 22 20 28 22.5" stroke="#fff6c8" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".85"/><path d="M27 10 L45 24 L27 38 L32 24 Z" fill="url(#fc)" stroke="#5a1003" stroke-width="1.6" stroke-linejoin="round" filter="url(#ds)"/>`,
  ),
  // Fire Beam: a white-hot column of fire pouring from a burning palm.
  'fire-beam': icon(
    'fire',
    rays(13, 24, 16, '#fff3c0', 0.16),
    `<rect x="14" y="15" width="36" height="18" rx="9" fill="#d63a0c" filter="url(#gl)"/><rect x="14" y="18" width="36" height="12" rx="6" fill="#ff9a1f"/><rect x="14" y="20.8" width="36" height="6.4" rx="3.2" fill="#ffe680"/><rect x="14" y="22.7" width="36" height="2.6" rx="1.3" fill="#fffef2"/><circle cx="13" cy="24" r="10" fill="url(#fc)" stroke="#5a1003" stroke-width="1.4" filter="url(#gl)"/><ellipse cx="10" cy="20" rx="3.4" ry="2.1" fill="#fff" opacity=".7"/>`,
  ),
  // Flame Detonation: a blinding core bursting into a ring of fire.
  'flame-detonation': icon(
    'fire',
    rays(24, 24, 18, '#fff6d0', 0.28),
    `<circle cx="24" cy="24" r="17" fill="none" stroke="url(#fl)" stroke-width="5" filter="url(#gl)" opacity=".9"/><circle cx="24" cy="24" r="11" fill="url(#fc)" filter="url(#gl)"/><circle cx="21" cy="20.5" r="4" fill="#fff" opacity=".9"/>`,
  ),
  // Blue Inferno: a dark figure wreathed in blue fire, arms thrown wide.
  'blue-fire': icon(
    'blue',
    rays(24, 26, 14, '#d8f0ff', 0.22),
    `<path d="M8 36 C10 22 16 18 24 6 C32 18 38 22 40 36 C34 32 30 34 24 40 C18 34 14 32 8 36 Z" fill="#2a8cff" filter="url(#gl)" opacity=".95"/><path d="M14 36 C16 26 20 22 24 13 C28 22 32 26 34 36 C30 33 27 34 24 38 C21 34 18 33 14 36 Z" fill="#9fdcff"/><g filter="url(#ds)"><circle cx="24" cy="22" r="4.6" fill="#06080f"/><path d="M24 26 V34 M24 28 L15 24 M24 28 L33 24 M24 34 L19 41 M24 34 L29 41" stroke="#06080f" stroke-width="3.2" stroke-linecap="round" fill="none"/></g>`,
  ),
  // Eruption: a fist slamming down into a fountain of fire.
  eruption: icon(
    'fire',
    rays(24, 40, 14, '#fff3c0', 0.2),
    `<ellipse cx="24" cy="42" rx="20" ry="5" fill="#3a0802"/>${tongue(12, 44, 16, 5)}${tongue(24, 44, 26, 8)}${tongue(36, 44, 16, 5)}<ellipse cx="24" cy="41.5" rx="11" ry="2.2" fill="#fffef2" opacity=".9" filter="url(#gl)"/><g transform="rotate(90 24 14)">${fist(24, 14, 0.62, 'url(#fc)', '#5a1003')}</g>`,
  ),
  // Inferno's combo: a fist wrapped in flame.
  'flaming-fist': icon(
    'fire',
    rays(24, 24, 12, '#fff3c0', 0.16),
    `${tongue(15, 38, 24, 6)}${tongue(24, 36, 30, 8)}${tongue(33, 38, 22, 6)}${fist(26, 25, 1, 'url(#fc)', '#5a1003')}`,
  ),
  // Blazing axe kick (heavy): a leg axing down in a blazing arc.
  'blazing-axe-kick': icon(
    'fire',
    rays(30, 38, 14, '#fff3c0', 0.18),
    `<path d="M8 8 C22 2 38 10 40 30" stroke="url(#fl)" stroke-width="7" fill="none" stroke-linecap="round" filter="url(#gl)"/><g filter="url(#ds)"><path d="M12 12 L30 33" stroke="#5a1003" stroke-width="8" stroke-linecap="round"/><path d="M12 12 L30 33" stroke="url(#fc)" stroke-width="5.5" stroke-linecap="round"/><ellipse cx="32" cy="35.5" rx="5.5" ry="3.4" transform="rotate(48 32 35.5)" fill="url(#fc)" stroke="#5a1003" stroke-width="1.4"/></g><ellipse cx="34" cy="42" rx="10" ry="2.4" fill="#fffef2" opacity=".85" filter="url(#gl)"/>`,
  ),
  // ---------------- Braxon (earth) ----------------
  // Ground Smash: two stone fists hammering cracked ground.
  'ground-smash': icon(
    'earth',
    rays(24, 38, 12, '#fff6e0', 0.18),
    `<path d="M0 39 H48 V48 H0 Z" fill="#2a1d10"/><path d="M24 39 L18 48 M24 39 L31 48 M24 39 L11 46 M24 39 L38 46" stroke="#f3e3c2" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>${fist(15, 27, 0.78)}${fist(33, 27, 0.78)}`,
  ),
  // Rampage Charge: a hulking shoulder driving forward in a cloud of dust.
  'rampage-charge': icon(
    'earth',
    rays(34, 24, 12, '#fff6e0', 0.16),
    `<ellipse cx="12" cy="36" rx="14" ry="8" fill="#f3e3c2" opacity=".35" filter="url(#bl)"/><g filter="url(#ds)"><path d="M10 34 C12 18 24 11 36 16 C42 19 44 25 40 30 C35 35 22 36 14 38 Z" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><circle cx="35" cy="11" r="6.4" fill="url(#gr)" stroke="#17181d" stroke-width="1.6"/><circle cx="39" cy="23" r="6.6" fill="url(#gr)" stroke="#17181d" stroke-width="1.6"/></g>`,
  ),
  // Crushing Strike: a huge stone fist slamming onto a bright impact star.
  'crushing-strike': icon(
    'earth',
    rays(24, 33, 16, '#fff6e0', 0.26),
    `<path d="M24 46 L27.5 38 L36 41 L31.5 34 L41 31 L31.5 28.5 L33.5 20.5 L26.5 26.5 L24 18.5 L21.5 26.5 L14.5 20.5 L16.5 28.5 L7 31 L16.5 34 L12 41 L20.5 38 Z" fill="#fff6e0" filter="url(#gl)"/><g transform="rotate(90 24 15)">${fist(24, 15, 0.9)}</g>`,
  ),
  // Rampage Mode: a flexing silhouette in a blood-red aura.
  'rampage-mode': icon(
    'blood',
    rays(24, 26, 16, '#ffd0c8', 0.22),
    `<g filter="url(#ds)"><path d="M15 30 C8 30 3.5 24 5.5 16 C6.5 11.5 11 11.5 12 16 C12 20 14 22 17 22" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><path d="M33 30 C40 30 44.5 24 42.5 16 C41.5 11.5 37 11.5 36 16 C36 20 34 22 31 22" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 22 C14 20 34 20 34 22 L32 46 C28 48 20 48 16 46 Z" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="13" r="7" fill="url(#gr)" stroke="#17181d" stroke-width="1.8"/></g>`,
  ),
  // Grapple Slam: a stone hand driving a small figure down into the ground.
  'grapple-slam': icon(
    'earth',
    rays(24, 40, 12, '#fff6e0', 0.2),
    `<path d="M0 41 H48 V48 H0 Z" fill="#2a1d10"/><ellipse cx="24" cy="40" rx="14" ry="4" fill="#f3e3c2" opacity=".55" filter="url(#bl)"/><g filter="url(#ds)" stroke="#20242c" stroke-width="1.2"><circle cx="16" cy="35" r="3.6" fill="#e6e9f0"/><path d="M19 34 L31 31 M24 33 L22 27 M24 33 L28 38 M31 31 L35 27 M31 31 L36 36" stroke="#e6e9f0" stroke-width="2.6" stroke-linecap="round"/></g>${fist(28, 16, 0.85)}`,
  ),
  // Braxon's combo: a heavy stone fist.
  'heavy-fist': icon('earth', rays(30, 24, 14, '#fff6e0', 0.2), `${fist(22, 25, 1.15)}`),
  // Sledgehammer (heavy): both fists locked together, raised for the blow.
  sledgehammer: icon(
    'earth',
    rays(24, 30, 14, '#fff6e0', 0.22),
    `<g transform="rotate(-90 24 24)">${fist(24, 17, 0.85)}${fist(24, 31, 0.85)}</g>`,
  ),
  // ---------------- Necro (soul) ----------------
  // Soul Drain: a violet soul orb trailing ghostly wisps.
  'soul-drain': icon(
    'soul',
    swirl('#e8dcff', 0.4),
    `<path d="M3 34 C11 26 15 36 21 28 C18 38 26 40 30 32 L30 30 C24 34 16 30 3 34 Z" fill="#c9a6ff" opacity=".8" filter="url(#gl)"/><circle cx="31" cy="23" r="11.5" fill="url(#sl)" stroke="#1a0826" stroke-width="1.4" filter="url(#gl)"/><ellipse cx="27.5" cy="18.5" rx="4" ry="2.6" fill="#fff" opacity=".75"/>`,
  ),
  // Death Eruption: bone spikes bursting from violet-lit ground.
  'death-eruption': icon(
    'soul',
    rays(24, 42, 14, '#e8dcff', 0.2),
    `<path d="M0 42 H48 V48 H0 Z" fill="#170622"/><g filter="url(#ds)" fill="url(#bn)" stroke="#2a241c" stroke-width="1.3" stroke-linejoin="round"><path d="M6 43 L11 18 L16 43 Z"/><path d="M17 43 L24 9 L31 43 Z"/><path d="M32 43 L37 20 L42 43 Z"/></g><ellipse cx="24" cy="42" rx="20" ry="2.6" fill="#c9a6ff" opacity=".8" filter="url(#gl)"/>`,
  ),
  // Curse of Decay: a rotting green orb with a cracked skull in it, dripping, over a sour swirl.
  'curse-of-decay': icon(
    'decay',
    swirl('#e8ffc0', 0.42),
    `<g filter="url(#gl)"><circle cx="24" cy="22" r="12.5" fill="url(#dc)" stroke="#0f1608" stroke-width="1.4"/></g><g fill="#101a08" opacity=".85"><ellipse cx="20" cy="21" rx="2.6" ry="3.1"/><ellipse cx="28" cy="21" rx="2.6" ry="3.1"/><path d="M22.5 27 L24 25 L25.5 27 Z"/></g><path d="M24 10 L22.5 15 L25 17" stroke="#101a08" stroke-width="1.2" fill="none"/><g fill="#a8d84c"><path d="M15 31 C15 37 13 38 13 40 C13 42 17 42 17 40 C17 38 15 37 15 31 Z"/><path d="M31 33 C31 38 29.5 39 29.5 40.5 C29.5 42.2 32.5 42.2 32.5 40.5 C32.5 39 31 38 31 33 Z"/></g><ellipse cx="20" cy="16.5" rx="4" ry="2.4" fill="#fff" opacity=".55"/>`,
  ),
  // Undead Army: three skulls rising out of violet earth.
  'undead-army': icon(
    'soul',
    rays(24, 30, 14, '#e8dcff', 0.18),
    `<path d="M0 41 H48 V48 H0 Z" fill="#170622"/><g fill="url(#bn)" stroke="#2a241c" stroke-width="1.4" filter="url(#ds)"><circle cx="11" cy="31" r="6.4"/><circle cx="24" cy="21" r="8"/><circle cx="37" cy="31" r="6.4"/><rect x="8" y="35" width="7" height="5.5" rx="1.6"/><rect x="20" y="27" width="8" height="6.5" rx="1.6"/><rect x="34" y="35" width="7" height="5.5" rx="1.6"/></g><g fill="#160f1f"><ellipse cx="9" cy="31" rx="1.7" ry="2.1"/><ellipse cx="13" cy="31" rx="1.7" ry="2.1"/><ellipse cx="21.3" cy="21" rx="2.2" ry="2.6"/><ellipse cx="26.7" cy="21" rx="2.2" ry="2.6"/><ellipse cx="35" cy="31" rx="1.7" ry="2.1"/><ellipse cx="39" cy="31" rx="1.7" ry="2.1"/></g>`,
  ),
  // Skeletal Brute: a round shield between two skulls and crossed bones.
  'skeletal-brute': icon(
    'soul',
    rays(24, 24, 16, '#d9c8ff', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="26" r="13" fill="#4a3d66" stroke="#16101f" stroke-width="2"/><circle cx="24" cy="26" r="8" fill="#6a5a8c" stroke="#16101f" stroke-width="1.4"/><circle cx="24" cy="26" r="3" fill="#d9c8ff"/></g><path d="M8 40 L18 30 M40 40 L30 30" stroke="#e6dfcf" stroke-width="3.4" stroke-linecap="round"/><circle cx="12" cy="12" r="5" fill="#e6dfcf" stroke="#2a241c" stroke-width="1.4"/><circle cx="36" cy="12" r="5" fill="#e6dfcf" stroke="#2a241c" stroke-width="1.4"/>`,
  ),
  // Necro's combo: a bone staff sweeping round in a violet arc.
  'staff-swing': icon(
    'soul',
    swirl('#e8dcff', 0.35),
    `<path d="M6 36 C6 18 22 8 40 11" stroke="#c9a6ff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".75" filter="url(#gl)"/><g filter="url(#ds)"><path d="M12 45 L33 15" stroke="#2a241c" stroke-width="6" stroke-linecap="round"/><path d="M12 45 L33 15" stroke="url(#bn)" stroke-width="3.6" stroke-linecap="round"/><circle cx="35" cy="12" r="7" fill="url(#bn)" stroke="#2a241c" stroke-width="1.6"/></g><circle cx="32.6" cy="11.5" r="1.6" fill="#a970ff"/><circle cx="37.4" cy="11.5" r="1.6" fill="#a970ff"/>`,
  ),
  // Soul Rend (heavy): a staff thrust bursting into a ring of soul fire.
  'soul-rend': icon(
    'soul',
    rays(32, 18, 16, '#f6eeff', 0.24),
    `<circle cx="32" cy="18" r="9" fill="url(#sl)" filter="url(#gl)"/><g filter="url(#ds)"><path d="M8 42 L28 22" stroke="#2a241c" stroke-width="6" stroke-linecap="round"/><path d="M8 42 L28 22" stroke="url(#bn)" stroke-width="3.6" stroke-linecap="round"/></g><circle cx="30" cy="16" r="3.4" fill="#fff" opacity=".85"/>`,
  ),
  // ---------------- Shroud (blood and shadow) ----------------
  // Bloodfade: a knife driven in with a burst of blood, the hood springing away behind a back arrow.
  bloodfade: icon(
    'shade',
    rays(36, 26, 12, '#ffd0c8', 0.16),
    `<circle cx="38" cy="28" r="7" fill="#a30d16" opacity=".85" filter="url(#gl)"/><circle cx="44" cy="22" r="2.4" fill="#e5242e"/><circle cx="46" cy="32" r="1.8" fill="#e5242e"/><circle cx="40" cy="38" r="1.6" fill="#a30d16"/><g opacity=".9">${HOOD(16, 24, 0.9)}</g><path d="M14 42 L6 42 M6 42 L10 38 M6 42 L10 46" stroke="#c9cfdc" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/><g transform="translate(26 30) rotate(-8) scale(.5)" filter="url(#ds)">${KNIFE}</g>`,
  ),
  // Stalker Lunge: the hooded figure darting forward, three red stab marks ahead of the knife.
  'stalker-lunge': icon(
    'shade',
    rays(34, 22, 12, '#ffd0c8', 0.14),
    `<path d="M6 40 C14 30 28 24 44 24" stroke="#ec2a34" stroke-width="4" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".9"/>${HOOD(20, 22, 1)}<g transform="translate(28 30) rotate(-12) scale(.5)" filter="url(#ds)">${KNIFE}</g><g fill="#e5242e"><circle cx="48" cy="18" r="2"/><circle cx="52" cy="24" r="2"/><circle cx="48" cy="30" r="2"/></g>`,
  ),
  // Behind You: the hood rising out of shadow, a knife raised.
  'behind-you': icon(
    'shade',
    swirl('#9a9aae', 0.4),
    `${HOOD(22, 24, 1.25)}<g transform="translate(30 36) rotate(-62) scale(.55)" filter="url(#ds)">${KNIFE}</g>`,
  ),
  // Goliath (owner, 03/12/2026): bronze fists and shields on an earth backdrop.
  // Unbreakable Instinct: a big hand closing round an incoming fist.
  'humiliating-reversal': icon(
    'earth',
    rays(24, 26, 14, '#fff6e0', 0.2),
    `<g transform="rotate(180 24 24)">${fist(30, 24, 0.7)}</g><g filter="url(#ds)"><path d="M10 14 C16 8 30 8 36 14 L34 22 C28 18 18 18 12 22 Z" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 22 L10 34 M20 20 L19 33 M28 20 L29 33 M34 22 L36 34" stroke="#17181d" stroke-width="2.4" stroke-linecap="round"/></g>`,
  ),
  // Hit Me If You Dare: a chest with a target ring and arrows of returning force.
  'hit-me-if-you-dare': icon(
    'steel',
    rays(24, 26, 16, '#ffd0c8', 0.2),
    `<g filter="url(#ds)"><path d="M13 12 C13 10 35 10 35 12 L33 40 C28 43 20 43 15 40 Z" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="26" r="9" fill="none" stroke="#ec2a34" stroke-width="2.6"/><circle cx="24" cy="26" r="4" fill="#ec2a34" stroke="#17181d" stroke-width="1.2"/></g><path d="M4 6 L11 13 M44 6 L37 13" stroke="#fff0ee" stroke-width="2.6" stroke-linecap="round"/>`,
  ),
  // Unshakable Stance: two planted feet in a wide base on cracked ground.
  'unshakable-stance': icon(
    'earth',
    rays(24, 30, 14, '#fff6e0', 0.18),
    `<path d="M0 38 H48 V48 H0 Z" fill="#2a1d10"/><g filter="url(#ds)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"><path d="M8 38 L12 14 H20 L22 38 Z" fill="url(#gr)"/><path d="M26 38 L28 14 H36 L40 38 Z" fill="url(#gr)"/><path d="M5 38 H23 V42 H5 Z M25 38 H43 V42 H25 Z" fill="#8c6a45"/></g><path d="M16 8 L24 3 L32 8" stroke="#f3e3c2" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  ),
  // Overhand Smash: a big fist coming down over the top in a sweeping arc, shock lines at the point of impact.
  'colossal-sweep': icon(
    'earth',
    rays(32, 32, 16, '#fff6e0', 0.24),
    `<path d="M6 34 C6 8 34 4 36 28" stroke="#f3e3c2" stroke-width="4.4" fill="none" stroke-linecap="round" opacity=".85"/><path d="M36 28 L30 25 M36 28 L40 22" stroke="#f3e3c2" stroke-width="2.6" stroke-linecap="round"/>${fist(32, 32, 1.1)}`,
  ),
  // Wrecking Fist: one huge fist at full extension, shock lines behind it.
  'wrecking-fist': icon(
    'earth',
    rays(28, 24, 16, '#fff6e0', 0.24),
    `<path d="M2 18 H14 M0 24 H12 M2 30 H14" stroke="#f3e3c2" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>${fist(28, 24, 1.3)}`,
  ),
  // Relentless Barrage: two fists side by side with speed streaks.
  'relentless-barrage': icon(
    'earth',
    rays(24, 24, 18, '#fff6e0', 0.26),
    `<path d="M2 14 H12 M2 24 H10 M2 34 H12" stroke="#f3e3c2" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>${fist(24, 15, 0.8)}${fist(30, 33, 0.8)}`,
  ),
  // Bastion Anchor (Titan, B13): a heavy stone shield planted in cracked ground, braced against the push.
  'bastion-anchor': icon(
    'earth',
    rays(24, 30, 14, '#fff6e0', 0.18),
    `<path d="M0 38 H48 V48 H0 Z" fill="#2a1d10"/><path d="M6 38 L14 33 L20 39 L26 33 L32 39 L42 34" stroke="#f3e3c2" stroke-width="1.6" fill="none" opacity=".7"/><g filter="url(#ds)"><path d="M24 6 L39 11 C39 25 35 34 24 41 C13 34 9 25 9 11 Z" fill="url(#gr)" stroke="#17181d" stroke-width="1.8" stroke-linejoin="round"/><path d="M24 11 L34 14.5 C34 24 31 30 24 35 C17 30 14 24 14 14.5 Z" fill="none" stroke="#fff" stroke-width="1.2" opacity=".45"/><path d="M24 14 V32 M17 22 H31" stroke="#17181d" stroke-width="2.4" stroke-linecap="round" opacity=".7"/></g>`,
  ),
  // Soul Tether (Necro, B13): two bound souls joined by a looping, glowing cord.
  'soul-tether': icon(
    'soul',
    swirl('#e8dcff', 0.35),
    `<path d="M12 33 C14 18 22 40 26 24 C28 14 34 20 35 15" stroke="#c9a6ff" stroke-width="3.2" fill="none" stroke-linecap="round" filter="url(#gl)"/><path d="M12 33 C14 18 22 40 26 24 C28 14 34 20 35 15" stroke="#fbf6ff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".85"/><circle cx="11" cy="34" r="7.5" fill="url(#sl)" stroke="#1a0826" stroke-width="1.4" filter="url(#gl)"/><circle cx="36" cy="14" r="6" fill="none" stroke="#e8dcff" stroke-width="2.4" filter="url(#gl)"/><circle cx="36" cy="14" r="2.4" fill="#fbf6ff"/><ellipse cx="8.5" cy="30.5" rx="2.8" ry="1.8" fill="#fff" opacity=".7"/>`,
  ),
  // Death Mark (Shroud, 20/11/2026): a red sigil, a ringed eye with a blade through it, over the hooded hunter.
  'death-mark': icon(
    'blood',
    rays(24, 22, 14, '#ffd0c8', 0.18),
    `<g opacity=".85">${HOOD(24, 30, 1.1)}</g><g filter="url(#gl)" fill="none" stroke-linecap="round"><circle cx="24" cy="15" r="9" stroke="#fff0ee" stroke-width="3.4"/><path d="M24 4 L24 26 M16 9 L32 21 M32 9 L16 21" stroke="#fff0ee" stroke-width="2.6"/></g><g fill="none" stroke-linecap="round"><circle cx="24" cy="15" r="9" stroke="#ec2a34" stroke-width="1.8"/><path d="M24 4 L24 26 M16 9 L32 21 M32 9 L16 21" stroke="#ec2a34" stroke-width="1.4"/></g>`,
  ),
  // Rending Flurry: three crossing slashes of blood.
  'rending-flurry': icon(
    'blood',
    rays(24, 24, 12, '#ffd0c8', 0.14),
    `<g filter="url(#gl)" stroke-linecap="round" fill="none"><path d="M8 10 C18 18 28 26 40 36" stroke="#fff0ee" stroke-width="4.4"/><path d="M5 24 C17 26 29 28 43 26" stroke="#fff0ee" stroke-width="3.6"/><path d="M10 38 C20 30 30 22 40 10" stroke="#fff0ee" stroke-width="4"/></g><g stroke-linecap="round" fill="none"><path d="M8 10 C18 18 28 26 40 36" stroke="#ec2a34" stroke-width="2"/><path d="M5 24 C17 26 29 28 43 26" stroke="#ec2a34" stroke-width="1.6"/><path d="M10 38 C20 30 30 22 40 10" stroke="#ec2a34" stroke-width="1.8"/></g>`,
  ),
  // Hunting Frenzy: the hooded hunter wreathed in red, blood dripping.
  'hunting-frenzy': icon(
    'blood',
    rays(24, 22, 16, '#ffd0c8', 0.24),
    `${HOOD(24, 25, 1.35)}<g fill="#7a0a10" stroke="#3a0306" stroke-width=".6"><path d="M9 30 C9 33 11 34 11 34 C11 34 13 33 13 30 C13 28 11 26 11 26 C11 26 9 28 9 30 Z"/><path d="M35 36 C35 39 37 40 37 40 C37 40 39 39 39 36 C39 34 37 32 37 32 C37 32 35 34 35 36 Z"/></g>`,
  ),
  // ---------------- Hexon (antique gold) ----------------
  hexbreaker: icon('hex', rays(24, 24, 12, '#ffe7a0', 0.16), `${HEX(24, 24, 18)}${fist(24, 24, 0.75)}`),
  'soul-snatcher': icon('hex', rays(34, 18, 10, '#ffe7a0', 0.16), `${LINKS(5, 43, 30, 20, 6)}${HOOK(29, 20, -42)}`),
  'gravebound-chains': icon(
    'hex',
    rays(24, 40, 12, '#ffe7a0', 0.2),
    `${LINKS(8, 44, 14, 14, 6)}${LINKS(24, 44, 24, 8, 7)}${LINKS(40, 44, 34, 14, 6)}${HOOK(14, 14, -20, 0.6)}${HOOK(34, 14, 200, 0.6)}<ellipse cx="24" cy="42" rx="19" ry="4" fill="none" stroke="#ffd25a" stroke-width="1.6"/>`,
  ),
  'twin-chain-reapers': icon(
    'hex',
    rays(24, 24, 16, '#ffe7a0', 0.16),
    `${LINKS(24, 40, 9, 22, 4)}${LINKS(24, 40, 39, 22, 4)}${HOOK(9, 21, -100, 0.95)}${HOOK(39, 21, -80, 0.95)}`,
  ),
  'hexbound-pursuit': icon('hex', rays(36, 16, 10, '#ffe7a0', 0.18), `${LINKS(6, 40, 32, 18, 6)}${HEX(34, 16, 10)}`),
  'eclipse-of-the-damned': icon(
    'hex',
    rays(24, 24, 18, '#ffe7a0', 0.26),
    `${HEX(24, 26, 21)}<circle cx="24" cy="26" r="7" fill="#140c02" stroke="#fff1c4" stroke-width="1.6" filter="url(#gl)"/>${LINKS(24, 26, 8, 6, 5)}${LINKS(24, 26, 40, 6, 5)}`,
  ),
  'witch-fist': icon('hex', rays(24, 24, 10, '#ffe7a0', 0.12), `${fist(25, 24, 1.15)}${LINKS(5, 36, 20, 30, 4)}`),
  'witch-hammer': icon(
    'hex',
    rays(24, 34, 12, '#ffe7a0', 0.2),
    `${fist(24, 21, 1.1)}<path d="M8 40 H40 M14 44 H34" stroke="#ffd25a" stroke-width="2.4" filter="url(#gl)"/>`,
  ),
  // ---------------- Spiritual Monk (jade) ----------------
  'jade-monkey-king': icon(
    'jade',
    rays(24, 24, 14, '#d6ffe8', 0.16),
    `<g filter="url(#ds)"><path d="M7 44 L42 9" stroke="#032016" stroke-width="6.4" stroke-linecap="round"/><path d="M8 43 L41 10" stroke="#35c78b" stroke-width="3.6" stroke-linecap="round"/><path d="M7 44 L14 37 M35 16 L42 9" stroke="#ffd98a" stroke-width="4.6" stroke-linecap="round"/></g>${MONKEY(23, 27, 1.2)}`,
  ),
  'jade-palm': icon(
    'jade',
    rays(26, 24, 14, '#d6ffe8', 0.22),
    `<path d="M2 40 C10 34 14 32 20 30 M2 30 C8 27 12 26 16 25 M8 47 C15 41 19 39 24 36" stroke="#8cf5c4" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8" filter="url(#gl)"/>${PALM(27, 29, 1.25, 14)}`,
  ),
  'guardian-intercept': icon(
    'jade',
    rays(24, 26, 12, '#d6ffe8', 0.14),
    `${HELM(24, 13, 0.72)}${SHIELD(13, 27, 1.05)}${SHIELD(35, 27, 1.05)}<path d="M20 44 L24 40 L28 44" stroke="#f0fff8" stroke-width="2" fill="none" stroke-linecap="round" filter="url(#gl)"/>`,
  ),
  'spiritual-sanctuary': icon(
    'jade',
    rays(24, 24, 18, '#d6ffe8', 0.2),
    `${SEAL(24, 24, 20)}<circle cx="24" cy="24" r="13" fill="#5fe8ad" opacity=".22"/><g filter="url(#ds)" fill="#eafff4" stroke="#032016" stroke-width="1"><circle cx="24" cy="17.5" r="3.4"/><path d="M24 21.5 C28 21.5 29 25 29 28 L34 31 C34 33.5 14 33.5 14 31 L19 28 C19 25 20 21.5 24 21.5 Z"/></g>`,
  ),
  'spirit-command': icon(
    'jade',
    rays(14, 26, 12, '#d6ffe8', 0.2),
    `${PALM(14, 28, 0.85, 62)}<g fill="none" stroke="#f0fff8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"><path d="M27 15 L35 24 L27 33"/><path d="M35 15 L43 24 L35 33"/></g>`,
  ),
  'jade-repulsion': icon(
    'jade',
    rays(24, 24, 18, '#d6ffe8', 0.22),
    `<g fill="none" stroke="#8cf5c4" stroke-linecap="round" filter="url(#gl)"><circle cx="24" cy="24" r="20" stroke-width="2.6"/><circle cx="24" cy="24" r="14.5" stroke-width="1.4" opacity=".7"/><path d="M24 2 V8 M24 40 V46 M2 24 H8 M40 24 H46 M8.4 8.4 L12.7 12.7 M35.3 35.3 L39.6 39.6 M8.4 39.6 L12.7 35.3 M35.3 12.7 L39.6 8.4" stroke="#f0fff8" stroke-width="2.4"/></g>${PALM(24, 27, 0.8)}`,
  ),
  'back-to-monk': icon(
    'jade',
    rays(24, 24, 16, '#d6ffe8', 0.2),
    `<circle cx="24" cy="24" r="17" fill="#5fe8ad" opacity=".2"/><circle cx="24" cy="24" r="17" fill="none" stroke="#8cf5c4" stroke-width="2" filter="url(#gl)"/><g filter="url(#ds)" fill="#eafff4" stroke="#032016" stroke-width="1"><circle cx="24" cy="16" r="3.8"/><path d="M24 20.5 C28.5 20.5 29.5 24.5 29.5 28 L35 31.4 C35 34.4 13 34.4 13 31.4 L18.5 28 C18.5 24.5 19.5 20.5 24 20.5 Z"/></g><path d="M44 12 C44 5 36 3 31 6 M31 6 L36 2 M31 6 L37 9" stroke="#ffd98a" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  'reaching-staff': icon(
    'jade',
    rays(38, 12, 14, '#d6ffe8', 0.24),
    `<g fill="none" stroke="#8cf5c4" stroke-linecap="round" filter="url(#gl)" opacity=".85"><path d="M4 30 L18 17 M14 44 L29 30" stroke-width="2.2"/><path d="M34 5 L43 5 L43 14" stroke="#f0fff8" stroke-width="2.4" stroke-linejoin="round"/></g><g filter="url(#ds)"><path d="M7 41 L38 10" stroke="#032016" stroke-width="7.4" stroke-linecap="round"/><path d="M7 41 L38 10" stroke="#35c78b" stroke-width="4.4" stroke-linecap="round"/><path d="M7 41 L12.0 36.0 M33.0 15.0 L38 10" stroke="#ffd98a" stroke-width="5.4" stroke-linecap="round"/></g>`,
  ),
  'cloud-somersault': icon(
    'jade',
    rays(24, 20, 16, '#d6ffe8', 0.2),
    `<path d="M8 22 A16 14 0 1 1 36 28" fill="none" stroke="#f0fff8" stroke-width="3" stroke-linecap="round" filter="url(#gl)"/><path d="M30 26 L36 30 L41 23" fill="none" stroke="#f0fff8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/><g filter="url(#ds)"><path d="M14 24 L33 13" stroke="#032016" stroke-width="6.4" stroke-linecap="round"/><path d="M14 24 L33 13" stroke="#35c78b" stroke-width="3.4" stroke-linecap="round"/><path d="M14 24 L17.0 22.2 M30.0 14.8 L33 13" stroke="#ffd98a" stroke-width="4.4" stroke-linecap="round"/></g><path d="M8 40 C3 40 3 33 9 33 C10 28 17 27 20 31 C23 27 31 28 31 33 C37 31 43 34 40 39 C39 42 35 41 32 41 L12 41 C10 41 9 40.6 8 40 Z" fill="#eafff4" stroke="#032016" stroke-width="1.4" stroke-linejoin="round" filter="url(#ds)"/><path d="M12 37 C15 34 19 35 20 38 M25 37 C28 34 32 35 33 37" fill="none" stroke="#35c78b" stroke-width="1.6" stroke-linecap="round"/>`,
  ),
  'staff-cyclone': icon(
    'jade',
    rays(24, 24, 14, '#d6ffe8', 0.18),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M6 24 A18 18 0 0 1 24 6 M42 24 A18 18 0 0 1 24 42" stroke="#d6ffe8" stroke-width="4"/><path d="M12 29 A13 13 0 0 1 19 12 M36 19 A13 13 0 0 1 29 36" stroke="#5fe8ad" stroke-width="2.4"/></g><g filter="url(#ds)"><path d="M9 39 L39 9" stroke="#032016" stroke-width="7.4" stroke-linecap="round"/><path d="M9 39 L39 9" stroke="#35c78b" stroke-width="4.4" stroke-linecap="round"/><path d="M9 39 L13.8 34.2 M34.2 13.8 L39 9" stroke="#ffd98a" stroke-width="5.4" stroke-linecap="round"/></g><circle cx="24" cy="24" r="3.6" fill="#f0fff8" stroke="#032016" stroke-width="1.2"/>`,
  ),
  'pillar-slam': icon(
    'jade',
    rays(24, 38, 18, '#d6ffe8', 0.26),
    `<g filter="url(#ds)"><path d="M17 3 H31 V34 H17 Z" fill="#35c78b" stroke="#032016" stroke-width="1.6"/><path d="M20 3 V34" stroke="#bff7dc" stroke-width="2.4"/><path d="M15 26 H33 V35 H15 Z M15 4 H33 V9 H15 Z" fill="#ffd98a" stroke="#032016" stroke-width="1.4" stroke-linejoin="round"/></g><g fill="none" stroke="#f0fff8" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"><path d="M14 38 L7 34 M34 38 L41 34 M12 42 L3 42 M36 42 L45 42" stroke-width="2.6"/><path d="M13 38 L20 41 L24 38 L29 41 L35 38" stroke-width="2"/></g>`,
  ),
  'tiger-claw': icon(
    'jade',
    rays(24, 24, 10, '#d6ffe8', 0.12),
    `<g fill="none" stroke="#032016" stroke-width="6.4" stroke-linecap="round"><path d="M12 10 C20 18 22 28 18 40 M22 7 C30 17 32 29 28 42 M32 8 C40 17 42 28 38 40"/></g><g fill="none" stroke="#8cf5c4" stroke-width="3.6" stroke-linecap="round" filter="url(#gl)"><path d="M12 10 C20 18 22 28 18 40 M22 7 C30 17 32 29 28 42 M32 8 C40 17 42 28 38 40"/></g>`,
  ),
  'tiger-descends': icon(
    'jade',
    rays(24, 38, 14, '#d6ffe8', 0.2),
    `<path d="M10 4 V14 M24 2 V10 M38 4 V14" stroke="#8cf5c4" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>${PALM(24, 25, 1.2, 180)}<path d="M6 42 H42 M13 46 H35" stroke="#f0fff8" stroke-width="2.4" stroke-linecap="round" filter="url(#gl)"/>`,
  ),
  // ---------------- Vexoris (toxic green) ----------------
  // Karate combo: a gloved fist and a kick leaving green streaks.
  'karate-combo': icon(
    'toxin',
    rays(26, 24, 12, '#d8ffb0', 0.16),
    `<path d="M6 34 C12 20 26 14 42 18" stroke="#7dff3a" stroke-width="4.5" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".9"/>${fist(24, 26, 1)}`,
  ),
  // Back-pocket jar smash (heavy): a glowing jar mid-swing, shattering in a green burst.
  'jar-smash': icon(
    'toxin',
    rays(30, 20, 14, '#d8ffb0', 0.22),
    `<circle cx="30" cy="18" r="9" fill="#7dff3a" opacity=".5" filter="url(#bl)"/><path d="M8 8 C16 8 24 12 28 18" stroke="#7dff3a" stroke-width="3" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".8"/><g filter="url(#ds)"><path d="M26 14 L33 12 L35 19 L30 24 L26 22 Z" fill="url(#dc)" stroke="#16200a" stroke-width="1.4"/><rect x="28" y="8" width="7" height="4" rx="1.4" fill="#4b4d57" stroke="#17181d" stroke-width="1.1" transform="rotate(-18 31 10)"/></g><g fill="#e6fbea" stroke="#16200a" stroke-width=".6"><path d="M38 24 L43 22 L41 28 Z"/><path d="M33 30 L36 35 L30 34 Z"/><path d="M40 32 L44 36 L38 37 Z"/></g><g fill="#7dff3a" filter="url(#gl)"><circle cx="22" cy="32" r="2.4"/><circle cx="28" cy="38" r="3"/><circle cx="16" cy="38" r="2"/></g>`,
  ),
  'axe-kick': icon(
    'toxin',
    rays(26, 20, 14, '#d8ffb0', 0.2),
    `<path d="M14 6 C26 10 30 24 28 38" stroke="#7dff3a" stroke-width="5" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".85"/><path d="M26 36 L40 36 L38 42 L22 42 Z" fill="url(#gr)" stroke="#17181d" stroke-width="1.6" filter="url(#ds)"/>`,
  ),
  'venom-spray': icon(
    'toxin',
    rays(10, 26, 12, '#d8ffb0', 0.2),
    `<g filter="url(#gl)" fill="#7dff3a"><circle cx="22" cy="20" r="3.4" opacity=".9"/><circle cx="30" cy="26" r="4.4" opacity=".8"/><circle cx="26" cy="33" r="3" opacity=".9"/><circle cx="37" cy="22" r="3.2" opacity=".7"/><circle cx="38" cy="32" r="4" opacity=".6"/></g><rect x="5" y="22" width="11" height="8" rx="3" fill="url(#gr)" stroke="#17181d" stroke-width="1.4"/><path d="M16 26 H22" stroke="#b9bfcc" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'toxic-jar': icon(
    'toxin',
    rays(24, 28, 12, '#d8ffb0', 0.18),
    `<g filter="url(#ds)"><path d="M17 14 H31 V18 C35 21 36 27 36 33 C36 40 31 43 24 43 C17 43 12 40 12 33 C12 27 13 21 17 18 Z" fill="url(#dc)" stroke="#16200a" stroke-width="1.6"/><rect x="16" y="9" width="16" height="6" rx="2" fill="#4b4d57" stroke="#17181d" stroke-width="1.4"/><path d="M17 24 C17 30 19 36 22 40" stroke="#fff" stroke-width="2" fill="none" opacity=".5" stroke-linecap="round"/></g>`,
  ),
  'chemical-trap': icon(
    'toxin',
    rays(24, 30, 12, '#d8ffb0', 0.2),
    `<ellipse cx="24" cy="38" rx="17" ry="5" fill="#7dff3a" opacity=".35" filter="url(#bl)"/><g filter="url(#ds)"><rect x="17" y="22" width="14" height="17" rx="5" fill="url(#gr)" stroke="#17181d" stroke-width="1.6"/><rect x="21" y="17" width="6" height="6" rx="2" fill="#4b4d57" stroke="#17181d" stroke-width="1.3"/><path d="M20 30 H28 M20 34 H28" stroke="#7dff3a" stroke-width="2.2" stroke-linecap="round"/></g><g fill="#7dff3a" filter="url(#gl)" opacity=".8"><circle cx="14" cy="26" r="3"/><circle cx="34" cy="22" r="3.6"/><circle cx="38" cy="32" r="2.6"/></g>`,
  ),
  'vapor-step': icon(
    'toxin',
    rays(14, 26, 10, '#d8ffb0', 0.14),
    `<g opacity=".5" filter="url(#bl)"><circle cx="12" cy="28" r="9" fill="#9ab87a"/><circle cx="22" cy="24" r="7" fill="#9ab87a"/></g><path d="M6 36 C18 30 30 26 42 14" stroke="#7dff3a" stroke-width="3" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".85"/><g filter="url(#ds)"><circle cx="34" cy="17" r="4.2" fill="#2e3226" stroke="#0b0e07" stroke-width="1.4"/><circle cx="32.8" cy="16" r="1.4" fill="#7dff3a"/><circle cx="36.4" cy="16.2" r="1.2" fill="#7dff3a"/></g>`,
  ),
  grenade: icon(
    'toxin',
    rays(24, 26, 16, '#ffe9a8', 0.22),
    `<circle cx="24" cy="28" r="15" fill="#ffb347" opacity=".3" filter="url(#bl)"/><g filter="url(#ds)"><ellipse cx="24" cy="29" rx="11.5" ry="13" fill="#4a5a30" stroke="#10160b" stroke-width="1.8"/><path d="M14 24 H34 M14 29 H34 M14 34 H34 M24 17 V41" stroke="#2c3820" stroke-width="1.5" fill="none"/><rect x="20" y="12" width="8" height="6" rx="1.5" fill="#6d6f7a" stroke="#17181d" stroke-width="1.4"/><path d="M28 14 C34 10 38 12 38 17" stroke="#c9d1b0" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="38" cy="19" r="3" fill="none" stroke="#c9d1b0" stroke-width="1.8"/></g><ellipse cx="19" cy="25" rx="2.6" ry="4" fill="#fff" opacity=".28"/>`,
  ),
  'sky-dive': icon(
    'wind',
    rays(24, 26, 14, '#ffffff', 0.25),
    `<path d="M10 8 C14 18 20 26 30 38" stroke="#bfe2ff" stroke-width="4" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".7"/><g filter="url(#ds)"><path d="M32 36 L26 18 C20 22 14 24 8 20 C16 30 24 38 32 36Z" fill="#eef6ff" stroke="#26323f" stroke-width="1.6"/><path d="M32 36 L36 22 C40 24 42 28 42 34 C38 38 34 38 32 36Z" fill="#d4eeff" stroke="#26323f" stroke-width="1.6"/></g><ellipse cx="32" cy="41" rx="10" ry="3" fill="#bfe2ff" opacity=".5" filter="url(#bl)"/>`,
  ),
  'wind-blade': icon(
    'wind',
    rays(24, 24, 14, '#ffffff', 0.2),
    `<circle cx="24" cy="24" r="16" fill="none" stroke="#bfe2ff" stroke-width="2" stroke-dasharray="4 5" opacity=".7" filter="url(#gl)"/><g filter="url(#ds)"><path d="M24 24 C28 12 38 8 44 12 C40 20 32 26 24 24Z" fill="#f2f8ff" stroke="#26323f" stroke-width="1.5"/><path d="M24 24 C20 36 10 40 4 36 C8 28 16 22 24 24Z" fill="#cfe3f6" stroke="#26323f" stroke-width="1.5"/></g><circle cx="24" cy="24" r="3" fill="#ffffff"/>`,
  ),
  'tornado-surge': icon(
    'wind',
    rays(24, 24, 14, '#ffffff', 0.2),
    `<g fill="none" stroke="#d4eeff" stroke-width="3" stroke-linecap="round" filter="url(#gl)"><path d="M10 10 C20 6 34 8 38 12"/><path d="M13 18 C22 14 32 16 35 20"/><path d="M16 26 C23 23 30 24 32 28"/><path d="M19 33 C24 31 28 32 29 35"/></g><g filter="url(#ds)"><circle cx="24" cy="12" r="3.4" fill="#eef6ff" stroke="#26323f" stroke-width="1.4"/></g>`,
  ),
  'gust-impact': icon(
    'wind',
    rays(24, 24, 14, '#ffffff', 0.18),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M3 24 C14 6 34 6 45 24 C34 42 14 42 3 24Z" stroke="#bfe2ff" stroke-width="2.6"/><path d="M9 24 C17 13 31 13 39 24 C31 35 17 35 9 24Z" stroke="#eef6ff" stroke-width="2.2" opacity=".85"/><path d="M15 24 C21 19 27 19 33 24" stroke="#ffffff" stroke-width="2.4"/></g><g filter="url(#ds)"><circle cx="24" cy="24" r="3.6" fill="#ffffff" stroke="#26323f" stroke-width="1.4"/></g>`,
  ),
  'blinding-light': icon(
    'wind',
    rays(24, 24, 20, '#ffffff', 0.45),
    `<g filter="url(#gl)"><circle cx="24" cy="24" r="9" fill="#ffffff"/><circle cx="24" cy="24" r="14" fill="none" stroke="#fff6c8" stroke-width="2.4" opacity=".85"/></g><g stroke="#ffffff" stroke-width="3" stroke-linecap="round" filter="url(#gl)"><path d="M24 4 V10 M24 38 V44 M4 24 H10 M38 24 H44 M10 10 L14 14 M34 34 L38 38 M38 10 L34 14 M10 38 L14 34"/></g>`,
  ),
  'hailing-light': icon(
    'wind',
    rays(24, 24, 18, '#ffffff', 0.3),
    `<g fill="none" stroke="#d4eeff" stroke-width="2.6" stroke-linecap="round" filter="url(#gl)"><circle cx="24" cy="24" r="6"/><path d="M24 24 m-11 0 a11 11 0 1 1 11 11"/><path d="M24 24 m-17 0 a17 17 0 1 1 17 17" opacity=".7"/></g><circle cx="24" cy="24" r="3" fill="#ffffff"/>`,
  ),
  'wing-combo': icon(
    'wind',
    rays(24, 24, 14, '#ffffff', 0.15),
    `<path d="M6 36 C12 18 28 8 42 10 C34 16 24 24 18 38Z" fill="#eef6ff" stroke="#26323f" stroke-width="1.6" filter="url(#ds)"/><path d="M14 34 C20 22 30 16 38 14 M18 38 C22 28 28 22 34 18" stroke="#8fc4f4" stroke-width="1.6" fill="none"/>`,
  ),
  'wing-smash': icon(
    'wind',
    rays(24, 28, 16, '#ffffff', 0.25),
    `<g filter="url(#ds)"><path d="M24 8 C14 8 6 14 4 24 C12 20 18 22 24 30 C30 22 36 20 44 24 C42 14 34 8 24 8Z" fill="#eef6ff" stroke="#26323f" stroke-width="1.6"/></g><ellipse cx="24" cy="38" rx="16" ry="4" fill="#bfe2ff" opacity=".6" filter="url(#bl)"/><path d="M10 38 H38" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  ),
  'shadow-step': icon(
    'steel',
    rays(24, 26, 14, '#ffffff', 0.2),
    `<g opacity=".55" filter="url(#gl)"><path d="M4 18 H22" stroke="#ff6a72" stroke-width="3" stroke-linecap="round"/><path d="M4 26 H26" stroke="#ff6a72" stroke-width="3" stroke-linecap="round"/><path d="M4 34 H22" stroke="#ff6a72" stroke-width="3" stroke-linecap="round"/></g><g filter="url(#ds)"><path d="M18 38 L44 12" stroke="#eef2f7" stroke-width="4.5" stroke-linecap="round"/><rect x="16" y="35" width="8" height="5" rx="1.5" fill="#6a1520" stroke="#1a0508" stroke-width="1.2" transform="rotate(-45 20 37)"/></g>`,
  ),
  'perfect-parry': icon(
    'steel',
    rays(24, 24, 16, '#ffffff', 0.3),
    `<g filter="url(#ds)"><path d="M8 38 L36 10" stroke="#eef2f7" stroke-width="5" stroke-linecap="round"/><path d="M8 10 L36 38" stroke="#cfd7e2" stroke-width="5" stroke-linecap="round"/></g><circle cx="22" cy="24" r="6" fill="#ffffff" filter="url(#gl)"/><g stroke="#ff6a72" stroke-width="2" stroke-linecap="round"><path d="M22 10 V4 M22 44 V38 M8 24 H2 M42 24 H36"/></g>`,
  ),
  'blade-tempest': icon(
    'steel',
    rays(24, 24, 16, '#ffffff', 0.25),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M6 12 L40 8" stroke="#ffd0d4" stroke-width="2.6"/><path d="M8 20 L44 22" stroke="#ff6a72" stroke-width="2.6"/><path d="M6 30 L40 38" stroke="#ffd0d4" stroke-width="2.6"/><path d="M10 40 L36 14" stroke="#ff6a72" stroke-width="2.6"/><path d="M24 6 L24 44" stroke="#ffffff" stroke-width="2.6"/></g>`,
  ),
  'focus-stance': icon(
    'steel',
    rays(24, 24, 14, '#ffffff', 0.15),
    `<circle cx="24" cy="24" r="14" fill="none" stroke="#ff6a72" stroke-width="2" opacity=".7" filter="url(#gl)"/><g filter="url(#ds)"><path d="M14 40 L24 8 L34 40" fill="none" stroke="#eef2f7" stroke-width="4" stroke-linecap="round"/></g><circle cx="24" cy="24" r="3" fill="#ff6a72" filter="url(#gl)"/>`,
  ),
  'iaido-draw': icon(
    'steel',
    rays(24, 24, 14, '#ffffff', 0.2),
    `<path d="M4 30 H44" stroke="#ff6a72" stroke-width="3" opacity=".6" filter="url(#gl)"/><g filter="url(#ds)"><path d="M8 34 L40 14" stroke="#eef2f7" stroke-width="4.5" stroke-linecap="round"/><rect x="6" y="32" width="8" height="5" rx="1.5" fill="#6a1520" stroke="#1a0508" stroke-width="1.2" transform="rotate(-32 10 34)"/></g>`,
  ),
  'final-judgement': icon(
    'steel',
    rays(24, 24, 18, '#ffffff', 0.3),
    `<g stroke-linecap="round" filter="url(#gl)" fill="none"><path d="M8 8 L40 40" stroke="#ff6a72" stroke-width="3.2"/><path d="M40 8 L8 40" stroke="#ffd0d4" stroke-width="3.2"/><path d="M24 4 V44" stroke="#ffffff" stroke-width="3.2"/><path d="M4 24 H44" stroke="#ff6a72" stroke-width="3.2"/></g><circle cx="24" cy="24" r="4" fill="#ffffff" filter="url(#gl)"/>`,
  ),
  'katana-combo': icon(
    'steel',
    rays(24, 24, 14, '#ffffff', 0.15),
    `<g filter="url(#ds)"><path d="M6 40 L36 8" stroke="#eef2f7" stroke-width="4" stroke-linecap="round"/><path d="M12 42 L42 14" stroke="#cfd7e2" stroke-width="4" stroke-linecap="round"/></g><path d="M8 36 C16 22 28 14 40 12" stroke="#ff6a72" stroke-width="2.4" fill="none" opacity=".7" filter="url(#gl)"/>`,
  ),
  'overhead-cut': icon(
    'steel',
    rays(24, 26, 16, '#ffffff', 0.25),
    `<path d="M24 4 V40" stroke="#ff6a72" stroke-width="4" opacity=".6" filter="url(#gl)"/><g filter="url(#ds)"><path d="M24 6 V38" stroke="#eef2f7" stroke-width="5" stroke-linecap="round"/><rect x="18" y="34" width="12" height="4" rx="1.5" fill="#6a1520" stroke="#1a0508" stroke-width="1.2"/></g><ellipse cx="24" cy="42" rx="14" ry="3" fill="#ff6a72" opacity=".4" filter="url(#bl)"/>`,
  ),
  'gravity-vortex': icon(
    'psi',
    swirl('#f4eaff', 0.3),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M8 16 C26 6 42 16 38 27 C34 37 17 34 17 24 C17 18 28 18 28 24" stroke="#c7a1ff" stroke-width="3.6"/><path d="M8 34 C14 43 32 45 41 36" stroke="#8a4fe0" stroke-width="2.6"/></g><circle cx="24" cy="24" r="2.4" fill="#f4eaff"/>`,
  ),
  'telekinetic-toss': icon(
    'psi',
    rays(24, 24, 14, '#f4eaff', 0.2),
    `<g filter="url(#ds)"><rect x="14" y="22" width="20" height="13" rx="2" fill="#2c2640" stroke="#c7a1ff" stroke-width="1.8"/><path d="M18 22 V17 H30 V22" fill="none" stroke="#8a4fe0" stroke-width="1.6"/></g><g fill="none" stroke="#c7a1ff" stroke-width="2.4" stroke-linecap="round" filter="url(#gl)"><path d="M24 12 V4 M20 8 L24 4 L28 8"/><path d="M8 40 C14 44 34 44 40 40" opacity=".7"/></g>`,
  ),
  'psychic-rupture': icon(
    'psi',
    rays(24, 24, 14, '#f4eaff', 0.2),
    `<g fill="none" stroke="#c7a1ff" stroke-width="2.6" stroke-linecap="round" filter="url(#gl)"><path d="M14 10 C22 18 22 30 14 38"/><path d="M22 8 C32 18 32 30 22 40" opacity=".8"/><path d="M30 6 C42 18 42 30 30 42" opacity=".6"/></g><g filter="url(#ds)"><circle cx="9" cy="24" r="4.5" fill="#2c2640" stroke="#f4eaff" stroke-width="1.8"/></g>`,
  ),
  'floating-prison': icon(
    'psi',
    rays(24, 28, 14, '#f4eaff', 0.2),
    `<g fill="none" stroke="#c7a1ff" stroke-width="2.4" stroke-linecap="round" filter="url(#gl)"><ellipse cx="24" cy="14" rx="12" ry="4"/><ellipse cx="24" cy="24" rx="14" ry="5"/><ellipse cx="24" cy="34" rx="12" ry="4"/></g><g filter="url(#ds)"><circle cx="24" cy="22" r="4" fill="#2c2640" stroke="#f4eaff" stroke-width="1.6"/><path d="M24 26 V32" stroke="#f4eaff" stroke-width="2"/></g>`,
  ),
  'gravity-well': icon(
    'psi',
    rays(24, 24, 16, '#f4eaff', 0.3),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><circle cx="24" cy="24" r="4" stroke="#f4eaff" stroke-width="3"/><path d="M24 4 L24 14 M20 10 L24 14 L28 10 M24 44 L24 34 M20 38 L24 34 L28 38 M4 24 L14 24 M10 20 L14 24 L10 28 M44 24 L34 24 M38 20 L34 24 L38 28" stroke="#c7a1ff" stroke-width="2.6"/></g>`,
  ),
  mindstorm: icon(
    'psi',
    rays(24, 24, 18, '#f4eaff', 0.3),
    `<g filter="url(#ds)"><rect x="8" y="10" width="8" height="8" rx="1" fill="#2c2640" stroke="#c7a1ff" stroke-width="1.4" transform="rotate(18 12 14)"/><rect x="31" y="8" width="7" height="7" rx="1" fill="#2c2640" stroke="#c7a1ff" stroke-width="1.4" transform="rotate(-22 34 12)"/><rect x="10" y="32" width="9" height="7" rx="1" fill="#2c2640" stroke="#8a4fe0" stroke-width="1.4" transform="rotate(-12 14 35)"/><rect x="32" y="31" width="7" height="8" rx="1" fill="#2c2640" stroke="#8a4fe0" stroke-width="1.4" transform="rotate(26 35 35)"/></g><circle cx="24" cy="24" r="6" fill="#f4eaff" filter="url(#gl)"/><circle cx="24" cy="24" r="12" fill="none" stroke="#c7a1ff" stroke-width="2" opacity=".7"/>`,
  ),
  'psi-combo': icon(
    'psi',
    rays(24, 24, 14, '#f4eaff', 0.15),
    `<g filter="url(#gl)" fill="#c7a1ff"><circle cx="14" cy="30" r="6"/><circle cx="32" cy="18" r="6" opacity=".8"/><circle cx="20" cy="12" r="3" opacity=".6"/></g><g fill="none" stroke="#f4eaff" stroke-width="2" stroke-linecap="round"><path d="M6 38 L22 24 M20 34 L38 12"/></g>`,
  ),
  'force-wave': icon(
    'psi',
    rays(24, 24, 16, '#f4eaff', 0.25),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M10 10 C26 14 26 34 10 38" stroke="#c7a1ff" stroke-width="3"/><path d="M18 10 C34 16 34 32 18 38" stroke="#8a4fe0" stroke-width="3" opacity=".8"/><path d="M26 12 C40 18 40 30 26 36" stroke="#f4eaff" stroke-width="2.6" opacity=".7"/></g>`,
  ),
  'rocket-fist': icon(
    'gear',
    rays(24, 24, 15, '#fff1d6', 0.25),
    `<g filter="url(#ds)"><rect x="4" y="21" width="16" height="6" rx="2" fill="#3a3f48" stroke="#8a919d" stroke-width="1.4"/><rect x="22" y="15" width="18" height="18" rx="4" fill="#586070" stroke="#c9ced8" stroke-width="2"/></g><g fill="#ff7a1a" filter="url(#gl)"><path d="M4 24 L-2 20 L-2 28 Z"/></g><g stroke="#15171b" stroke-width="1.6"><path d="M28 18 V30 M34 18 V30"/></g>`,
  ),
  'siege-protocol': icon(
    'gear',
    rays(24, 24, 20, '#fff1d6', 0.3),
    `<g filter="url(#ds)"><path d="M4 30 H30 L34 26 H44 V32 H34 L30 36 H4 Z" fill="#3a3f48" stroke="#8a919d" stroke-width="2"/><rect x="10" y="22" width="12" height="8" rx="2" fill="#586070" stroke="#c9ced8" stroke-width="1.6"/></g><path d="M44 29 H48" stroke="#fff1d6" stroke-width="4" stroke-linecap="round" filter="url(#gl)"/><g fill="#ff7a1a" filter="url(#gl)"><circle cx="14" cy="33" r="1.8"/><circle cx="21" cy="33" r="1.8"/></g><path d="M8 42 H26" stroke="#c9ced8" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'attack-drone': icon(
    'gear',
    rays(24, 22, 14, '#fff1d6', 0.2),
    `<g filter="url(#ds)"><ellipse cx="24" cy="26" rx="11" ry="7" fill="#586070" stroke="#c9ced8" stroke-width="2"/><rect x="21" y="16" width="6" height="4" fill="#3a3f48"/></g><path d="M8 14 H40" stroke="#c9ced8" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="26" r="3.4" fill="#ff7a1a" filter="url(#gl)"/><path d="M24 34 V42" stroke="#ffb455" stroke-width="2" stroke-dasharray="2 2"/>`,
  ),
  'repulse-blaster': icon(
    'gear',
    rays(24, 24, 16, '#dff4ff', 0.3),
    `<g filter="url(#ds)"><circle cx="12" cy="26" r="8" fill="#3a3f48" stroke="#8a919d" stroke-width="2"/></g><g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M22 18 C28 22 28 30 22 34" stroke="#9fd8ff" stroke-width="3"/><path d="M29 14 C38 20 38 32 29 38" stroke="#3aa0ff" stroke-width="3.2"/><path d="M36 10 C48 18 48 34 36 42" stroke="#eaf8ff" stroke-width="2.8" opacity=".8"/></g><circle cx="12" cy="26" r="3.4" fill="#9fd8ff" filter="url(#gl)"/>`,
  ),
  'laser-pylons': icon(
    'gear',
    rays(24, 24, 20, '#fff1d6', 0.3),
    `<g filter="url(#ds)" stroke="#c9ced8" stroke-width="1.6"><path d="M7 38 L9 14 H17 L19 38 Z" fill="#3a3f48"/><path d="M29 38 L31 14 H39 L41 38 Z" fill="#586070"/></g><g fill="#ff7a1a" filter="url(#gl)"><circle cx="13" cy="12" r="3"/><circle cx="35" cy="12" r="3"/></g><path d="M13 12 L46 30 M35 12 L2 30" stroke="#fff1d6" stroke-width="2.2" stroke-linecap="round" filter="url(#gl)"/>`,
  ),
  overdrive: icon(
    'gear',
    rays(24, 24, 20, '#fff1d6', 0.35),
    `<g filter="url(#ds)"><circle cx="24" cy="24" r="12" fill="#3a3f48" stroke="#c9ced8" stroke-width="2"/></g><g fill="#ff7a1a" stroke="#15171b" stroke-width="1.2" filter="url(#gl)"><path d="M24 3 L28 12 H20 Z"/><path d="M24 45 L20 36 H28 Z"/><path d="M3 24 L12 20 V28 Z"/><path d="M45 24 L36 28 V20 Z"/></g><path d="M18 24 L22 28 L31 18" fill="none" stroke="#ffd9a0" stroke-width="3" stroke-linecap="round"/>`,
  ),
  'mech-combo': icon(
    'gear',
    rays(24, 24, 14, '#fff1d6', 0.15),
    `<g filter="url(#ds)" fill="#586070" stroke="#c9ced8" stroke-width="1.6"><rect x="5" y="26" width="12" height="12" rx="2"/><rect x="18" y="16" width="12" height="12" rx="2"/><rect x="31" y="8" width="12" height="12" rx="2"/></g><g fill="#ff7a1a"><circle cx="11" cy="32" r="2"/><circle cx="24" cy="22" r="2"/><circle cx="37" cy="14" r="2"/></g>`,
  ),
  'hydraulic-smash': icon(
    'gear',
    rays(24, 28, 16, '#fff1d6', 0.3),
    `<g filter="url(#ds)"><rect x="14" y="6" width="20" height="10" rx="2" fill="#3a3f48" stroke="#8a919d" stroke-width="1.6"/><rect x="20" y="16" width="8" height="12" fill="#c9ced8"/><rect x="12" y="28" width="24" height="10" rx="3" fill="#586070" stroke="#c9ced8" stroke-width="2"/></g><g stroke="#ff7a1a" stroke-width="2.6" stroke-linecap="round" filter="url(#gl)"><path d="M6 42 H42 M10 38 L4 44 M38 38 L44 44"/></g>`,
  ),
  'sonic-boom': icon(
    'sonic',
    rays(24, 24, 16, '#eafcff', 0.25),
    `<g filter="url(#ds)"><circle cx="14" cy="24" r="8" fill="#2b2f35" stroke="#7ae8ff" stroke-width="2"/><ellipse cx="17" cy="25" rx="3" ry="4.2" fill="#04080a"/></g><g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M26 15 C30 20 30 28 26 33" stroke="#eafcff" stroke-width="3"/><path d="M32 11 C38 18 38 30 32 37" stroke="#7ae8ff" stroke-width="3"/><path d="M38 7 C46 16 46 32 38 41" stroke="#19c4e0" stroke-width="2.6" opacity=".8"/></g>`,
  ),
  'vibration-punch': icon(
    'sonic',
    rays(24, 24, 14, '#eafcff', 0.25),
    `<g filter="url(#ds)"><rect x="18" y="16" width="20" height="16" rx="4" fill="#2b2f35" stroke="#7ae8ff" stroke-width="2"/></g><g fill="none" stroke="#7ae8ff" stroke-width="2.4" stroke-linecap="round" filter="url(#gl)"><path d="M12 14 L8 18 L12 22 L8 26 L12 30 L8 34"/><circle cx="28" cy="24" r="5"/></g>`,
  ),
  'resonance-barrier': icon(
    'sonic',
    rays(24, 24, 14, '#eafcff', 0.2),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><circle cx="24" cy="24" r="17" stroke="#7ae8ff" stroke-width="2.6"/><circle cx="24" cy="24" r="11" stroke="#19c4e0" stroke-width="2.2" opacity=".8"/><circle cx="24" cy="24" r="5" stroke="#eafcff" stroke-width="2.4"/></g>`,
  ),
  'resonance-break': icon(
    'sonic',
    rays(24, 24, 14, '#eafcff', 0.2),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M6 24 H20" stroke="#eafcff" stroke-width="2.4"/><path d="M12 18 C16 22 16 26 12 30" stroke="#7ae8ff" stroke-width="2"/></g><g filter="url(#ds)"><path d="M28 18 H33 L38 13 V35 L33 30 H28 Z" fill="#2b2f35" stroke="#7ae8ff" stroke-width="2"/></g><path d="M25 38 L43 10" stroke="#ff5a5a" stroke-width="3" stroke-linecap="round"/><path d="M30 36 l3 -6 l-3 -2 l4 -5" fill="none" stroke="#eafcff" stroke-width="1.8" stroke-linecap="round"/>`,
  ),
  dissonance: icon(
    'sonic',
    rays(24, 24, 16, '#eafcff', 0.3),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M4 24 C10 10 14 38 20 24 C26 10 30 38 36 24 C40 16 42 20 44 24" stroke="#eafcff" stroke-width="3"/><path d="M4 30 C10 18 14 44 20 30 C26 18 30 44 36 30" stroke="#19c4e0" stroke-width="2" opacity=".7"/></g>`,
  ),
  shatterwave: icon(
    'sonic',
    rays(10, 24, 20, '#eafcff', 0.25),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M12 16 C17 20 17 28 12 32" stroke="#eafcff" stroke-width="4"/><path d="M20 10 C30 18 30 30 20 38" stroke="#7ae8ff" stroke-width="4.6"/><path d="M29 4 C44 16 44 32 29 44" stroke="#19c4e0" stroke-width="5.2"/></g><circle cx="7" cy="24" r="3" fill="#eafcff"/>`,
  ),
  'sonic-combo': icon(
    'sonic',
    rays(24, 24, 14, '#eafcff', 0.15),
    `<g filter="url(#gl)" fill="none" stroke="#7ae8ff" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="32" r="5"/><circle cx="24" cy="22" r="5"/><circle cx="36" cy="12" r="5"/></g><path d="M6 40 L20 28 M18 36 L34 20" stroke="#eafcff" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'gauntlet-blast': icon(
    'sonic',
    rays(24, 24, 16, '#eafcff', 0.25),
    `<g filter="url(#ds)"><rect x="4" y="18" width="12" height="12" rx="3" fill="#2b2f35" stroke="#7ae8ff" stroke-width="2"/><rect x="32" y="18" width="12" height="12" rx="3" fill="#2b2f35" stroke="#7ae8ff" stroke-width="2"/></g><g fill="none" stroke="#eafcff" stroke-width="2.6" stroke-linecap="round" filter="url(#gl)"><path d="M18 14 C22 20 22 28 18 34 M30 14 C26 20 26 28 30 34"/></g>`,
  ),
  'time-combo': icon(
    'time',
    rays(24, 24, 14, '#f0fdff', 0.15),
    `<g fill="none" stroke="#8defff" stroke-width="2.4" stroke-linecap="round" filter="url(#gl)"><circle cx="12" cy="32" r="5"/><circle cx="24" cy="22" r="5" opacity=".75"/><circle cx="36" cy="12" r="5" opacity=".5"/></g><path d="M6 40 L20 28 M18 36 L34 20" stroke="#b98a4a" stroke-width="2.2" stroke-linecap="round"/>`,
  ),
  'temporal-fist': icon(
    'time',
    rays(24, 24, 16, '#f0fdff', 0.25),
    `<g filter="url(#ds)"><rect x="14" y="16" width="20" height="16" rx="5" fill="#4a525c" stroke="#8defff" stroke-width="2.2"/></g><g fill="none" stroke="#b98a4a" stroke-width="2.6" stroke-linecap="round"><circle cx="24" cy="24" r="12" opacity=".8"/><path d="M24 24 V15"/></g>`,
  ),
  'rewind-time': icon(
    'time',
    rays(24, 24, 16, '#fff4cf', 0.25),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><circle cx="24" cy="24" r="16" stroke="#ffd36a" stroke-width="2.8"/><circle cx="24" cy="24" r="11" stroke="#2f7bff" stroke-width="1.8" opacity=".7"/></g><g fill="none" stroke="#fff4cf" stroke-width="2.8" stroke-linecap="round"><path d="M17 20 A9 9 0 1 1 15 28"/><path d="M12 14 V22 H20"/></g>`,
  ),
  'time-snare': icon(
    'time',
    rays(24, 24, 16, '#fff4cf', 0.3),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><circle cx="30" cy="24" r="10" stroke="#ffd66b" stroke-width="2.6"/><path d="M30 24 V17 M30 24 L35 27" stroke="#fff4cf" stroke-width="2.4"/><path d="M6 24 H18 M12 18 L6 24 L12 30" stroke="#ffd66b" stroke-width="2.6" opacity=".85"/><circle cx="10" cy="24" r="4" stroke="#fff4cf" stroke-width="1.6" stroke-dasharray="2 3" opacity=".7"/></g>`,
  ),
  'chrono-slash': icon(
    'time',
    rays(24, 24, 16, '#fff4cf', 0.25),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><path d="M8 38 C14 14 30 8 42 10" stroke="#2f7bff" stroke-width="5" opacity=".8"/><path d="M8 38 C14 14 30 8 42 10" stroke="#ffd36a" stroke-width="2.4"/><path d="M14 40 C20 22 32 16 44 18" stroke="#fff4cf" stroke-width="1.6" opacity=".7"/></g><circle cx="42" cy="10" r="2.6" fill="#fff4cf" filter="url(#gl)"/>`,
  ),
  afterimage: icon(
    'time',
    rays(24, 24, 14, '#fff4cf', 0.2),
    `<g fill="none" stroke-linecap="round" stroke-width="2.6"><g stroke="#2f7bff" opacity=".4"><circle cx="9" cy="13" r="3.4"/><path d="M9 17 V28 M9 28 L5 37 M9 28 L14 37 M9 21 L16 25"/></g><g stroke="#ffd36a" opacity=".65"><circle cx="21" cy="13" r="3.4"/><path d="M21 17 V28 M21 28 L17 37 M21 28 L26 37 M21 21 L28 25"/></g><g stroke="#fff4cf" filter="url(#gl)"><circle cx="34" cy="13" r="3.4"/><path d="M34 17 V28 M34 28 L30 37 M34 28 L39 37 M34 21 L42 25"/></g></g>`,
  ),
  'age-acceleration': icon(
    'time',
    rays(24, 24, 15, '#fff4cf', 0.2),
    `<g filter="url(#ds)"><path d="M13 6 H35 M13 42 H35" stroke="#ffd36a" stroke-width="3" stroke-linecap="round"/><path d="M15 7 C15 18 24 20 24 24 C24 28 15 30 15 41 H33 C33 30 24 28 24 24 C24 20 33 18 33 7 Z" fill="#2a3f6a" stroke="#fff4cf" stroke-width="2"/></g><path d="M18 38 H30 L24 31 Z" fill="#ffd36a"/><path d="M24 24 V31" stroke="#ffd36a" stroke-width="1.6"/>`,
  ),
  'time-stop': icon(
    'time',
    rays(24, 24, 20, '#fff4cf', 0.35),
    `<g fill="none" stroke-linecap="round" filter="url(#gl)"><circle cx="24" cy="24" r="17" stroke="#ffd36a" stroke-width="3"/><circle cx="24" cy="24" r="11" stroke="#2f7bff" stroke-width="2.4" stroke-dasharray="5 3"/></g><g fill="#fff4cf" filter="url(#gl)"><rect x="17" y="15" width="5" height="18" rx="1.5"/><rect x="26" y="15" width="5" height="18" rx="1.5"/></g><g stroke="#fff4cf" stroke-width="2.4" stroke-linecap="round"><path d="M24 2 V6 M24 42 V46 M2 24 H6 M42 24 H46"/></g>`,
  ),
  'crystal-arsenal': icon(
    'crystal',
    rays(24, 24, 18, '#e9e2ff', 0.25),
    `<g filter="url(#ds)"><path d="M24 3 L28 10 L27 28 L24 31 L21 28 L20 10 Z" fill="#7b6cff" stroke="#e9e2ff" stroke-width="1.5"/><path d="M8 40 L12 30 L17 31 L18 42 Z" fill="#5a4bbf" stroke="#e9e2ff" stroke-width="1.4"/><path d="M36 42 L35 30 L40 29 L44 40 Z" fill="#4aa8ff" stroke="#e9e2ff" stroke-width="1.4"/></g><g stroke="#e9e2ff" stroke-width="2" stroke-linecap="round" fill="none"><path d="M24 31 V44"/><path d="M19 32 H29"/></g>`,
  ),
  'crystal-slide': icon(
    'crystal',
    rays(24, 24, 15, '#e9e2ff', 0.2),
    `<g stroke="#4aa8ff" stroke-width="2.4" stroke-linecap="round" opacity=".9"><path d="M4 30 H22"/><path d="M6 36 H26"/><path d="M8 24 H20"/></g><g filter="url(#ds)"><path d="M24 32 L34 20 L44 30 L40 38 L28 40 Z" fill="#7b6cff" stroke="#e9e2ff" stroke-width="1.8"/></g><g fill="#e9e2ff"><path d="M36 14 L39 22 L33 22 Z"/><path d="M44 18 L46 25 L41 24 Z"/></g>`,
  ),
  'ink-slash': icon(
    'ink',
    rays(24, 24, 14, '#f2eee3', 0.16),
    `<path d="M5 34 C10 12 32 6 44 16 C34 14 18 20 12 38 Z" fill="#050505" stroke="#f2eee3" stroke-width="1.4" stroke-linejoin="round" filter="url(#ds)"/><g fill="#050505" opacity=".85"><circle cx="40" cy="30" r="2.4"/><circle cx="35" cy="37" r="1.6"/><circle cx="43" cy="37" r="1.2"/></g>`,
  ),
  'ink-serpent': icon(
    'ink',
    rays(24, 24, 12, '#f2eee3', 0.14),
    `<path d="M6 36 C8 22 20 28 24 22 C28 16 18 10 28 8 C38 6 42 16 38 22 C34 28 30 32 36 38" fill="none" stroke="#050505" stroke-width="6" stroke-linecap="round" filter="url(#ds)"/><path d="M6 36 C8 22 20 28 24 22 C28 16 18 10 28 8 C38 6 42 16 38 22" fill="none" stroke="#f2eee3" stroke-width="1.2" stroke-linecap="round" opacity=".55"/><circle cx="37" cy="39" r="2.4" fill="#f2eee3"/>`,
  ),
  'ink-bull': icon(
    'ink',
    rays(24, 24, 16, '#f2eee3', 0.16),
    `<path d="M6 30 C8 22 16 20 24 22 C32 20 40 22 42 28 C43 34 38 38 34 38 L33 44 L29 44 L28 39 L18 39 L17 44 L13 44 L12 38 C8 38 5 34 6 30 Z" fill="#050505" stroke="#f2eee3" stroke-width="1.3" stroke-linejoin="round" filter="url(#ds)"/><path d="M8 24 C2 22 2 14 6 10 C6 16 9 19 13 22 Z M40 24 C46 22 46 14 42 10 C42 16 39 19 35 22 Z" fill="#050505" stroke="#f2eee3" stroke-width="1"/><path d="M15 30 L21 32 L16 33 Z M33 30 L27 32 L32 33 Z" fill="#f2eee3"/><g fill="none" stroke="#f2eee3" stroke-width="1" opacity=".55"><path d="M14 26 C18 24 22 26 26 24"/><path d="M26 28 C30 26 34 28 38 26"/></g>`,
  ),
  'ink-clone': icon(
    'ink',
    rays(24, 24, 13, '#f2eee3', 0.14),
    `<ellipse cx="24" cy="40" rx="14" ry="4.5" fill="#050505" opacity=".85"/><g filter="url(#ds)" stroke="#f2eee3" stroke-width="1.2" fill="#050505"><circle cx="24" cy="10" r="4.6"/><path d="M24 15 V28 M24 19 L15 25 M24 19 L33 14 M24 28 L18 38 M24 28 L30 38" fill="none" stroke="#050505" stroke-width="3.2" stroke-linecap="round"/></g><path d="M33 8 L38 28" stroke="#f2eee3" stroke-width="1.6" stroke-linecap="round"/>`,
  ),
  'disappearing-act': icon(
    'magic',
    rays(24, 24, 16, '#fff4c2', 0.2),
    `<g filter="url(#ds)"><ellipse cx="24" cy="30" rx="15" ry="9" fill="#5a4a78" opacity=".8"/><ellipse cx="17" cy="24" rx="9" ry="7" fill="#8a7aa8" opacity=".85"/><ellipse cx="31" cy="22" rx="9" ry="7" fill="#8a7aa8" opacity=".85"/><ellipse cx="24" cy="17" rx="8" ry="6" fill="#b4a4d0" opacity=".9"/></g><path d="M10 10 L12 14 L16 16 L12 18 L10 22 L8 18 L4 16 L8 14 Z M38 30 L39.5 33 L43 34.5 L39.5 36 L38 39 L36.5 36 L33 34.5 L36.5 33 Z" fill="#ffd86b" stroke="#fff4c2" stroke-width=".8"/>`,
  ),
  rabbit: icon(
    'magic',
    rays(24, 24, 15, '#fff4c2', 0.16),
    `<g filter="url(#ds)"><ellipse cx="18" cy="14" rx="3.6" ry="10" fill="#f6f3ee" stroke="#3a3340" stroke-width="1.4" transform="rotate(-8 18 14)"/><ellipse cx="29" cy="14" rx="3.6" ry="10" fill="#f6f3ee" stroke="#3a3340" stroke-width="1.4" transform="rotate(10 29 14)"/><ellipse cx="18" cy="14" rx="1.4" ry="6.5" fill="#f2a6b6" transform="rotate(-8 18 14)"/><circle cx="24" cy="31" r="11" fill="#f6f3ee" stroke="#3a3340" stroke-width="1.6"/><circle cx="20" cy="29" r="1.6" fill="#16161c"/><circle cx="28" cy="29" r="1.6" fill="#16161c"/><circle cx="24" cy="33.5" r="1.8" fill="#f2a6b6"/></g>`,
  ),
  'card-barrage': icon(
    'magic',
    rays(24, 24, 17, '#fff4c2', 0.18),
    `<g filter="url(#ds)" stroke="#2a2a35" stroke-width="1.4"><rect x="6" y="14" width="15" height="21" rx="2" fill="#faf6ee" transform="rotate(-24 13 24)"/><rect x="16" y="10" width="15" height="21" rx="2" fill="#faf6ee" transform="rotate(-4 24 20)"/><rect x="27" y="14" width="15" height="21" rx="2" fill="#faf6ee" transform="rotate(18 34 24)"/></g><path d="M24 17 L28 22 L24 29 L20 22 Z" fill="#d23a4a"/><circle cx="35" cy="22" r="2.6" fill="#15151c"/>`,
  ),
  'scarf-hook': icon(
    'magic',
    rays(24, 24, 16, '#fff4c2', 0.2),
    `<g filter="url(#ds)"><path d="M6 36 C12 26 18 40 26 28 C32 20 36 24 42 14" fill="none" stroke="#15151c" stroke-width="6" stroke-linecap="round"/><path d="M6 36 C12 26 18 40 26 28" fill="none" stroke="#b3263a" stroke-width="4" stroke-linecap="round"/><path d="M26 28 C32 20 36 24 42 14" fill="none" stroke="#f6f3ee" stroke-width="4" stroke-linecap="round"/><circle cx="17" cy="32" r="2.6" fill="#e3b94a" stroke="#15151c" stroke-width="1.2"/><circle cx="26" cy="28" r="2.6" fill="#6a2fb0" stroke="#15151c" stroke-width="1.2"/><path d="M40 14 L46 6 L44 16 Z" fill="#e8ecf4" stroke="#15151c" stroke-width="1.4" stroke-linejoin="round"/></g>`,
  ),
  'lucky-hat': icon(
    'magic',
    rays(24, 24, 16, '#fff4c2', 0.18),
    `<g filter="url(#ds)"><ellipse cx="24" cy="36" rx="17" ry="5" fill="#15151c" stroke="#3a3a48" stroke-width="1.2"/><path d="M12 36 L14 12 H34 L36 36 Z" fill="#15151c" stroke="#3a3a48" stroke-width="1.2"/><rect x="12.6" y="27" width="22.8" height="5.4" fill="#b3263a"/></g><path d="M20 12 C18 4 24 2 25 8 C26 2 32 4 29 12" fill="#f6f3ee" stroke="#3a3340" stroke-width="1.2"/><path d="M36 8 L37 11 L40 12 L37 13 L36 16 L35 13 L32 12 L35 11 Z" fill="#ffd86b"/>`,
  ),
  'grand-illusion': icon(
    'magic',
    rays(24, 24, 20, '#fff4c2', 0.28),
    `<g filter="url(#ds)" stroke-linecap="round" fill="none"><g opacity=".6" stroke="#d9a6ff" stroke-width="2.4"><circle cx="11" cy="17" r="3.4" fill="#d9a6ff"/><path d="M11 21 V31 M11 24 L17 27 M11 31 L8 38 M11 31 L15 37"/><circle cx="37" cy="17" r="3.4" fill="#d9a6ff"/><path d="M37 21 V31 M37 24 L31 27 M37 31 L40 38 M37 31 L33 37"/></g><g stroke="#15151c" stroke-width="2.8"><circle cx="24" cy="16" r="4.2" fill="#15151c"/><path d="M24 20 V32 M24 24 L18 21 M24 24 L30 21 M24 32 L20 41 M24 32 L28 41"/></g></g><path d="M24 3 L26 8 L31 9 L26 11 L24 16 L22 11 L17 9 L22 8 Z" fill="#ffd86b" stroke="#fff4c2" stroke-width=".8"/>`,
  ),
  'magix-combo': icon(
    'magic',
    rays(24, 24, 12, '#fff4c2', 0.12),
    `<g fill="none" stroke-linecap="round" filter="url(#ds)"><path d="M8 38 L30 14" stroke="#15151c" stroke-width="4.4"/><path d="M8 38 L11 35 M28 16 L30.5 13.5" stroke="#f6f3ee" stroke-width="4.4"/></g><path d="M34 10 L36 15 L41 17 L36 19 L34 24 L32 19 L27 17 L32 15 Z" fill="#ffd86b" stroke="#fff4c2" stroke-width=".8"/>`,
  ),
  'wand-flourish': icon(
    'magic',
    rays(24, 24, 15, '#fff4c2', 0.14),
    `<g filter="url(#ds)"><path d="M10 40 L30 20" stroke="#15151c" stroke-width="4.4" stroke-linecap="round"/><path d="M10 40 L13 37" stroke="#f6f3ee" stroke-width="4.4" stroke-linecap="round"/></g><path d="M6 14 C16 4 34 6 42 20" fill="none" stroke="#ffd86b" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="1 5"/><path d="M36 28 L38 33 L43 35 L38 37 L36 42 L34 37 L29 35 L34 33 Z" fill="#b06cff"/>`,
  ),
  'volt-combo': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M8 36 L18 26 L14 22 L26 12" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M8 36 L18 26 L14 22 L26 12" fill="none" stroke="#fffbd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 40 L32 30 L28 26 L40 16" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M22 40 L32 30 L28 26 L40 16" fill="none" stroke="#fffbd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  'surge-blast': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M6 24 H40" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M6 24 L16 18 L22 30 L30 18 L42 24" fill="none" stroke="#fffbd0" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="24" r="5" fill="#dfeeff" stroke="#0a1a2e" stroke-width="1.6"/>`,
  ),
  flashstep: icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M6 34 L42 14" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M6 34 L22 26 L18 22 L42 14" fill="none" stroke="#fffbd0" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="34" r="4" fill="#dfeeff" opacity=".5"/><circle cx="40" cy="15" r="5" fill="#dfeeff" stroke="#0a1a2e" stroke-width="1.4"/>`,
  ),
  'arc-lash': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M6 36 L18 26 L14 22 L30 14 L26 10 L42 8" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M6 36 L18 26 L14 22 L30 14 L26 10 L42 8" fill="none" stroke="#fffbd0" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40" cy="9" r="4.5" fill="#fffbd0" filter="url(#gl)"/>`,
  ),
  'voltage-rush': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M8 14 L22 22 L12 30" fill="none" stroke="#19c4e0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M8 14 L22 22 L12 30" fill="none" stroke="#fffbd0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 14 L26 22 L36 30" fill="none" stroke="#19c4e0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M40 14 L26 22 L36 30" fill="none" stroke="#fffbd0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 40 L24 26 L32 40" fill="none" stroke="#19c4e0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M16 40 L24 26 L32 40" fill="none" stroke="#fffbd0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  'static-break': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<circle cx="24" cy="24" r="13" fill="none" stroke="#19c4e0" stroke-width="2.4" stroke-dasharray="4 4" filter="url(#gl)"/><path d="M30 4 L16 26 L25 26 L18 44 L36 20 L26 20 Z" fill="none" stroke="#19c4e0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M30 4 L16 26 L25 26 L18 44 L36 20 L26 20 Z" fill="#fffbd0" stroke="#0a1a2e" stroke-width="1.2" stroke-linejoin="round"/>`,
  ),
  'thunder-circuit': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M10 4 L14 14 L10 20 L16 30" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M10 4 L14 14 L10 20 L16 30" fill="none" stroke="#fffbd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 2 L28 14 L22 22 L26 34" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M24 2 L28 14 L22 22 L26 34" fill="none" stroke="#fffbd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 4 L34 14 L38 20 L32 30" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M38 4 L34 14 L38 20 L32 30" fill="none" stroke="#fffbd0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 42 H40" stroke="#8ff8ff" stroke-width="3" stroke-linecap="round" filter="url(#gl)"/><circle cx="24" cy="38" r="5" fill="#fffbd0" filter="url(#gl)"/>`,
  ),
  'volt-overdrive': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<circle cx="24" cy="26" r="14" fill="none" stroke="#19c4e0" stroke-width="3" filter="url(#gl)"/><path d="M30 4 L16 26 L25 26 L18 44 L36 20 L26 20 Z" fill="none" stroke="#19c4e0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M30 4 L16 26 L25 26 L18 44 L36 20 L26 20 Z" fill="#fffbd0" stroke="#0a1a2e" stroke-width="1.2" stroke-linejoin="round"/>`,
  ),
  'lightning-execution': icon(
    'sonic',
    rays(24, 24, 15, '#8ff8ff', 0.2),
    `<path d="M24 2 L18 18 L28 18 L14 46" fill="none" stroke="#19c4e0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".7" filter="url(#gl)"/><path d="M24 2 L18 18 L28 18 L14 46" fill="none" stroke="#fffbd0" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 44 H42" stroke="#8ff8ff" stroke-width="3" stroke-linecap="round" filter="url(#gl)"/><circle cx="14" cy="45" r="7" fill="none" stroke="#fffbd0" stroke-width="2" opacity=".7"/>`,
  ),
  'pistol-combo': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<g transform="translate(16 16) scale(1)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><g transform="translate(30 30) scale(1)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><path d="M24 14 H42" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M38 28 H46" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  ),
  'quickdraw-blast': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<g transform="translate(18 24) scale(1.3)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><circle cx="38" cy="24" r="6" fill="#fff6d0" filter="url(#gl)"/><path d="M26 24 H44" stroke="#ffd070" stroke-width="3" stroke-linecap="round"/>`,
  ),
  'dual-barrage': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<g transform="translate(14 14) scale(1)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><g transform="translate(14 32) scale(1)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><path d="M22 12 H22" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M22 16 H22" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M22 30 H22" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M22 34 H22" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  ),
  'explosive-rounds': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<circle cx="30" cy="24" r="11" fill="#ff8a1a" opacity=".85" filter="url(#gl)"/><circle cx="30" cy="24" r="5" fill="#fff6d0"/><g transform="translate(12 24) scale(1)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><path d="M22 24 H26" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  ),
  'ricochet-shot': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<g transform="translate(10 38) scale(0.9)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><path d="M16 34 L30 10 L44 30" fill="none" stroke="#ffd070" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/><circle cx="44" cy="30" r="3" fill="#fff6d0"/>`,
  ),
  'tactical-roll': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<circle cx="24" cy="26" r="11" fill="none" stroke="#e8c9a0" stroke-width="4" stroke-dasharray="14 6" filter="url(#ds)"/><g transform="translate(34 12) scale(0.7)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><path d="M8 14 H26" stroke="#ffd070" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  ),
  'quickdraw-execution': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<g transform="translate(14 14) scale(0.9)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><g transform="translate(14 32) scale(0.9)" filter="url(#ds)"><rect x="-10" y="-4" width="20" height="7" rx="2" fill="#8a8f9a" stroke="#17181d" stroke-width="1.4"/><rect x="-6" y="2" width="6" height="10" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="8" y="-2" width="7" height="3" fill="#cfd3dc"/></g><circle cx="38" cy="24" r="7" fill="#fff6d0" filter="url(#gl)"/><path d="M26 14 H34 M26 34 H34 M26 24 H40" stroke="#ffd070" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'machine-gun-rampage': icon(
    'fire',
    rays(24, 24, 15, '#ffe9b0', 0.18),
    `<g filter="url(#ds)"><rect x="6" y="19" width="26" height="9" rx="2" fill="#6a6f7a" stroke="#17181d" stroke-width="1.4"/><rect x="30" y="21" width="14" height="4" fill="#cfd3dc"/><rect x="14" y="26" width="7" height="14" rx="2" fill="#5a3a1c" stroke="#17181d" stroke-width="1.4"/><rect x="22" y="28" width="9" height="6" fill="#8a8f9a"/></g><path d="M44 18 H48" stroke="#ffd070" stroke-width="2" stroke-linecap="round"/><path d="M44 23 H48" stroke="#ffd070" stroke-width="2" stroke-linecap="round"/><path d="M44 28 H48" stroke="#ffd070" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'sickle-combo': icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M10 40 C10 20 24 8 40 10 C28 14 22 26 22 40" fill="#9aa58a" stroke="#14160e" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="36" width="8" height="8" rx="2" fill="#2a1c10"/>`,
  ),
  gravedigger: icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M10 40 C10 20 24 8 40 10 C28 14 22 26 22 40" fill="#9aa58a" stroke="#14160e" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="36" width="8" height="8" rx="2" fill="#2a1c10"/><path d="M8 44 H42" stroke="#6f8a3c" stroke-width="3" stroke-linecap="round"/>`,
  ),
  understrike: icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M6 40 H20" fill="none" stroke="#b6e06a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/><path d="M20 38 C24 20 34 12 42 8" fill="none" stroke="#e6ff9a" stroke-width="4" stroke-linecap="round" filter="url(#gl)"/>`,
  ),
  'reaper-sweep': icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M6 34 C16 44 34 44 44 30" fill="none" stroke="#b6e06a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/><path d="M8 34 C18 40 32 40 42 31" fill="none" stroke="#e6ff9a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/>`,
  ),
  'hook-and-drag': icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M10 40 C10 20 24 8 40 10 C28 14 22 26 22 40" fill="#9aa58a" stroke="#14160e" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="36" width="8" height="8" rx="2" fill="#2a1c10"/><path d="M44 40 H26" stroke="#e6ff9a" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 4"/>`,
  ),
  'shadow-crawl': icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<ellipse cx="22" cy="34" rx="16" ry="5" fill="#0e1606" opacity=".7"/><path d="M6 32 H34" fill="none" stroke="#b6e06a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/><path d="M14 28 H40" fill="none" stroke="#e6ff9a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/>`,
  ),
  'gravehook-launch': icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M10 40 C10 20 24 8 40 10 C28 14 22 26 22 40" fill="#9aa58a" stroke="#14160e" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="36" width="8" height="8" rx="2" fill="#2a1c10"/><path d="M10 44 L26 10" stroke="#e6ff9a" stroke-width="2.6" stroke-dasharray="3 3" stroke-linecap="round"/><path d="M30 8 L40 14 L36 22" fill="none" stroke="#b6e06a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  'grave-reaper': icon(
    'decay',
    rays(24, 24, 15, '#d6f08a', 0.2),
    `<path d="M10 40 C10 20 24 8 40 10 C28 14 22 26 22 40" fill="#9aa58a" stroke="#14160e" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="36" width="8" height="8" rx="2" fill="#2a1c10"/><path d="M12 16 L24 24 M36 16 L24 24 M24 8 V24" fill="none" stroke="#e6ff9a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" filter="url(#gl)"/>`,
  ),
  'spin-cycle': icon(
    'earth',
    rays(24, 24, 16, '#f3e3c2', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="24" r="6" fill="#a8573a" stroke="#22170c" stroke-width="1.6"/><path d="M24 24 L40 14" stroke="#7a3a28" stroke-width="5" stroke-linecap="round"/><circle cx="41" cy="13" r="4" fill="#d8c8b0" stroke="#22170c" stroke-width="1.6"/></g><path d="M8 24 C8 12 18 6 28 8 M40 28 C38 38 30 42 22 40 M12 34 C14 38 18 41 22 42" fill="none" stroke="#f3e3c2" stroke-width="2.2" stroke-linecap="round" opacity=".75"/><path d="M28 8 L24 4 M28 8 L32 5" stroke="#f3e3c2" stroke-width="2" stroke-linecap="round"/>`,
  ),
  'four-arm-uppercut': icon(
    'earth',
    rays(24, 24, 16, '#f3e3c2', 0.18),
    `<g filter="url(#ds)"><circle cx="24" cy="14" r="6" fill="#d8c8b0" stroke="#22170c" stroke-width="1.6"/><path d="M12 8 L19 20 M36 8 L29 20" stroke="#7a3a28" stroke-width="4" stroke-linecap="round"/><path d="M12 42 C12 32 18 26 22 22 M36 42 C36 32 30 26 26 22" stroke="#a8573a" stroke-width="5" stroke-linecap="round" fill="none"/></g><path d="M24 4 V0 M20 6 L18 2 M28 6 L30 2" stroke="#f3e3c2" stroke-width="1.6" stroke-linecap="round"/>`,
  ),
  'thunder-clap': icon(
    'earth',
    rays(24, 24, 20, '#f3e3c2', 0.3),
    `<g filter="url(#ds)"><path d="M8 26 L20 24 L22 30 L10 32 Z M40 26 L28 24 L26 30 L38 32 Z M10 16 L21 21 L19 25 L8 21 Z M38 16 L27 21 L29 25 L40 21 Z" fill="#7a3a28" stroke="#22170c" stroke-width="1.4"/></g><path d="M24 8 L21 18 L26 18 L22 28" stroke="#ffe680" stroke-width="2.6" fill="none" stroke-linejoin="round"/><circle cx="24" cy="24" r="14" fill="none" stroke="#f3e3c2" stroke-width="1.4" opacity=".6"/>`,
  ),
  'four-arm-smash': icon(
    'earth',
    rays(24, 24, 18, '#f3e3c2', 0.2),
    `<g filter="url(#ds)"><path d="M10 6 L16 24 M18 4 L21 24 M30 4 L27 24 M38 6 L32 24" stroke="#7a3a28" stroke-width="4.4" stroke-linecap="round"/><circle cx="16" cy="26" r="3.4" fill="#a8573a"/><circle cx="21" cy="26" r="3.4" fill="#a8573a"/><circle cx="27" cy="26" r="3.4" fill="#a8573a"/><circle cx="32" cy="26" r="3.4" fill="#a8573a"/></g><path d="M4 38 L12 32 L20 38 L24 30 L28 38 L36 32 L44 38" stroke="#22170c" stroke-width="2.4" fill="none" stroke-linejoin="round"/><path d="M6 42 H42" stroke="#f3e3c2" stroke-width="2" opacity=".6"/>`,
  ),
  'quake-barrage': icon(
    'earth',
    rays(24, 24, 16, '#f3e3c2', 0.2),
    `<g filter="url(#ds)" fill="#a8573a" stroke="#22170c" stroke-width="1.6"><circle cx="12" cy="14" r="5.5"/><circle cx="36" cy="14" r="5.5"/><circle cx="14" cy="32" r="5.5"/><circle cx="34" cy="32" r="5.5"/></g><path d="M18 14 H30 M18 32 H30 M6 22 H42" stroke="#f3e3c2" stroke-width="2.4" stroke-linecap="round" opacity=".75"/><circle cx="24" cy="24" r="4.5" fill="#fff4c2" opacity=".85"/>`,
  ),
  'fiery-fists': icon(
    'fire',
    rays(24, 24, 20, '#ffe9a3', 0.3),
    `<g filter="url(#ds)"><circle cx="13" cy="16" r="6" fill="#a8573a" stroke="#22170c" stroke-width="1.5"/><circle cx="35" cy="16" r="6" fill="#a8573a" stroke="#22170c" stroke-width="1.5"/><circle cx="14" cy="32" r="6" fill="#a8573a" stroke="#22170c" stroke-width="1.5"/><circle cx="34" cy="32" r="6" fill="#a8573a" stroke="#22170c" stroke-width="1.5"/></g><g fill="#ff9a1f" stroke="#fff0b0" stroke-width="1"><path d="M13 8 C9 4 14 2 13 0 C18 4 17 8 13 10 Z"/><path d="M35 8 C31 4 36 2 35 0 C40 4 39 8 35 10 Z"/><path d="M14 24 C10 20 15 18 14 16 C19 20 18 24 14 26 Z"/><path d="M34 24 C30 20 35 18 34 16 C39 20 38 24 34 26 Z"/></g>`,
  ),
  'four-fists': icon(
    'earth',
    rays(24, 24, 12, '#f3e3c2', 0.12),
    `<g filter="url(#ds)" fill="#a8573a" stroke="#22170c" stroke-width="1.6"><circle cx="12" cy="14" r="5.4"/><circle cx="36" cy="14" r="5.4"/><circle cx="14" cy="34" r="5.4"/><circle cx="34" cy="34" r="5.4"/></g><path d="M18 14 H30 M20 34 H28" stroke="#f3e3c2" stroke-width="2.2" stroke-linecap="round" opacity=".6"/>`,
  ),
  'double-fist': icon(
    'earth',
    rays(24, 24, 14, '#f3e3c2', 0.14),
    `<g filter="url(#ds)" fill="#a8573a" stroke="#22170c" stroke-width="1.6"><circle cx="30" cy="20" r="6.6"/><circle cx="34" cy="30" r="6.6"/></g><path d="M4 18 H20 M2 28 H22 M6 36 H20" stroke="#f3e3c2" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>`,
  ),
  'ink-spear': icon(
    'ink',
    rays(24, 24, 16, '#f2eee3', 0.16),
    `<g filter="url(#ds)"><path d="M6 42 L34 14" stroke="#4a2c18" stroke-width="3.4" stroke-linecap="round" fill="none"/><path d="M32 16 C36 9 40 6 44 4 C42 9 40 13 36 20 Z" fill="#050505" stroke="#f2eee3" stroke-width="1.2" stroke-linejoin="round"/><path d="M30 18 L26 14 M28 20 L23 18" stroke="#b01c24" stroke-width="2" stroke-linecap="round"/></g>`,
  ),
  masterpiece: icon(
    'ink',
    rays(24, 24, 20, '#f2eee3', 0.3),
    `<g filter="url(#ds)"><rect x="8" y="7" width="32" height="34" rx="2.5" fill="#efe6cf" stroke="#050505" stroke-width="2"/><rect x="6" y="5" width="36" height="4" rx="2" fill="#6b3a1c" stroke="#050505" stroke-width="1.4"/><rect x="6" y="39" width="36" height="4" rx="2" fill="#6b3a1c" stroke="#050505" stroke-width="1.4"/></g><path d="M13 32 C14 20 20 14 26 16 L24 12 L32 14 L30 18 C34 24 32 32 28 34 C24 30 20 34 13 32 Z" fill="#050505"/><circle cx="29" cy="20" r="1.4" fill="#efe6cf"/>`,
  ),
  'ink-combo': icon(
    'ink',
    rays(24, 24, 12, '#f2eee3', 0.12),
    `<g fill="none" stroke="#050505" stroke-linecap="round" filter="url(#ds)"><path d="M6 36 C12 22 22 14 38 12" stroke-width="5"/><path d="M10 40 C18 30 28 24 42 24" stroke-width="3.6"/></g><g fill="none" stroke="#f2eee3" stroke-linecap="round" opacity=".5"><path d="M6 36 C12 22 22 14 38 12" stroke-width="1"/></g>`,
  ),
  'brush-sweep': icon(
    'ink',
    rays(24, 24, 15, '#f2eee3', 0.14),
    `<g filter="url(#ds)"><path d="M8 40 L32 12" stroke="#6b3a1c" stroke-width="3.6" stroke-linecap="round"/><path d="M30 14 C36 6 44 6 45 8 C44 14 38 22 32 22 Z" fill="#050505" stroke="#f2eee3" stroke-width="1.2" stroke-linejoin="round"/></g><path d="M6 24 C14 30 26 36 40 34" fill="none" stroke="#050505" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  ),
  'shard-volley': icon(
    'crystal',
    rays(24, 24, 16, '#e9e2ff', 0.2),
    `<g filter="url(#ds)" fill="#7b6cff" stroke="#e9e2ff" stroke-width="1.5"><path d="M6 24 L24 20 L24 28 Z"/><path d="M8 12 L26 15 L22 21 Z"/><path d="M8 36 L22 27 L26 33 Z"/><path d="M14 6 L30 12 L24 17 Z"/><path d="M14 42 L24 31 L30 36 Z"/></g><circle cx="34" cy="24" r="5" fill="#4aa8ff" stroke="#e9e2ff" stroke-width="1.6"/>`,
  ),
  'crystal-wall': icon(
    'crystal',
    rays(24, 24, 15, '#e9e2ff', 0.2),
    `<g filter="url(#ds)"><path d="M3 38 L6 18 L10 38 Z" fill="#4338c9" stroke="#e9e2ff" stroke-width="1.5"/><path d="M9 38 L13 10 L18 38 Z" fill="#6f64ff" stroke="#e9e2ff" stroke-width="1.5"/><path d="M17 38 L24 4 L31 38 Z" fill="#7b6cff" stroke="#e9e2ff" stroke-width="1.8"/><path d="M24 4 L31 38 L24 38 Z" fill="#b9b0ff" opacity=".8"/><path d="M30 38 L35 10 L39 38 Z" fill="#6f64ff" stroke="#e9e2ff" stroke-width="1.5"/><path d="M38 38 L42 18 L45 38 Z" fill="#4338c9" stroke="#e9e2ff" stroke-width="1.5"/></g><path d="M3 41 Q24 47 45 41" fill="none" stroke="#4aa8ff" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'crystal-groundstrike': icon(
    'crystal',
    rays(24, 24, 17, '#e9e2ff', 0.25),
    `<g filter="url(#ds)" fill="#7b6cff" stroke="#e9e2ff" stroke-width="1.5"><path d="M5 44 L9 24 L13 44 Z"/><path d="M15 44 L21 16 L27 44 Z"/><path d="M29 44 L35 20 L40 44 Z"/><path d="M38 44 L42 30 L46 44 Z"/></g><path d="M14 8 L24 10 L30 8 L28 14 L18 14 Z" fill="#5a4bbf" stroke="#e9e2ff" stroke-width="1.4"/><path d="M4 45 H46" stroke="#4aa8ff" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'crystal-sovereign': icon(
    'crystal',
    rays(24, 24, 20, '#e9e2ff', 0.35),
    `<g filter="url(#ds)"><path d="M14 18 L24 8 L34 18 L32 38 L24 44 L16 38 Z" fill="#6f64ff" fill-opacity=".85" stroke="#e9e2ff" stroke-width="2.2"/></g><g fill="#e9e2ff" filter="url(#gl)"><path d="M16 12 L18 4 L21 11 Z"/><path d="M27 11 L30 4 L32 12 Z"/><path d="M21 10 L24 1 L27 10 Z"/></g><path d="M24 16 V38" stroke="#4aa8ff" stroke-width="2"/>`,
  ),
  'crystal-combo': icon(
    'crystal',
    rays(24, 24, 14, '#e9e2ff', 0.15),
    `<g filter="url(#ds)" fill="#6f64ff" stroke="#e9e2ff" stroke-width="1.6"><path d="M5 30 L11 24 L17 30 L11 38 Z"/><path d="M17 20 L24 12 L31 20 L24 30 Z"/><path d="M29 12 L37 5 L44 12 L37 21 Z"/></g>`,
  ),
  'crystal-crush': icon(
    'crystal',
    rays(24, 24, 16, '#e9e2ff', 0.25),
    `<g filter="url(#ds)"><path d="M12 6 L36 6 L40 22 L24 30 L8 22 Z" fill="#7b6cff" stroke="#e9e2ff" stroke-width="2"/></g><g stroke="#4aa8ff" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M6 40 L16 34 M42 40 L32 34 M24 44 V34"/></g>`,
  ),
  'plague-bloom': icon(
    'toxin',
    rays(24, 24, 18, '#e8ffc8', 0.3),
    `<g filter="url(#gl)" fill="#7dff3a"><circle cx="24" cy="24" r="6" opacity=".95"/><circle cx="14" cy="18" r="6" opacity=".7"/><circle cx="34" cy="18" r="6" opacity=".7"/><circle cx="12" cy="31" r="5" opacity=".6"/><circle cx="36" cy="31" r="5" opacity=".6"/><circle cx="24" cy="38" r="6" opacity=".7"/><circle cx="24" cy="10" r="4.5" opacity=".6"/></g><circle cx="24" cy="24" r="3" fill="#e8ffc8"/>`,
  ),
  // Shroud's combo: a knife mid-slash leaving a red arc.
  'knife-slash': icon(
    'shade',
    rays(26, 22, 12, '#ffd0c8', 0.12),
    `<path d="M6 38 C10 22 22 10 40 8" stroke="#ec2a34" stroke-width="5" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".9"/><g transform="translate(10 36) rotate(-45)" filter="url(#ds)">${KNIFE}</g>`,
  ),
  // Gutting Stab (heavy): a knife driven upward into a burst of blood.
  'gutting-stab': icon(
    'blood',
    rays(28, 16, 16, '#ffd0c8', 0.26),
    `<circle cx="30" cy="15" r="8" fill="url(#bd)" filter="url(#gl)"/><g transform="translate(9 41) rotate(-58)" filter="url(#ds)">${KNIFE}</g>`,
  ),
  // ---- Vesper (02/12/2026): bats, fangs and a red moon.
  'nightwing-volley': icon(
    'blood',
    rays(24, 24, 15, '#ffc0c8', 0.18),
    `${bat(14, 30, 0.9, -25)}${bat(26, 18, 1.1, 0)}${bat(36, 32, 0.9, 25)}<path d="M8 42 L22 32 M24 40 V28 M40 42 L30 32" stroke="#ff6a7a" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`,
  ),
  'vampiric-devour': icon(
    'blood',
    rays(24, 22, 14, '#ffc0c8', 0.2),
    `<path d="M12 12 C12 24 18 32 24 40 C30 32 36 24 36 12 C32 17 16 17 12 12 Z" fill="#f4eee4" stroke="#1a0610" stroke-width="1.6" stroke-linejoin="round"/><path d="M17 17 L20 30 L23 17 Z M25 17 L28 30 L31 17 Z" fill="#fffaf0" stroke="#1a0610" stroke-width="1.2" stroke-linejoin="round"/><path d="M24 40 C21 44 27 44 24 40 Z" fill="#b3121c"/><circle cx="24" cy="44" r="2.6" fill="#e5242e" filter="url(#gl)"/>`,
  ),
  'umbral-flight': icon(
    'blood',
    rays(24, 24, 16, '#ffc0c8', 0.22),
    `${bat(24, 24, 1.9, 0, '#14040a')}<circle cx="21" cy="21" r="1.4" fill="#ff6a7a"/><circle cx="27" cy="21" r="1.4" fill="#ff6a7a"/>`,
  ),
  'nocturne-cage': icon(
    'blood',
    rays(24, 24, 15, '#ffc0c8', 0.16),
    `<ellipse cx="24" cy="24" rx="17" ry="7" fill="none" stroke="#e5242e" stroke-width="2" opacity=".8" transform="rotate(-20 24 24)"/><ellipse cx="24" cy="24" rx="12" ry="5" fill="none" stroke="#ff8a9a" stroke-width="1.8" opacity=".8" transform="rotate(20 24 24)"/>${bat(12, 22, 0.8, -30)}${bat(36, 20, 0.8, 30)}${bat(24, 38, 0.8, 0)}${bat(24, 10, 0.8, 180)}`,
  ),
  'bloodfang-rend': icon(
    'blood',
    rays(26, 22, 13, '#ffd0c8', 0.18),
    `<path d="M8 36 C12 22 22 12 40 8 M14 40 C18 28 28 18 44 16 M4 30 C8 18 16 10 30 4" stroke="#ec2a34" stroke-width="3.4" fill="none" stroke-linecap="round" filter="url(#gl)"/><path d="M8 36 C12 22 22 12 40 8 M14 40 C18 28 28 18 44 16 M4 30 C8 18 16 10 30 4" stroke="#ffd0d4" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
  ),
  echolocation: icon(
    'blood',
    rays(24, 24, 18, '#ffc0c8', 0.2),
    `<circle cx="24" cy="24" r="6" fill="#b3121c" stroke="#2a0408" stroke-width="1.4"/><circle cx="24" cy="24" r="12" stroke="#ec2a34" stroke-width="2.4" fill="none" filter="url(#gl)"/><circle cx="24" cy="24" r="18" stroke="#ffd0d4" stroke-width="1.6" fill="none" opacity=".8"/>`,
  ),
  'blood-sucker': icon(
    'blood',
    rays(24, 22, 14, '#ffd0c8', 0.2),
    `<path d="M14 10 L20 30 L24 12 L28 30 L34 10" stroke="#ffd0d4" stroke-width="2.6" fill="#f4eef0" stroke-linejoin="round"/><path d="M24 30 C20 36 24 42 24 42 C24 42 28 36 24 30Z" fill="#ec2a34" stroke="#2a0408" stroke-width="1.2" filter="url(#gl)"/>`,
  ),
  'bat-tempest': icon(
    'blood',
    rays(24, 24, 18, '#ffc0c8', 0.3),
    `<circle cx="24" cy="22" r="13" fill="#b3121c" stroke="#2a0408" stroke-width="1.6" filter="url(#gl)"/><circle cx="20" cy="18" r="3" fill="#8a0e16" opacity=".7"/><circle cx="29" cy="26" r="2.4" fill="#8a0e16" opacity=".7"/>${bat(10, 38, 0.8, -20)}${bat(24, 40, 0.8, 0)}${bat(38, 38, 0.8, 20)}`,
  ),
  'claw-swipe': icon(
    'blood',
    rays(26, 22, 12, '#ffd0c8', 0.12),
    `<path d="M10 40 C14 24 24 12 40 10 M16 42 C20 30 30 20 44 18 M6 34 C10 22 18 14 32 8" stroke="#ec2a34" stroke-width="3" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".9"/>`,
  ),
  'fang-rend': icon(
    'blood',
    rays(28, 16, 16, '#ffd0c8', 0.26),
    `<circle cx="30" cy="16" r="8" fill="url(#bd)" filter="url(#gl)"/><path d="M10 40 L26 18 L22 40 Z" fill="#f4eee4" stroke="#1a0610" stroke-width="1.6" stroke-linejoin="round"/>`,
  ),
  // ---- Rawa (02/12/2026): kelp, mist, spores, the sabit and roots.
  // Rawa's kit (02/12/2026 redesign): chain, spin, snare, poison pool, low step, roots.
  'belati-rantai': icon(
    'toxin',
    rays(24, 24, 15, '#e8ffc8', 0.16),
    `<path d="M10 38 C6 20 20 8 34 14" stroke="#c8ccd8" stroke-width="2.6" stroke-dasharray="3 2.4" fill="none" stroke-linecap="round"/><path d="M34 14 C40 10 44 14 42 20 C40 16 36 16 34 18 Z" fill="#f4f7ee" stroke="#1d3a10" stroke-width="1.4" stroke-linejoin="round"/><circle cx="10" cy="38" r="3.4" fill="#8fd04a"/><path d="M26 40 L38 34" stroke="#8fd04a" stroke-width="3" stroke-linecap="round" filter="url(#gl)"/>`,
  ),
  'pusaran-sabit': icon(
    'toxin',
    rays(24, 24, 18, '#e8ffc8', 0.22),
    `<circle cx="24" cy="24" r="12" fill="none" stroke="#c8ccd8" stroke-width="2" stroke-dasharray="3 2.4"/><path d="M24 6 C34 6 42 14 42 24" stroke="#8fd04a" stroke-width="4" fill="none" stroke-linecap="round" filter="url(#gl)"/><path d="M24 42 C14 42 6 34 6 24" stroke="#8fd04a" stroke-width="4" fill="none" stroke-linecap="round" filter="url(#gl)"/><path d="M40 20 L44 24 L38 26" fill="#f4f7ee"/><circle cx="24" cy="24" r="4" fill="#3a5a28"/>`,
  ),
  'jerat-rawa': icon(
    'toxin',
    rays(24, 24, 14, '#e8ffc8', 0.14),
    `<ellipse cx="24" cy="30" rx="9" ry="4" fill="none" stroke="#c8ccd8" stroke-width="3" stroke-dasharray="3 2"/><ellipse cx="24" cy="24" rx="8" ry="3.4" fill="none" stroke="#c8ccd8" stroke-width="3" stroke-dasharray="3 2"/><path d="M6 40 C14 36 20 38 24 34" stroke="#8fd04a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M30 12 L36 20 L28 18 Z" fill="#f4f7ee" stroke="#1d3a10" stroke-width="1.2"/>`,
  ),
  'belit-akar': icon(
    'toxin',
    rays(24, 24, 15, '#e8ffc8', 0.18),
    `<ellipse cx="24" cy="40" rx="16" ry="4" fill="#142414" opacity=".7"/><path d="M14 42 C8 34 20 30 14 22 C10 16 18 12 16 6 M34 42 C40 34 28 30 34 22 C38 16 30 12 32 6" stroke="#1c3a14" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 42 C8 34 20 30 14 22 C10 16 18 12 16 6 M34 42 C40 34 28 30 34 22 C38 16 30 12 32 6" stroke="#8fd04a" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="11" cy="30" rx="3.2" ry="1.7" fill="#9bd04e"/><ellipse cx="37" cy="30" rx="3.2" ry="1.7" fill="#9bd04e"/><ellipse cx="19" cy="18" rx="3" ry="1.6" fill="#e6f7b0"/><ellipse cx="29" cy="18" rx="3" ry="1.6" fill="#e6f7b0"/>`,
  ),
  'empat-tetak': icon(
    'toxin',
    rays(24, 24, 15, '#e8ffc8', 0.16),
    `<path d="M10 8 L38 38 M18 6 L40 30 M6 18 L30 40 M26 6 L42 22" stroke="#f4f7ee" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M12 10 L36 36 M20 8 L38 28" stroke="#8fd04a" stroke-width="1.8" fill="none" stroke-linecap="round" filter="url(#gl)"/><circle cx="34" cy="40" r="2.2" fill="#c0392b"/><circle cx="40" cy="36" r="1.6" fill="#c0392b"/>`,
  ),
  'raja-paya': icon(
    'toxin',
    rays(24, 24, 18, '#e8ffc8', 0.3),
    `<path d="M24 8 L24 28" stroke="#f4f7ee" stroke-width="4" stroke-linecap="round"/><path d="M24 28 C18 32 10 34 6 44 M24 28 C30 32 38 34 42 44 M24 28 C20 36 22 40 18 46 M24 28 C28 36 26 40 30 46" stroke="#2f5a14" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M24 28 C18 32 10 34 6 44 M24 28 C30 32 38 34 42 44 M24 28 C20 36 22 40 18 46 M24 28 C28 36 26 40 30 46" stroke="#9bd04e" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="24" cy="10" r="4" fill="#e6f7b0" filter="url(#gl)"/>`,
  ),
  // ---- Gutrot (10/12/2026): rot green and dead grey.
  'ripper-pouncer': icon(
    'decay',
    rays(24, 26, 14, '#e8f7c0', 0.16),
    `<path d="M6 40 C14 30 22 14 40 12" stroke="#8fb0ee" stroke-width="2" stroke-dasharray="3 2.4" fill="none" stroke-linecap="round"/><g filter="url(#ds)"><path d="M26 34 C24 24 30 16 38 16 C42 16 44 20 41 24 C38 24 34 26 33 32 Z" fill="#4a6aa3" stroke="#0c1220" stroke-width="1.4"/><circle cx="38" cy="21" r="2" fill="#ffe45a"/></g><path d="M30 38 L36 33 M34 40 L40 35" stroke="#f1f5e6" stroke-width="2.4" stroke-linecap="round"/>`,
  ),
  'vomit-spill': icon(
    'decay',
    rays(24, 24, 15, '#efffc4', 0.16),
    `<ellipse cx="16" cy="22" rx="10" ry="11" fill="#95a05f" stroke="#181d10" stroke-width="1.6"/><circle cx="12" cy="17" r="1.8" fill="#e8ff4a"/><path d="M24 24 C30 20 36 22 42 20 C40 26 38 30 42 34 C34 34 30 30 24 30 Z" fill="#a9cf4a" stroke="#2f4510" stroke-width="1.2" filter="url(#gl)"/><circle cx="36" cy="40" r="2.4" fill="#a9cf4a"/><circle cx="28" cy="42" r="1.6" fill="#eeffb0"/>`,
  ),
  'flesh-explosion': icon(
    'decay',
    rays(24, 26, 18, '#e8f7c0', 0.2),
    `<circle cx="24" cy="26" r="9" fill="#7b8777" stroke="#151a14" stroke-width="1.6" filter="url(#ds)"/><path d="M24 26 L24 6 M24 26 L40 12 M24 26 L44 26 M24 26 L40 40 M24 26 L24 46 M24 26 L8 40 M24 26 L4 26 M24 26 L8 12" stroke="#a9cf4a" stroke-width="2.6" stroke-linecap="round" filter="url(#gl)"/><circle cx="24" cy="26" r="4" fill="#eeffb0"/><circle cx="38" cy="8" r="2.2" fill="#a9cf4a"/><circle cx="9" cy="42" r="2" fill="#a9cf4a"/><circle cx="41" cy="40" r="1.8" fill="#eeffb0"/>`,
  ),
  'vigorous-infection': icon(
    'decay',
    rays(24, 24, 14, '#efffc4', 0.14),
    `<path d="M6 30 C10 20 20 20 24 28 C28 20 38 20 42 30 C38 40 28 38 24 34 C20 38 10 40 6 30 Z" fill="#7b8777" stroke="#151a14" stroke-width="1.6"/><path d="M13 26 L16 32 L19 26 M29 26 L32 32 L35 26" fill="#f1f5e6" stroke="#151a14" stroke-width="1"/><circle cx="24" cy="10" r="2.6" fill="#a9cf4a" filter="url(#gl)"/><circle cx="18" cy="14" r="1.8" fill="#a9cf4a"/><circle cx="30" cy="13" r="1.8" fill="#eeffb0"/>`,
  ),
  'zombie-swarm': icon(
    'shade',
    rays(24, 30, 14, '#e2eadb', 0.18),
    `<path d="M0 40 H48 V48 H0 Z" fill="#161a14"/><g fill="#7b8777" stroke="#151a14" stroke-width="1.4" filter="url(#ds)"><circle cx="9" cy="30" r="5"/><circle cx="19" cy="22" r="5.4"/><circle cx="30" cy="22" r="5.4"/><circle cx="40" cy="30" r="5"/><rect x="6" y="34" width="6" height="6" rx="2"/><rect x="16" y="27" width="6" height="7" rx="2"/><rect x="27" y="27" width="6" height="7" rx="2"/><rect x="37" y="34" width="6" height="6" rx="2"/></g><g fill="#d6f23a"><circle cx="8" cy="29" r="1.2"/><circle cx="11" cy="29" r="1.2"/><circle cx="18" cy="21" r="1.2"/><circle cx="21" cy="21" r="1.2"/><circle cx="29" cy="21" r="1.2"/><circle cx="32" cy="21" r="1.2"/><circle cx="39" cy="29" r="1.2"/><circle cx="42" cy="29" r="1.2"/></g>`,
  ),
  'half-dead': icon(
    'decay',
    rays(24, 24, 15, '#e8f7c0', 0.16),
    `<path d="M4 38 C12 30 20 26 28 22" stroke="#a9cf4a" stroke-width="2" stroke-dasharray="3 2.4" fill="none" stroke-linecap="round" opacity=".8"/><g filter="url(#ds)"><path d="M26 16 C26 8 36 6 40 12 C44 18 42 28 38 32 C36 36 30 38 26 36 C22 34 22 28 24 24 Z" fill="#7b8777" stroke="#151a14" stroke-width="1.6"/><circle cx="35" cy="14" r="5.4" fill="#8f9b8a" stroke="#151a14" stroke-width="1.4"/><path d="M26 28 C20 28 14 32 10 38 C14 38 20 36 26 34" fill="#6b7767" stroke="#151a14" stroke-width="1.4"/><path d="M28 36 C30 40 34 40 36 37" fill="#4b5648" stroke="#151a14" stroke-width="1.2"/></g><circle cx="12" cy="14" r="1.8" fill="#a9cf4a"/>`,
  ),
  'gutrot-fists': icon(
    'decay',
    rays(26, 24, 12, '#e8f7c0', 0.12),
    `${fist(24, 26, 1.3, 'url(#gr)')}<path d="M10 14 C14 10 20 10 24 12" stroke="#a9cf4a" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/>`,
  ),
  'gutrot-maul': icon(
    'decay',
    rays(28, 16, 16, '#e8f7c0', 0.22),
    `${fist(26, 30, 1.7, 'url(#gr)')}<circle cx="34" cy="12" r="5" fill="#a9cf4a" opacity=".7" filter="url(#gl)"/>`,
  ),
  // ---- Brock (11/12/2026): stone and sandy light.
  'ground-wall': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `<ellipse cx="24" cy="40" rx="19" ry="4.5" fill="#1d1a16" opacity=".6"/><g filter="url(#ds)"><path d="M6 38 V16 L12 12 H20 V8 H30 V12 H38 L42 16 V38 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><path d="M6 24 H42 M16 12 V24 M28 24 V38 M20 8 V12" stroke="#1d1a16" stroke-width="1.2" fill="none"/><path d="M9 20 H18" stroke="#e6d9bd" stroke-width="1.8" stroke-linecap="round" opacity=".7"/></g><path d="M22 14 L26 26 L23 38" stroke="#1d1a16" stroke-width="1.4" fill="none"/>`,
  ),
  'ground-cannons': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `<g filter="url(#ds)"><circle cx="14" cy="16" r="6.5" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><circle cx="34" cy="14" r="6.5" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><circle cx="12" cy="34" r="6.5" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><circle cx="32" cy="34" r="7.5" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/></g><path d="M20 24 H44" stroke="#f3d79a" stroke-width="2.6" stroke-dasharray="4 3" stroke-linecap="round" filter="url(#gl)"/><circle cx="24" cy="24" r="3.4" fill="#d9b36a" filter="url(#gl)"/>`,
  ),
  'ground-step': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `<g filter="url(#ds)"><path d="M3 38 L10 32 H18 L14 38 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><path d="M15 32 L22 26 H30 L26 32 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><path d="M27 26 L34 20 H42 L38 26 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/></g><path d="M8 40 L44 14" stroke="#f3d79a" stroke-width="1.6" stroke-dasharray="2 3" opacity=".7"/><path d="M5 20 L10 12 M12 22 L16 14" stroke="#e6d9bd" stroke-width="2" stroke-linecap="round" opacity=".7"/>`,
  ),
  'seismic-spikes': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `<ellipse cx="24" cy="41" rx="19" ry="5" fill="#1d1a16" opacity=".6"/><path d="M4 38 L10 41 L7 45 M44 38 L38 41 L42 45 M20 45 L24 42 L29 46" stroke="#f3d79a" stroke-width="1.6" fill="none" stroke-linecap="round"/><g filter="url(#ds)"><path d="M18 37 L19.2 18.3 L23.4 3 L28.2 16.6 L30 37 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6" stroke-linejoin="round"/><path d="M19.5 18.6 L23.4 4.5 L23.7 21.7 Z" fill="#d8c69e"/><path d="M6.5 41 L7.6 25.6 L11.4 13 L15.8 24.2 L17.5 41 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.9 25.9 L11.4 14.5 L11.7 28.4 Z" fill="#d8c69e"/><path d="M30.5 42 L31.6 25.0 L35.5 11 L39.9 23.4 L41.5 42 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6" stroke-linejoin="round"/><path d="M31.9 25.3 L35.5 12.5 L35.7 28.1 Z" fill="#d8c69e"/></g>`,
  ),
  'boulder-snare': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `<ellipse cx="24" cy="40" rx="17" ry="4.5" fill="#1d1a16" opacity=".6"/><g filter="url(#ds)"><path d="M4 40 C4 26 6 16 14 10 C16 14 18 18 18 24 C20 28 20 34 18 40 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><path d="M44 40 C44 26 42 16 34 10 C32 14 30 18 30 24 C28 28 28 34 30 40 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/></g><path d="M9 20 H14 M9 28 H15 M39 20 H34 M39 28 H33" stroke="#1d1a16" stroke-width="1.3" stroke-linecap="round"/><circle cx="24" cy="26" r="3.6" fill="#d9b36a" filter="url(#gl)"/>`,
  ),
  'tectonic-cataclysm': icon(
    'earth',
    rays(24, 20, 18, '#fff0c8', 0.26),
    `<path d="M0 36 H48 V48 H0 Z" fill="#1d1a16"/><path d="M4 38 L16 33 L22 40 L30 32 L44 38" stroke="#f3d79a" stroke-width="2" fill="none" stroke-linecap="round" filter="url(#gl)"/><g filter="url(#ds)"><path d="M6 36 L9 18 L14 36 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><path d="M17 36 L21 8 L27 36 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/><path d="M30 36 L34 20 L39 36 Z" fill="#9a8f7e" stroke="#1d1a16" stroke-width="1.6"/></g><circle cx="24" cy="6" r="3" fill="#fff0c8" filter="url(#gl)"/>`,
  ),
  'quarrion-fists': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `${fist(24, 26, 1.3, '#9a8f7e', '#1d1a16')}<path d="M10 14 C14 10 20 10 24 12" stroke="#d9b36a" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/>`,
  ),
  'quarrion-maul': icon(
    'earth',
    rays(24, 24, 14, '#fff0c8', 0.16),
    `${fist(26, 30, 1.7, '#9a8f7e', '#1d1a16')}<path d="M12 10 L18 20 M38 8 L34 18" stroke="#f3d79a" stroke-width="2.2" stroke-linecap="round"/>`,
  ),
  'sabit-slash': icon(
    'toxin',
    rays(26, 22, 12, '#e8ffc8', 0.12),
    `<path d="M8 40 C12 24 24 12 42 10" stroke="#8fd04a" stroke-width="4" fill="none" stroke-linecap="round" filter="url(#gl)" opacity=".9"/><path d="M10 38 C16 30 26 24 36 22" stroke="#f4f7ee" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  ),
  'root-rend': icon(
    'toxin',
    rays(28, 16, 16, '#e8ffc8', 0.26),
    `<circle cx="30" cy="16" r="8" fill="#8fd04a" opacity=".8" filter="url(#gl)"/><path d="M8 42 C16 32 20 26 26 14" stroke="#4a6e2a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M8 42 C16 32 20 26 26 14" stroke="#b6e06a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  ),
};

let instance = 0;

/**
 * The icon's SVG markup. Gradient, filter and clip ids get a per-copy suffix: the same icon sits on
 * the desktop bar and on a touch button, and an id referenced from a hidden copy would not paint.
 */
export function abilityIcon(id: string | undefined): string | null {
  if (id?.startsWith('img:')) {
    const url = images().url(id.slice(4));
    return url ? `<img class="ab-pic" alt="" draggable="false" src="${url.replace(/"/g, '')}">` : null;
  }
  const svg = id ? ABILITY_ICONS[id] : undefined;
  if (!svg) return null;
  const n = ++instance;
  return svg.replace(/id="(\w+)"/g, `id="$1-${n}"`).replace(/url\(#(\w+)\)/g, `url(#$1-${n})`);
}
