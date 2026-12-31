/** Geometry builders. Everything here works in maths coordinates (z is up) and returns plain typed arrays. */
import type { Fn } from './compile';

export type V3 = [number, number, number];
export interface Mesh { pos: Float32Array; nor: Float32Array; idx: Uint32Array }
export type F3 = (x: number, y: number, z: number) => number;
export type F2 = (a: number, b: number) => number;

const ok = Number.isFinite;

class Builder {
  p: number[] = []; n: number[] = []; i: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; }
  done(): Mesh | null { return this.i.length ? { pos: new Float32Array(this.p), nor: new Float32Array(this.n), idx: new Uint32Array(this.i) } : null; }
}

export function merge(list: (Mesh | null)[]): Mesh | null {
  const m = list.filter((x): x is Mesh => !!x);
  if (!m.length) return null;
  if (m.length === 1) return m[0];
  const pos = new Float32Array(m.reduce((s, x) => s + x.pos.length, 0)), nor = new Float32Array(pos.length), idx = new Uint32Array(m.reduce((s, x) => s + x.idx.length, 0));
  let a = 0, b = 0;
  for (const x of m) {
    pos.set(x.pos, a); nor.set(x.nor, a);
    const o = a / 3; for (let k = 0; k < x.idx.length; k++) idx[b + k] = x.idx[k] + o;
    a += x.pos.length; b += x.idx.length;
  }
  return { pos, nor, idx };
}

/** Turn a one-sided sheet into a solid one: a second skin plus a rim along every open edge. */
export function thicken(m: Mesh, d: number): Mesh {
  const nv = m.pos.length / 3, B = new Builder();
  const top = new Float32Array(m.pos.length), bot = new Float32Array(m.pos.length), neg = new Float32Array(m.nor.length);
  for (let k = 0; k < m.pos.length; k++) { top[k] = m.pos[k] + m.nor[k] * d / 2; bot[k] = m.pos[k] - m.nor[k] * d / 2; neg[k] = -m.nor[k]; }
  const back = new Uint32Array(m.idx.length);
  const edges = new Map<number, [number, number]>();
  for (let k = 0; k < m.idx.length; k += 3) {
    const a = m.idx[k], b = m.idx[k + 1], c = m.idx[k + 2];
    back[k] = a; back[k + 1] = c; back[k + 2] = b;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const key = Math.min(p, q) * nv + Math.max(p, q);
      if (edges.has(key)) edges.delete(key); else edges.set(key, [p, q]);
    }
  }
  for (const [p, q] of edges.values()) {
    const e = [m.pos[q * 3] - m.pos[p * 3], m.pos[q * 3 + 1] - m.pos[p * 3 + 1], m.pos[q * 3 + 2] - m.pos[p * 3 + 2]];
    const n = [m.nor[p * 3], m.nor[p * 3 + 1], m.nor[p * 3 + 2]];
    let o = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]]; const l = Math.hypot(...o) || 1; o = o.map((c) => c / l);
    const at = (s: Float32Array, k: number) => B.v(s[k * 3], s[k * 3 + 1], s[k * 3 + 2], o[0], o[1], o[2]);
    const a = at(top, p), b = at(top, q), c = at(bot, q), f = at(bot, p);
    B.i.push(a, c, b, a, f, c);
  }
  return merge([{ pos: top, nor: m.nor, idx: m.idx }, { pos: bot, nor: neg, idx: back }, B.done()])!;
}

/**
 * Sheet over a square: P(a, b) gives a point, or null where the surface does not exist or leaves the box.
 * Corners that fall outside are pulled back to the true edge, so domes and cut-offs end in a clean line.
 */
