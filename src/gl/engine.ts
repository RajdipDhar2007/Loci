/** Renderer, picture pipeline and automatic quality. One scene, one camera. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type QualityName = 'low' | 'medium' | 'high';
export interface Quality { name: QualityName; dpr: number; msaa: number; ao: boolean; bloom: boolean; shadow: number; mesh: number; glass: boolean }
const TIERS: Record<QualityName, Quality> = {
  low: { name: 'low', dpr: 1, msaa: 0, ao: false, bloom: false, shadow: 1024, mesh: 0.6, glass: false },
  medium: { name: 'medium', dpr: 1.5, msaa: 4, ao: false, bloom: true, shadow: 2048, mesh: 0.8, glass: true },
  high: { name: 'high', dpr: 2, msaa: 4, ao: true, bloom: true, shadow: 4096, mesh: 1, glass: true },
};

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Engine {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(34, 1, 0.1, 900);
  controls: OrbitControls; q: Quality; fps = 60;
  private composer: EffectComposer; private ao?: GTAOPass; private bloom?: UnrealBloomPass; private dpr: number;
  private ticks = new Set<(dt: number, t: number) => void>(); private last = 0; private slow = 0; private dead = false; private noAO = false; private time = 0;
  private flight: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number; dur: number } | null = null;
  private mount: HTMLElement; private ro: ResizeObserver; private frames = 0; private acc = 0; private inset = { l: 0, r: 0, t: 0, b: 0 }; private goal = { l: 0, r: 0, t: 0, b: 0 };
  onDrop?: () => void;

  constructor(mount: HTMLElement, want: QualityName | 'auto') {
    this.mount = mount;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '');
    const auto: QualityName = /swiftshader|llvmpipe|software|basic render/i.test(gpu) ? 'low' : matchMedia('(pointer: coarse)').matches ? 'medium' : /rtx|geforce|radeon (rx|pro)|apple m\d|arc/i.test(gpu) ? 'high' : 'medium';
    this.q = { ...TIERS[want === 'auto' ? auto : want] }; this.dpr = Math.min(devicePixelRatio || 1, this.q.dpr);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.localClippingEnabled = true;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.info.autoReset = false; r.debug.checkShaderErrors = import.meta.env.DEV && /[?&]debug/.test(location.search);
    r.domElement.style.touchAction = 'none'; mount.appendChild(r.domElement);
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa });
    const c = this.composer = new EffectComposer(r, rt); c.addPass(new RenderPass(this.scene, this.camera));
    if (this.q.ao) { this.ao = new GTAOPass(this.scene, this.camera, 4, 4); this.ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 }); this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 }); c.addPass(this.ao);
      /* labels and ghosts are light, not matter: they must not cast ambient shade */
      const a = this.ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] }; a._overrideVisibility = () => { this.scene.traverse((k) => { if (k.visible && ((k as THREE.Sprite).isSprite || k.userData.noAO || ((k as THREE.Mesh).material as THREE.Material | undefined)?.depthWrite === false)) { k.visible = false; a._visibilityCache.push(k); } }); }; }
    if (this.q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.1, 0.6, 1.5); c.addPass(this.bloom); }
    c.addPass(new OutputPass());
    const o = this.controls = new OrbitControls(this.camera, r.domElement);
    o.enableDamping = true; o.dampingFactor = 0.07; o.minDistance = 5; o.maxDistance = 23; o.maxPolarAngle = Math.PI * 0.545; o.rotateSpeed = 0.75; o.zoomSpeed = 0.8; o.enablePan = true; o.screenSpacePanning = true; o.autoRotateSpeed = 0.55;
    o.addEventListener('start', () => { this.flight = null; o.autoRotate = false; });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(mount); this.resize();
    r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; });
    r.domElement.addEventListener('webglcontextrestored', () => location.reload());
    r.setAnimationLoop((ms) => this.frame(ms));
  }

  onTick(f: (dt: number, t: number) => void) { this.ticks.add(f); return () => { this.ticks.delete(f); }; }

  /** Keep the subject centred in the part of the window that panels do not cover. */
  setInset(i: Partial<{ l: number; r: number; t: number; b: number }>, now = false) { this.goal = { l: 0, r: 0, t: 0, b: 0, ...i }; if (now) { this.inset = { ...this.goal }; this.project(); } }
  private project() {
    const w = this.mount.clientWidth || 1, h = this.mount.clientHeight || 1, i = this.inset, c = this.camera, free = Math.max(0.3, (w - i.l - i.r) / w), freeH = Math.max(0.3, (h - i.t - i.b) / h);
    c.aspect = w / h; c.fov = Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(0.285 * Math.max(1 / freeH, 1 / (c.aspect * free)))));
    c.setViewOffset(w, h, (i.r - i.l) / 2, (i.b - i.t) / 2, w, h); c.updateProjectionMatrix();
  }
  resize() {
    const w = this.mount.clientWidth || 1, h = this.mount.clientHeight || 1; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h); this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h); this.project();
  }

  /** Glide the camera to a new place. */
  fly(pos: THREE.Vector3, target: THREE.Vector3, dur = 1.5) {
    if (calm() || dur <= 0) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); return; }
    this.controls.autoRotate = false; this.flight = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos, t1: target, k: 0, dur };
  }

  private frame(ms: number) {
    if (this.dead || document.hidden) { this.last = ms; return; }
    const raw = Math.min(0.25, (ms - this.last) / 1000 || 0.016), dt = Math.min(0.05, raw); this.last = ms; this.time += dt; this.frames++; this.acc += raw;
    if (this.acc >= 1) { this.fps = this.frames / this.acc; this.frames = this.acc = 0; }
    /* below about 34 fps for a while: give up a little sharpness, then ambient shading */
    if (this.time > 3) { this.slow = raw > 0.029 ? this.slow + raw : Math.max(0, this.slow - raw * 0.6); if (this.slow > 1.5) { this.slow = 0; if (this.ao?.enabled && this.dpr <= 1.25) { this.ao.enabled = false; this.noAO = true; } else if (this.dpr > 0.7) { this.dpr = Math.max(0.7, this.dpr * 0.8); this.resize(); } } }
    let moved = false; for (const k of ['l', 'r', 't', 'b'] as const) { const d = this.goal[k] - this.inset[k]; if (Math.abs(d) > 0.4) { this.inset[k] += d * Math.min(1, dt * 7); moved = true; } else if (d) { this.inset[k] = this.goal[k]; moved = true; } } if (moved) this.project();
    const f = this.flight;
    if (f) {
      f.k = Math.min(1, f.k + dt / f.dur); const e = f.k * f.k * f.k * (f.k * (f.k * 6 - 15) + 10), a = new THREE.Spherical().setFromVector3(f.p0.clone().sub(f.t0)), b = new THREE.Spherical().setFromVector3(f.p1.clone().sub(f.t1)); let d = b.theta - a.theta; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.controls.target.lerpVectors(f.t0, f.t1, e); this.camera.position.setFromSpherical(new THREE.Spherical(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + d * e)).add(this.controls.target); this.camera.lookAt(this.controls.target); if (f.k >= 1) this.flight = null;
    } else this.controls.update(dt);
    this.ticks.forEach((t) => t(dt, this.time)); this.renderer.info.reset(); this.composer.render(dt);
  }
  snapshot(): Promise<Blob | null> { this.composer.render(0); return new Promise((r) => this.renderer.domElement.toBlob(r, 'image/png')); }
  /** Ambient shade cannot see a cut, so it rests while a shape is cut open. */
  shade(on: boolean) { if (this.ao) this.ao.enabled = on && !this.noAO; }
  get dropped() { return this.dpr; }
  dispose() { this.renderer.setAnimationLoop(null); this.ro.disconnect(); this.controls.dispose(); this.composer.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}

export function dispose(o: THREE.Object3D) { o.traverse((c) => { const m = c as THREE.Mesh; m.geometry?.dispose(); const mat = m.material; for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) if (!x.userData.shared) { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); } }); o.clear(); }
