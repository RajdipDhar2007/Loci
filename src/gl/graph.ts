/** The graph itself: the box, its axes and numbers, every surface and curve, tracing, cutting, and moving through space. */
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { Engine, dispose, calm, type QualityName } from './engine';
import { gridMaterial, niceStep, surfaceMaterial, type SurfaceUniforms } from './materials';
import { answer, type Answer, type Ask } from './worker';
import { mapOf, shapeOf, toBox, toMath, type Built, type Map3, type Shape } from '../math/build';
import { cap, chain, crossSection, region, thicken, tube, type F2, type F3, type Mesh, type V3 } from '../math/mesh';
import { criticalPoints, local, type Critical } from '../math/analysis';
import type { Axis, Entry, Win } from '../types';
import { fieldGround, Marbles, meshGround, R, type Ground } from './marbles';
import type { Params } from '../math/compile';

const AX = { x: 0, y: 1, z: 2 } as const, AXES = ['x', 'y', 'z'] as const, AXC = { light: ['#D8432B', '#12875F', '#2A5BE8'], dark: ['#FF7A63', '#45D6A2', '#7FA5FF'] };
export interface Section { color: string; lines: number[][]; tris?: Float64Array }
export interface Probe { p: V3; slope?: number; fx?: number; fy?: number; gauss?: number; sx: number; sy: number; color: string; id: string }
export interface View { box: boolean; grid: boolean; axes: boolean; numbers: boolean; persp: number }
export interface World { entries: Entry[]; params: Params; defs: string[]; win: Win; view: View }
interface Piece { id: string; group: THREE.Group; mesh?: THREE.Mesh; built: Built | null; map: Map3; q: number; sig: string; look: string; color: string; shape: Shape; grow: number; entry: Entry; lq: number }

const lerpWin = (a: Win, b: Win, k: number): Win => { const o = {} as Win; for (const x of AXES) o[x] = [a[x][0] + (b[x][0] - a[x][0]) * k, a[x][1] + (b[x][1] - a[x][1]) * k]; return o; };
const same = (a: Win, b: Win) => AXES.every((x) => { const e = (b[x][1] - b[x][0]) * 2e-4; return Math.abs(a[x][0] - b[x][0]) < e && Math.abs(a[x][1] - b[x][1]) < e; });
const sigWin = (w: Win) => AXES.map((x) => w[x].map((v) => v.toPrecision(12)).join()).join(';');
export const drawable = (e: Entry) => e.visible && (e.type === 'table' || (e.type === 'expr' && !['empty', 'error', 'parameter', 'define', 'value'].includes(e.parsed.kind)));

