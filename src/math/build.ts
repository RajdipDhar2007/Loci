/**
 * From a parsed formula to geometry. The box is always the cube from -1 to 1 here; `win` says which part of
 * space it shows, so zooming in keeps every curve just as fine. Runs in a worker, and knows nothing of the screen.
 */
import type { Domain, GraphStyle, ParsedGraph, Table, Win } from '../types';
import { DEG, type Fn, type Params } from './compile';
import { cap, chain, explicitSheet, isosurface, lift, merge, parametricSheet, region, trim, trimLines, tube, type F2, type F3, type Mesh, type V3 } from './mesh';

export interface Job { id: string; parsed: ParsedGraph; style: GraphStyle; domain?: Domain; table?: Table }
export interface Built { mesh: Mesh | null; val?: Float32Array; /** a solid's or a sheet's own wire frame is only drawn for sheets */ curve?: boolean; closed?: boolean; lines?: V3[][] }
/** z = f(x, y) in box units, a level function, and what they mean */
export interface Shape { field?: F3; height?: F2; solid?: boolean }

const mid = (s: [number, number]) => (s[0] + s[1]) / 2, half = (s: [number, number]) => (s[1] - s[0]) / 2 || 1;
export interface Map3 { c: V3; h: V3 }
export const mapOf = (w: Win): Map3 => ({ c: [mid(w.x), mid(w.y), mid(w.z)], h: [half(w.x), half(w.y), half(w.z)] });
export const toBox = (m: Map3, p: V3): V3 => [(p[0] - m.c[0]) / m.h[0], (p[1] - m.c[1]) / m.h[1], (p[2] - m.c[2]) / m.h[2]];
export const toMath = (m: Map3, p: V3): V3 => [m.c[0] + p[0] * m.h[0], m.c[1] + p[1] * m.h[1], m.c[2] + p[2] * m.h[2]];
const PLANE_AXIS = { xy: 2, xz: 1, yz: 0 } as const, I = { x: 0, y: 1, z: 2 } as const;

/** The level function of a graph in box units: zero on the surface, negative inside a solid. */
export function shapeOf(p: ParsedGraph, style: Pick<GraphStyle, 'extrude'>, params: Params, win: Win): Shape {
  const { c, h } = mapOf(win), X = (x: number) => c[0] + h[0] * x, Y = (y: number) => c[1] + h[1] * y, Z = (z: number) => c[2] + h[2] * z, flat = ['explicit2d', 'implicit2d', 'inequality2d'].includes(p.kind); if (flat && !style.extrude) return {};
  let field: F3 | undefined, height: F2 | undefined, solid = false;
  if (p.value && p.explicitVar) {
    const v = p.value(params), a = I[p.explicitVar], k = c[a], g = h[a];
    if (a === 2) { height = (x, y) => (v(X(x), Y(y), 0) - k) / g; const f = height; field = (x, y, z) => z - f(x, y); } else field = a === 1 ? (x, y, z) => y - (v(X(x), 0, Z(z)) - k) / g : (x, y, z) => x - (v(0, Y(y), Z(z)) - k) / g;
  } else if (p.diff) { const d = p.diff(params), s = p.op && p.op[0] === '>' ? -1 : 1; field = (x, y, z) => s * d(X(x), Y(y), Z(z)); solid = p.op !== '='; }
  return { field, height, solid };
}

