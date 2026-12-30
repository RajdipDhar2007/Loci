/** Puts everything together: sculptures on the plinth, the measuring frame, the cut, pins, marbles, stars and ghosts. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { Engine, dispose, calm, type QualityName } from './engine';
import { Hall, type Hour } from './hall';
import { buildPiece, toGeometry, type Piece } from './pieces';
import { brass, ghostMaterial, niceStep } from './materials';
import { Marbles, stepMarble, STEP, R as MR, type World } from './marbles';
import type { Axis, ExpressionEntry, ParsedGraph } from '../types';
import type { Params } from '../math/compile';
import { cap, chain, crossSection, explicitSheet, region, tube, type F2, type V3 } from '../math/mesh';
import { criticalPoints, local, type Critical } from '../math/analysis';

export const HALF = 3.5, BASE = 1.02, CY = BASE + HALF + 0.12;
const AX = { x: 0, y: 1, z: 2 } as const, AXC = { x: '#c8402a', y: '#1f8a55', z: '#1f55d6' };
export interface Section { color: string; lines: number[][]; tris?: Float64Array }
export interface Probe { x: number; y: number; z: number; slope?: number; fx?: number; fy?: number; gauss?: number; kind?: string; sx: number; sy: number }
export interface FrameOpts { box: boolean; axes: boolean; labels: boolean }
export type Tool = 'look' | 'probe' | 'marble';

/** World units on one side, maths on the other. z is up in both. */
export const toWorld = (p: V3, L: number) => new THREE.Vector3(p[0] * HALF / L, CY + p[2] * HALF / L, -p[1] * HALF / L);
const heightField = (f: F2, L: number) => { const k = L / HALF; return (p: THREE.Vector3) => (p.y - CY) - f(p.x * k, -p.z * k) / k; };
const ground = (p: THREE.Vector3) => { const r = Math.hypot(p.x, p.z); return r < 5.2 ? BASE : r < 5.6 ? 0.2 : r < 21 ? 0 : -20; };
const inBox = (p: THREE.Vector3) => Math.abs(p.x) < HALF + 0.02 && Math.abs(p.z) < HALF + 0.02 && Math.abs(p.y - CY) < HALF + 0.4;

/** Roll a marble over z = f(x, y) without drawing it. Levels and tests share this with the real thing. */
export function simulate(f: F2, L: number, start: [number, number], seconds: number): THREE.Vector3[] {
  const m = { p: startPoint(f, L, start), v: new THREE.Vector3(), side: [] as number[], age: 0, still: 0, touched: 0 }, w: World = { grounds: [{ field: heightField(f, L), solid: false, L }], floor: ground, bounds: inBox }, out = [m.p.clone()];
  for (let t = 0; t < seconds; t += STEP) { stepMarble(m, w, STEP); out.push(m.p.clone()); } return out;
}
export function startPoint(f: F2, L: number, [x, y]: [number, number]) { void f; return toWorld([x, y, L * 0.93], L); }
/** Where the stars go: evenly spaced along the winning run, from landing until it leaves the board. */
export function starSpots(f: F2, L: number, start: [number, number], n: number, until: number): THREE.Vector3[] {
  const path = simulate(f, L, start, until + 1), land = Math.max(24, path.findIndex((p, i) => i > 20 && p.y > path[i - 1].y - 0.02)); let end = land; while (end < path.length - 1 && end < (until + 1) / STEP && Math.max(Math.abs(path[end].x), Math.abs(path[end].z)) < HALF * 0.93) end++;
  const run = path.slice(land, end), d = [0]; for (let i = 1; i < run.length; i++) d.push(d[i - 1] + run[i].distanceTo(run[i - 1])); const len = d[d.length - 1];
  return Array.from({ length: n }, (_, i) => { const want = len * (0.14 + 0.86 * (i + 1) / n); let k = d.findIndex((v) => v >= want); if (k < 0) k = run.length - 1; return run[k].clone(); });
}
export const STAR_R = 0.36;
/** Did a run touch every star? */
export const collects = (path: THREE.Vector3[], stars: THREE.Vector3[]) => stars.every((s) => path.some((p) => p.distanceTo(s) < STAR_R + MR));