export class Graph {
  e: Engine; win: Win = { x: [-5, 5], y: [-5, 5], z: [-5, 5] }; private goal: Win = this.win; private world: World | null = null; tool: 'look' | 'trace' | 'marble' = 'look'; marbles = new Marbles(); private grounds = new Map<string, { key: string; g: Ground }>(); private stale = true; private lay = '';
  onProbe?: (p: Probe | null) => void; onSection?: (s: Section[]) => void; onPins?: (c: Critical[]) => void; onWin?: (w: Win) => void; onBusy?: (b: boolean) => void;
  private pieces = new Map<string, Piece>(); private things = new THREE.Group(); private cut = new THREE.Group(); private pinG = new THREE.Group(); private crossG = new THREE.Group(); private beads: { mesh: THREE.InstancedMesh; p: V3[]; age: number[]; flow: (p: V3) => V3; key: string } | null = null;
  private box: LineSegments2; private grid: THREE.Mesh; private gridM = gridMaterial(); private axes = new THREE.Group(); private labels: THREE.Sprite[] = []; private tex = new Map<string, THREE.CanvasTexture>(); private dark = false; private view: View = { box: true, grid: true, axes: true, numbers: true, persp: 0.25 };
  private walls = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => new THREE.Plane(new THREE.Vector3(...n as V3), 1.0025)); private knife = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6); private clip = [...this.walls, this.knife];
  private slice: { axis: Axis; c: number } | null = null; private pins = false; private cross = false; private worker: Worker | null = null; private flying = false; private n = 0; private moving = 0; private extras = ''; private ray = new THREE.Raycaster(); private mark = new THREE.Group(); private disc = new THREE.Group(); private guide: LineSegments2; private lastProbe = 0; private spin = false; private pointers = new Map<number, { x: number; y: number }>(); private busy = false; private hold: { x: number; y: number } | null = null;

  constructor(mount: HTMLElement, q: QualityName | 'auto') {
    this.e = new Engine(mount, q); const s = this.e.scene; try { this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); this.worker.onmessage = (ev: MessageEvent<Answer>) => this.receive(ev.data); this.worker.onerror = () => { this.worker = null; this.flying = false; }; } catch { this.worker = null; }
    const c: number[] = []; for (const a of [-1, 1]) for (const b of [-1, 1]) c.push(-1, a, b, 1, a, b, a, -1, b, a, 1, b, a, b, -1, a, b, 1);
    this.box = new LineSegments2(new LineSegmentsGeometry().setPositions(c), new LineMaterial({ linewidth: 1.3, transparent: true, opacity: 0.75, depthWrite: false })); this.box.userData.noAO = true; this.grid = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.gridM); this.grid.userData.noAO = true; this.guide = new LineSegments2(new LineSegmentsGeometry().setPositions([0, 0, 0, 0, 0, 1]), new LineMaterial({ linewidth: 1.4, transparent: true, depthWrite: false, opacity: 0.8 })); this.guide.userData.noAO = true; this.guide.visible = false; this.guide.frustumCulled = false;
    this.makeAxes(); this.makeMark(); s.add(this.grid, this.box, this.axes, this.things, this.cut, this.pinG, this.crossG, this.mark, this.guide, this.marbles.group); this.e.onTick((dt, t) => this.tick(dt, t)); this.events(); this.theme(false);
  }
  theme(dark: boolean) {
    this.dark = dark; this.e.scene.background = backdrop(dark); this.e.scene.backgroundIntensity = dark ? 1 : 2.4; (this.box.material as LineMaterial).color.set(dark ? '#5c6780' : '#a3abb9'); this.gridM.uniforms.uC.value.set(dark ? '#8d9ab6' : '#6d778a'); (this.guide.material as LineMaterial).color.set(dark ? '#ffffff' : '#1a2233'); this.e.scene.environmentIntensity = dark ? 0.5 : 0.62;
    this.axes.children.forEach((o, i) => ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(AXC[dark ? 'dark' : 'light'][i])); this.tex.forEach((t) => t.dispose()); this.tex.clear(); this.e.wake();
  }
  private makeAxes() { for (let i = 0; i < 3; i++) { const g = new THREE.LatheGeometry([[0, -1.03], [0.0075, -1.03], [0.0075, 1.06], [0.026, 1.06], [0, 1.15]].map(([a, b]) => new THREE.Vector2(a, b)), 20); if (i === 0) g.rotateZ(-Math.PI / 2); if (i === 2) g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.45 })); m.castShadow = true; this.axes.add(m); } }
  private makeMark() {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.021, 24, 16), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.25, roughness: 0.3 })), rim = new THREE.Mesh(new THREE.SphereGeometry(0.028, 24, 16), new THREE.MeshBasicMaterial({ color: '#10151f', side: THREE.BackSide })); this.mark.add(dot, rim, this.disc); this.mark.visible = false; this.mark.traverse((o) => { o.userData.noAO = true; });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.004, 56).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, roughness: 0.15, depthWrite: false })), arrow = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.009, 0], [0.009, 0.26], [0.028, 0.26], [0, 0.35]].map(([a, b]) => new THREE.Vector2(a, b)), 18).rotateZ(-Math.PI / 2).translate(0, 0, 0.012), new THREE.MeshStandardMaterial({ color: '#E5482D', emissive: '#E5482D', emissiveIntensity: 0.3 })); this.disc.add(disc, arrow);
  }

  /* ---------------------------------------------------------------- moving */
  private events() {
    const el = this.e.renderer.domElement; let dx = 0, dy = 0, pinch = 0, cx = 0, cy = 0, sliding = false;
    el.addEventListener('wheel', (ev) => { ev.preventDefault(); const d = ev.deltaY * (ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? 400 : 1), only = ev.altKey ? 'z' : undefined; this.zoom(Math.exp(THREE.MathUtils.clamp(d, -240, 240) * (ev.ctrlKey ? 0.009 : 0.0016)), only); }, { passive: false });
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
    el.addEventListener('pointerdown', (ev) => { this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); dx = ev.clientX; dy = ev.clientY; this.clearProbe(); sliding = ev.pointerType === 'mouse' && (ev.button !== 0 || ev.shiftKey); if (sliding) { this.e.controls.enabled = false; this.hold = { x: ev.clientX, y: ev.clientY }; el.setPointerCapture(ev.pointerId); } if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); cx = (a.x + b.x) / 2; cy = (a.y + b.y) / 2; this.e.controls.enabled = false; } }, true);
    el.addEventListener('pointermove', (ev) => {
      const p = this.pointers.get(ev.pointerId); if (p) { p.x = ev.clientX; p.y = ev.clientY; }
      if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (pinch > 0 && d > 0) this.zoom(pinch / d, undefined, true); this.pan(x - cx, y - cy, true); pinch = d; cx = x; cy = y; return; }
      if (sliding && this.hold) { this.pan(ev.clientX - this.hold.x, ev.clientY - this.hold.y, true); this.hold = { x: ev.clientX, y: ev.clientY }; return; }
      if (ev.buttons || ev.pointerType !== 'mouse' || this.tool === 'marble' || performance.now() - this.lastProbe < 30) return; this.lastProbe = performance.now(); this.probe(ev);
    }, true);
    const up = (ev: PointerEvent) => { const two = this.pointers.size === 2; this.pointers.delete(ev.pointerId); if (this.pointers.size === 0) { sliding = false; this.hold = null; this.e.controls.enabled = true; } if (two || ev.type !== 'pointerup' || Math.hypot(ev.clientX - dx, ev.clientY - dy) >= 8) return; if (this.tool === 'marble') { if (ev.button === 0) this.dropOn(ev); } else if (ev.pointerType !== 'mouse') this.probe(ev); };
    el.addEventListener('pointerup', up, true); el.addEventListener('pointercancel', up, true); el.addEventListener('pointerleave', () => this.clearProbe());
    el.addEventListener('dblclick', (ev) => { if (this.tool === 'marble') return; const h = this.pick(ev), at = h ? toMath(mapOf(this.win), h.p) : null; const w = {} as Win; AXES.forEach((a, i) => { const s = this.goal[a], r = (s[1] - s[0]) / 4, c = at ? at[i] : (s[0] + s[1]) / 2; w[a] = [c - r, c + r]; }); this.setWin(w); });
  }
  /** k below 1 comes closer. The box stays where it is; the numbers on it change. */
  zoom(k: number, only?: Axis, now = false) { const w = {} as Win; for (const a of AXES) { const [lo, hi] = this.goal[a], c = (lo + hi) / 2, r = Math.min(5e8, Math.max(5e-7, (hi - lo) / 2 * (only && only !== a ? 1 : k))); w[a] = [snap(c, r) - r, snap(c, r) + r]; } this.setWin(w, now); }
  pan(px: number, py: number, now = false) {
    const c = this.e.camera, k = 2 * Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * c.position.length() / (this.e.renderer.domElement.clientHeight || 1), right = new THREE.Vector3().setFromMatrixColumn(c.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(c.matrix, 1), d = right.multiplyScalar(-px * k).addScaledVector(up, py * k), w = {} as Win; AXES.forEach((a, i) => { const [lo, hi] = this.goal[a], m = d.getComponent(i) * (hi - lo) / 2; w[a] = [lo + m, hi + m]; }); this.setWin(w, now);
  }
  setWin(w: Win, now = false, tell = true) { this.goal = w; if (now || calm()) this.win = w; this.moving = 0.28; this.e.wake(0.6); if (tell) this.onWin?.(w); }
  look(az: number, polar: number) { this.e.turn(az, polar); }
  setSpin(on: boolean) { this.spin = on && !calm(); this.e.wake(); }

  /* ---------------------------------------------------------------- the list of formulas */
  sync(w: World) {
    const old = this.world; this.world = w; this.view = w.view; if (old?.view.persp !== w.view.persp) this.e.setPerspective(w.view.persp); if (old && old.params !== w.params) this.moving = Math.max(this.moving, 0.18); if (!same(this.goal, w.win)) this.setWin(w.win, !old, false); const live = new Set(w.entries.filter(drawable).map((e) => e.id));
    for (const [id, p] of this.pieces) if (!live.has(id)) { this.things.remove(p.group); dispose(p.group); this.pieces.delete(id); this.extras = ''; } this.e.wake(0.4);
  }
  /** everything about an entry that changes its geometry */
  private sigOf(e: Entry, win: Win) { const w = this.world!, s = e.style; return [e.raw, e.table ? JSON.stringify(e.table) : '', w.defs.join('|'), JSON.stringify(e.domain ?? 0), s.size, s.extrude, s.material === 'curvature', sigWin(win), ...Object.entries(w.params).map(([k, v]) => k + v)].join('~'); }
  private next() {
    if (this.flying || !this.world) return; const moving = this.moving > 0, shrink = this.goal.x[1] - this.goal.x[0] < this.win.x[1] - this.win.x[0], win = moving && shrink ? this.win : this.goal; let left = false;
    for (const e of this.world.entries) {
      if (!drawable(e)) continue; const p = this.pieces.get(e.id), sig = this.sigOf(e, win), lq = p?.lq ?? 0.5, q = (moving ? lq : 1) * this.e.q.mesh; if (p && p.sig === sig && (moving || p.q >= q - 1e-6)) continue; left = true;
      const ask: Ask = { n: ++this.n, id: e.id, raw: e.raw, defs: this.world.defs, params: this.world.params, style: e.style, domain: e.domain, table: e.table, win, q }; this.flying = true; this.meta = { sig, q, win, ask }; if (this.worker) this.worker.postMessage(ask); else setTimeout(() => this.receive(answer(ask)), 0); break;
    }
    if (left !== this.busy) { this.busy = left; this.onBusy?.(left); }
  }
  private meta: { sig: string; q: number; win: Win; ask: Ask } | null = null;
  private receive(a: Answer) {
    this.flying = false; const m = this.meta, e = this.world?.entries.find((x) => x.id === a.id); if (!m || !e || !drawable(e)) return; let p = this.pieces.get(a.id); const fresh = !p;
    if (!p) { p = { id: a.id, group: new THREE.Group(), built: null, map: mapOf(m.win), q: 0, sig: '', look: '', color: e.style.color, shape: {}, grow: calm() || m.q < 0.3 ? 1 : 0, entry: e, lq: 0.5 }; this.things.add(p.group); this.pieces.set(a.id, p); }
    if (p.mesh) { p.mesh.geometry.dispose(); } p.built = a.built; p.map = mapOf(m.win); p.q = m.q; p.sig = m.sig; p.entry = e; if (m.q < this.e.q.mesh * 0.99) p.lq = THREE.MathUtils.clamp(p.lq * (a.ms > 45 ? 0.8 : a.ms < 16 ? 1.12 : 1), 0.18, 0.8);
    if (!a.built?.mesh) { if (p.mesh) { p.group.remove(p.mesh); (p.mesh.material as THREE.Material).dispose(); p.mesh = undefined; p.look = ''; } } else { const g = toGeometry(a.built.mesh, a.built.val); if (p.mesh) p.mesh.geometry = g; else { p.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); p.mesh.userData.piece = a.id; p.mesh.frustumCulled = false; p.group.add(p.mesh); p.look = ''; } }
    if (!fresh) p.grow = p.grow || 1; this.extras = ''; this.e.wake(0.3);
  }
  private dress(p: Piece, e: Entry) {
    if (!p.mesh) return; const s = e.style, curve = !!p.built?.curve, val = !!p.built?.val, look = [s.color, s.material, s.opacity, s.lines, curve, val].join(); if (p.look !== look) { (p.mesh.material as THREE.Material).dispose(); const m = surfaceMaterial(s, { glass: this.e.q.glass, clip: this.clip, hasValue: val, curve }); p.mesh.material = m; p.mesh.castShadow = s.material !== 'glass' && s.opacity > 0.6; p.mesh.receiveShadow = true; p.look = look; p.color = s.color; this.e.wake(); }
    const now = mapOf(this.win), k = p.map, g = p.group; for (let i = 0; i < 3; i++) { g.scale.setComponent(i, k.h[i] / now.h[i]); g.position.setComponent(i, (k.c[i] - now.c[i]) / now.h[i]); } if (p.grow < 1) { const q = 1 - (1 - p.grow) ** 3; if (p.shape.height || p.built?.curve === undefined) { g.scale.z *= Math.max(0.002, q); g.position.z = g.position.z * q; } }
    const u = p.mesh.material instanceof THREE.MeshPhysicalMaterial ? p.mesh.material.userData.u as SurfaceUniforms | undefined : undefined; if (u) { for (let i = 0; i < 3; i++) { const st = this.steps[i]; u.uMul.value.setComponent(i, k.h[i] / st); u.uOff.value.setComponent(i, frac(k.c[i] / st)); } u.uH.value.set(...k.h); u.uZ.value.set(k.h[2] / now.h[2], (k.c[2] - now.c[2]) / now.h[2]); }
  }
  private steps: V3 = [1, 1, 1];

  /* ---------------------------------------------------------------- each frame */
  private tick(dt: number, t: number) {
    if (this.spin && !this.pointers.size) { this.e.controls.autoRotate = true; this.e.wake(); } else this.e.controls.autoRotate = false;
    if (!same(this.win, this.goal)) { this.win = lerpWin(this.win, this.goal, 1 - Math.exp(-dt * 16)); this.moving = Math.max(this.moving, 0.12); this.e.wake(); } else if (this.win !== this.goal) { this.win = this.goal; this.e.wake(); } if (this.moving > 0) { this.moving -= dt; this.e.wake(); } if (!this.world) return; this.next();
    for (const e of this.world.entries) { const p = this.pieces.get(e.id); if (!p) continue; if (p.grow < 1) { p.grow = Math.min(1, p.grow + dt / 0.6); this.e.wake(); } this.dress(p, e); } this.frame(); this.settle(); this.roll(dt); if (this.beads) this.stir(dt); void t;
  }
  private frame() {
    const w = this.win, m = mapOf(w), v = this.view, [az, pol] = this.e.angles, top = pol < 0.06 || pol > Math.PI - 0.06; this.steps = AXES.map((a) => niceStep(w[a][1] - w[a][0], 5)) as V3; const o = m.c.map((c, i) => -c / m.h[i]) as V3, inn = o.map((k) => Math.abs(k) <= 1.0001), edge = o.map((k) => THREE.MathUtils.clamp(k, -1, 1)) as V3;
    this.box.visible = v.box; this.grid.visible = v.grid; this.grid.position.z = inn[2] ? o[2] : edge[2]; for (const i of [0, 1] as const) { this.gridM.uniforms.uMul.value.setComponent(i, m.h[i] / this.steps[i]); this.gridM.uniforms.uOff.value.setComponent(i, frac(m.c[i] / this.steps[i])); }
    this.axes.children.forEach((a, i) => { a.visible = v.axes; a.position.set(i === 0 ? 0 : edge[0], i === 1 ? 0 : edge[1], i === 2 ? 0 : edge[2]); });
    /* numbers sit on the edges of the box nearest to you, so a surface never hides them */
    let n = 0; const s = Math.sin(az) >= 0 ? 1 : -1, f = -Math.cos(az) >= 0 ? 1 : -1, low = pol > Math.PI / 2 && !top ? 1 : -1, H = 0.074, off = 1.1; const put = (txt: string, x: number, y: number, z: number, c?: string, h = H) => { const sp = this.labels[n] ?? this.newLabel(); n++; const tx = this.text(txt, c), img = tx.image as HTMLCanvasElement, mt = sp.material; if (mt.map !== tx) { mt.map = tx; mt.needsUpdate = true; } const k = h * this.e.camera.position.length() * Math.tan(THREE.MathUtils.degToRad(this.e.camera.fov / 2)) / 1.9 * 1.5; sp.scale.set(k * img.width / img.height, k, 1); sp.position.set(x, y, z); sp.visible = true; };
    if (v.numbers) for (let i = 0; i < 3; i++) {
      if (i === 2 && top) continue; const st = this.steps[i], [lo, hi] = w[AXES[i]], a = Math.ceil(lo / st - 1e-6), b = Math.floor(hi / st + 1e-6);
      for (let k = a; k <= b && k - a < 14; k++) { const q = (k * st - m.c[i]) / m.h[i], txt = num(k * st, st); if (i === 0) put(txt, q, f * off, low); else if (i === 1) put(txt, s * off, q, low); else { /* the upright edge that stands furthest to the left */ const cx = Math.cos(az), cy = Math.sin(az); put(txt, (cx > 0 ? -1 : 1) - cx * 0.1, (cy > 0 ? -1 : 1) - cy * 0.1, q); } }
    }
    if (v.axes || v.numbers) { const c = AXC[this.dark ? 'dark' : 'light']; put('x', 1.23, edge[1], edge[2], c[0], 0.115); put('y', edge[0], 1.23, edge[2], c[1], 0.115); if (!top) put('z', edge[0], edge[1], 1.24, c[2], 0.115); }
    for (; n < this.labels.length; n++) this.labels[n].visible = false;
  }
  private newLabel() { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: true, toneMapped: false })); s.renderOrder = 6; this.e.scene.add(s); this.labels.push(s); return s; }
  private text(txt: string, color?: string) {
    const key = txt + (color ?? ''), got = this.tex.get(key); if (got) return got; if (this.tex.size > 500) { const [k, t] = this.tex.entries().next().value!; t.dispose(); this.tex.delete(k); }
    const c = document.createElement('canvas'), x = c.getContext('2d')!, f = color ? 'italic 700 74px "Instrument Sans Variable", sans-serif' : '600 58px "Instrument Sans Variable", sans-serif'; x.font = f; c.width = Math.ceil(x.measureText(txt).width) + 36; c.height = 96; x.font = f; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = this.dark ? 'rgba(16,20,30,.92)' : 'rgba(250,251,253,.94)'; x.strokeText(txt, c.width / 2, 50); x.fillStyle = color ?? (this.dark ? '#c3cbdc' : '#465064'); x.fillText(txt, c.width / 2, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.tex.set(key, t); return t;
  }

  /* ---------------------------------------------------------------- tracing */
  private pick(ev: { clientX: number; clientY: number }) {
    const r = this.e.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), this.e.camera); const hit = this.ray.intersectObjects([...this.pieces.values()].flatMap((p) => (p.mesh ? [p.mesh] : [])), false).find((h) => this.clip.every((c) => c.distanceToPoint(h.point) >= -1e-3)); return hit ? { p: hit.point.toArray() as V3, id: hit.object.userData.piece as string } : null;
  }
  private probe(ev: { clientX: number; clientY: number }) {
    const h = this.pick(ev), pc = h && this.pieces.get(h.id); if (!h || !pc || this.moving > 0) { this.clearProbe(); return; } const m = mapOf(this.win), r = this.e.renderer.domElement.getBoundingClientRect(); let b = h.p; const out: Probe = { p: toMath(m, b), sx: ev.clientX - r.left, sy: ev.clientY - r.top, color: pc.color, id: h.id }; this.disc.visible = false;
    const v = pc.entry.parsed.explicitVar === 'z' && pc.entry.parsed.kind === 'explicit3d' ? pc.entry.parsed.value?.(this.world!.params) : undefined;
    if (v) { const f: F2 = (x, y) => v(x, y, 0), step = Math.min(m.h[0], m.h[1]) * 1.2e-3, d = local(f, out.p[0], out.p[1], step), z = f(out.p[0], out.p[1]); if (Number.isFinite(z) && Number.isFinite(d.slope)) { out.p[2] = z; b = toBox(m, out.p); Object.assign(out, { slope: d.slope, fx: d.fx, fy: d.fy, gauss: d.gauss }); if (this.tool === 'trace') { const gx = d.fx * m.h[0] / m.h[2], gy = d.fy * m.h[1] / m.h[2], sl = Math.hypot(gx, gy), n = new THREE.Vector3(-gx, -gy, 1).normalize(), u = sl > 1e-6 ? new THREE.Vector3(gx / sl, gy / sl, sl).normalize() : new THREE.Vector3(1, 0, 0); this.disc.visible = true; this.disc.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, n.clone().cross(u), n)); this.disc.children[1].visible = sl > 0.02; } } }
    else if (pc.built?.curve && pc.built.lines?.length) { /* slide onto the line itself */ let best = Infinity, at: V3 | null = null; for (const l of pc.built.lines) for (const q of l) { const d = (q[0] - b[0]) ** 2 + (q[1] - b[1]) ** 2 + (q[2] - b[2]) ** 2; if (d < best) { best = d; at = q; } } if (at) { b = at; out.p = toMath(pc.map, at); } }
    this.mark.position.set(...b); this.mark.visible = true; ((this.mark.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(pc.color); const z0 = this.grid.position.z; this.guide.visible = true; this.guide.geometry.setPositions([b[0], b[1], b[2], b[0], b[1], z0, b[0], b[1], z0, this.axes.children[1].position.x, b[1], z0, b[0], b[1], z0, b[0], this.axes.children[0].position.y, z0]); this.e.wake(0.1); this.onProbe?.(out);
  }
  clearProbe() { if (!this.mark.visible) return; this.mark.visible = false; this.guide.visible = false; this.onProbe?.(null); this.e.wake(0.1); }

  /* ---------------------------------------------------------------- cutting, crossings, level points */
  setSlice(s: { axis: Axis; c: number } | null) { this.slice = s; this.extras = ''; this.e.shade(!s); }
  setPins(on: boolean) { this.pins = on; this.extras = ''; this.e.wake(); }
  setCross(on: boolean) { this.cross = on; this.extras = ''; this.e.wake(); }
  private settle() {
    const key = [sigWin(this.win), this.slice?.axis, this.slice?.c, this.pins, this.cross, [...this.pieces.values()].map((p) => p.sig + p.q + p.color).join()].join('#'); if (this.extras === key) return; this.extras = key; const m = mapOf(this.win); for (const p of this.pieces.values()) p.shape = p.entry.type === 'expr' ? shapeOf(p.entry.parsed, p.entry.style, this.world!.params, this.win) : {};
    const s = this.slice; if (!s) this.knife.set(new THREE.Vector3(0, 0, -1), 1e6); else { const a = AX[s.axis], n = new THREE.Vector3(); n.setComponent(a, a === 1 ? 1 : -1); const c = (s.c - m.c[a]) / m.h[a]; this.knife.set(n, (a === 1 ? -c : c) + 2e-4); } this.buildCut(m); this.buildCross(); this.buildPins(m); this.buildBeads(m); this.stale = true; this.e.wake(0.1);
  }
  private buildCut(m: Map3) {
    dispose(this.cut); const s = this.slice; if (!s) { this.onSection?.([]); return; } const a = AX[s.axis], c = (s.c - m.c[a]) / m.h[a], out: Section[] = [], up = (l: number[]): V3[] => { const o: V3[] = []; for (let k = 0; k < l.length; k += 2) o.push(a === 2 ? [l[k], l[k + 1], c] : a === 1 ? [l[k], c, l[k + 1]] : [c, l[k], l[k + 1]]); return o; }, n = this.moving > 0 ? 70 : 150;
    if (Math.abs(c) <= 1) for (const p of this.pieces.values()) {
      const f = p.shape.field, limited = !!p.entry.parsed.cuts || !!p.entry.domain?.r, w = p.map, wide = AXES.every((_, i) => Math.abs(w.h[i] - m.h[i]) < 1e-9 * m.h[i] && Math.abs(w.c[i] - m.c[i]) < 1e-9 * m.h[i]); if (!p.built?.mesh || p.built.curve) continue; let lines: number[][] = [], tris: Float64Array | undefined;
      if (f && !limited) { const r = region(a === 2 ? (u, v) => f(u, v, c) : a === 1 ? (u, v) => f(u, c, v) : (u, v) => f(c, u, v), 1, n, !!p.shape.solid); lines = chain(r.segs, 2, 1e-6); if (p.shape.solid) { tris = r.tris; const q = cap(f, a, c, 1, n, a === 1 ? -1 : 1); if (q) { const h = new THREE.Mesh(toGeometry(q), new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color).lerp(new THREE.Color('#fff'), 0.35), roughness: 0.6, side: THREE.DoubleSide })); h.receiveShadow = true; this.cut.add(h); } } } else if (wide) lines = chain(crossSection(p.built.mesh, a, c), 2, 1e-5);
      const mat = new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.35, roughness: 0.4 }); for (const l of lines) { if (l.length < 4) continue; const t = tube(up(l), 0.011, 8); if (t) this.cut.add(new THREE.Mesh(toGeometry(t), mat)); } out.push({ color: p.color, lines, tris });
    }
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: this.dark ? '#9db7ff' : '#2F62F0', transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })); if (a === 0) { q.rotation.y = Math.PI / 2; q.position.x = c; } else if (a === 1) { q.rotation.x = Math.PI / 2; q.position.y = c; } else q.position.z = c; this.cut.add(q); this.onSection?.(out);
  }
  /** Where two surfaces meet: follow the level function of one across the skin of the other. */
  private buildCross() {
    dispose(this.crossG); if (!this.cross || this.moving > 0) return; const list = [...this.pieces.values()].filter((p) => p.built?.mesh && !p.built.curve), mat = new THREE.MeshStandardMaterial({ color: this.dark ? '#ffffff' : '#0d1320', roughness: 0.4, clippingPlanes: this.clip });
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [m, f] = list[j].shape.field ? [list[i].built!.mesh!, list[j].shape.field!] : [list[j].built!.mesh!, list[i].shape.field]; if (!f) continue; for (const l of meet(m, f, list[j].entry.parsed.explicitVar ? 1.5 : Infinity)) { const t = tube(l, 0.0105, 8); if (t) this.crossG.add(new THREE.Mesh(toGeometry(t), mat)); } }
  }
  private buildPins(m: Map3) {
    dispose(this.pinG); if (!this.pins) { this.onPins?.([]); return; } if (this.moving > 0) return; const all: Critical[] = [], col = { peak: '#E5482D', valley: '#2F62F0', saddle: '#12A07F' }; for (const p of this.pieces.values()) if (p.shape.height && !p.entry.parsed.cuts) for (const c of criticalPoints(p.shape.height, 1)) { const [x, y, z] = toMath(m, [c.x, c.y, c.z]); all.push({ x, y, z, kind: c.kind }); const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 16), new THREE.MeshPhysicalMaterial({ color: col[c.kind], roughness: 0.3, clearcoat: 1, clippingPlanes: this.clip })); b.position.set(c.x, c.y, c.z); b.castShadow = true; this.pinG.add(b); } this.onPins?.(all);
  }
  private buildBeads(m: Map3) {
    const p = [...this.pieces.values()].find((q) => q.entry.parsed.kind === 'vectorField'), key = p ? p.sig : ''; if (this.beads?.key === key || (!p && !this.beads)) return; if (this.beads) { this.e.scene.remove(this.beads.mesh); this.beads.mesh.geometry.dispose(); this.beads = null; } if (!p || calm()) return;
    const f = p.entry.parsed.parts!.map((k) => k(this.world!.params)), flow = (b: V3): V3 => { const q = toMath(m, b); return [f[0](...q) / m.h[0], f[1](...q) / m.h[1], f[2] ? f[2](...q) / m.h[2] : 0]; }, n = 280, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0125, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff7a3a', emissive: '#ff5a1a', emissiveIntensity: 0.7 }), n); mesh.frustumCulled = false; this.e.scene.add(mesh); const flat = p.entry.parsed.parts!.length === 2; this.beads = { mesh, flow, key, p: Array.from({ length: n }, () => [0, 0, flat ? -m.c[2] / m.h[2] : 9] as V3), age: Array.from({ length: n }, () => Math.random() * 3) }; this.flat = flat;
  }
  private flat = false;
  private stir(dt: number) { const b = this.beads!, M = new THREE.Matrix4(); this.e.wake(); for (let i = 0; i < b.p.length; i++) { const p = b.p[i]; b.age[i] -= dt; if (b.age[i] <= 0 || p.some((c) => Math.abs(c) > 1)) { const z = this.grid.position.z; b.p[i] = [Math.random() * 1.9 - 0.95, Math.random() * 1.9 - 0.95, this.flat ? z : Math.random() * 1.9 - 0.95]; b.age[i] = 1.5 + Math.random() * 3; } else { const d = b.flow(p), l = Math.hypot(...d), s = l > 0 ? Math.min(1, 0.25 + l / (1 + l)) * 0.55 * dt / l : 0; for (let c = 0; c < 3; c++) p[c] += (d[c] || 0) * s; } const k = Math.min(1, b.age[i] * 3); M.makeScale(k, k, k).setPosition(...b.p[i]); b.mesh.setMatrixAt(i, M); } b.mesh.instanceMatrix.needsUpdate = true; }

  /* ---------------------------------------------------------------- marbles */
  private get skins() { return [...this.pieces.values()].filter((p) => p.built?.mesh && !p.built.curve); }
  private roll(dt: number) {
    const b = this.marbles; b.setWin(this.win); if (!b.list.length || this.win !== this.goal) return;
    if (this.stale) {
      this.stale = false; const w = sigWin(this.win), now = mapOf(this.win), live = this.skins, lay = live.map((p) => p.sig.replace(w, '')).join('#'); for (const id of this.grounds.keys()) if (!live.some((p) => p.id === id)) this.grounds.delete(id);
      const list = live.map((p) => { const key = p.sig + w + p.q, old = this.grounds.get(p.id); if (old?.key === key) return old.g; const d = p.entry.domain, part = !!p.entry.parsed.cuts || !!(d && Object.keys(d).length), f = p.shape.field, g = f && !part ? fieldGround(f, !!p.shape.solid, p.shape.height) : meshGround(p.built!.mesh!, (v) => toBox(now, toMath(p.map, v))); this.grounds.set(p.id, { key, g }); return g; }); b.setGrounds(list, lay !== this.lay); this.lay = lay;
    }
    if (b.tick(dt)) this.e.wake();
  }
  private dropOn(ev: { clientX: number; clientY: number }) { const h = this.pick(ev); if (h && !this.pieces.get(h.id)?.built?.curve) this.dropAt(h.p); }
  private dropAt(p: V3) { this.stale = true; this.marbles.drop([p[0], p[1], p[2] + R + 0.2]); this.e.wake(); }
  get canRoll() { return this.skins.length > 0; }
  /** Marbles over random spots of the surfaces you can see. False when there is nothing to roll on. */
  pour(n = 12): boolean {
    const spots: V3[] = [], now = mapOf(this.win), L = this.skins; for (let k = 0; k < n * 60 && spots.length < n && L.length; k++) { const q = L[k % L.length], m = q.built!.mesh!, i = Math.floor(Math.random() * m.pos.length / 3) * 3, p = toBox(now, toMath(q.map, [m.pos[i], m.pos[i + 1], m.pos[i + 2]])); if (p.every((c) => Math.abs(c) < 0.94) && spots.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) > 2.3 * R)) spots.push(p); }
    spots.forEach((p) => this.dropAt(p)); return spots.length > 0;
  }
  clearMarbles() { this.marbles.clear(); this.e.wake(); }

  piece(id: string) { return this.pieces.get(id); }
  /** A solid file for a 3D printer, 80 mm wide. */
  stl(): Blob | null { const g = new THREE.Group(); for (const p of this.pieces.values()) if (p.built?.mesh) { const m = p.built.curve || p.built.closed ? p.built.mesh : thicken(p.built.mesh, 0.04); g.add(new THREE.Mesh(toGeometry(m))); } if (!g.children.length) return null; g.scale.setScalar(40); g.updateMatrixWorld(true); const b = new Blob([new STLExporter().parse(g, { binary: true }) as unknown as BlobPart], { type: 'model/stl' }); dispose(g); return b; }
  dispose() { this.worker?.terminate(); this.e.dispose(); }
}