export function sheet(P: (a: number, b: number) => V3 | null, N: (a: number, b: number) => V3, a0: number, a1: number, b0: number, b1: number, na: number, nb: number, tear: number): Mesh | null {
  const w = nb + 1, A = new Float64Array((na + 1) * w), Bb = new Float64Array(A.length), pts: (V3 | null)[] = new Array(A.length);
  for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) { const k = i * w + j; A[k] = a0 + (a1 - a0) * i / na; Bb[k] = b0 + (b1 - b0) * j / nb; pts[k] = P(A[k], Bb[k]); }
  const fixed: (V3 | null)[] = pts.slice();
  for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) {
    const k = i * w + j; if (pts[k]) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii > na || jj > nb) continue;
      const q = ii * w + jj; if (!pts[q]) continue;
      let lo = 0, hi = 1; const qa = a0 + (a1 - a0) * ii / na, qb = b0 + (b1 - b0) * jj / nb; let best = pts[q]!;
      for (let s = 0; s < 22; s++) { const m = (lo + hi) / 2, r = P(qa + (A[k] - qa) * m, qb + (Bb[k] - qb) * m); if (r) { lo = m; best = r; } else hi = m; }
      const ka = A[k], kb = Bb[k];
      A[k] = qa + (ka - qa) * lo; Bb[k] = qb + (kb - qb) * lo; fixed[k] = best; break;
    }
  }
  const out = new Builder(), id = new Int32Array(A.length).fill(-1);
  const vert = (k: number) => { if (id[k] < 0) { const p = fixed[k]!, n = N(A[k], Bb[k]); id[k] = out.v(...p, ...n); } return id[k]; };
  const far = (p: V3, q: V3) => Math.abs(p[0] - q[0]) > tear || Math.abs(p[1] - q[1]) > tear || Math.abs(p[2] - q[2]) > tear;
  const tri = (a: number, b: number, c: number) => {
    const p = fixed[a], q = fixed[b], r = fixed[c];
    if (!p || !q || !r || (!pts[a] && !pts[b] && !pts[c]) || far(p, q) || far(q, r) || far(r, p)) return;
    out.i.push(vert(a), vert(b), vert(c));
  };
  for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
    const a = i * w + j, b = a + w, c = a + 1, d = b + 1;
    if ((i + j) & 1) { tri(a, b, c); tri(b, d, c); } else { tri(a, b, d); tri(a, d, c); }
  }
  return out.done();
}

/** Height field for z = f(x, y), or any of the three axes. */
export function explicitSheet(f: F2, axis: 'x' | 'y' | 'z', L: number, n: number): Mesh | null {
  const put = (a: number, b: number, c: number): V3 => (axis === 'z' ? [a, b, c] : axis === 'y' ? [a, c, b] : [c, a, b]);
  const h = L * 4e-4, lim = L * 1.0001;
  const d = (g: (s: number) => number) => { const p = g(h), q = g(-h); if (ok(p) && ok(q)) return (p - q) / (2 * h); const o = g(0); return ok(p) ? (p - o) / h : ok(q) ? (o - q) / h : 0; };
  return sheet(
    (a, b) => { const c = f(a, b); return ok(c) && Math.abs(c) <= lim ? put(a, b, c) : null; },
    (a, b) => {
      let da = d((s) => f(a + s, b)), db = d((s) => f(a, b + s)); if (!ok(da)) da = 0; if (!ok(db)) db = 0;
      const l = Math.hypot(da, db, 1), v = put(-da / l, -db / l, 1 / l); return v;
    }, -L, L, -L, L, n, n, L * 0.9);
}

/** Surface traced by two parameters. */
export function parametricSheet(fs: Fn[], u: [number, number], v: [number, number], L: number, n: number): Mesh | null {
  const at = (a: number, b: number): V3 => [fs[0](0, 0, 0, 0, a, b), fs[1](0, 0, 0, 0, a, b), fs[2](0, 0, 0, 0, a, b)];
  const hu = (u[1] - u[0]) * 2e-4, hv = (v[1] - v[0]) * 2e-4, R = L * 3;
  const normal = (a: number, b: number): V3 => {
    const cross = (a: number, b: number): V3 => {
      const p = at(a + hu, b), q = at(a - hu, b), r = at(a, b + hv), s = at(a, b - hv);
      const e = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], g = [r[0] - s[0], r[1] - s[1], r[2] - s[2]];
      return [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    };
    let c = cross(a, b), l = Math.hypot(...c);
    if (!(l > 1e-14 * L * L)) { c = cross(a + (a > (u[0] + u[1]) / 2 ? -9 : 9) * hu, b + (b > (v[0] + v[1]) / 2 ? -9 : 9) * hv); l = Math.hypot(...c) || 1; } /* a pole, where every direction meets */
    return ok(l) ? [c[0] / l, c[1] / l, c[2] / l] : [0, 0, 1];
  };
  return sheet((a, b) => { const p = at(a, b); return p.every((c) => ok(c) && Math.abs(c) < R) ? p : null; }, normal, u[0], u[1], v[0], v[1], n, n, L * 0.9);
}

