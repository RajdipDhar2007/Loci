/** Renderer, camera, picture pipeline and automatic quality. Draws only when something changes. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type QualityName = 'low' | 'medium' | 'high';
export interface Quality { name: QualityName; dpr: number; msaa: number; ao: boolean; shadow: number; mesh: number; glass: boolean }
const TIERS: Record<QualityName, Quality> = {
  low: { name: 'low', dpr: 1, msaa: 2, ao: false, shadow: 0, mesh: 0.6, glass: false },
  medium: { name: 'medium', dpr: 1.75, msaa: 4, ao: false, shadow: 2048, mesh: 0.85, glass: true },
  high: { name: 'high', dpr: 2, msaa: 4, ao: true, shadow: 4096, mesh: 1, glass: true },
};
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const RAD = 1.66;

export class Engine {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(24, 1, 0.05, 400); controls: OrbitControls; q: Quality; fps = 60;
  private composer: EffectComposer; private ao?: GTAOPass; private dpr: number; private ticks = new Set<(dt: number, t: number) => void>(); private last = 0; private slow = 0; private dead = false; private time = 0; private awake = 1; private noAO = false;
  private flight: { a0: number; p0: number; a1: number; p1: number; k: number; dur: number } | null = null; private mount: HTMLElement; private ro: ResizeObserver; private inset = { l: 0, r: 0, t: 0, b: 0 }; private goal = { l: 0, r: 0, t: 0, b: 0 }; private frames = 0; private acc = 0; private persp = 0.25; private dist = 8;
  sun = new THREE.DirectionalLight('#ffffff', 2.1); head = new THREE.DirectionalLight('#ffffff', 0.55);

  constructor(mount: HTMLElement, want: QualityName | 'auto') {
    this.mount = mount; const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '');
    const auto: QualityName = /swiftshader|llvmpipe|software|basic render/i.test(gpu) ? 'low' : matchMedia('(pointer: coarse)').matches ? 'medium' : /rtx|geforce|radeon (rx|pro)|apple m\d|arc/i.test(gpu) ? 'high' : 'medium';
    this.q = { ...TIERS[want === 'auto' ? auto : want] }; this.dpr = Math.min(devicePixelRatio || 1, this.q.dpr);
    r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap; r.localClippingEnabled = true; r.toneMapping = THREE.NeutralToneMapping; r.info.autoReset = false; r.domElement.style.touchAction = 'none'; mount.appendChild(r.domElement);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; this.scene.environmentIntensity = 0.62; pm.dispose();
    this.camera.up.set(0, 0, 1); this.sun.position.set(-2.4, -2.2, 5.2); this.scene.add(this.sun, this.head, this.head.target);
    if (this.q.shadow) { const s = this.sun; s.castShadow = true; s.shadow.mapSize.setScalar(this.q.shadow); Object.assign(s.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 1, far: 11 }); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.014; s.shadow.radius = 2.5; }
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa }), c = this.composer = new EffectComposer(r, rt); c.addPass(new RenderPass(this.scene, this.camera));
    if (this.q.ao) { this.ao = new GTAOPass(this.scene, this.camera, 4, 4); this.ao.updateGtaoMaterial({ radius: 0.22, distanceExponent: 1.5, thickness: 0.5, scale: 1, samples: 12 }); this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 }); c.addPass(this.ao);
      const a = this.ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] }; a._overrideVisibility = () => { this.scene.traverse((k) => { if (k.visible && ((k as THREE.Sprite).isSprite || k.userData.noAO || ((k as THREE.Mesh).material as THREE.Material | undefined)?.depthWrite === false)) { k.visible = false; a._visibilityCache.push(k); } }); }; }
    c.addPass(new OutputPass());
    const o = this.controls = new OrbitControls(this.camera, r.domElement); o.enableDamping = true; o.dampingFactor = 0.06; o.enableZoom = false; o.enablePan = false; o.rotateSpeed = 0.8; o.autoRotateSpeed = 1.1; o.minPolarAngle = 0.001; o.maxPolarAngle = Math.PI - 0.001;
    o.addEventListener('start', () => { this.flight = null; }); o.addEventListener('change', () => this.wake());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(mount); this.place(0.42, 1.12); this.resize();
    r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; }); r.domElement.addEventListener('webglcontextrestored', () => location.reload()); document.addEventListener('visibilitychange', () => this.wake()); r.setAnimationLoop((ms) => this.frame(ms));
  }
  onTick(f: (dt: number, t: number) => void) { this.ticks.add(f); return () => { this.ticks.delete(f); }; }
  /** Keep drawing for a little while. */
  wake(s = 0.25) { this.awake = Math.max(this.awake, s); }

  /** Keep the box centred in the part of the window that panels do not cover. */
  setInset(i: Partial<{ l: number; r: number; t: number; b: number }>, now = false) { this.goal = { l: 0, r: 0, t: 0, b: 0, ...i }; if (now) { this.inset = { ...this.goal }; this.project(); } this.wake(0.8); }
  setPerspective(v: number) { this.persp = v; this.project(); }
  private project() {
    const w = this.mount.clientWidth || 1, h = this.mount.clientHeight || 1, i = this.inset, c = this.camera, fw = Math.max(0.25, (w - i.l - i.r) / w), fh = Math.max(0.25, (h - i.t - i.b) / h); c.aspect = w / h; c.fov = 1.5 + this.persp * 66;
    const t = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)); this.dist = RAD / (t * Math.min(fh, c.aspect * fw)) + 0.55 * this.persp; c.near = Math.max(0.02, this.dist - 3); c.far = this.dist + 6; c.setViewOffset(w, h, (i.r - i.l) / 2, (i.b - i.t) / 2, w, h); c.updateProjectionMatrix(); c.position.setLength(this.dist); this.wake();
  }
  resize() { const w = this.mount.clientWidth || 1, h = this.mount.clientHeight || 1; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h); this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h); this.project(); }

  /** Look from an azimuth and an angle down from straight overhead. */
  place(az: number, polar: number) { this.camera.position.set(Math.sin(az) * Math.sin(polar), -Math.cos(az) * Math.sin(polar), Math.cos(polar)).multiplyScalar(this.dist); this.camera.lookAt(0, 0, 0); this.controls?.update(); this.wake(); }
  get angles(): [number, number] { const p = this.camera.position; return [Math.atan2(p.x, -p.y), Math.acos(THREE.MathUtils.clamp(p.z / p.length(), -1, 1))]; }
  turn(az: number, polar: number, dur = 0.7) { polar = THREE.MathUtils.clamp(polar, 0.0012, Math.PI - 0.0012); if (calm() || dur <= 0) { this.place(az, polar); return; } const [a0, p0] = this.angles; let d = az - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); this.flight = { a0, p0, a1: a0 + d, p1: polar, k: 0, dur }; this.wake(dur + 0.2); }

  private frame(ms: number) {
    if (this.dead || document.hidden) { this.last = ms; return; } const raw = Math.min(0.25, (ms - this.last) / 1000 || 0.016), dt = Math.min(0.05, raw); this.last = ms; this.time += dt; this.head.position.copy(this.camera.position);
    let moved = false; for (const k of ['l', 'r', 't', 'b'] as const) { const d = this.goal[k] - this.inset[k]; if (Math.abs(d) > 0.4) { this.inset[k] += d * Math.min(1, dt * 9); moved = true; } else if (d) { this.inset[k] = this.goal[k]; moved = true; } } if (moved) this.project();
    const f = this.flight; if (f) { f.k = Math.min(1, f.k + dt / f.dur); const e = f.k * f.k * (3 - 2 * f.k); this.place(f.a0 + (f.a1 - f.a0) * e, f.p0 + (f.p1 - f.p0) * e); if (f.k >= 1) this.flight = null; } else this.controls.update(dt);
    this.ticks.forEach((t) => t(dt, this.time)); if (this.awake <= 0) { this.slow = 0; return; } this.awake -= dt; this.frames++; this.acc += raw; if (this.acc >= 1) { this.fps = this.frames / this.acc; this.frames = this.acc = 0; }
    /* below about 34 fps for a while: give up ambient shading, then a little sharpness */
    if (this.time > 3) { this.slow = raw > 0.029 ? this.slow + raw : Math.max(0, this.slow - raw * 0.6); if (this.slow > 1.2) { this.slow = 0; if (this.ao?.enabled) { this.ao.enabled = false; this.noAO = true; } else if (this.dpr > 0.8) { this.dpr = Math.max(0.8, this.dpr * 0.8); this.resize(); } } }
    this.renderer.info.reset(); this.composer.render(dt);
  }
  snapshot(): Promise<Blob | null> { this.composer.render(0); return new Promise((r) => this.renderer.domElement.toBlob(r, 'image/png')); }
  /** Ambient shade cannot see a cut, so it rests while a shape is cut open. */
  shade(on: boolean) { if (this.ao) this.ao.enabled = on && !this.noAO; this.wake(); }
  dispose() { this.renderer.setAnimationLoop(null); this.ro.disconnect(); this.controls.dispose(); this.composer.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
export function dispose(o: THREE.Object3D) { o.traverse((c) => { const m = c as THREE.Mesh; m.geometry?.dispose(); const mat = m.material; for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) if (!x.userData.shared) x.dispose(); }); o.clear(); }
