import * as THREE from 'three';
import type { GraphStyle } from '../types';

export { COLORS, MATERIALS } from './palette';

interface Opt { L: number; glass: boolean; clip: THREE.Plane[]; hasValue?: boolean; ball?: number }

/** One physically based material with maths drawn into it: contour lines, grid, colour maps, stone veins. */
export function surfaceMaterial(s: GraphStyle, o: Opt): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(s.color), m = new THREE.MeshPhysicalMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.24, metalness: 0, clippingPlanes: o.clip, clipShadows: true });
  let mode = 0;
  switch (s.material) {
    case 'glaze': m.clearcoat = 1; m.clearcoatRoughness = 0.06; m.roughness = 0.42; break;
    case 'glass':
      if (o.glass) { m.transmission = 1; m.thickness = 0.7; m.ior = 1.46; m.roughness = 0.02; m.attenuationColor = c.clone(); m.attenuationDistance = 2.2; m.color.lerp(new THREE.Color('#fff'), 0.55); m.specularIntensity = 1; m.dispersion = 0.3; }
      else { m.transparent = true; m.opacity = 0.42; m.roughness = 0.04; m.depthWrite = false; }
      break;
    case 'marble': mode = 4; m.roughness = 0.22; m.clearcoat = 0.45; m.clearcoatRoughness = 0.12; break;
    case 'bronze': m.metalness = 1; m.roughness = 0.3; m.color.set('#b5743a').lerp(c, 0.14); mode = 5; break;
    case 'chrome': m.metalness = 1; m.roughness = 0.045; m.color.set('#e8edf2').lerp(c, 0.1); break;
    case 'gold': m.metalness = 1; m.roughness = 0.16; m.color.set('#f5b63f'); break;
    case 'pearl': m.roughness = 0.2; m.color.set('#cfc6ba').lerp(c, 0.16); m.iridescence = 1; m.iridescenceIOR = 1.7; m.iridescenceThicknessRange = [260, 620]; m.clearcoat = 1; m.clearcoatRoughness = 0.05; break;
    case 'height': mode = 1; m.roughness = 0.4; m.clearcoat = 0.7; m.clearcoatRoughness = 0.12; break;
    case 'slope': mode = 2; m.roughness = 0.45; m.clearcoat = 0.5; break;
    case 'curvature': mode = 3; m.roughness = 0.45; m.clearcoat = 0.5; break;
  }
  if (s.opacity < 0.98 && !m.transmission) { m.transparent = true; m.opacity = s.opacity * (m.opacity ?? 1); }
  const step = niceStep(o.L), dark = ['chrome', 'gold', 'bronze', 'pearl', 'marble', 'height', 'slope', 'curvature'].includes(s.material) || c.getHSL({ h: 0, s: 0, l: 0 }).l > 0.62;
  const u = m.userData.u = { uLine: { value: s.lines ? 1 : 0 }, uStep: { value: step }, uL: { value: o.L }, uInk: { value: new THREE.Color(dark ? '#0b1420' : '#ffffff') }, uBall: { value: o.ball ?? 1e9 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vM;varying vec3 vMN;${o.hasValue ? 'attribute float aVal;varying float vVal;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvM=position;vMN=normal;${o.hasValue ? 'vVal=aVal;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vM;varying vec3 vMN;${o.hasValue ? 'varying float vVal;' : ''}uniform float uLine,uStep,uL,uBall;uniform vec3 uInk;
      float gln(float v,float w){float d=fwidth(v);if(d<1e-5)return 0.;float f=abs(fract(v-.5)-.5);return (1.-smoothstep(d*w*.5,d*w*.5+d,f))*(1.-smoothstep(.25,.6,d));}
      float hs(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+1.),f.x),f.y),f.z);}
      float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
      vec3 ramp(float t){t=clamp(t,0.,1.);vec3 a=vec3(.045,.075,.32),b=vec3(.02,.36,.62),c=vec3(.10,.62,.50),d=vec3(.95,.68,.13),e=vec3(.90,.20,.10);return t<.25?mix(a,b,t*4.):t<.5?mix(b,c,t*4.-1.):t<.75?mix(c,d,t*4.-2.):mix(d,e,t*4.-3.);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(dot(vM,vM)>uBall*uBall)discard;
        ${mode === 1 ? 'diffuseColor.rgb=ramp(vM.z/uL*.5+.5);' : ''}
        ${mode === 2 ? 'diffuseColor.rgb=ramp(acos(clamp(abs(normalize(vMN).z),0.,1.))/1.5708);' : ''}
        ${mode === 3 && o.hasValue ? 'float kk=vVal/(1.+abs(vVal));diffuseColor.rgb=kk<0.?mix(vec3(.93,.92,.88),vec3(.03,.16,.72),sqrt(-kk)):mix(vec3(.93,.92,.88),vec3(.80,.07,.03),sqrt(kk));' : ''}
        ${mode === 4 ? 'vec3 q=vM/uL*3.2;float w=fb(q*1.3+4.*fb(q*.7));float vn=pow(1.-abs(sin(q.x*1.7+q.y*1.1+q.z*2.1+w*7.)),9.),v2=pow(1.-abs(sin(q.y*4.1-q.z*3.+w*11.)),16.);vec3 bs=mix(vec3(.90,.885,.86),diffuseColor.rgb,.12);diffuseColor.rgb=mix(bs*(.93+.09*w),mix(vec3(.24,.25,.28),diffuseColor.rgb,.35),clamp(vn*.62+v2*.3,0.,.85));' : ''}
        ${mode === 5 ? 'float pt=smoothstep(.52,.72,fb(vM/uL*4.+3.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.33,.27),pt*.55);' : ''}
        if(uLine>.5){vec3 g=vM/uStep;float hl=gln(g.z*2.,1.15)*.5;float gr=max(gln(g.x,1.),gln(g.y,1.))*.2;diffuseColor.rgb=mix(diffuseColor.rgb,uInk,max(hl,gr)*uLine);}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${mode === 5 ? 'roughnessFactor=mix(roughnessFactor,.75,pt*.7);' : ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${mode === 5 ? 'metalnessFactor=mix(metalnessFactor,.35,pt*.7);' : ''}`);
  };
  m.customProgramCacheKey = () => `loci${mode}${o.hasValue ? 'v' : ''}`;
  return m;
}

export function niceStep(L: number): number {
  const r = 2 * L / 9, p = 10 ** Math.floor(Math.log10(Math.max(r, 1e-9))), n = r / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p;
}

export const brass = () => { const m = new THREE.MeshStandardMaterial({ color: 0xd8a24e, metalness: 1, roughness: 0.24 }); return m; };
export const ghostMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color('#ff6a2b') }, uStep: { value: 1 } },
  vertexShader: 'varying vec3 vM,vN,vV;void main(){vM=position;vN=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: 'varying vec3 vM,vN,vV;uniform float uT,uStep;uniform vec3 uC;float g(float v){float d=fwidth(v);return 1.-smoothstep(0.,d*1.8,abs(fract(v-.5)-.5));}void main(){float f=pow(1.-abs(dot(normalize(vN),vV)),1.6);float l=max(g(vM.x/uStep*2.),g(vM.y/uStep*2.));gl_FragColor=vec4(uC*(.7+f),.16+.4*f+.55*l*(.75+.25*sin(uT*3.)));}',
});