export function build(j: Job, params: Params, win: Win, q: number): Built | null {
  const p = j.parsed, map = mapOf(win), { c, h } = map, wire = 0.0085 * j.style.size, cuts = (p.cuts ?? []).map((k) => { const f = k(params); return (x: number, y: number, z: number) => f(c[0] + h[0] * x, c[1] + h[1] * y, c[2] + h[2] * z); });
  const R = j.domain?.r; if (R) cuts.push((x, y, z) => R * R - (c[0] + h[0] * x) ** 2 - (c[1] + h[1] * y) ** 2 - (c[2] + h[2] * z) ** 2);
  const g: F3 | null = cuts.length ? (cuts.length === 1 ? cuts[0] : (x, y, z) => { let m = Infinity; for (const f of cuts) { const v = f(x, y, z); if (Number.isNaN(v)) return NaN; if (v < m) m = v; } return m; }) : null;
  const finish = (b: Built): Built | null => { if (!b.mesh) return null; if (g && !b.closed && !b.curve) b.mesh = trim(b.mesh, g); return b.mesh && j.style.material === 'curvature' && !b.curve ? { ...b, val: gaussian(b.mesh, h) } : b.mesh ? b : null; };
  const wires = (L: V3[][], r = wire, sides = 10): Built | null => { const l = g ? trimLines(L, g) : L, m = merge(l.map((k) => tube(k, r, sides))); return m && { mesh: m, curve: true, lines: l }; };
  const s = shapeOf(p, j.style, params, win), turn = params[DEG] ? 360 : 2 * Math.PI;

  if (s.field) {
    if (s.solid) {
      const f = s.field, G: F3 = g ? (x, y, z) => Math.max(f(x, y, z), -g(x, y, z)) : f, k = Math.max(18, Math.round(62 * q));
      return finish({ mesh: merge([isosurface(G, 1, k), ...([0, 1, 2] as const).flatMap((a) => [cap(G, a, 1, 1, k, 1), cap(G, a, -1, 1, k, -1)])]), closed: true });
    }
    if (p.value && p.explicitVar) { const v = p.value(params), a = I[p.explicitVar], k = c[a], n = h[a], f: F2 = s.height ?? (a === 1 ? (x, z) => (v(c[0] + h[0] * x, 0, c[2] + h[2] * z) - k) / n : (y, z) => (v(0, c[1] + h[1] * y, c[2] + h[2] * z) - k) / n); return finish({ mesh: explicitSheet(f, p.explicitVar, 1, Math.max(24, Math.round(190 * q))) }); }
    return finish({ mesh: isosurface(s.field, 1, Math.max(20, Math.round(96 * q))) });
  }

  switch (p.kind) {
    case 'explicit2d': {
      const v = p.value!(params), other = I[p.spatialVars[1] as 'x'], self = I[p.explicitVar!], line: V3[][] = [[]], n = Math.round(1000 * q), z0 = -c[2] / h[2]; let last: number | null = null;
      const f = (s: number) => { const m = c[other] + h[other] * s; return (v(m, m, m) - c[self]) / h[self]; }, at = (s: number, w: number): V3 => { const o: V3 = [z0, z0, z0]; o[other] = s; o[self] = w; o[2] = z0; return o; }, inb = (w: number) => Number.isFinite(w) && Math.abs(w) <= 1;
      const edge = (a: number, b: number) => { for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (inb(f(m))) a = m; else b = m; } return a; };
      for (let i = 0; i <= n; i++) {
        const s = -1 + 2 * i / n, w = f(s), ps = s - 2 / n, cur = line[line.length - 1];
        if (inb(w)) { if (last === null && i) { const k = edge(s, ps); cur.push(at(k, f(k))); } else if (last !== null && Math.abs(w - last) > 0.9) line.push([]); line[line.length - 1].push(at(s, w)); last = w; } else if (last !== null) { const k = edge(ps, s); cur.push(at(k, f(k))); line.push([]); last = null; }
      }
      return wires(line.filter((l) => l.length > 1));
    }
    case 'implicit2d': case 'inequality2d': {
      const d = p.diff!(params), pl = p.plane!, ax = PLANE_AXIS[pl], o0 = -c[ax] / h[ax], sg = p.op && p.op[0] === '>' ? -1 : 1, [a, b] = [0, 1, 2].filter((k) => k !== ax), n = Math.max(40, Math.round(200 * q));
      const G: F2 = (s, t) => { const o: V3 = [0, 0, 0]; o[a] = c[a] + h[a] * s; o[b] = c[b] + h[b] * t; return sg * d(...o); }, r = region(G, 1, n, p.kind === 'inequality2d'), lines = chain(r.segs, 2, 1e-6).map((l) => lift(l, pl, o0));
      if (p.kind === 'implicit2d') return wires(lines);
      const F: F3 = (x, y, z) => { const o = [x, y, z]; return G(o[a], o[b]); }; let slab = cap(F, ax, o0, 1, n, 1); if (g) slab = trim(slab, g);
      /* a boundary that belongs to the region is a full wire; one that does not is dashed */
      const strict = p.op === '<' || p.op === '>', edges = wires(strict ? lines.flatMap((l) => dash(l, 0.06)) : lines); const m = merge([slab, edges?.mesh ?? null]); return m && { mesh: m, curve: true, lines };
    }
    case 'parametricSurface': {
      const d: Domain = { ...p.dom, ...j.domain }, lim = p.paramCuts?.map((k) => k(params)), P = p.parts!.map((k) => k(params)), u = d.u ?? [0, turn], v = d.v ?? (p.polar === 'cyl' ? win.z : p.polar === 'sph' ? [0, turn / 2] : [0, turn]);
      const fs = P.map((f, i): Fn => (_x, _y, _z, _t, a = 0, b = 0) => (lim?.some((k) => !(k(0, 0, 0, 0, a, b) >= 0)) ? NaN : (f(0, 0, 0, 0, a, b) - c[i]) / h[i])); const [uu, vv] = inView(fs, u, v), m = parametricSheet(fs, uu, vv, 1, Math.max(28, Math.round(190 * q)));
      return finish({ mesh: m });
    }
    case 'parametric2d': case 'parametric3d': {
      const f = p.parts!.map((k) => k(params)), [a0, b0] = j.domain?.t ?? (params[DEG] ? [0, 360] : [-10, 10]), lines: V3[][] = [[]], lim = p.paramCuts?.map((k) => k(params)), z0 = -c[2] / h[2];
      const at = (t: number, i: number) => (f[i] ? (f[i](0, 0, 0, t) - c[i]) / h[i] : z0), spans = inRange((t) => [at(t, 0), at(t, 1), at(t, 2)], a0, b0);
      for (const [a, b] of spans) { const n = Math.max(240, Math.round(1600 * q / spans.length)); lines.push([]); for (let i = 0; i <= n; i++) {
        const t = a + (b - a) * i / n, r: V3 = [(f[0](0, 0, 0, t) - c[0]) / h[0], (f[1](0, 0, 0, t) - c[1]) / h[1], f[2] ? (f[2](0, 0, 0, t) - c[2]) / h[2] : z0], cur = lines[lines.length - 1], pr = cur[cur.length - 1];
        if (!r.every((k) => Number.isFinite(k) && Math.abs(k) <= 1.02) || lim?.some((k) => !(k(0, 0, 0, t, t, t) >= 0))) { if (cur.length) lines.push([]); continue; } if (pr && Math.hypot(r[0] - pr[0], r[1] - pr[1], r[2] - pr[2]) > 0.6) lines.push([r]); else cur.push(r);
      } }
      return wires(lines.filter((l) => l.length > 1), wire * 1.35, 14);
    }
    case 'point': case 'object': {
      const list = (p.corners ?? [p.parts!]).map((t) => { const v = t.map((k) => k(params)()); return toBox(map, [v[0], v[1], v[2] ?? 0]); }).filter((v) => v.every(Number.isFinite)); if (!list.length) return null;
      if (p.kind === 'point') return dots(list, j.style.size); if (p.shape === 'segment') return wires([list]);
      if (p.shape === 'vector') { const [a, b] = list; if (!b) return null; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return l ? { mesh: arrow(a, [d[0] / l, d[1] / l, d[2] / l], l, wire * 1.4, false), curve: true, lines: [[a, b]] } : null; }
      const [a] = list, pos: number[] = [], nor: number[] = [], idx: number[] = []; for (let i = 1; i < list.length - 1; i++) { const u = list[i], v = list[i + 1], e = [u[0] - a[0], u[1] - a[1], u[2] - a[2]], f = [v[0] - a[0], v[1] - a[1], v[2] - a[2]], N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...N) || 1; for (const k of [a, u, v]) { idx.push(pos.length / 3); pos.push(...k); nor.push(N[0] / l, N[1] / l, N[2] / l); } }
      const rim = tube([...list, a], wire * 0.8, 8), face: Mesh = { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) }; return { mesh: merge([face, rim]), curve: true, lines: [[...list, a]] };
    }
    case 'vectorField': {
      const f = p.parts!.map((k) => k(params)), flat = p.parts!.length === 2, n = 7, arrows: (Mesh | null)[] = [], S = 2 / (n + 1), list: [V3, V3, number][] = [], z0 = -c[2] / h[2]; let top = 0;
      for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) for (let k = flat ? 4 : 1; k <= (flat ? 4 : n); k++) { const at: V3 = [-1 + i * S, -1 + j * S, flat ? z0 : -1 + k * S], m = toMath(map, at); if (g && !(g(...at) >= 0)) continue; const d: V3 = [f[0](...m) / h[0], f[1](...m) / h[1], f[2] ? f[2](...m) / h[2] : 0], l = Math.hypot(...d); if (l > 0 && Number.isFinite(l)) { top = Math.max(top, l); list.push([at, d, l]); } }
      for (const [at, d, l] of list) arrows.push(arrow(at, [d[0] / l, d[1] / l, d[2] / l], S * (0.3 + 0.6 * Math.sqrt(l / top)), S * 0.035 * j.style.size, true)); const m = merge(arrows); return m && { mesh: m, curve: true, lines: [] };
    }
    default: return null;
  }
}

