/** From a parsed formula to an object: geometry, how to measure it, and what a marble feels when it touches it. */
import * as THREE from 'three';
import type { Domain, ExpressionEntry, GraphStyle } from '../types';
import type { Params } from '../math/compile';
import { cap, chain, explicitSheet, isosurface, lift, merge, parametricSheet, region, thicken, tube, type F2, type F3, type Mesh, type V3 } from '../math/mesh';
import { surfaceMaterial } from './materials';

export interface Piece {
  id: string; mesh: Mesh | null; style: GraphStyle; object: THREE.Object3D;
  /** zero on the surface; negative inside a solid */
  field?: F3; solid?: boolean; closed?: boolean;
  /** z = f(x, y) surfaces only */
  height?: F2;
  curve?: V3[][]; flow?: (p: V3) => V3;
}
export interface BuildOptions { L: number; quality: number; glass: boolean; clip: THREE.Plane[]; live: boolean }

const PLANE_AXIS = { xy: 2, xz: 1, yz: 0 } as const;

export function toGeometry(m: Mesh, value?: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); if (value) g.setAttribute('aVal', new THREE.BufferAttribute(value, 1)); return g;
}

/** Gaussian curvature at each vertex: fit how the normal turns across every triangle, then average around each point. */
export function gaussian(m: Mesh, L: number): Float32Array {
  const n = m.pos.length / 3, out = new Float32Array(n), wt = new Float32Array(n), { pos: p, nor: N, idx } = m, tiny = (L * 1e-4) ** 2;
  for (let k = 0; k < idx.length; k += 3) {
    const v = [idx[k], idx[k + 1], idx[k + 2]], E = [[1, 2], [2, 0], [0, 1]].map(([i, j]) => [0, 1, 2].map((c) => p[v[j] * 3 + c] - p[v[i] * 3 + c])), D = [[1, 2], [2, 0], [0, 1]].map(([i, j]) => [0, 1, 2].map((c) => N[v[j] * 3 + c] - N[v[i] * 3 + c]));
    const [e, f] = E, cr = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], ar = Math.hypot(...cr), l = Math.hypot(...e); if (ar < tiny || !l) continue;
    const U = e.map((c) => c / l), W = cr.map((c) => c / ar), V = [W[1] * U[2] - W[2] * U[1], W[2] * U[0] - W[0] * U[2], W[0] * U[1] - W[1] * U[0]], dot = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    let uu = 0, uv = 0, vv = 0, r0 = 0, r1 = 0, r2 = 0; for (let i = 0; i < 3; i++) { const a = dot(E[i], U), b = dot(E[i], V), x = dot(D[i], U), y = dot(D[i], V); uu += a * a; uv += a * b; vv += b * b; r0 += a * x; r1 += b * x + a * y; r2 += b * y; }
    /* normal equations [uu uv 0; uv uu+vv uv; 0 uv vv] · (A, B, C) = r */
    const s = uu + vv, det = uu * (s * vv - uv * uv) - uv * uv * vv; if (Math.abs(det) < 1e-30) continue; const A = (r0 * (s * vv - uv * uv) - uv * (r1 * vv - uv * r2)) / det, B = (uu * (r1 * vv - uv * r2) - r0 * uv * vv) / det, C = (uu * (s * r2 - r1 * uv) - uv * uv * r2 + r0 * uv * uv) / det, K = A * C - B * B;
    for (const i of v) { out[i] += K * ar; wt[i] += ar; }
  }
  for (let i = 0; i < n; i++) out[i] = wt[i] ? out[i] / wt[i] : 0; return out;
}
const curvature = (m: Mesh, L: number) => gaussian(m, L).map((k) => k * L * L * 0.12);

