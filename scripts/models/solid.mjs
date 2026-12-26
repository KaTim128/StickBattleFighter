/**
 * Offline modelling kit for the baked 3D bodies (TD-411). A body is a smooth union of capsules and ellipsoids, each tied to a bone and a
 * paint, meshed with surface nets; hard parts (armour, trims, flames) are lathes, spheres and rings tied to one bone. Everything the lighting
 * does not need to know at run time (surface noise, cracks, soft occlusion) is painted into the vertices, so phones only draw triangles.
 */
const hyp = Math.hypot;
let seed = 1;
export const reseed = (s) => {
  seed = s;
};
export const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// ---- vectors
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const addv = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const lerp3 = (a, b, t) => addv(a, sub(b, a), t);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => {
  const l = hyp(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Two directions square to `d`. */
export const sideways = (d) => {
  const u = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d));
  return [u, cross(d, u)];
};

// ---- noise
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const value = (x, y, z) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t) => t * t * (3 - 2 * t);
  const [u, w, q] = [s(x - i), s(y - j), s(z - k)];
  const c = (a, b, e) => hash(i + a, j + b, k + e);
  return mix(
    mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), w),
    mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), w),
    q,
  );
};
export const fbm = (p, f = 1) => {
  let a = 0;
  let k = 0.5;
  for (let i = 0; i < 4; i++) {
    a += value(p[0] * f, p[1] * f, p[2] * f) * k;
    f *= 2.03;
    k /= 2;
  }
  return a / 0.9375;
};
/** Distance to the nearest edge between random cells: a net of cracks. */
export const cracks = (p, f) => {
  const [x, y, z] = [p[0] * f, p[1] * f, p[2] * f];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const near = [];
  for (let a = -2; a <= 2; a++)
    for (let b = -2; b <= 2; b++)
      for (let c = -2; c <= 2; c++) {
        const q = [i + a, j + b, k + c];
        near.push([
          q[0] + hash(q[0], q[1], q[2]) - x,
          q[1] + hash(q[0] + 57, q[1], q[2]) - y,
          q[2] + hash(q[0], q[1] + 113, q[2]) - z,
        ]);
      }
  let m = near[0];
  for (const r of near) if (hyp(...r) < hyp(...m)) m = r;
  let d = 9;
  for (const r of near) {
    if (r === m) continue;
    const n = norm(sub(r, m));
    d = Math.min(d, 0.5 * ((m[0] + r[0]) * n[0] + (m[1] + r[1]) * n[1] + (m[2] + r[2]) * n[2]));
  }
  return d;
};

// ---- the soft body
export const cap = (bone, a, b, ra, rb, k = 0.04, paint = 0) => ({ bone, a, b, ra, rb, k, paint });
export const ell = (bone, p, r, k = 0.04, paint = 0) => ({ bone, p, r, k, paint });
/** A stretch of a limb or trunk whose cross-section is an oval: `ra` and `rb` are [half its height, half its width] at either end. */
export const oval = (bone, a, b, ra, rb, k = 0.04, paint = 0) => {
  const d = sub(b, a);
  const e = norm(d);
  // Width is across the body, or fore and aft on something that reaches out sideways (a wing).
  const across = Math.abs(e[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1];
  const side = norm(addv(across, e, -(across[0] * e[0] + across[1] * e[1] + across[2] * e[2])));
  return {
    bone,
    a,
    b,
    oval: [ra, rb],
    ra: Math.max(...ra),
    rb: Math.max(...rb),
    k,
    paint,
    e,
    side,
    up: cross(side, e),
  };
};
export const cut = (p, r, k = 0.02) => ({ p, r, k, cut: true });
export const dist = (q, x, y, z) => {
  if (q.a) {
    const d = sub(q.b, q.a);
    const h = clamp(
      ((x - q.a[0]) * d[0] + (y - q.a[1]) * d[1] + (z - q.a[2]) * d[2]) / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]),
    );
    if (q.oval) {
      const o = [x - q.a[0] - d[0] * h, y - q.a[1] - d[1] * h, z - q.a[2] - d[2] * h];
      const [high, wide] = [mix(q.oval[0][0], q.oval[1][0], h), mix(q.oval[0][1], q.oval[1][1], h)];
      return egg(
        o[0] * q.e[0] + o[1] * q.e[1] + o[2] * q.e[2],
        o[0] * q.up[0] + o[1] * q.up[1] + o[2] * q.up[2],
        o[0] * q.side[0] + o[1] * q.side[1] + o[2] * q.side[2],
        [Math.min(high, wide), high, wide],
      );
    }
    return hyp(x - q.a[0] - d[0] * h, y - q.a[1] - d[1] * h, z - q.a[2] - d[2] * h) - (q.ra + (q.rb - q.ra) * h);
  }
  return egg(x - q.p[0], y - q.p[1], z - q.p[2], q.r);
};
const egg = (X, Y, Z, [a, b, c]) => {
  const k0 = hyp(X / a, Y / b, Z / c);
  const k1 = hyp(X / (a * a), Y / (b * b), Z / (c * c));
  return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
};