export class Stage {
  e: Engine; hall: Hall; marbles = new Marbles(); L = 5; tool: Tool = 'look';
  onProbe?: (p: Probe | null) => void; onSection?: (s: Section[]) => void; onStar?: (left: number) => void; onRunEnd?: () => void; onDrop?: () => void; onPins?: (c: Critical[]) => void;
  private pieces = new Map<string, Piece>(); private root = new THREE.Group(); private frame = new THREE.Group(); private mounts = new THREE.Group(); private cut = new THREE.Group(); private pinG = new THREE.Group(); private ghost = new THREE.Group(); private stars = new THREE.Group(); private startG = new THREE.Group(); private tangent = new THREE.Group(); private beads?: { mesh: THREE.InstancedMesh; p: V3[]; age: number[]; flow: (p: V3) => V3 };
  private plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6); private slice: { axis: Axis; c: number } | null = null; private pins = false; private opts: FrameOpts = { box: true, axes: false, labels: true }; private grow = new Map<string, number>(); private ghostMat = ghostMaterial(); private ray = new THREE.Raycaster(); private labelTex = new Map<string, THREE.CanvasTexture>(); private starLeft = 0; private runner: ReturnType<Marbles['drop']> | null = null; private lastProbe = 0; private pinT = 0; private keys = new Map<string, string>();

  constructor(mount: HTMLElement, q: QualityName | 'auto') {
    this.e = new Engine(mount, q); this.hall = new Hall(this.e); this.marbles.world = { grounds: [], floor: ground, bounds: inBox };
    this.root.position.y = CY; this.root.rotation.x = -Math.PI / 2; this.root.userData.sculpture = true;
    this.root.add(this.cut, this.pinG, this.ghost, this.tangent); for (const g of [this.frame, this.mounts, this.stars, this.startG]) { g.userData.sculpture = true; this.e.scene.add(g); } this.e.scene.add(this.root, this.marbles.group);
    this.e.camera.position.set(9, 8.4, 15.5); this.e.controls.target.set(0, CY - 0.4, 0); this.e.controls.update(); this.tangent.visible = false; this.makeTangent();
    this.e.onTick((dt, t) => this.tick(dt, t)); this.marbles.onStep = (m) => this.checkStars(m); this.events();
  }

  private events() {
    const el = this.e.renderer.domElement; let dx = 0, dy = 0, t0 = 0;
    el.addEventListener('pointerdown', (ev) => { dx = ev.clientX; dy = ev.clientY; t0 = performance.now(); });
    el.addEventListener('pointerup', (ev) => { if (Math.hypot(ev.clientX - dx, ev.clientY - dy) > 7 || performance.now() - t0 > 600) return; const h = this.pick(ev); if (this.tool === 'marble') { if (h) this.dropAt(h.world); } else if (h && ev.pointerType !== 'mouse') this.probeAt(h, ev); });
    el.addEventListener('pointermove', (ev) => { if (this.tool === 'marble' || ev.buttons || ev.pointerType !== 'mouse' || performance.now() - this.lastProbe < 45) return; this.lastProbe = performance.now(); const h = this.pick(ev); if (h) this.probeAt(h, ev); else this.clearProbe(); });
    el.addEventListener('pointerleave', () => this.clearProbe());
  }
  private clearProbe() { this.tangent.visible = false; this.onProbe?.(null); }
  private pick(ev: { clientX: number; clientY: number }) {
    const r = this.e.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), this.e.camera);
    const hits = this.ray.intersectObjects([...this.pieces.values()].map((p) => p.object), true).filter((h) => this.plane.distanceToPoint(h.point) >= -1e-3); const h = hits[0]; if (!h) return null; const k = this.L / HALF;
    return { world: h.point.clone(), m: [h.point.x * k, -h.point.z * k, (h.point.y - CY) * k] as V3, id: h.object.userData.piece as string };
  }
  private probeAt(h: { m: V3; id: string }, ev: { clientX: number; clientY: number }) {
    const p = this.pieces.get(h.id); if (!p) return; const out: Probe = { x: h.m[0], y: h.m[1], z: h.m[2], sx: ev.clientX, sy: ev.clientY };
    if (p.height) { const d = local(p.height, h.m[0], h.m[1], this.L * 1.5e-3), z = p.height(h.m[0], h.m[1]); if (Number.isFinite(d.slope) && Number.isFinite(z)) { out.z = z; out.slope = d.slope; out.fx = d.fx; out.fy = d.fy; out.gauss = d.gauss; const s = this.L / HALF; this.tangent.visible = this.tool === 'probe'; this.tangent.scale.setScalar(s); this.tangent.position.set(h.m[0], h.m[1], z); this.tangent.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...this.basis(d.fx, d.fy))); this.tangent.children[1].visible = d.slope > 0.02; } } else this.tangent.visible = false;
    this.onProbe?.(out);
  }
  /** x axis of the disc along the steepest climb */
  private basis(fx: number, fy: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3] { const n = new THREE.Vector3(-fx, -fy, 1).normalize(), s = Math.hypot(fx, fy), u = s > 1e-6 ? new THREE.Vector3(fx / s, fy / s, s).normalize() : new THREE.Vector3(1, 0, 0), v = n.clone().cross(u); return [u, v, n]; }
  private makeTangent() {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.012, 48).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false })), arrow = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.028, 0], [0.028, 0.7], [0.085, 0.7], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b)), 20).rotateZ(-Math.PI / 2).translate(0, 0, 0.04), new THREE.MeshStandardMaterial({ color: '#e2532f', emissive: '#e2532f', emissiveIntensity: 0.35 })), dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), new THREE.MeshStandardMaterial({ color: '#111820' })); this.tangent.add(disc, arrow, dot);
  }

  /* ---------------------------------------------------------------- the graph */
  setGraph(entries: ExpressionEntry[], vars: Params, L: number, live = false) {
    const zoom = L !== this.L; this.L = L; const S = HALF / L; this.root.scale.setScalar(S);
    const seen = new Set<string>();
    for (const en of entries) {
      if (!en.visible || ['empty', 'error', 'parameter'].includes(en.parsed.kind)) continue; seen.add(en.id);
      const key = [en.raw, JSON.stringify(en.style), JSON.stringify(en.domain), L, live, ...en.parsed.freeVars.map((v) => vars[v])].join('|'); if (this.keys.get(en.id) === key) continue; this.keys.set(en.id, key);
      const old = this.pieces.get(en.id); let next: Piece | null = null; try { next = buildPiece(en, vars, { L, quality: this.e.q.mesh, glass: this.e.q.glass, clip: [this.plane], live }); } catch { next = null; }
      if (old) { this.root.remove(old.object); dispose(old.object); this.pieces.delete(en.id); }
      if (next) { this.root.add(next.object); this.pieces.set(en.id, next); const sig = en.parsed.kind + (en.style.extrude ? 'e' : ''); if (this.shape.get(en.id) !== sig && !live) this.grow.set(en.id, calm() ? 1 : 0); this.shape.set(en.id, sig); }
    }
    for (const [id, p] of this.pieces) if (!seen.has(id)) { this.root.remove(p.object); dispose(p.object); this.pieces.delete(id); this.keys.delete(id); this.shape.delete(id); this.grow.delete(id); }
    this.marbles.world.grounds = [...this.pieces.values()].filter((p) => p.field).map((p) => { const k = L / HALF, f = p.field!; return { field: (w: THREE.Vector3) => f(w.x * k, -w.z * k, (w.y - CY) * k) / k, solid: !!p.solid, L }; }); this.marbles.list.forEach((m) => { m.still = 0; m.side = []; });
    if (zoom || !this.frame.children.length) this.buildFrame(); this.buildMounts(); this.buildCut(); this.buildPins(live); this.buildBeads();
  }
  private shape = new Map<string, string>();
  get list() { return [...this.pieces.values()]; }

  setFrame(o: FrameOpts) { this.opts = o; this.buildFrame(); }
  private buildFrame() {
    dispose(this.frame); const L = this.L, st = niceStep(L), W = (p: V3) => toWorld(p, L), metal = brass(), rods: THREE.BufferGeometry[] = [], rod = (a: V3, b: V3, r: number) => { const p = W(a), q = W(b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const c = p.add(q).multiplyScalar(0.5); g.translate(c.x, c.y, c.z); return g; };
    if (this.opts.box) {
      const E: [V3, V3][] = []; for (const a of [-L, L]) for (const b of [-L, L]) E.push([[-L, a, b], [L, a, b]], [[a, -L, b], [a, L, b]], [[a, b, -L], [a, b, L]]); E.forEach(([a, b]) => rods.push(rod(a, b, 0.014))); for (const x of [-L, L]) for (const y of [-L, L]) for (const z of [-L, L]) { const p = W([x, y, z]); rods.push(new THREE.SphereGeometry(0.036, 14, 10).translate(p.x, p.y, p.z)); }
      const tick = L * 0.03; for (let v = -Math.floor(L / st) * st; v <= L + 1e-9; v += st) { rods.push(rod([v, -L, -L], [v, -L - tick, -L], 0.012), rod([L, v, -L], [L + tick, v, -L], 0.012), rod([-L, -L, v], [-L - tick, -L, v], 0.012)); }
    }
    if (rods.length) { const m = new THREE.Mesh(mergeGeometries(rods.map((g) => (g.index ? g.toNonIndexed() : g)))!, metal); m.castShadow = true; this.frame.add(m); rods.forEach((g) => g.dispose()); }
    if (this.opts.axes) for (const a of ['x', 'y', 'z'] as const) { const d: V3 = [0, 0, 0], e: V3 = [0, 0, 0]; d[AX[a]] = L * 1.08; e[AX[a]] = -L; const m = new THREE.MeshStandardMaterial({ color: AXC[a], roughness: 0.35 }), g = rod(e, d, 0.022), cone = new THREE.ConeGeometry(0.085, 0.26, 24), p = W(d); cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(W([0, 0, 0])).normalize())); cone.translate(p.x, p.y, p.z); const s = new THREE.Mesh(g, m), c = new THREE.Mesh(cone, m); s.castShadow = c.castShadow = true; this.frame.add(s, c); }
    if (this.opts.labels) {
      const off = L * 0.1, fmt = (v: number) => String(+v.toPrecision(3)).replace('-', '−'); for (let v = -Math.floor(L / st) * st; v <= L + 1e-9; v += st) { const s = fmt(Math.abs(v) < st * 1e-6 ? 0 : v); this.label(s, W([v, -L - off, -L]), 0.26); this.label(s, W([L + off, v, -L]), 0.26); this.label(s, W([-L - off, -L, v]), 0.26); }
      this.label('x', W([0, -L - off * 2.3, -L]), 0.46, AXC.x); this.label('y', W([L + off * 2.3, 0, -L]), 0.46, AXC.y); this.label('z', W([-L - off * 2.2, -L, 0]), 0.46, AXC.z);
    }
  }
  private label(s: string, p: THREE.Vector3, h: number, color?: string) {
    const night = this.hall.hour === 'evening', key = s + (color ?? '') + night; let t = this.labelTex.get(key);
    if (!t) { const c = document.createElement('canvas'), x = c.getContext('2d')!, f = `${color ? 'italic 600' : '600'} 72px "Instrument Sans Variable", sans-serif`; x.font = f; c.width = Math.ceil(x.measureText(s).width) + 40; c.height = 124; x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = night ? 'rgba(14,20,34,.85)' : 'rgba(255,252,245,.9)'; x.strokeText(s, c.width / 2, 60); x.fillStyle = night ? (color ? '#ffd9a8' : '#fff4e2') : color ?? '#1c2733'; x.fillText(s, c.width / 2, 60); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.labelTex.set(key, t); }
    const m = new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false, transparent: true }), sp = new THREE.Sprite(m); m.userData.shared = false; const img = t.image as HTMLCanvasElement; sp.scale.set(h * img.width / img.height * 1.3, h * 1.3, 1); sp.position.copy(p); sp.renderOrder = 5; m.dispose = ((d) => () => { m.map = null; d.call(m); })(m.dispose); this.frame.add(sp);
  }
  relabel() { this.buildFrame(); }

  /** Museum mounts: slim brass rods that carry whatever floats. */
  private buildMounts() {
    dispose(this.mounts); const L = this.L, S = HALF / L, best: (THREE.Vector3 | null)[] = [null, null, null], score = [-1e9, -1e9, -1e9]; let low = 1e9;
    for (const p of this.pieces.values()) { if (!p.mesh) continue; const q = p.mesh.pos, step = Math.max(1, Math.floor(q.length / 3 / 9000)) * 3; for (let k = 0; k < q.length; k += step) { const x = q[k] * S, z = -q[k + 1] * S, y = CY + q[k + 2] * S; if (Math.abs(q[k]) > L || Math.abs(q[k + 1]) > L || Math.abs(q[k + 2]) > L) continue; low = Math.min(low, y); const r = Math.hypot(x, z), a = Math.floor(((Math.atan2(z, x) + Math.PI * 2.17) % (Math.PI * 2)) / (Math.PI * 2 / 3)), v = -y * 1.6 - Math.abs(r - 1.9) * 0.5; if (v > score[a]) { score[a] = v; best[a] = new THREE.Vector3(x, y, z); } } }
    if (low > 1e8 || low < BASE + 0.16) return; const m = brass();
    for (const b of best) { if (!b || b.y - low > 2.2) continue; const h = b.y - BASE + 0.02, rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, h, 12), m), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.035, 28), m); rod.position.set(b.x, BASE + h / 2, b.z); foot.position.set(b.x, BASE + 0.018, b.z); rod.castShadow = foot.castShadow = true; this.mounts.add(rod, foot); }
  }

  /* ---------------------------------------------------------------- cutting */
  setSlice(s: { axis: Axis; c: number } | null) { this.slice = s; this.e.shade(!s); const S = HALF / this.L; if (!s) this.plane.set(new THREE.Vector3(0, -1, 0), 1e6); else if (s.axis === 'x') this.plane.set(new THREE.Vector3(-1, 0, 0), s.c * S + 1e-4); else if (s.axis === 'y') this.plane.set(new THREE.Vector3(0, 0, -1), -s.c * S + 1e-4); else this.plane.set(new THREE.Vector3(0, -1, 0), CY + s.c * S + 1e-4); this.buildCut(); this.mounts.visible = !s || s.axis !== 'z' || s.c > -this.L * 0.5; }
  private buildCut() {
    dispose(this.cut); if (!this.slice) { this.onSection?.([]); return; } const { axis, c } = this.slice, a = AX[axis], L = this.L, out: Section[] = [];
    if (this.slice && this.plane.constant < 1e5) { const S = HALF / L; if (axis === 'x') this.plane.constant = c * S + 1e-4; else if (axis === 'y') this.plane.constant = -c * S + 1e-4; else this.plane.constant = CY + c * S + 1e-4; }
    const up = (l: number[]): V3[] => { const o: V3[] = []; for (let k = 0; k < l.length; k += 2) o.push(a === 2 ? [l[k], l[k + 1], c] : a === 1 ? [l[k], c, l[k + 1]] : [c, l[k], l[k + 1]]); return o; };
    for (const p of this.pieces.values()) {
      if (!p.mesh || p.curve) continue; let lines: number[][], tris: Float64Array | undefined;
      if (p.field) { const f = p.field, r = region(a === 2 ? (u, v) => f(u, v, c) : a === 1 ? (u, v) => f(u, c, v) : (u, v) => f(c, u, v), L, 130, !!p.solid); lines = chain(r.segs, 2, L * 1e-6); if (p.solid) { tris = r.tris; const m = cap(f, a, c, L, 130, axis === 'y' ? -1 : 1); if (m) { const mesh = new THREE.Mesh(toGeometry(m), new THREE.MeshStandardMaterial({ color: new THREE.Color(p.style.color).lerp(new THREE.Color('#fff'), 0.35), roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); mesh.receiveShadow = true; this.cut.add(mesh); } } }
      else lines = chain(crossSection(p.mesh, a, c), 2, L * 1e-5);
      const mat = new THREE.MeshStandardMaterial({ color: '#ff5a2a', emissive: '#ff4a1a', emissiveIntensity: 0.9, roughness: 0.4 }); for (const l of lines) { if (l.length < 4) continue; const t = tube(up(l), L * 0.0105, 8); if (t) this.cut.add(new THREE.Mesh(toGeometry(t), mat)); } out.push({ color: p.style.color, lines, tris });
    }
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, 2 * L), new THREE.MeshBasicMaterial({ color: '#ff7a4a', transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })); if (a === 0) { q.rotation.y = Math.PI / 2; q.position.x = c; } else if (a === 1) { q.rotation.x = Math.PI / 2; q.position.y = c; } else q.position.z = c; q.renderOrder = 3; this.cut.add(q);
    this.onSection?.(out);
  }

  /* ---------------------------------------------------------------- pins, beads, ghosts */
  setPins(on: boolean) { this.pins = on; this.buildPins(false); }
  private buildPins(live: boolean) {
    clearTimeout(this.pinT); dispose(this.pinG); if (!this.pins) { this.onPins?.([]); return; } if (live) return;
    this.pinT = window.setTimeout(() => {
      dispose(this.pinG); const pinBrass = brass(); pinBrass.clippingPlanes = [this.plane]; const all: Critical[] = [], L = this.L, col = { peak: '#e2532f', valley: '#1f55d6', saddle: '#12907f' };
      for (const p of this.pieces.values()) if (p.height) for (const c of criticalPoints(p.height, L)) { all.push(c); const m = new THREE.MeshPhysicalMaterial({ color: col[c.kind], roughness: 0.25, clearcoat: 1, clippingPlanes: [this.plane] }), h = L * 0.13, s = new THREE.Mesh(new THREE.CylinderGeometry(L * 0.004, L * 0.004, h, 8).rotateX(Math.PI / 2), pinBrass), b = new THREE.Mesh(new THREE.SphereGeometry(L * 0.026, 24, 18), m); s.position.set(c.x, c.y, c.z + h / 2); b.position.set(c.x, c.y, c.z + h); b.castShadow = true; this.pinG.add(s, b); }
      this.onPins?.(all);
    }, 60);
  }
  private buildBeads() {
    if (this.beads) { this.root.remove(this.beads.mesh); this.beads.mesh.geometry.dispose(); this.beads = undefined; } const p = [...this.pieces.values()].find((q) => q.flow); if (!p) return; const n = 260, L = this.L, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(L * 0.013, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff7a3a', emissive: '#ff5a1a', emissiveIntensity: 0.8 }), n); mesh.frustumCulled = false; this.root.add(mesh); this.beads = { mesh, flow: p.flow!, p: Array.from({ length: n }, () => [0, 0, 1e9] as V3), age: Array.from({ length: n }, () => Math.random() * 3) };
  }
  setGhost(f: F2 | null) { dispose(this.ghost); if (!f) return; const m = explicitSheet(f, 'z', this.L, 90); this.ghostMat = ghostMaterial(); this.ghostMat.uniforms.uStep.value = niceStep(this.L); if (m) { const g = new THREE.Mesh(toGeometry(m), this.ghostMat); g.renderOrder = 4; this.ghost.add(g); } }

  /* ---------------------------------------------------------------- marbles and stars */
  dropAt(w: THREE.Vector3) { const p = w.clone(); p.y = Math.max(p.y + 1.1, BASE + 1); this.marbles.drop(p); this.onDrop?.(); }
  setStars(spots: THREE.Vector3[] | null, start?: THREE.Vector3) {
    dispose(this.stars); dispose(this.startG); this.runner = null; this.starLeft = spots?.length ?? 0; if (!spots) return;
    const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.11 : 0.24, a = i / 10 * Math.PI * 2 + Math.PI / 2; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.035, bevelSegments: 4 }).center(), m = new THREE.MeshPhysicalMaterial({ color: '#f5b02e', metalness: 1, roughness: 0.18, emissive: '#d9780a', emissiveIntensity: 0.35 });
    spots.forEach((p, i) => { const o = new THREE.Mesh(g, m); o.position.copy(p); o.castShadow = true; o.userData = { y: p.y, i, got: 0 }; this.stars.add(o); });
    if (start) { const ring = new THREE.Mesh(new THREE.TorusGeometry(MR + 0.07, 0.028, 12, 48).rotateX(Math.PI / 2), brass()); ring.position.copy(start); ring.position.y -= 0.05; this.startG.add(ring); }
  }
  launch(start: THREE.Vector3) { this.marbles.clear(); this.stars.children.forEach((o) => { o.userData.got = 0; o.visible = true; o.scale.setScalar(1); }); this.starLeft = this.stars.children.length; this.runner = this.marbles.drop(start); }
  private checkStars(m: ReturnType<Marbles['drop']>) {
    if (m !== this.runner) return; for (const o of this.stars.children) if (!o.userData.got && m.p.distanceTo(new THREE.Vector3(o.position.x, o.userData.y, o.position.z)) < STAR_R + MR) { o.userData.got = 1; this.starLeft--; this.onStar?.(this.starLeft); }
    if (m.still > 0.9 || m.age > 14 || m.p.y < BASE + MR + 0.05 || m.p.y < 0.6) { this.runner = null; this.onRunEnd?.(); }
  }
  /** the same helpers for the interface, which loads before this part does */
  static start = startPoint; static spots = starSpots;
  get running() { return !!this.runner; }

  private tick(dt: number, t: number) {
    for (const [id, k] of this.grow) { const p = this.pieces.get(id); if (!p) { this.grow.delete(id); continue; } const n = Math.min(1, k + dt / 1.05), e = 1 + 2.1 * (n - 1) ** 3 + 1.1 * (n - 1) ** 2; if (p.height) p.object.scale.set(1, 1, Math.max(0.002, e)); else p.object.scale.setScalar(Math.max(0.01, e)); if (n >= 1) this.grow.delete(id); else this.grow.set(id, n); }
    this.marbles.tick(dt); this.ghostMat.uniforms.uT.value = t;
    for (const o of this.stars.children) { o.rotation.y = t * 1.6 + o.userData.i; o.position.y = o.userData.y + Math.sin(t * 2 + o.userData.i) * 0.03; if (o.userData.got && o.visible) { o.userData.got += dt * 4; o.scale.setScalar(Math.max(0.01, 1 + Math.sin(Math.min(1, (o.userData.got - 1) / 1.6) * Math.PI) * 0.9 - Math.max(0, o.userData.got - 1.8))); if (o.userData.got > 2.7) o.visible = false; } }
    const b = this.beads; if (b) { const L = this.L, M = new THREE.Matrix4(); for (let i = 0; i < b.p.length; i++) { const p = b.p[i]; b.age[i] -= dt; if (b.age[i] <= 0 || p.some((c) => Math.abs(c) > L)) { b.p[i] = [0, 0, 0].map(() => (Math.random() * 2 - 1) * L * 0.95) as V3; b.age[i] = 1.5 + Math.random() * 3; } else { const d = b.flow(p), l = Math.hypot(...d), s = l > 0 ? Math.min(1, 0.25 + l / (1 + l)) * L * 0.55 * dt / l : 0; for (let c = 0; c < 3; c++) p[c] += (d[c] || 0) * s; } const k = Math.min(1, b.age[i] * 3); M.makeScale(k, k, k).setPosition(...b.p[i]); b.mesh.setMatrixAt(i, M); } b.mesh.instanceMatrix.needsUpdate = true; }
  }

  view(az: number, el: number, dist = 19) { const t = new THREE.Vector3(0, CY - 0.4, 0), r = dist; el = Math.min(el, 1.5); this.e.fly(new THREE.Vector3(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r).add(t), t); }
  async setHour(h: Hour) { await this.hall.setHour(h); this.buildFrame(); }
  /** Millimetre-sized STL for a 3D printer. */
  stl(): Blob | null { const g = new THREE.Group(); for (const p of this.pieces.values()) p.object.traverse((o) => { if ((o as THREE.Mesh).isMesh) g.add(new THREE.Mesh((o as THREE.Mesh).geometry)); }); if (!g.children.length) return null; g.scale.setScalar(40 / this.L); g.updateMatrixWorld(true); return new Blob([new STLExporter().parse(g, { binary: true }) as unknown as BlobPart], { type: 'model/stl' }); }
  dispose() { this.e.dispose(); }
}
export type { ParsedGraph };
