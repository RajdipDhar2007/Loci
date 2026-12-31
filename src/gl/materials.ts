import * as THREE from 'three';
import type { GraphStyle } from '../types';

export interface SurfaceUniforms { uMul: { value: THREE.Vector3 }; uOff: { value: THREE.Vector3 }; uZ: { value: THREE.Vector2 }; uH: { value: THREE.Vector3 }; uLine: { value: number }; uInk: { value: THREE.Color } }

/** One physically based material with maths drawn into it: contour lines, grid and colour maps. */
export function surfaceMaterial(s: GraphStyle, o: { glass: boolean; clip: THREE.Plane[]; hasValue: boolean; curve: boolean }): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(s.color), m = new THREE.MeshPhysicalMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.42, metalness: 0, clippingPlanes: o.clip, clipShadows: true }), kind = o.curve && ['height', 'slope', 'curvature', 'wire', 'glass'].includes(s.material) ? 'solid' : s.material; let mode = 0;
  switch (kind) {
    case 'solid': m.clearcoat = 0.35; m.clearcoatRoughness = 0.22; break;
    case 'glass': if (o.glass) { m.transmission = 1; m.thickness = 0.12; m.ior = 1.25; m.roughness = 0.04; m.attenuationColor = c.clone(); m.attenuationDistance = 0.12; m.color.lerp(new THREE.Color('#fff'), 0.4); m.specularIntensity = 1; } else { m.transparent = true; m.opacity = 0.42; m.roughness = 0.05; m.depthWrite = false; } break;
    case 'marble': mode = 5; m.roughness = 0.22; m.clearcoat = 0.5; m.clearcoatRoughness = 0.12; break;
    case 'metal': m.metalness = 1; m.roughness = 0.24; m.color.lerp(new THREE.Color('#fff'), 0.22); break;
    case 'pearl': m.roughness = 0.24; m.color.lerp(new THREE.Color('#fff'), 0.62); m.iridescence = 1; m.iridescenceIOR = 1.7; m.iridescenceThicknessRange = [260, 620]; m.clearcoat = 1; m.clearcoatRoughness = 0.08; break;
    case 'height': mode = 1; m.clearcoat = 0.4; m.clearcoatRoughness = 0.2; break;
    case 'slope': mode = 2; m.roughness = 0.5; break;
    case 'curvature': mode = 3; m.roughness = 0.5; break;
    case 'wire': mode = 4; m.roughness = 0.5; break;
  }
  if (s.opacity < 1 && kind !== 'glass') { m.transparent = true; m.opacity = s.opacity; m.depthWrite = s.opacity > 0.6; }
  const u: SurfaceUniforms = { uMul: { value: new THREE.Vector3(1, 1, 1) }, uOff: { value: new THREE.Vector3() }, uZ: { value: new THREE.Vector2(1, 0) }, uH: { value: new THREE.Vector3(1, 1, 1) }, uLine: { value: s.lines && !o.curve ? 1 : 0 }, uInk: { value: new THREE.Color(kind === 'metal' ? '#0a0d14' : '#070b16') } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vM;varying vec3 vMN;${o.hasValue ? 'attribute float aVal;varying float vVal;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvM=position;vMN=normal;${o.hasValue ? 'vVal=aVal;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vM;varying vec3 vMN;${o.hasValue ? 'varying float vVal;' : ''}uniform vec3 uMul,uOff,uH,uInk;uniform vec2 uZ;uniform float uLine;
      ${mode === 5 ? `float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}` : ''}
      float gln(float v,float w){float d=fwidth(v);if(d<1e-6)return 0.;float f=abs(fract(v-.5)-.5);return (1.-smoothstep(d*w*.5,d*w*.5+d,f))*(1.-smoothstep(.25,.6,d));}
      vec3 ramp(float t){t=clamp(t,0.,1.);vec3 a=vec3(.05,.07,.36),b=vec3(.02,.36,.66),c=vec3(.10,.62,.50),d=vec3(.97,.70,.13),e=vec3(.90,.18,.10);return t<.25?mix(a,b,t*4.):t<.5?mix(b,c,t*4.-1.):t<.75?mix(c,d,t*4.-2.):mix(d,e,t*4.-3.);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gq=vM*uMul+uOff;float gx=max(gln(gq.x*2.,1.05),gln(gq.y*2.,1.05)),gz=gln(gq.z*2.,1.2);
        ${mode === 1 ? 'diffuseColor.rgb=ramp((vM.z*uZ.x+uZ.y)*.5+.5);' : ''}
        ${mode === 2 ? 'diffuseColor.rgb=ramp(acos(clamp(abs(normalize(vMN/uH).z),0.,1.))/1.5708);' : ''}
        ${mode === 3 && o.hasValue ? 'float kk=vVal/(1.+abs(vVal));diffuseColor.rgb=kk<0.?mix(vec3(.93,.92,.88),vec3(.03,.16,.72),sqrt(-kk)):mix(vec3(.93,.92,.88),vec3(.80,.07,.03),sqrt(kk));' : ''}
        ${mode === 5 ? 'vec3 q=vM*3.2;float w=fb(q*1.3+4.*fb(q*.7));float vn=pow(1.-abs(sin(q.x*1.7+q.y*1.1+q.z*2.1+w*7.)),9.),v2=pow(1.-abs(sin(q.y*4.1-q.z*3.+w*11.)),16.);vec3 bs=mix(vec3(.90,.885,.86),diffuseColor.rgb,.3);diffuseColor.rgb=mix(bs*(.93+.09*w),mix(vec3(.24,.25,.28),diffuseColor.rgb,.5),clamp(vn*.62+v2*.3,0.,.85));' : ''}
        ${mode === 4 ? 'float wn=max(max(gln(gq.x*4.,1.6),gln(gq.y*4.,1.6)),gln(gq.z*4.,1.6)*.0);if(abs(normalize(vMN).z)<.35)wn=max(wn,gln(gq.z*4.,1.6));if(wn<.3)discard;' : 'if(uLine>.5)diffuseColor.rgb=mix(diffuseColor.rgb,uInk,max(gz*.42,gx*.2));'}`);
  };
  m.customProgramCacheKey = () => `loci3${mode}${o.hasValue ? 'v' : ''}`;
  return m;
}

/** A round step for `range`, about `n` marks across. */
export function niceStep(range: number, n = 5): number { const r = range / n, p = 10 ** Math.floor(Math.log10(Math.max(r, 1e-300))), k = r / p; return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p; }

export const gridMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uMul: { value: new THREE.Vector2(1, 1) }, uOff: { value: new THREE.Vector2() }, uC: { value: new THREE.Color('#8b93a3') } },
  vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 p;uniform vec2 uMul,uOff;uniform vec3 uC;float g(float v,float w){float d=fwidth(v);return (1.-smoothstep(d*w*.5,d*w*.5+d,abs(fract(v-.5)-.5)))*(1.-smoothstep(.3,.7,d));}void main(){vec2 q=p*uMul+uOff;float a=max(g(q.x,1.),g(q.y,1.)),b=max(g(q.x*5.,.6),g(q.y*5.,.6));float o=max(a*.75,b*.28);gl_FragColor=vec4(uC,o+.035);\n#include <colorspace_fragment>\n}',
});