/* ------------------------------------------------------------------ implicit surfaces */
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const TETS = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]];
let edgeCache = new Int32Array(0);

/**
 * f(x, y, z) = 0 by marching tetrahedra. Each vertex is refined to the real root on its edge and takes its
 * normal from the gradient of f, so the result is smooth even on a coarse grid.
 * The surface faces the side where f is positive.
 */
export function isosurface(f: F3, L: number, n: number): Mesh | null {
  const w = n + 1, s = 2 * L / n, val = new Float32Array(w * w * w), at = (i: number) => -L + i * s;
  for (let i = 0, q = 0; i < w; i++) for (let j = 0; j < w; j++) for (let k = 0; k < w; k++, q++) val[q] = f(at(i), at(j), at(k));
  if (edgeCache.length < 7 * val.length) edgeCache = new Int32Array(7 * val.length);
  const cache = edgeCache.fill(-1, 0, 7 * val.length), B = new Builder(), h = s * 0.02;
  const bad = -2;
  const vertex = (q0: number, q1: number): number => {
    if (q0 > q1) { const t = q0; q0 = q1; q1 = t; }
    const dq = q1 - q0, dir = dq === 1 ? 0 : dq === w ? 1 : dq === w + 1 ? 2 : dq === w * w ? 3 : dq === w * w + 1 ? 4 : dq === w * w + w ? 5 : 6, key = q0 * 7 + dir;
    if (cache[key] !== -1) return cache[key];
    const i0 = Math.floor(q0 / (w * w)), j0 = Math.floor(q0 / w) % w, k0 = q0 % w, i1 = Math.floor(q1 / (w * w)), j1 = Math.floor(q1 / w) % w, k1 = q1 % w;
    const x0 = at(i0), y0 = at(j0), z0 = at(k0), dx = at(i1) - x0, dy = at(j1) - y0, dz = at(k1) - z0;
    let a = 0, b = 1, fa = val[q0], fb = val[q1], t = 0.5; const big = Math.max(Math.abs(fa), Math.abs(fb));
    for (let r = 0; r < 9; r++) {
      t = r < 5 ? a + (b - a) * Math.min(0.95, Math.max(0.05, fa / (fa - fb))) : (a + b) / 2;
      const ft = f(x0 + dx * t, y0 + dy * t, z0 + dz * t);
      if (!ok(ft)) return (cache[key] = bad);
      if (Math.abs(ft) < big * 1e-6) { fa = ft; break; }
      if ((ft < 0) === (fa < 0)) { a = t; fa = ft; } else { b = t; fb = ft; }
    }
    if (Math.min(Math.abs(fa), Math.abs(fb)) > big * 0.6 + 1e-12) return (cache[key] = bad); /* a jump through infinity, not a root */
    const x = x0 + dx * t, y = y0 + dy * t, z = z0 + dz * t;
    let gx = f(x + h, y, z) - f(x - h, y, z), gy = f(x, y + h, z) - f(x, y - h, z), gz = f(x, y, z + h) - f(x, y, z - h), l = Math.hypot(gx, gy, gz);
    if (!(l > 0) || !ok(l)) { gx = 0; gy = 0; gz = 1; l = 1; }
    return (cache[key] = B.v(x, y, z, gx / l, gy / l, gz / l));
  };
  const off = CORNER.map(([i, j, k]) => (i * w + j) * w + k), q = new Int32Array(4), I = B.i, P = B.p, N = B.n;
  const face = (a: number, b: number, c: number) => {
    if (a < 0 || b < 0 || c < 0 || a === b || b === c || c === a) return;
    const ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
    const d = (ay * bz - az * by) * (N[a * 3] + N[b * 3] + N[c * 3]) + (az * bx - ax * bz) * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + (ax * by - ay * bx) * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (d >= 0) I.push(a, b, c); else I.push(a, c, b);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const o = (i * w + j) * w + k; let neg = 0, nan = false;
    for (let c = 0; c < 8; c++) { const x = val[o + off[c]]; if (x < 0) neg++; else if (!(x >= 0)) nan = true; }
    if (nan || !neg || neg === 8) continue;
    for (const T of TETS) {
      let m = 0; for (let c = 0; c < 4; c++) { q[c] = o + off[T[c]]; if (val[q[c]] < 0) m |= 1 << c; }
      if (!m || m === 15) continue;
      const ins: number[] = [], out: number[] = []; for (let c = 0; c < 4; c++) (m & (1 << c) ? ins : out).push(q[c]);
      if (ins.length === 2) { const a = vertex(ins[0], out[0]), b = vertex(ins[0], out[1]), c = vertex(ins[1], out[1]), d = vertex(ins[1], out[0]); face(a, b, c); face(a, c, d); }
      else { const [one, three] = ins.length === 1 ? [ins[0], out] : [out[0], ins]; face(vertex(one, three[0]), vertex(one, three[1]), vertex(one, three[2])); }
    }
  }
  return B.done();
}