/** After zooming in, most of a curve or sheet lies outside the box: spend the detail on the part that shows. */
function inRange(f: (t: number) => V3, a: number, b: number): [number, number][] {
  const n = 1600, near = (p: V3) => p.every((k) => Math.abs(k) < 1.6), out: [number, number][] = []; let prev: V3 | null = null, last = -9;
  for (let i = 0; i <= n; i++) { const p = f(a + (b - a) * i / n), on = near(p) || (prev && !near(prev) && p.every((k, c) => Math.min(k, prev![c]) < 1 && Math.max(k, prev![c]) > -1)); if (on) { if (i - last > 3) out.push([i, i]); else out[out.length - 1][1] = i; last = i; } prev = p; }
  return out.slice(0, 60).map(([i, j]) => [a + (b - a) * Math.max(0, i - 1) / n, a + (b - a) * Math.min(n, j + 1) / n]);
}
function inView(fs: Fn[], u: [number, number], v: [number, number]): [[number, number], [number, number]] {
  const n = 56, P: (number[])[] = []; let i0 = n, i1 = -1, j0 = n, j1 = -1; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) P.push(fs.map((f) => f(0, 0, 0, 0, u[0] + (u[1] - u[0]) * i / n, v[0] + (v[1] - v[0]) * j / n)));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = [P[i * (n + 1) + j], P[i * (n + 1) + j + 1], P[(i + 1) * (n + 1) + j], P[(i + 1) * (n + 1) + j + 1]]; if ([0, 1, 2].every((c) => { const w = q.map((k) => k[c]).filter(Number.isFinite); return w.length && Math.min(...w) < 1.05 && Math.max(...w) > -1.05; })) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } }
  if (i1 < 0) return [u, v]; const cut = (r: [number, number], a: number, b: number): [number, number] => (b - a > n * 0.7 ? r : [r[0] + (r[1] - r[0]) * Math.max(0, a - 1) / n, r[0] + (r[1] - r[0]) * Math.min(n, b + 2) / n]); return [cut(u, i0, i1), cut(v, j0, j1)];
}

