/** Measuring tools: slopes, curvature, peaks, volume and area. */
import type { F2, F3, Mesh, V3 } from './mesh';

const ok = Number.isFinite;

export interface Local { fx: number; fy: number; fxx: number; fyy: number; fxy: number; slope: number; gauss: number; mean: number }

/** Derivatives of a height field at a point, by central differences. */
export function local(f: F2, x: number, y: number, h: number): Local {
  const o = f(x, y), xp = f(x + h, y), xm = f(x - h, y), yp = f(x, y + h), ym = f(x, y - h);
  const fx = (xp - xm) / (2 * h), fy = (yp - ym) / (2 * h), fxx = (xp - 2 * o + xm) / (h * h), fyy = (yp - 2 * o + ym) / (h * h);
  const fxy = (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h * h), w = 1 + fx * fx + fy * fy;
  return { fx, fy, fxx, fyy, fxy, slope: Math.hypot(fx, fy), gauss: (fxx * fyy - fxy * fxy) / (w * w), mean: ((1 + fy * fy) * fxx - 2 * fx * fy * fxy + (1 + fx * fx) * fyy) / (2 * w ** 1.5) };
}

export interface Critical { x: number; y: number; z: number; kind: 'peak' | 'valley' | 'saddle' }

/** Every place where the ground is level: Newton's method on the gradient from a grid of starting points. */
export function criticalPoints(f: F2, L: number, limit = 24): Critical[] {
  const n = 22, h = L * 1e-3, found: Critical[] = [], scale = Math.max(1e-9, ...[-0.7, -0.2, 0.3, 0.8].flatMap((a) => [-0.6, 0.1, 0.7].map((b) => Math.abs(f(a * L, b * L)))).filter(ok));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let x = -L + 2 * L * (i + 0.5) / n, y = -L + 2 * L * (j + 0.5) / n, good = false;
    for (let s = 0; s < 14; s++) {
      const d = local(f, x, y, h), det = d.fxx * d.fyy - d.fxy * d.fxy; if (!ok(det) || Math.abs(det) < 1e-12) break;
      let dx = -(d.fyy * d.fx - d.fxy * d.fy) / det, dy = -(d.fxx * d.fy - d.fxy * d.fx) / det; const l = Math.hypot(dx, dy), cap = L / 8; if (l > cap) { dx *= cap / l; dy *= cap / l; }
      x += dx; y += dy; if (Math.abs(x) > L || Math.abs(y) > L) break; if (l < L * 1e-6) { good = true; break; }
    }
    if (!good || found.some((c) => Math.hypot(c.x - x, c.y - y) < L * 0.012)) continue;
    const d = local(f, x, y, h), z = f(x, y), det = d.fxx * d.fyy - d.fxy * d.fxy; if (!ok(z) || Math.abs(z) > L || d.slope > 1e-3 * scale / L * 10 || Math.abs(det) < 1e-9) continue;
    found.push({ x, y, z, kind: det < 0 ? 'saddle' : d.fxx < 0 ? 'peak' : 'valley' });
    if (found.length > 220) return thin(found, limit);
  }
  return thin(found, limit);
}
/** Too many pins hide the surface: keep the ones nearest the middle. */
const thin = (c: Critical[], n: number) => c.sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y).slice(0, n);

/** ∬ f dA over the square, by Simpson's rule. NaN counts as no material. */
export function volumeUnder(f: F2, L: number, n = 160): number {
  const h = 2 * L / n; let s = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const v = f(-L + i * h, -L + j * h), w = (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * (j === 0 || j === n ? 1 : j % 2 ? 4 : 2); if (ok(v)) s += w * v;
  }
  return s * h * h / 9;
}

export function meshArea(m: Mesh): number {
  let s = 0; const p = m.pos;
  for (let k = 0; k < m.idx.length; k += 3) {
    const a = m.idx[k] * 3, b = m.idx[k + 1] * 3, c = m.idx[k + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return s;
}
/** Volume inside a closed mesh whose faces point outwards (divergence theorem). */
export function meshVolume(m: Mesh): number {
  let s = 0; const p = m.pos;
  for (let k = 0; k < m.idx.length; k += 3) { const a = m.idx[k] * 3, b = m.idx[k + 1] * 3, c = m.idx[k + 2] * 3; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }
  return s / 6;
}
export function lineLength(pts: V3[]): number { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); return s; }

/** How alike two shapes are, 0 to 1, by comparing where each is above, below or absent. */
export function likeness(a: F2, b: F2, L: number, n = 40): number {
  let err = 0, spread = 0, count = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const x = -L + 2 * L * i / n, y = -L + 2 * L * j / n, p = a(x, y), q = b(x, y); if (!ok(q) && !ok(p)) continue; count++;
    const P = ok(p) ? Math.max(-L, Math.min(L, p)) : 2 * L, Q = ok(q) ? Math.max(-L, Math.min(L, q)) : 2 * L; err += (P - Q) ** 2; spread += ok(q) ? 1 : 0;
  }
  return !count || !spread ? 0 : Math.max(0, 1 - Math.sqrt(err / count) / (0.28 * L));
}
export function gradient(f: F3, p: V3, h: number): V3 { return [(f(p[0] + h, p[1], p[2]) - f(p[0] - h, p[1], p[2])) / (2 * h), (f(p[0], p[1] + h, p[2]) - f(p[0], p[1] - h, p[2])) / (2 * h), (f(p[0], p[1], p[2] + h) - f(p[0], p[1], p[2] - h)) / (2 * h)]; }