/* ------------------------------------------------------------------ flat regions and contours */
/** Walk a grid of f(a, b): the filled part where f < 0, and the pieces of the line f = 0. */
export function region(f: F2, L: number, n: number, fill = true): { tris: Float64Array; segs: Float64Array } {
  const w = n + 1, s = 2 * L / n, val = new Float64Array(w * w), at = (i: number) => -L + i * s, T: number[] = [], S: number[] = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) val[i * w + j] = f(at(i), at(j));
  const root = (x0: number, y0: number, v0: number, x1: number, y1: number, v1: number): [number, number] | null => {
    let a = 0, b = 1, t = 0.5; const big = Math.max(Math.abs(v0), Math.abs(v1)); let fa = v0, fb = v1;
    for (let r = 0; r < 12; r++) {
      t = r < 6 ? a + (b - a) * Math.min(0.96, Math.max(0.04, fa / (fa - fb))) : (a + b) / 2;
      const v = f(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); if (!ok(v)) return null;
      if (Math.abs(v) < big * 1e-7) { fa = v; break; }
      if ((v < 0) === (fa < 0)) { a = t; fa = v; } else { b = t; fb = v; }
    }
    return Math.min(Math.abs(fa), Math.abs(fb)) > big * 0.6 + 1e-12 ? null : [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
  const memo = new Map<number, [number, number] | null>();
  const edge = (i0: number, j0: number, i1: number, j1: number) => {
    const p = i0 * w + j0, q = i1 * w + j1, key = Math.min(p, q) * w * w + Math.max(p, q); let r = memo.get(key);
    if (r === undefined) { r = root(at(i0), at(j0), val[p], at(i1), at(j1), val[q]); memo.set(key, r); }
    return r;
  };
  /* each cell as two triangles: no ambiguous cases */
  const tri = (c: [number, number][]) => {
    const v = c.map(([i, j]) => val[i * w + j]); if (!v.every(ok)) return;
    const poly: [number, number][] = [], cut: [number, number][] = [];
    for (let k = 0; k < 3; k++) {
      const m = (k + 1) % 3; if (v[k] < 0) poly.push([at(c[k][0]), at(c[k][1])]);
      if ((v[k] < 0) !== (v[m] < 0)) { const r = edge(...c[k], ...c[m]); if (!r) return; poly.push(r); cut.push(r); }
    }
    if (fill) for (let k = 2; k < poly.length; k++) T.push(...poly[0], ...poly[k - 1], ...poly[k]);
    if (cut.length === 2) S.push(...cut[0], ...cut[1]);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { tri([[i, j], [i + 1, j], [i + 1, j + 1]]); tri([[i, j], [i + 1, j + 1], [i, j + 1]]); }
  return { tris: new Float64Array(T), segs: new Float64Array(S) };
}

/** Join loose segments (flat pairs, dim numbers per point) into long lines. */
export function chain(segs: ArrayLike<number>, dim: number, eps: number): number[][] {
  const n = segs.length / (2 * dim), key = (k: number) => { let s = ''; for (let d = 0; d < dim; d++) s += Math.round(segs[k * dim + d] / eps) + ','; return s; };
  const ends = new Map<string, number[]>(); const K: string[] = [];
  for (let k = 0; k < 2 * n; k++) { const s = K[k] = key(k); const l = ends.get(s); if (l) l.push(k); else ends.set(s, [k]); }
  const used = new Uint8Array(n), out: number[][] = [];
  const walk = (start: number, line: number[], front: boolean) => {
    let k = start;
    for (;;) {
      const next = ends.get(K[k])!.find((e) => !used[e >> 1]); if (next === undefined) return;
      used[next >> 1] = 1; k = next ^ 1; const p: number[] = []; for (let d = 0; d < dim; d++) p.push(segs[k * dim + d]);
      if (front) line.unshift(...p); else line.push(...p);
    }
  };
  for (let s = 0; s < n; s++) {
    if (used[s] || K[2 * s] === K[2 * s + 1]) continue;
    used[s] = 1; const line: number[] = []; for (let d = 0; d < 2 * dim; d++) line.push(segs[2 * s * dim + d]);
    walk(2 * s + 1, line, false); walk(2 * s, line, true); out.push(line);
  }
  return out;
}

export function lift(flat: number[], plane: 'xy' | 'xz' | 'yz', c = 0): V3[] {
  const o: V3[] = []; for (let k = 0; k < flat.length; k += 2) { const a = flat[k], b = flat[k + 1]; o.push(plane === 'xy' ? [a, b, c] : plane === 'xz' ? [a, c, b] : [c, a, b]); } return o;
}

/** Round wire along a line of points, with half-sphere ends. */
export function tube(pts: V3[], r: number, sides = 12): Mesh | null {
  const p = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1], q[2] - pts[i - 1][2]) > r * 1e-3), n = p.length; if (n < 2) return null;
  const B = new Builder(), closed = n > 3 && Math.hypot(p[0][0] - p[n - 1][0], p[0][1] - p[n - 1][1], p[0][2] - p[n - 1][2]) < r * 0.5;
  const tan = (i: number): V3 => { const a = p[closed ? (i - 1 + n - 1) % (n - 1) : Math.max(0, i - 1)], b = p[closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
  let t = tan(0), u: V3 = Math.abs(t[2]) < 0.9 ? [t[1], -t[0], 0] : [0, t[2], -t[1]];
  const ring = (c: V3, u: V3, v: V3, t: V3, rad: number, lean: number) => {
    const k = Math.sqrt(1 - lean * lean); let first = -1;
    for (let s = 0; s <= sides; s++) { const a = 2 * Math.PI * s / sides, x = Math.cos(a), y = Math.sin(a), m: V3 = [u[0] * x + v[0] * y, u[1] * x + v[1] * y, u[2] * x + v[2] * y]; const id = B.v(c[0] + m[0] * rad, c[1] + m[1] * rad, c[2] + m[2] * rad, m[0] * k + t[0] * lean, m[1] * k + t[1] * lean, m[2] * k + t[2] * lean); if (first < 0) first = id; }
    return first;
  };
  const join = (a: number, b: number) => { for (let s = 0; s < sides; s++) B.i.push(a + s, a + s + 1, b + s, b + s, a + s + 1, b + s + 1); };
  let prev = -1;
  for (let i = 0; i < n; i++) {
    t = tan(i); const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = [u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]; const l = Math.hypot(...u) || 1; u = [u[0] / l, u[1] / l, u[2] / l];
    const v: V3 = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], c = p[i];
    const cap = (sgn: number) => { for (const a of sgn < 0 ? [89, 60, 30] : [30, 60, 89]) { const q = a * Math.PI / 180, id = ring([c[0] + t[0] * sgn * r * Math.sin(q), c[1] + t[1] * sgn * r * Math.sin(q), c[2] + t[2] * sgn * r * Math.sin(q)], u, v, t, r * Math.cos(q), sgn * Math.sin(q)); if (prev >= 0) join(prev, id); prev = id; } };
    if (!i && !closed) cap(-1);
    const id = ring(c, u, v, t, r, 0); if (prev >= 0) join(prev, id); prev = id;
    if (i === n - 1 && !closed) cap(1);
  }
  return B.done();
}