/** Balls at points, and for a table the joining line and best plane. */
export function dots(list: V3[], size: number): Built | null { const inn = list.filter((p) => p.every((k) => Math.abs(k) < 1.05)); const m = merge(inn.slice(0, 2000).map((p) => ball(p, 0.022 * size, inn.length > 200 ? 8 : 18))); return m && { mesh: m, curve: true, lines: inn.map((p) => [p]) }; }
export const tableRows = (t: Table) => t.rows.map((r) => [0, 1, 2].map((i) => (r[i]?.trim() ? Number(r[i].replace('−', '-')) : NaN)) as V3).filter((r) => r.every(Number.isFinite));
/** Least squares plane z = a·x + b·y + c. */
export function fitPlane(p: V3[]): { a: number; b: number; c: number; r2: number } | null {
  const n = p.length; if (n < 3) return null; const m = [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / n); let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0, zz = 0; for (const q of p) { const x = q[0] - m[0], y = q[1] - m[1], z = q[2] - m[2]; xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z; zz += z * z; }
  const d = xx * yy - xy * xy; if (Math.abs(d) < 1e-12 * (xx + yy) ** 2) return null; const a = (xz * yy - yz * xy) / d, b = (yz * xx - xz * xy) / d; return { a, b, c: m[2] - a * m[0] - b * m[1], r2: zz ? (a * xz + b * yz) / zz : 1 };
}
export function buildTable(t: Table, style: GraphStyle, win: Win): Built | null {
  const map = mapOf(win), raw = tableRows(t), list = raw.map((r) => toBox(map, r)), d = dots(list, style.size), inn = (p: V3) => p.every((k) => Math.abs(k) <= 1.05), runs: V3[][] = [[]]; if (t.join) for (const p of list) { if (inn(p)) runs[runs.length - 1].push(p); else runs.push([]); }
  const line = t.join ? merge(runs.map((r) => tube(r, 0.0075 * style.size, 10))) : null, f = t.fit ? fitPlane(raw) : null, plane = f && explicitSheet((x, y) => (f.a * (map.c[0] + map.h[0] * x) + f.b * (map.c[1] + map.h[1] * y) + f.c - map.c[2]) / map.h[2], 'z', 1, 24); const m = merge([d?.mesh ?? null, line, plane]); return m && { mesh: m, curve: true, lines: d?.lines };
}

