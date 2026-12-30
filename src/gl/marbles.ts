/**
 * Marbles that obey gravity on any formula. A surface is the zero set of a field F, so the distance from a
 * marble to it is close to F / |∇F|, and ∇F points straight out of it. Works in world units on the real shape.
 */
import * as THREE from 'three';

export interface Ground { field: (p: THREE.Vector3) => number; solid: boolean; L: number }
export interface Marble { p: THREE.Vector3; v: THREE.Vector3; mesh: THREE.Mesh; side: number[]; age: number; still: number; touched: number }
export const R = 0.17, G = 9.81, STEP = 1 / 120;

const g = new THREE.Vector3(), n = new THREE.Vector3(), probe = new THREE.Vector3(), tmp = new THREE.Vector3(), q = new THREE.Quaternion();

/** Signed distance to a ground at p, with the unit normal left in `n`. NaN where the surface does not exist. */
export function distance(gr: Ground, p: THREE.Vector3): number {
  const h = 0.004, f = gr.field, o = f(p); if (!Number.isFinite(o)) return NaN;
  g.set(f(probe.copy(p).setX(p.x + h)) - f(probe.copy(p).setX(p.x - h)), f(probe.copy(p).setY(p.y + h)) - f(probe.copy(p).setY(p.y - h)), f(probe.copy(p).setZ(p.z + h)) - f(probe.copy(p).setZ(p.z - h))).multiplyScalar(1 / (2 * h));
  const l = g.length(); if (!(l > 1e-9) || !Number.isFinite(l)) return NaN; n.copy(g).multiplyScalar(1 / l); return o / l;
}

export interface World { grounds: Ground[]; floor: (p: THREE.Vector3) => number; bounds: (p: THREE.Vector3) => boolean }

/** Advance one marble by dt. Pure physics, so the tests can run levels without a screen. */
export function stepMarble(m: Omit<Marble, 'mesh'>, w: World, dt: number, thick = 0.03): void {
  const N = 3, s = dt / N; m.age += dt; let hit = false;
  for (let k = 0; k < N; k++) {
    m.v.y -= G * s; m.p.addScaledVector(m.v, s);
    if (w.bounds(m.p)) w.grounds.forEach((gr, i) => {
      const d = distance(gr, m.p); if (Number.isNaN(d)) { m.side[i] = 0; return; }
      if (!m.side[i]) m.side[i] = gr.solid ? 1 : d >= 0 ? 1 : -1;
      const side = m.side[i], gap = d * side - R - (gr.solid ? 0 : thick); if (gap > 0) return; if (gap < -R * 3 && !gr.solid) { m.side[i] = 0; return; }
      if (side < 0) n.negate(); m.p.addScaledVector(n, -Math.max(gap, -0.12)); const vn = m.v.dot(n); hit = true;
      if (vn < 0) m.v.addScaledVector(n, -vn * (vn < -0.9 ? 1.32 : 1)); m.v.multiplyScalar(Math.exp(-0.16 * s));
    });
    const y = w.floor(m.p); if (m.p.y < y + R) { m.p.y = y + R; hit = true; if (m.v.y < 0) m.v.y *= m.v.y < -0.8 ? -0.42 : 0; const f = Math.exp(-0.7 * s); m.v.x *= f; m.v.z *= f; }
    const sp = m.v.length(); if (sp > 14) m.v.multiplyScalar(14 / sp);
  }
  if (hit) m.touched += dt; m.still = m.v.lengthSq() < 0.004 ? m.still + dt : 0;
}

export class Marbles {
  list: Marble[] = []; group = new THREE.Group(); world: World = { grounds: [], floor: () => 0, bounds: () => true };
  private geo = new THREE.SphereGeometry(R, 40, 28); private mats: THREE.MeshPhysicalMaterial[]; private count = 0; private trail: THREE.InstancedMesh; private ti = 0; private tacc = 0; onStep?: (m: Marble) => void;
  constructor() {
    const swirl = (a: string, b: string) => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d')!; x.fillStyle = a; x.fillRect(0, 0, 256, 128); x.lineWidth = 15; x.strokeStyle = b; for (let i = 0; i < 4; i++) { x.beginPath(); for (let u = -10; u <= 266; u += 6) x.lineTo(u, 16 + i * 32 + 11 * Math.sin(u / 256 * Math.PI * 4 + i)); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.mats = [['#f7f3ea', '#e2532f'], ['#0f2f7a', '#f7f3ea'], ['#f3b02c', '#7a2413'], ['#0c6b5d', '#e8f3d2']].map(([a, b]) => new THREE.MeshPhysicalMaterial({ map: swirl(a, b), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }));
    this.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff8a4c', transparent: true, opacity: 0.85 }), 700); this.trail.frustumCulled = false; this.wipe(); this.group.add(this.trail); this.group.userData.sculpture = true;
  }
  private wipe() { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 700; i++) this.trail.setMatrixAt(i, z); this.trail.instanceMatrix.needsUpdate = true; }
  drop(p: THREE.Vector3) { const mesh = new THREE.Mesh(this.geo, this.mats[this.count++ % this.mats.length]); mesh.castShadow = true; mesh.receiveShadow = true; const m: Marble = { p: p.clone(), v: new THREE.Vector3(), mesh, side: [], age: 0, still: 0, touched: 0 }; mesh.position.copy(p); this.group.add(mesh); this.list.push(m); if (this.list.length > 24) this.remove(this.list[0]); return m; }
  remove(m: Marble) { this.group.remove(m.mesh); this.list = this.list.filter((x) => x !== m); }
  clear() { [...this.list].forEach((m) => this.remove(m)); this.wipe(); }
  private left = 0;
  /** Fixed steps, so a level plays the same on every device. */
  tick(dt: number) { this.left = Math.min(0.1, this.left + dt); while (this.left >= STEP) { this.left -= STEP; this.advance(STEP); } }
  private advance(dt: number) {
    this.tacc += dt; const mark = this.tacc > 0.045; if (mark) this.tacc = 0; const M = new THREE.Matrix4();
    for (const m of [...this.list]) {
      if (m.still < 1.2 || m.age < 1) { stepMarble(m, this.world, dt); m.mesh.position.copy(m.p); const sp = m.v.length(); if (sp > 0.01) { tmp.set(m.v.z, 0, -m.v.x).normalize(); if (tmp.lengthSq() > 0.5) m.mesh.quaternion.premultiply(q.setFromAxisAngle(tmp, sp * dt / R)); } if (mark && sp > 0.15) { this.trail.setMatrixAt(this.ti, M.makeTranslation(m.p.x, m.p.y, m.p.z)); this.ti = (this.ti + 1) % 700; this.trail.instanceMatrix.needsUpdate = true; } this.onStep?.(m); }
      if (m.p.y < -13 || m.age > 60) this.remove(m);
    }
  }
}