export function buildPiece(e: Pick<ExpressionEntry, 'id' | 'parsed' | 'style' | 'domain'>, params: Params, o: BuildOptions): Piece | null {
  const p = e.parsed, { L } = o, q = o.quality * (o.live ? 0.62 : 1), T = L * 0.016, wire = L * 0.011, group = new THREE.Group(), done = (r: Omit<Piece, 'id' | 'style' | 'object'>): Piece => {
    if (r.mesh) {
      const curv = e.style.material === 'curvature' && !r.curve, mesh = new THREE.Mesh(toGeometry(r.mesh, curv ? curvature(r.mesh, L) : undefined), surfaceMaterial(r.curve ? { ...e.style, lines: false, material: e.style.material === 'curvature' ? 'glaze' : e.style.material } : e.style, { L, glass: o.glass, clip: o.clip, hasValue: curv, ball: e.domain?.r }));
      mesh.castShadow = e.style.material !== 'glass'; mesh.receiveShadow = true; mesh.userData.piece = e.id; group.add(mesh);
    }
    return { id: e.id, style: e.style, object: group, ...r };
  };
  const wires = (lines: V3[][]) => merge(lines.map((l) => tube(l, wire)));
  const dom = (d: [number, number] | undefined, a: number, b: number): [number, number] => d ?? [a, b];

  if (e.style.extrude && p.kind === 'explicit2d' && p.explicitVar === 'z') {
    const v = p.value!(params), f: F2 = (a, b) => v(a, b, 0), m = explicitSheet(f, 'z', L, Math.round(150 * q)); return m && done({ mesh: thicken(m, T), field: (x, y, z) => z - f(x, y), height: f });
  }
  if (e.style.extrude && (p.kind === 'explicit2d' || p.kind === 'implicit2d' || p.kind === 'inequality2d')) {
    const f = p.diff ? p.diff(params) : undefined, v = p.value?.(params), ax = p.explicitVar;
    const other = p.spatialVars[1]; const F: F3 = f ? (x, y, z) => f(x, y, z) : (x, y, z) => ({ x, y, z })[ax!] - v!(x, y, z);
    void other; return solidOrSheet(F, p.kind === 'inequality2d' ? p.op : undefined);
  }
  function solidOrSheet(F: F3, op?: string): Piece | null {
    const n = Math.round(92 * q);
    if (!op) { const m = isosurface(F, L, n); return m && done({ mesh: m, field: F }); }
    const G: F3 = op[0] === '<' ? F : (x, y, z) => -F(x, y, z), k = Math.round(60 * q);
    const m = merge([isosurface(G, L, k), ...([0, 1, 2] as const).flatMap((a) => [cap(G, a, L, L, k, 1), cap(G, a, -L, L, k, -1)])]);
    return m && done({ mesh: m, field: G, solid: true, closed: true });
  }

  switch (p.kind) {
    case 'explicit3d': {
      const v = p.value!(params), ax = p.explicitVar!, f: F2 = ax === 'z' ? (a, b) => v(a, b, 0) : ax === 'y' ? (a, b) => v(a, 0, b) : (a, b) => v(0, a, b), m = explicitSheet(f, ax, L, Math.round(150 * q));
      const field: F3 = ax === 'z' ? (x, y, z) => z - f(x, y) : ax === 'y' ? (x, y, z) => y - f(x, z) : (x, y, z) => x - f(y, z); return m && done({ mesh: thicken(m, T), field, height: ax === 'z' ? f : undefined });
    }
    case 'implicit3d': return solidOrSheet(p.diff!(params));
    case 'inequality3d': return solidOrSheet(p.diff!(params), p.op);
    case 'parametricSurface': {
      const d: Domain = e.domain ?? {}, m = parametricSheet(p.parts!.map((k) => k(params)), dom(d.u, 0, 2 * Math.PI), dom(d.v, 0, 2 * Math.PI), L, Math.round(170 * q)); return m && done({ mesh: thicken(m, T * 0.6) });
    }
    case 'explicit2d': {
      const v = p.value!(params), other = p.spatialVars[1], line: V3[][] = [[]], n = Math.round(700 * q); let last: number | null = null;
      const g = (s: number) => v(other === 'x' ? s : 0, other === 'y' ? s : 0, other === 'z' ? s : 0), at = (s: number, w: number): V3 => { const c = { x: 0, y: 0, z: 0 }; c[other as 'x'] = s; c[p.explicitVar!] = w; return [c.x, c.y, c.z]; }, inb = (w: number) => Number.isFinite(w) && Math.abs(w) <= L;
      const edge = (a: number, b: number) => { for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (inb(g(m))) a = m; else b = m; } return a; };
      for (let i = 0; i <= n; i++) { const s = -L + 2 * L * i / n, w = g(s), inside = inb(w), cur = line[line.length - 1], ps = s - 2 * L / n;
        if (inside) { if (last === null && i) { const k = edge(s, ps); cur.push(at(k, g(k))); } else if (last !== null && Math.abs(w - last) > L * 0.9) line.push([]); line[line.length - 1].push(at(s, w)); last = w; } else if (last !== null) { const k = edge(ps, s); cur.push(at(k, g(k))); line.push([]); last = null; } }
      const c = line.filter((l) => l.length > 1), m = wires(c); return m && done({ mesh: m, curve: c });
    }
    case 'implicit2d': case 'inequality2d': {
      const d = p.diff!(params), pl = p.plane!, f: F2 = pl === 'xy' ? (a, b) => d(a, b, 0) : pl === 'xz' ? (a, b) => d(a, 0, b) : (a, b) => d(0, a, b), n = Math.round(170 * q), G: F2 = p.op && p.op[0] === '>' ? (a, b) => -f(a, b) : f, r = region(G, L, n, p.kind === 'inequality2d'), lines = chain(r.segs, 2, L * 1e-6).map((l) => lift(l, pl));
      if (p.kind === 'implicit2d') { const m = wires(lines); return m && done({ mesh: m, curve: lines }); }
      const ax = PLANE_AXIS[pl], F: F3 = pl === 'xy' ? (x, y) => G(x, y) : pl === 'xz' ? (x, _y, z) => G(x, z) : (_x, y, z) => G(y, z), slab = merge([cap(F, ax, T, L, n, 1), cap(F, ax, -T, L, n, -1)]);
      /* a boundary that belongs to the region is a solid wire; one that does not is dashed */
      const strict = p.op === '<' || p.op === '>', edges = merge(lines.flatMap((l) => (strict ? dash(l, L * 0.07) : [l])).map((l) => tube(l, wire))); const m = merge([slab, edges]); return m && done({ mesh: m, curve: lines });
    }
    case 'parametric2d': case 'parametric3d': {
      const f = p.parts!.map((k) => k(params)), [a, b] = dom(e.domain?.t, -10, 10), n = Math.round(1100 * q), lines: V3[][] = [[]];
      for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n, r: V3 = [f[0](0, 0, 0, t), f[1](0, 0, 0, t), f[2] ? f[2](0, 0, 0, t) : 0], cur = lines[lines.length - 1], pr = cur[cur.length - 1]; if (!r.every((c) => Number.isFinite(c) && Math.abs(c) <= L * 1.001)) { if (cur.length) lines.push([]); continue; } if (pr && Math.hypot(r[0] - pr[0], r[1] - pr[1], r[2] - pr[2]) > L * 0.6) lines.push([r]); else cur.push(r); }
      const c = lines.filter((l) => l.length > 1), m = merge(c.map((l) => tube(l, wire * 1.5, 16))); return m && done({ mesh: m, curve: c });
    }
    case 'point': { const f = p.parts!.map((k) => k(params)()), g = new THREE.SphereGeometry(L * 0.035, 32, 20), at: V3 = [f[0], f[1], f[2] ?? 0]; if (!at.every(Number.isFinite)) return null; g.translate(...at); return done({ mesh: { pos: g.attributes.position.array as Float32Array, nor: g.attributes.normal.array as Float32Array, idx: new Uint32Array(g.index!.array) }, curve: [[at]] }); }
    case 'vectorField': {
      const f = p.parts!.map((k) => k(params)), flow = ([x, y, z]: V3): V3 => [f[0](x, y, z), f[1](x, y, z), f[2] ? f[2](x, y, z) : 0], flat = p.parts!.length === 2, n = 7, arrows: (Mesh | null)[] = [], S = 2 * L / (n + 1); let top = 0; const list: [V3, V3, number][] = [];
      for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) for (let k = flat ? 4 : 1; k <= (flat ? 4 : n); k++) { const c: V3 = [-L + i * S, -L + j * S, -L + k * S], d = flow(c), l = Math.hypot(...d); if (l > 0 && Number.isFinite(l)) { top = Math.max(top, l); list.push([c, d, l]); } }
      for (const [c, d, l] of list) arrows.push(arrow(c, [d[0] / l, d[1] / l, d[2] / l], S * (0.3 + 0.55 * Math.sqrt(l / top)), S * 0.045)); const m = merge(arrows); return m && done({ mesh: m, flow, curve: [] });
    }
    default: return null;
  }
}

function dash(l: V3[], len: number): V3[][] { const out: V3[][] = [[]]; let s = 0, on = true; for (let i = 0; i < l.length; i++) { if (i) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2]); if (s > (on ? len : len * 0.6)) { s = 0; on = !on; if (on) out.push([]); } if (on) out[out.length - 1].push(l[i]); } return out.filter((x) => x.length > 1); }

function arrow(c: V3, d: V3, len: number, r: number): Mesh {
  const g = new THREE.LatheGeometry([[0, 0], [r, 0], [r, len * 0.62], [r * 2.6, len * 0.62], [0, len]].map(([a, b]) => new THREE.Vector2(a, b)), 10), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d)); g.translate(0, -len / 2, 0); g.applyQuaternion(q); g.translate(...c);
  return { pos: g.attributes.position.array as Float32Array, nor: g.attributes.normal.array as Float32Array, idx: new Uint32Array(g.index!.array) };
}