function ball(p: V3, r: number, n: number): Mesh { const pos: number[] = [], nor: number[] = [], idx: number[] = [], k = Math.max(5, n >> 1); for (let i = 0; i <= k; i++) for (let j = 0; j <= n; j++) { const a = Math.PI * i / k, b = 2 * Math.PI * j / n, x = Math.sin(a) * Math.cos(b), y = Math.sin(a) * Math.sin(b), z = Math.cos(a); pos.push(p[0] + x * r, p[1] + y * r, p[2] + z * r); nor.push(x, y, z); if (i < k && j < n) { const q = i * (n + 1) + j; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } } return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) }; }
function dash(l: V3[], len: number): V3[][] { const out: V3[][] = [[]]; let s = 0, on = true; for (let i = 0; i < l.length; i++) { if (i) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2]); if (s > (on ? len : len * 0.6)) { s = 0; on = !on; if (on) out.push([]); } if (on) out[out.length - 1].push(l[i]); } return out.filter((x) => x.length > 1); }
/** An arrow from `at` (or centred on it) along the unit direction d. */
function arrow(at: V3, d: V3, len: number, r: number, centred: boolean): Mesh {
  const head = Math.min(len * 0.45, r * 7), prof: [number, number, number, number][] = [[0, 0, 0, -1], [r, 0, 0, -1], [r, 0, 1, 0], [r, len - head, 1, 0], [r, len - head, 0, -1], [r * 2.7, len - head, 0, -1], [r * 2.7, len - head, 0.94, 0.34], [0, len, 0.94, 0.34]], N = 10, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const u: V3 = Math.abs(d[2]) < 0.9 ? [d[1], -d[0], 0] : [0, d[2], -d[1]], ul = Math.hypot(...u), U = u.map((k) => k / ul), V = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]], o = centred ? -len / 2 : 0;
  prof.forEach(([R, y, nr, ny], i) => { for (let k = 0; k <= N; k++) { const a = 2 * Math.PI * k / N, x = Math.cos(a), z = Math.sin(a); for (let e = 0; e < 3; e++) { pos.push(at[e] + (U[e] * x + V[e] * z) * R + d[e] * (y + o)); nor.push((U[e] * x + V[e] * z) * nr + d[e] * ny); } if (i < prof.length - 1 && k < N) { const q = i * (N + 1) + k; idx.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } } });
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}