const frac = (v: number) => v - Math.floor(v);
/** the centre comes back to exactly 0 when it is as good as there */
const snap = (c: number, r: number) => (Math.abs(c) < r * 1e-6 ? 0 : c);
const num = (v: number, st: number) => { const a = Math.abs(v); return (a < st * 1e-6 ? '0' : a >= 1e6 || a < 1e-4 ? v.toExponential(1).replace('e+', 'e').replace('.0e', 'e') : String(+v.toFixed(Math.max(0, Math.min(10, 1 - Math.floor(Math.log10(st)))))) ).replace('-', '−'); };
export function toGeometry(m: Mesh, val?: Float32Array) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); if (val) g.setAttribute('aVal', new THREE.BufferAttribute(val, 1)); return g; }
export function meet(m: Mesh, f: F3, jump = Infinity): V3[][] {
  const n = m.pos.length / 3, v = new Float64Array(n), S: number[] = []; for (let i = 0; i < n; i++) v[i] = f(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
  for (let k = 0; k < m.idx.length; k += 3) { const h: number[] = []; for (let e = 0; e < 3; e++) { const a = m.idx[k + e], b = m.idx[k + (e + 1) % 3]; if (!Number.isFinite(v[a]) || !Number.isFinite(v[b]) || (v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); if (Math.abs(v[a] - v[b]) > jump) continue; for (let c = 0; c < 3; c++) h.push(m.pos[a * 3 + c] + (m.pos[b * 3 + c] - m.pos[a * 3 + c]) * t); } if (h.length === 6) S.push(...h); }
  return chain(S, 3, 1e-5).map((l) => { const o: V3[] = []; for (let k = 0; k < l.length; k += 3) o.push([l[k], l[k + 1], l[k + 2]]); return o; }).filter((l) => l.length > 1);
}
function backdrop(dark: boolean) { const c = document.createElement('canvas'); c.width = 8; c.height = 512; const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 512); if (dark) { g.addColorStop(0, '#252d40'); g.addColorStop(1, '#131824'); } else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dfe5ef'); } x.fillStyle = g; x.fillRect(0, 0, 8, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