/** Where a mesh meets the plane axis = c. Points come back as (first, second) of the two remaining axes. */
export function crossSection(m: Mesh, axis: 0 | 1 | 2, c: number): Float64Array {
  const S: number[] = [], o = [0, 1, 2].filter((a) => a !== axis), { pos, idx } = m;
  for (let k = 0; k < idx.length; k += 3) {
    const hit: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = idx[k + e] * 3, b = idx[k + (e + 1) % 3] * 3, da = pos[a + axis] - c, db = pos[b + axis] - c;
      if ((da < 0) === (db < 0)) continue; const t = da / (da - db); hit.push(pos[a + o[0]] + (pos[b + o[0]] - pos[a + o[0]]) * t, pos[a + o[1]] + (pos[b + o[1]] - pos[a + o[1]]) * t);
    }
    if (hit.length === 4) S.push(...hit);
  }
  return new Float64Array(S);
}

/** Flat faces that close a solid f < 0 where it is cut by the walls of the box or by a slice. */
export function cap(f: F3, axis: 0 | 1 | 2, c: number, L: number, n: number, facing: 1 | -1): Mesh | null {
  const g: F2 = axis === 2 ? (a, b) => f(a, b, c) : axis === 1 ? (a, b) => f(a, c, b) : (a, b) => f(c, a, b);
  const { tris } = region(g, L, n), B = new Builder(), N: V3 = [0, 0, 0]; N[axis] = facing;
  const flip = (axis === 1 ? -1 : 1) * facing < 0;
  for (let k = 0; k < tris.length; k += 6) {
    const id = [0, 2, 4].map((q) => { const a = tris[k + q], b = tris[k + q + 1]; return B.v(...(axis === 2 ? [a, b, c] : axis === 1 ? [a, c, b] : [c, a, b]) as V3, ...N); });
    const area = (tris[k + 2] - tris[k]) * (tris[k + 5] - tris[k + 1]) - (tris[k + 4] - tris[k]) * (tris[k + 3] - tris[k + 1]);
    if ((area > 0) !== flip) B.i.push(id[0], id[1], id[2]); else B.i.push(id[0], id[2], id[1]);
  }
  return B.done();
}

