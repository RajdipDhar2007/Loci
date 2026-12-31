/**
 * Marbles that roll on any surface, in box units (the box runs from -1 to 1), with gravity along -z.
 * A formula gives a level function F, so a marble is about F / |grad F| away from it. Surfaces without one, such as
 * (u, v) shapes or parts of a surface, are touched through their triangles.
 */
import * as THREE from 'three';
import { mapOf, toBox, toMath } from '../math/build';
import type { Mesh, V3 } from '../math/mesh';
import type { Win } from '../types';

export const R = 0.054, STEP = 1 / 120; const G = 2.1, MAX = 40, DOTS = 900;
type F3 = (x: number, y: number, z: number) => number;
/** how far p is from the ground, with the way out in `n`; null when it is not near */
export interface Ground { touch: (p: THREE.Vector3, side: number, n: THREE.Vector3) => { gap: number; side: number } | null; height?: (x: number, y: number) => number }
export interface Ball { p: THREE.Vector3; v: THREE.Vector3; side: number[]; age: number; still: number; on?: boolean }

export function fieldGround(f: F3, solid: boolean, height?: (x: number, y: number) => number): Ground {
  const h = 0.0013, g = new THREE.Vector3();
  return { height, touch: (p, was, n) => {
    const { x, y, z } = p, o = f(x, y, z); if (!Number.isFinite(o)) return null; g.set(f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)).multiplyScalar(1 / (2 * h)); const l = g.length(); if (!(l > 1e-9) || !Number.isFinite(l)) return null;
    const d = o / l, side = solid ? 1 : was || (d >= 0 ? 1 : -1), gap = d * side - R; if (gap < -R * 4 && !solid) return null; n.copy(g).multiplyScalar(side / l); return { gap, side };
  } };
}
export function meshGround(m: Mesh, place: (p: V3) => V3 = (p) => p): Ground {
  const C = 0.1, key = (a: number, b: number, c: number) => (a + 50) * 10201 + (b + 50) * 101 + c + 50, cells = new Map<number, number[]>(), n = m.pos.length / 3, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) P.set(place([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]), i * 3);
  const lo = [0, 0, 0], hi = [0, 0, 0]; for (let t = 0; t < m.idx.length; t += 3) { let far = false; for (let c = 0; c < 3; c++) { const a = P[m.idx[t] * 3 + c], b = P[m.idx[t + 1] * 3 + c], d = P[m.idx[t + 2] * 3 + c], u = Math.min(a, b, d) - R * 1.5, v = Math.max(a, b, d) + R * 1.5; if (!(u < 1.2 && v > -1.2)) far = true; lo[c] = Math.floor(Math.max(-1.2, u) / C); hi[c] = Math.floor(Math.min(1.2, v) / C); } if (far) continue; for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = key(a, b, c), l = cells.get(k); if (l) l.push(t); else cells.set(k, [t]); } }
  const T = new THREE.Triangle(), q = new THREE.Vector3(), best = new THREE.Vector3();
  return { touch: (p, _s, out) => {
    const l = cells.get(key(Math.floor(p.x / C), Math.floor(p.y / C), Math.floor(p.z / C))); if (!l) return null; let d = (R * 1.4) ** 2, hit = false; for (const t of l) { T.a.fromArray(P, m.idx[t] * 3); T.b.fromArray(P, m.idx[t + 1] * 3); T.c.fromArray(P, m.idx[t + 2] * 3); T.closestPointToPoint(p, q); const e = q.distanceToSquared(p); if (e < d) { d = e; best.copy(q); hit = true; } }
    if (!hit || d < 1e-14) return null; const r = Math.sqrt(d); out.copy(p).sub(best).multiplyScalar(1 / r); return { gap: r - R, side: 1 };
  } };
}

const n = new THREE.Vector3();
/** One marble, one step. No screen needed, so the tests can run it. */
export function step(m: Ball, grounds: Ground[], dt: number): void {
  const N = 3, s = dt / N; m.age += dt; m.on = false;
  for (let k = 0; k < N; k++) {
    m.v.z -= G * s; m.p.addScaledVector(m.v, s);
    if (Math.max(Math.abs(m.p.x), Math.abs(m.p.y)) <= 1.01 && m.p.z > -1.02) grounds.forEach((g, i) => {
      const t = g.touch(m.p, m.side[i] ?? 0, n); if (!t) { m.side[i] = 0; return; } m.side[i] = t.side; if (t.gap < R * 0.4) m.on = true; if (t.gap > 0) return;
      m.p.addScaledVector(n, Math.min(-t.gap, 0.04)); const vn = m.v.dot(n); if (vn < 0) m.v.addScaledVector(n, -vn * (vn < -0.3 ? 1.32 : 1)); m.v.multiplyScalar(Math.exp(-0.5 * s));
    });
    const sp = m.v.length(); if (sp > 4) m.v.multiplyScalar(4 / sp);
  }
  m.still = m.v.lengthSq() < 0.0005 ? m.still + dt : 0;
}