/** What a model is made of: outlined solids, small trims without an outline, and flames. */
export class Model {
  constructor(bones) {
    this.bones = bones;
    this.v = [];
    this.groups = { solid: [], trim: [], flame: [] };
  }

  /** One vertex: place, direction, colour, [roughness, metal, glow, zone], [bone, bone, share of the first]. */
  push(p, n, c, m, s) {
    this.v.push([p, n, c, m, s]);
    return this.v.length - 1;
  }

  /** The smooth union of `prims`, `cell` metres between samples; `paint(p, n, paints)` gives each vertex its colour and material. */
  body(prims, cell, paint, { clip, group = 'solid', soft = 45 } = {}) {
    const solids = prims.filter((q) => !q.cut);
    const f = (x, y, z) => {
      let d = 9;
      for (const q of prims) {
        const e = dist(q, x, y, z);
        if (q.cut) {
          const h = Math.max(q.k - Math.abs(-e - d), 0) / q.k;
          d = Math.max(d, -e) + h * h * q.k * 0.25;
        } else {
          const h = Math.max(q.k - Math.abs(d - e), 0) / q.k;
          d = Math.min(d, e) - h * h * q.k * 0.25;
        }
      }
      return clip ? clip(d, x, y, z) : d;
    };
    const lo = [9, 9, 9];
    const hi = [-9, -9, -9];
    for (const q of solids)
      for (const [p, r] of q.a
        ? [
            [q.a, q.ra],
            [q.b, q.rb],
          ]
        : [[q.p, Math.max(...q.r)]])
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], p[i] - r - cell * 3);
          hi[i] = Math.max(hi[i], p[i] + r + cell * 3);
        }
    const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
    const id = (i, j, k) => i + nx * (j + ny * k);
    const D = new Float32Array(nx * ny * nz);
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; ) {
          const d = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
          D[id(i++, j, k)] = d;
          for (let s = Math.floor((Math.abs(d) / cell) * 0.45) - 2; s > 0 && i < nx; s--) D[id(i++, j, k)] = d;
        }
    const V = new Int32Array(nx * ny * nz).fill(-1);
    const EDGES = [];
    for (const a of [0, 1])
      for (const b of [0, 1]) EDGES.push([0, a, b, 1, a, b], [a, 0, b, a, 1, b], [a, b, 0, a, b, 1]);
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const at = [0, 0, 0];
          let m = 0;
          for (const [a, b, c, a2, b2, c2] of EDGES) {
            const p = D[id(i + a, j + b, k + c)];
            const q = D[id(i + a2, j + b2, k + c2)];
            if (p < 0 === q < 0) continue;
            const t = p / (p - q);
            at[0] += a + (a2 - a) * t;
            at[1] += b + (b2 - b) * t;
            at[2] += c + (c2 - c) * t;
            m++;
          }
          if (!m) continue;
          const p = [lo[0] + (i + at[0] / m) * cell, lo[1] + (j + at[1] / m) * cell, lo[2] + (k + at[2] / m) * cell];
          const e = cell * 0.6;
          const g = (ax) => {
            const o = [0, 0, 0];
            o[ax] = e;
            return f(...addv(p, o)) - f(...addv(p, o, -1));
          };
          const n = norm([g(0), g(1), g(2)]);
          const paints = {};
          const share = {};
          let total = 0;
          for (const q of solids) {
            const d = Math.max(-0.03, dist(q, ...p));
            const w = Math.exp(-d * 55);
            paints[q.paint] = (paints[q.paint] ?? 0) + w;
            total += w;
            share[q.bone] = (share[q.bone] ?? 0) + Math.exp(-d * soft);
          }
          for (const key of Object.keys(paints)) paints[key] /= total;
          const [first, second] = Object.entries(share).sort((a, b) => b[1] - a[1]);
          // How open the spot is: folds and armpits are darker.
          let open = 0;
          for (const r of [0.02, 0.05, 0.1]) open += clamp(f(...addv(p, n, r)) / r) / 3;
          const { colour, mat } = paint(p, n, paints);
          V[id(i, j, k)] = this.push(
            p,
            n,
            colour.map((c) => c * mix(0.45, 1, open)),
            mat,
            [Number(first[0]), Number(second?.[0] ?? first[0]), second ? first[1] / (first[1] + second[1]) : 1],
          );
        }
    const out = this.groups[group];
    const quad = (a, b, c, d, flip) => {
      if (Math.min(a, b, c, d) < 0) return;
      if (flip) out.push(a, b, c, a, c, d);
      else out.push(a, c, b, a, d, c);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const s = D[id(i, j, k)] < 0;
          const o = (a, b, c) => V[id(i - a, j - b, k - c)];
          if (s !== D[id(i + 1, j, k)] < 0) quad(o(0, 1, 1), o(0, 0, 1), o(0, 0, 0), o(0, 1, 0), s);
          if (s !== D[id(i, j + 1, k)] < 0) quad(o(1, 0, 1), o(1, 0, 0), o(0, 0, 0), o(0, 0, 1), s);
          if (s !== D[id(i, j, k + 1)] < 0) quad(o(1, 1, 0), o(0, 1, 0), o(0, 0, 0), o(1, 0, 0), s);
        }
  }

  /**
   * A turned shape: `profile` is [distance along the axis, radius] pairs from `at` toward `dir`; `squash` flattens it sideways. `worn`: it goes round a
   * limb, so its own ends push the pen line outward and never along the limb, where it would lie on the skin as a stray line.
   */
  lathe(bone, at, dir, profile, paint, { group = 'solid', around = 24, squash = 1, worn = false } = {}) {
    const d = norm(dir);
    const [u, w] = sideways(d);
    const rows = profile.map(([t, r], i) => {
      const [p, q] = [profile[Math.max(0, i - 1)], profile[Math.min(profile.length - 1, i + 1)]];
      const slope = [q[0] - p[0], q[1] - p[1]];
      return Array.from({ length: around + 1 }, (_, j) => {
        const a = (j / around) * Math.PI * 2;
        const out = addv([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a) * squash);
        const pos = addv(addv(at, d, t), out, r);
        const end = worn && (i < 2 || i > profile.length - 3);
        const n = end ? norm(out) : norm(addv([out[0] * slope[0], out[1] * slope[0], out[2] * slope[0]], d, -slope[1]));
        const { colour, mat } = paint(pos, n);
        return this.push(pos, n, colour, mat, [bone, bone, 1]);
      });
    });
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < around; j++)
        this.groups[group].push(
          rows[i][j],
          rows[i + 1][j],
          rows[i][j + 1],
          rows[i][j + 1],
          rows[i + 1][j],
          rows[i + 1][j + 1],
        );
  }

  ball(bone, at, r, paint, opts = {}) {
    const n = opts.rows ?? 12;
    const profile = Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * (opts.from ?? 0) + (i / n) * Math.PI * ((opts.to ?? 1) - (opts.from ?? 0));
      return [-Math.cos(a) * r, Math.sin(a) * r];
    });
    this.lathe(bone, at, opts.dir ?? [0, 1, 0], profile, paint, opts);
  }

  ring(bone, at, dir, R, r, paint, opts = {}) {
    const profile = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return [-Math.sin(a) * r, R + Math.cos(a) * r];
    });
    this.lathe(bone, at, dir, profile, paint, { group: 'trim', around: 28, ...opts });
  }

  /**
   * A bent sheet (cloth, a feather, a hood): `at(u, v)` gives the place for u, v in 0..1, `hang(u, v, p)` its [bone, bone, share]. The outside is the
   * side its normals point to; `flip` turns them round. Both sides are seen.
   */
  sheet(at, rows, cols, hang, paint, { group = 'solid', flip = false } = {}) {
    const e = 1e-3;
    const grid = Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: cols + 1 }, (_, j) => {
        const [u, v] = [i / rows, j / cols];
        const p = at(u, v);
        const [u1, v1] = [Math.min(u, 1 - e), Math.min(v, 1 - e)];
        const o = at(u1, v1);
        let n = norm(cross(sub(at(u1 + e, v1), o), sub(at(u1, v1 + e), o)));
        if (flip) n = [-n[0], -n[1], -n[2]];
        const { colour, mat } = paint(p, n, u, v);
        return this.push(p, n, colour, mat, hang(u, v, p));
      }),
    );
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++)
        this.groups[group].push(
          grid[i][j],
          grid[i + 1][j],
          grid[i][j + 1],
          grid[i][j + 1],
          grid[i + 1][j],
          grid[i + 1][j + 1],
        );
  }

  /**
   * A tongue of flame from `at`. Its vertices keep how far along they are and a phase, so the shader can make it lick. An outer skin holds a
   * hotter one inside.
   */
  flame(bone, at, dir, height, width, phase) {
    const d = norm(dir);
    const [u, w] = sideways(d);
    const N = 8;
    for (const [k, heat] of [
      [1, 0],
      [0.56, 1],
    ]) {
      const rows = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N;
        const sway = 0.14 * height * t;
        const c = addv(
          addv(addv(at, d, height * t), u, Math.sin(t * 5 + phase * 6.28) * sway),
          w,
          Math.cos(t * 4 + phase * 9) * sway,
        );
        const r = k * width * (1 - t * 0.35) * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.8 + 0.0004;
        return Array.from({ length: 9 }, (_, j) => {
          const a = (j / 8) * Math.PI * 2;
          const n = addv([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a));
          return this.push(addv(c, n, r), n, [t, heat, 0], [0, 0, 1, phase], [bone, bone, 1]);
        });
      });
      for (let i = 0; i < N; i++)
        for (let j = 0; j < 8; j++)
          this.groups.flame.push(
            rows[i][j],
            rows[i + 1][j],
            rows[i][j + 1],
            rows[i][j + 1],
            rows[i + 1][j],
            rows[i + 1][j + 1],
          );
    }
  }

  /** The file the game loads: a JSON header, the vertices (24 bytes each) and the triangles. */
  file(extra = {}) {
    const g = this.groups;
    // Each fist's own triangles come last, so the game can draw it again over whatever it holds.
    const parts = { rest: [], near: [], far: [] };
    const fists = ['N', 'F'].map(
      (k) => new Set(['ha', 'f1', 'f2', 'g1', 'g2', 'tm'].map((n) => this.bones.indexOf(n + k))),
    );
    for (let i = 0; i < g.solid.length; i += 3) {
      const of = g.solid.slice(i, i + 3).map((v) => this.v[v][4][0]);
      parts[of.every((b) => fists[0].has(b)) ? 'near' : of.every((b) => fists[1].has(b)) ? 'far' : 'rest'].push(
        g.solid[i],
        g.solid[i + 1],
        g.solid[i + 2],
      );
    }
    const index = [...parts.rest, ...parts.near, ...parts.far, ...g.trim, ...g.flame];
    const wide = this.v.length > 65535;
    const header = JSON.stringify({
      version: 1,
      bones: this.bones,
      vertices: this.v.length,
      solid: g.solid.length,
      near: parts.near.length,
      far: parts.far.length,
      trim: g.trim.length,
      flame: g.flame.length,
      wide,
      ...extra,
    });
    const pad = header.padEnd(Math.ceil((header.length + 4) / 4) * 4 - 4 + 4, ' ');
    const vb = new DataView(new ArrayBuffer(this.v.length * 24));
    this.v.forEach(([p, n, c, m, s], i) => {
      const o = i * 24;
      for (let k = 0; k < 3; k++) {
        vb.setInt16(o + k * 2, Math.round(clamp(p[k] / 4, -1, 1) * 32767), true);
        vb.setInt8(o + 8 + k, Math.round(clamp(n[k], -1, 1) * 127));
        vb.setUint8(o + 12 + k, Math.round(clamp(c[k]) * 255));
      }
      vb.setUint8(o + 15, Math.round(clamp(m[0]) * 255));
      for (let k = 1; k < 4; k++) vb.setUint8(o + 16 + k, Math.round(clamp(m[k]) * 255));
      vb.setUint8(o + 20, s[0]);
      vb.setUint8(o + 21, s[1]);
      vb.setUint8(o + 22, Math.round(s[2] * 255));
    });
    const ib = wide ? new Uint32Array(index) : new Uint16Array(index);
    const head = Buffer.from(pad, 'utf8');
    const size = Buffer.alloc(4);
    size.writeUInt32LE(head.length);
    return Buffer.concat([size, head, Buffer.from(vb.buffer), Buffer.from(ib.buffer)]);
  }
}