/** Keep the part of a mesh where g ≥ 0, with a clean edge. Points where g has no value are dropped. */
export function trim(m: Mesh | null, g: F3): Mesh | null {
  if (!m) return null; const n = m.pos.length / 3, v = new Float64Array(n), B = new Builder(), id = new Int32Array(n).fill(-1), memo = new Map<number, number>();
  for (let i = 0; i < n; i++) { const q = g(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); v[i] = Number.isNaN(q) ? -Infinity : q; }
  const at = (i: number) => { if (id[i] < 0) id[i] = B.v(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]); return id[i]; };
  const edge = (a: number, b: number) => {
    if (a > b) { const t = a; a = b; b = t; } const key = a * n + b, got = memo.get(key); if (got !== undefined) return got;
    const A = [0, 1, 2].map((c) => m.pos[a * 3 + c]), D = [0, 1, 2].map((c) => m.pos[b * 3 + c] - A[c]), up = v[a] >= 0; let lo = 0, hi = 1;
    for (let s = 0; s < 18; s++) { const t = (lo + hi) / 2, q = g(A[0] + D[0] * t, A[1] + D[1] * t, A[2] + D[2] * t); if ((q >= 0) === up) lo = t; else hi = t; }
    const t = (lo + hi) / 2, N = [0, 1, 2].map((c) => m.nor[a * 3 + c] * (1 - t) + m.nor[b * 3 + c] * t), l = Math.hypot(...N) || 1, r = B.v(A[0] + D[0] * t, A[1] + D[1] * t, A[2] + D[2] * t, N[0] / l, N[1] / l, N[2] / l); memo.set(key, r); return r;
  };
  for (let k = 0; k < m.idx.length; k += 3) {
    const t = [m.idx[k], m.idx[k + 1], m.idx[k + 2]], inn = t.map((i) => v[i] >= 0), c = inn.filter(Boolean).length; if (!c) continue; if (c === 3) { B.i.push(at(t[0]), at(t[1]), at(t[2])); continue; }
    const s = c === 1 ? inn.indexOf(true) : inn.indexOf(false), a = t[s], b = t[(s + 1) % 3], d = t[(s + 2) % 3], p = edge(a, b), q = edge(a, d);
    if (c === 1) B.i.push(at(a), p, q); else B.i.push(p, at(b), at(d), p, at(d), q);
  }
  return B.done();
}
/** The same for lines. */
export function trimLines(L: V3[][], g: F3): V3[][] {
  const out: V3[][] = [];
  for (const l of L) { let cur: V3[] = []; for (let i = 0; i < l.length; i++) { const p = l[i], on = g(...p) >= 0, q = l[i - 1]; if (q && on !== g(...q) >= 0) { let lo = 0, hi = 1; for (let s = 0; s < 20; s++) { const t = (lo + hi) / 2, r = g(q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t, q[2] + (p[2] - q[2]) * t) >= 0; if (r === !on) lo = t; else hi = t; } const t = on ? hi : lo; cur.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t, q[2] + (p[2] - q[2]) * t]); if (!on) { out.push(cur); cur = []; } } if (on) cur.push(p); } out.push(cur); }
  return out.filter((l) => l.length > 1);
}
