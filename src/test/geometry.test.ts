import { describe, it, expect } from 'vitest';
import { cap, chain, crossSection, explicitSheet, isosurface, merge, parametricSheet, region, thicken, tube } from '../math/mesh';
import { criticalPoints, likeness, local, meshArea, meshVolume, volumeUnder } from '../math/analysis';
import { compile } from '../math/compile';
import { buildPiece, gaussian } from '../gl/pieces';
import { parseGraphExpression } from '../math/engine';

describe('surfaces', () => {
  const ball = (r: number) => (x: number, y: number, z: number) => x * x + y * y + z * z - r * r;
  it('a sphere has the right area and volume, with normals pointing out', () => {
    const m = isosurface(ball(3), 5, 40)!;
    expect(meshArea(m)).toBeCloseTo(4 * Math.PI * 9, -0.5);
    expect(Math.abs(meshVolume(m) / (4 / 3 * Math.PI * 27) - 1)).toBeLessThan(0.01);
    for (let k = 0; k < m.pos.length; k += 3) { expect(Math.hypot(m.pos[k], m.pos[k + 1], m.pos[k + 2])).toBeCloseTo(3, 3); expect(m.pos[k] * m.nor[k] + m.pos[k + 1] * m.nor[k + 1] + m.pos[k + 2] * m.nor[k + 2]).toBeGreaterThan(2.9); }
  });
  it('draws nothing when there is nothing', () => { expect(isosurface(() => 1, 5, 12)).toBeNull(); expect(region(() => 1, 5, 12).segs.length).toBe(0); expect(isosurface(() => NaN, 5, 12)).toBeNull(); });
  it('does not mistake a pole for a surface', () => { expect(isosurface((x) => 1 / (x - 0.01), 5, 20)).toBeNull(); });
  it('a half space cut by the box is closed by caps', () => {
    const f = (x: number, y: number, z: number) => x + y + z;
    const m = merge([isosurface(f, 2, 24), ...([0, 1, 2] as const).flatMap((a) => [cap(f, a, 2, 2, 24, 1), cap(f, a, -2, 2, 24, -1)])])!;
    expect(meshVolume(m)).toBeCloseTo(32, 1);
  });
  it('domes end in a clean edge', () => {
    const m = explicitSheet((x, y) => Math.sqrt(9 - x * x - y * y), 'z', 5, 60)!; let rim = 0;
    for (let k = 0; k < m.pos.length; k += 3) rim = Math.max(rim, Math.hypot(m.pos[k], m.pos[k + 1]));
    expect(rim).toBeCloseTo(3, 2); expect(meshArea(m) / (2 * Math.PI * 9)).toBeGreaterThan(0.95);
    expect(thicken(m, 0.1).idx.length).toBeGreaterThan(m.idx.length * 2);
  });
  it('a parametric torus has the right area', () => {
    const f = ['(3+cos(v))*cos(u)', '(3+cos(v))*sin(u)', 'sin(v)'].map((s) => compile(s).make({}));
    expect(meshArea(parametricSheet(f, [0, 2 * Math.PI], [0, 2 * Math.PI], 5, 90)!) / (4 * Math.PI ** 2 * 3)).toBeCloseTo(1, 2);
  });
  it('contours join into one closed loop, and slices of a ball are circles', () => {
    const { segs, tris } = region((a, b) => a * a + b * b - 4, 5, 60), l = chain(segs, 2, 1e-6); let area = 0;
    for (let k = 0; k < tris.length; k += 6) area += Math.abs((tris[k + 2] - tris[k]) * (tris[k + 5] - tris[k + 1]) - (tris[k + 4] - tris[k]) * (tris[k + 3] - tris[k + 1])) / 2;
    expect(l.length).toBe(1); expect(area).toBeCloseTo(4 * Math.PI, 1);
    const s = crossSection(isosurface(ball(3), 5, 40)!, 2, 1); for (let k = 0; k < s.length; k += 2) expect(Math.hypot(s[k], s[k + 1])).toBeCloseTo(Math.sqrt(8), 1);
  });
  it('wires are watertight tubes', () => { const m = tube([[0, 0, 0], [0, 0, 5]], 0.5, 40)!; expect(Math.abs(meshVolume(m)) / (Math.PI * 0.25 * 5 + 4 / 3 * Math.PI * 0.125)).toBeCloseTo(1, 1); });
});

describe('measuring', () => {
  it('slope and curvature', () => { const d = local((x, y) => (x * x - y * y) / 2, 0, 0, 1e-3); expect(d.gauss).toBeCloseTo(-1, 3); expect(d.mean).toBeCloseTo(0, 3); expect(local((x) => 2 * x, 1, 1, 1e-3).slope).toBeCloseTo(2); });
  it('finds peaks, valleys and saddles', () => {
    const c = criticalPoints((x, y) => Math.sin(x) * Math.cos(y), 3, 99), n = (k: string) => c.filter((q) => q.kind === k).length;
    expect([n('peak'), n('valley'), n('saddle')]).toEqual([1, 1, 2]); /* saddles at y = ±π/2, x = 0 */
    expect(criticalPoints((x, y) => x + y, 5)).toEqual([]);
  });
  it('volume under a surface', () => { expect(volumeUnder((x, y) => x * x + y * y, 1)).toBeCloseTo(8 / 3, 6); });
  it('likeness is 1 only for the same shape', () => { const f = (x: number, y: number) => Math.sin(x) + y / 3; expect(likeness(f, f, 5)).toBe(1); expect(likeness((x, y) => f(x, y) + 0.4, f, 5)).toBeLessThan(0.8); expect(likeness(() => 0, f, 5)).toBeLessThan(0.5); });
});

describe('curvature colours', () => {
  const mid = (raw: string, pick: (x: number, y: number, z: number) => boolean) => { const m = buildPiece({ id: 'a', parsed: parseGraphExpression(raw), style: { color: '#ffffff', material: 'glaze', opacity: 1, lines: false, extrude: false } }, {}, { L: 5, quality: 1, glass: false, clip: [], live: false })!.mesh!, k = gaussian(m, 5), v = [...k].filter((_, i) => pick(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2])).sort((a, b) => a - b); return [v[Math.floor(v.length * 0.1)], v[v.length >> 1], v[Math.floor(v.length * 0.9)]]; };
  it('sphere of radius 3 is 1/9 everywhere', () => mid('x^2+y^2+z^2=9', () => true).forEach((v) => expect(v).toBeCloseTo(1 / 9, 1)));
  it('saddle xy is -1 at the centre', () => mid('z = x*y', (x, y) => Math.hypot(x, y) < 0.2).forEach((v) => expect(Math.abs(v + 1)).toBeLessThan(0.15)));
  it('a cylinder is flat', () => mid('x^2+y^2+0*z=9', (_x, _y, z) => Math.abs(z) < 4).forEach((v) => expect(Math.abs(v)).toBeLessThan(0.01)));
});
