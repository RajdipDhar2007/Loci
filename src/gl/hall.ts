/** The pavilion: a round, open room of limestone and plaster above the sea. Modelled in code, lit by a photographed sky. */
import * as THREE from 'three';
import type { Engine } from './engine';

export type Hour = 'day' | 'evening';
const R = 17, SIDES = 12, H = 11, SILL = 0.35, ARCH_W = 5.6, SPRING = 5.4, WALL = 1.1;
/** the room is modelled at a small scale and enlarged, so visitors can step well back from the plinth */
const K = 1.55;
const url = (f: string) => `${import.meta.env.BASE_URL}env/${f}.webp`;
const LOOK = {
  day: { sky: 'sky-day', gain: 1.55, sun: 0xfff1dc, sunI: 3.1, dir: [-0.24, 0.93, 0.2], fill: 1.15, fog: 0xbdd6ee, sea: 0x1a5a86, exp: 0.98, lamp: 0 },
  evening: { sky: 'sky-dusk', gain: 0.95, sun: 0xffb070, sunI: 0.5, dir: [-0.8, 0.34, 0.42], fill: 0.2, fog: 0x8c93b8, sea: 0x1f3a5c, exp: 0.92, lamp: 1 },
} as const;

export class Hall {
  group = new THREE.Group(); hour: Hour = 'day'; plinthTop = 0;
  private e: Engine; private loader = new THREE.TextureLoader(); private sun: THREE.DirectionalLight; private hemi: THREE.HemisphereLight; private spots: THREE.SpotLight[] = []; private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; private sea: THREE.Mesh; private seaMat: THREE.ShaderMaterial; private skies = new Map<string, THREE.Texture>(); private env?: THREE.WebGLRenderTarget; private bulbs: THREE.MeshBasicMaterial;