interface Marble extends Ball { mesh: THREE.Mesh }
const COL = [['#f7f3ea', '#e2532f'], ['#12338a', '#f7f3ea'], ['#f3b02c', '#7a2413'], ['#0c6b5d', '#e8f3d2'], ['#8a2f9c', '#ffd9ef']];
const swirl = ([a, b]: string[]) => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d')!; x.fillStyle = a; x.fillRect(0, 0, 256, 128); x.lineWidth = 15; x.strokeStyle = b; for (let i = 0; i < 4; i++) { x.beginPath(); for (let u = -10; u <= 266; u += 6) x.lineTo(u, 16 + i * 32 + 11 * Math.sin(u / 256 * Math.PI * 4 + i)); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
export class Marbles {
  list: Marble[] = []; group = new THREE.Group(); grounds: Ground[] = []; onCount?: (n: number) => void;
  private geo = new THREE.SphereGeometry(R, 40, 28); private mats?: THREE.Material[]; private dots: THREE.InstancedMesh; private path: V3[] = []; private at = 0; private made = 0; private left = 0; private since = 0; private win: Win | null = null; private M = new THREE.Matrix4(); private q = new THREE.Quaternion(); private ax = new THREE.Vector3();
  constructor() { this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff7a3a' }), DOTS); this.dots.count = 0; this.dots.frustumCulled = false; this.dots.userData.noAO = true; this.group.add(this.dots); }
  drop(at: V3) { this.mats ??= COL.map((c) => new THREE.MeshPhysicalMaterial({ map: swirl(c), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 })); const mesh = new THREE.Mesh(this.geo, this.mats[this.made++ % this.mats.length]); mesh.castShadow = mesh.receiveShadow = true; mesh.quaternion.random(); const p = new THREE.Vector3(...at); mesh.position.copy(p); this.group.add(mesh); this.list.push({ p, v: new THREE.Vector3(), side: [], age: 0, still: 0, mesh }); if (this.list.length > MAX) this.remove(this.list[0]); this.onCount?.(this.list.length); }
  private remove(m: Marble) { this.group.remove(m.mesh); this.list = this.list.filter((x) => x !== m); this.onCount?.(this.list.length); }
  wipe() { this.path = []; this.at = 0; this.dots.count = 0; }
  clear() { for (const m of this.list) this.group.remove(m.mesh); this.list = []; this.wipe(); this.onCount?.(0); }
  /** The ground changed under the marbles: wake them, and lift those it rose above. */
  setGrounds(g: Ground[], moved: boolean) { this.grounds = g; if (moved) this.wipe(); for (const m of this.list) { m.still = 0; g.forEach((k, i) => { const z = k.height && m.side[i] === 1 ? k.height(m.p.x, m.p.y) : NaN; if (m.p.z < z && z < 1.2) m.p.z = z + R; }); } }
  /** Zooming and moving: marbles keep their place on the graph. */
  setWin(w: Win) { const a = this.win; this.win = w; if (!a || a === w) return; const f = mapOf(a), t = mapOf(w), go = (p: V3) => toBox(t, toMath(f, p)); for (const m of [...this.list]) { m.p.set(...go(m.p.toArray())); m.v.set(m.v.x * f.h[0] / t.h[0], m.v.y * f.h[1] / t.h[1], m.v.z * f.h[2] / t.h[2]); m.mesh.position.copy(m.p); m.still = 0; if (m.p.toArray().some((c) => Math.abs(c) > 1.3)) this.remove(m); } this.path = this.path.map(go); this.path.forEach((_, i) => this.dot(i)); this.dots.instanceMatrix.needsUpdate = true; }
  private dot(i: number) { const p = this.path[i], k = p.some((c) => Math.abs(c) > 1.02) ? 0 : 1; this.M.makeScale(k, k, k).setPosition(...p); this.dots.setMatrixAt(i, this.M); }
  /** Fixed steps, so it runs the same on every device. True while something moves. */
  tick(dt: number): boolean { this.left = Math.min(0.08, this.left + dt); while (this.left >= STEP) { this.left -= STEP; this.advance(); } return this.list.some((m) => m.still < 1); }
  private advance() {
    this.since += STEP; const mark = this.since > 0.05, live = this.list.filter((m) => m.still < 1 || m.age < 1); if (mark) this.since = 0; for (const m of live) step(m, this.grounds, STEP); this.bump();
    for (const m of live) {
      m.mesh.position.copy(m.p); const sp = m.v.length(); if (sp > 0.004) { this.ax.set(-m.v.y, m.v.x, 0); if (this.ax.lengthSq() > 1e-8) m.mesh.quaternion.premultiply(this.q.setFromAxisAngle(this.ax.normalize(), sp * STEP / R)); } if (m.p.z < -1) m.mesh.scale.setScalar(Math.max(0.01, 1 - (-1 - m.p.z) / 0.7));
      if (mark && sp > 0.05 && m.on) { this.path[this.at] = m.p.toArray(); this.dot(this.at); this.at = (this.at + 1) % DOTS; this.dots.count = this.path.length; this.dots.instanceMatrix.needsUpdate = true; } if (m.p.z < -1.7) this.remove(m);
    }
  }
  private bump() { const L = this.list, d = this.ax; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { d.copy(L[i].p).sub(L[j].p); const l = d.length(); if (l >= 2 * R || l < 1e-6) continue; d.multiplyScalar(1 / l); const o = (2 * R - l) / 2, v = d.dot(L[i].v) - d.dot(L[j].v); L[i].p.addScaledVector(d, o); L[j].p.addScaledVector(d, -o); if (v < 0) { L[i].v.addScaledVector(d, -v * 0.93); L[j].v.addScaledVector(d, v * 0.93); if (v < -0.03) L[i].still = L[j].still = 0; } } }
}