/** Gaussian curvature at each vertex: fit how the normal turns across every triangle, then average around each point. `h` gives the true size of the box. */
export function gaussian(m: Mesh, h: V3): Float32Array {
  const n = m.pos.length / 3, out = new Float32Array(n), wt = new Float32Array(n), { idx } = m, L = Math.cbrt(h[0] * h[1] * h[2]), p = new Float32Array(m.pos.length), N = new Float32Array(m.pos.length), tiny = 1e-9;
  /* measure in true proportions, scaled so the box is about 2 wide */
  for (let i = 0; i < n; i++) { let l = 0; for (let c = 0; c < 3; c++) { const k = h[c] / L; p[i * 3 + c] = m.pos[i * 3 + c] * k; N[i * 3 + c] = m.nor[i * 3 + c] / k; l += N[i * 3 + c] ** 2; } l = Math.sqrt(l) || 1; for (let c = 0; c < 3; c++) N[i * 3 + c] /= l; }
  for (let k = 0; k < idx.length; k += 3) {
    const v = [idx[k], idx[k + 1], idx[k + 2]], E = [[1, 2], [2, 0], [0, 1]].map(([i, j]) => [0, 1, 2].map((c) => p[v[j] * 3 + c] - p[v[i] * 3 + c])), D = [[1, 2], [2, 0], [0, 1]].map(([i, j]) => [0, 1, 2].map((c) => N[v[j] * 3 + c] - N[v[i] * 3 + c]));
    const [e, f] = E, cr = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], ar = Math.hypot(...cr), l = Math.hypot(...e); if (ar < tiny || !l) continue;
    const U = e.map((c) => c / l), W = cr.map((c) => c / ar), V = [W[1] * U[2] - W[2] * U[1], W[2] * U[0] - W[0] * U[2], W[0] * U[1] - W[1] * U[0]], dot = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    let uu = 0, uv = 0, vv = 0, r0 = 0, r1 = 0, r2 = 0; for (let i = 0; i < 3; i++) { const a = dot(E[i], U), b = dot(E[i], V), x = dot(D[i], U), y = dot(D[i], V); uu += a * a; uv += a * b; vv += b * b; r0 += a * x; r1 += b * x + a * y; r2 += b * y; }
    const s = uu + vv, det = uu * (s * vv - uv * uv) - uv * uv * vv; if (Math.abs(det) < 1e-30) continue; const A = (r0 * (s * vv - uv * uv) - uv * (r1 * vv - uv * r2)) / det, B = (uu * (r1 * vv - uv * r2) - r0 * uv * vv) / det, C = (uu * (s * r2 - r1 * uv) - uv * uv * r2 + r0 * uv * uv) / det, K = A * C - B * B;
    for (const i of v) { out[i] += K * ar; wt[i] += ar; }
  }
  for (let i = 0; i < n; i++) out[i] = wt[i] ? out[i] / wt[i] * 0.12 : 0; return out;
}