  constructor(e: Engine) {
    this.e = e; const an = Math.min(8, e.renderer.capabilities.getMaxAnisotropy());
    const tex = (f: string, rx: number, ry: number, srgb = false) => { const t = this.loader.load(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = an; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tSky: { value: null }, uGain: { value: 1 }, uFog: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 vD;uniform sampler2D tSky;uniform float uGain;uniform vec3 uFog;void main(){vec3 d=normalize(vD);float a=acos(clamp(d.y,-1.,1.))/3.14159265;vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,1.-a/(2150./4096.));
        vec3 c=textureLod(tSky,vec2(uv.x,clamp(uv.y,.03,.999)),0.).rgb;float l=max(c.r,max(c.g,c.b));c*=uGain*(1.+3.*pow(l,8.));c=mix(uFog*uGain,c,smoothstep(-.01,.06,d.y));gl_FragColor=vec4(c,1.);}`,
    })); this.dome.renderOrder = -10; e.scene.add(this.dome);

    this.seaMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSea: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, tSky: { value: null }, uGain: { value: 1 } },
      vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec3 vW;uniform float uT,uGain;uniform vec3 uSun,uSea,uFog,uSunC;uniform sampler2D tSky;
        vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.-1.;}
        float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+1.),f-1.),u.x),u.y);}
        float wave(vec2 p){return n(p*.16+uT*.12)*1.1+n(p*.37-uT*.17+3.)*.5+n(p*.9+uT*.3)*.2+n(p*2.1-uT*.5)*.08;}
        void main(){vec3 v=normalize(cameraPosition-vW);float d=length(cameraPosition-vW);vec2 p=vW.xz;float e=.12,k=exp(-d*.006);vec3 N=normalize(vec3(-(wave(p+vec2(e,0))-wave(p-vec2(e,0)))/(2.*e)*.34*k,1.,-(wave(p+vec2(0,e))-wave(p-vec2(0,e)))/(2.*e)*.34*k));
          float f=.02+.98*pow(1.-max(dot(N,v),0.),5.);vec3 r=reflect(-v,N);r.y=abs(r.y)+.02;float a=acos(clamp(r.y,-1.,1.))/3.14159265;vec3 s=textureLod(tSky,vec2(atan(r.z,r.x)/6.2831853+.5,clamp(1.-a/(2150./4096.),.04,.99)),3.).rgb*uGain;
          vec3 c=mix(uSea*(.55+.5*max(dot(N,uSun),0.)),s,f);c+=uSunC*pow(max(dot(r,uSun),0.),420.)*7.;c=mix(c,uFog*uGain,1.-exp(-d*.0035));gl_FragColor=vec4(c,1.);}`,
    });
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(590, 64), this.seaMat); this.sea.rotation.x = -Math.PI / 2; this.sea.position.y = -14; e.scene.add(this.sea);

    const plaster = new THREE.MeshStandardMaterial({ color: 0xe9e2d6, roughness: 0.92, normalMap: tex('plaster-n', 0.16, 0.16), normalScale: new THREE.Vector2(0.35, 0.35) });
    const stone = new THREE.MeshStandardMaterial({ color: 0xf3ead9, map: tex('marble', 7, 7, true), normalMap: tex('marble-n', 7, 7), roughness: 0.36, normalScale: new THREE.Vector2(0.7, 0.7) });
    /* walls: twelve bays, each an arch cut through a thick wall */
    const side = 2 * (R + WALL) * Math.tan(Math.PI / SIDES), s = new THREE.Shape(); s.moveTo(-side / 2, 0); s.lineTo(side / 2, 0); s.lineTo(side / 2, H); s.lineTo(-side / 2, H); s.closePath();
    const hole = new THREE.Path(); hole.moveTo(-ARCH_W / 2, SILL); hole.lineTo(-ARCH_W / 2, SPRING); hole.absarc(0, SPRING, ARCH_W / 2, Math.PI, 0, true); hole.lineTo(ARCH_W / 2, SILL); hole.closePath(); s.holes.push(hole);
    const bay = new THREE.ExtrudeGeometry(s, { depth: WALL, curveSegments: 40, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
    const walls = new THREE.InstancedMesh(bay, plaster, SIDES), o = new THREE.Object3D(); walls.castShadow = walls.receiveShadow = true;
    const mould = new THREE.InstancedMesh(new THREE.TorusGeometry(ARCH_W / 2 + 0.16, 0.09, 12, 48, Math.PI), plaster, SIDES), sill = new THREE.InstancedMesh(new THREE.BoxGeometry(ARCH_W + 0.5, 0.14, WALL + 0.5), stone, SIDES);
    const colG = new THREE.LatheGeometry([[0, 0], [0.52, 0], [0.52, 0.22], [0.42, 0.3], [0.46, 0.42], [0.33, 0.56], [0.31, 2], [0.27, 7.6], [0.36, 7.75], [0.3, 7.85], [0.48, 8.15], [0.5, 8.4], [0, 8.4]].map(([a, b]) => new THREE.Vector2(a, b)), 40), cols = new THREE.InstancedMesh(colG, plaster, SIDES); cols.castShadow = cols.receiveShadow = true;
    for (let i = 0; i < SIDES; i++) {
      const a = (i + 0.5) / SIDES * Math.PI * 2, b = i / SIDES * Math.PI * 2;
      o.rotation.set(0, Math.PI / 2 - a, 0); o.position.set(Math.cos(a) * (R + WALL), 0, Math.sin(a) * (R + WALL)); o.rotateY(Math.PI); o.updateMatrix(); walls.setMatrixAt(i, o.matrix);
      o.position.set(Math.cos(a) * (R - 0.03), SPRING, Math.sin(a) * (R - 0.03)); o.updateMatrix(); mould.setMatrixAt(i, o.matrix);
      o.position.set(Math.cos(a) * (R + WALL / 2), SILL, Math.sin(a) * (R + WALL / 2)); o.updateMatrix(); sill.setMatrixAt(i, o.matrix);
      o.rotation.set(0, 0, 0); o.position.set(Math.cos(b) * (R + 0.05), 0, Math.sin(b) * (R + 0.05)); o.updateMatrix(); cols.setMatrixAt(i, o.matrix);
    }
    /* entablature, coffered ceiling with an open eye to the sky */
    const ring = new THREE.LatheGeometry([[R - 0.6, 8.4], [R - 0.75, 8.55], [R - 0.75, 9.1], [R - 1, 9.25], [R - 1.05, 9.6], [R + 1.4, 9.6]].map(([a, b]) => new THREE.Vector2(a, b)), SIDES * 8), cornice = new THREE.Mesh(ring, plaster); (cornice.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    const eye = 5.2, prof: THREE.Vector2[] = []; for (let i = 0; i <= 5; i++) { const r0 = R - 1 - (R - 1 - eye) * i / 5, y0 = 9.6 + 2.6 * Math.sin(i / 5 * Math.PI / 2); prof.push(new THREE.Vector2(r0, y0)); if (i < 5) { prof.push(new THREE.Vector2(r0 - 0.35, y0 + 0.04), new THREE.Vector2(r0 - 0.42, y0 + 0.5), new THREE.Vector2(r0 - (R - 1 - eye) / 5 + 0.05, y0 + 0.62)); } } prof.push(new THREE.Vector2(eye, 13.2));
    const dome = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), plaster); dome.castShadow = dome.receiveShadow = true; const roof = new THREE.Mesh(new THREE.RingGeometry(eye + 0.02, R + 1.5, 64), plaster); roof.rotation.x = Math.PI / 2; roof.position.y = 13.1; roof.castShadow = true;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 1.6, 96), stone); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(R + 4, R + 4.6, 1.2, 96), new THREE.MeshStandardMaterial({ color: 0xd8ccb6, roughness: 0.8, map: stone.map })); deck.position.y = -0.62; deck.receiveShadow = true;
    /* the plinth the sculptures stand on */
    const top = this.plinthTop = 1.02, pl = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [5.6, 0], [5.6, 0.16], [5.45, 0.2], [5.45, 0.24], [5.05, 0.3], [5.0, 0.8], [5.2, 0.88], [5.24, 0.98], [5.2, top], [0, top]].map(([a, b]) => new THREE.Vector2(a, b)), 128), new THREE.MeshPhysicalMaterial({ color: 0x39424a, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.15 })); pl.castShadow = pl.receiveShadow = true;
    const inlay = new THREE.Mesh(new THREE.TorusGeometry(5.02, 0.028, 10, 160), new THREE.MeshStandardMaterial({ color: 0xd9a655, metalness: 1, roughness: 0.22 })); inlay.rotation.x = Math.PI / 2; inlay.position.y = top + 0.002;
    this.bulbs = new THREE.MeshBasicMaterial({ color: 0x000000 }); const strip = new THREE.Mesh(new THREE.TorusGeometry(R - 0.78, 0.05, 8, 160), this.bulbs); strip.rotation.x = Math.PI / 2; strip.position.y = 9.16;
    const room = new THREE.Group(); room.scale.setScalar(K); room.add(walls, mould, sill, cols, cornice, dome, roof, floor, deck, strip); this.group.add(room, pl, inlay); e.scene.add(this.group);

    this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(e.q.shadow); const c = this.sun.shadow.camera; c.left = c.bottom = -27; c.right = c.top = 27; c.near = 1; c.far = 110; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2.5; e.scene.add(this.sun, this.sun.target); this.sun.target.position.y = 3;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xcdb894, 0.3); e.scene.add(this.hemi);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.6, p = new THREE.SpotLight(i ? (i === 1 ? 0xffd9ae : 0xbcd2ff) : 0xffe6c4, 0, 60, 0.42, 0.6, 1.6); p.position.set(Math.cos(a) * 14, 14, Math.sin(a) * 14); p.target.position.set(0, 3, 0); if (i === 0) { p.castShadow = true; p.shadow.mapSize.setScalar(1024); p.shadow.bias = -0.0005; p.shadow.normalBias = 0.03; } this.spots.push(p); e.scene.add(p, p.target); }
    e.onTick((dt) => { this.seaMat.uniforms.uT.value += dt; });
  }

  async setHour(h: Hour) {
    this.hour = h; const L = LOOK[h]; let t = this.skies.get(L.sky);
    if (!t) { t = await this.loader.loadAsync(url(L.sky)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; this.skies.set(L.sky, t); }
    if (this.hour !== h) return;
    const d = new THREE.Vector3(...L.dir).normalize(), u = this.dome.material.uniforms, s = this.seaMat.uniforms;
    u.tSky.value = s.tSky.value = t; u.uGain.value = s.uGain.value = L.gain; u.uFog.value.set(L.fog); s.uFog.value.set(L.fog); s.uSea.value.set(L.sea).multiplyScalar(0.5); s.uSun.value.copy(d); s.uSunC.value.set(L.sun).multiplyScalar(L.sunI * 0.3);
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.sun.position.copy(d).multiplyScalar(52).add(this.sun.target.position); this.hemi.intensity = L.fill; this.e.renderer.toneMappingExposure = L.exp;
    this.spots.forEach((p, i) => { p.intensity = L.lamp * [430, 230, 190][i]; }); this.bulbs.color.set(0xffc98a).multiplyScalar(L.lamp * 2.4);
    this.bake();
  }
  /** Photograph the room from where the sculpture stands and light the sculpture with that. */
  private bake() {
    const hidden: THREE.Object3D[] = []; this.e.scene.traverse((o) => { if (o.userData.sculpture && o.visible) { o.visible = false; hidden.push(o); } });
    const g = new THREE.PMREMGenerator(this.e.renderer), tm = this.e.renderer.toneMapping; this.e.renderer.toneMapping = THREE.NoToneMapping; this.e.scene.environment = this.env?.texture ?? null;
    const next = g.fromScene(this.e.scene, 0, 0.1, 900, { position: new THREE.Vector3(0, 4, 0), size: 256 }); this.e.renderer.toneMapping = tm; this.env?.dispose(); this.env = next; this.e.scene.environment = next.texture; this.e.scene.environmentIntensity = 1; g.dispose(); hidden.forEach((o) => { o.visible = true; });
  }
}
