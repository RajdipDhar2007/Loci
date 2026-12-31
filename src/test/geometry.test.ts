import { Vector3 } from 'three';
import { fieldGround, Marbles, meshGround, R, step, STEP, type Ball, type Ground } from '../gl/marbles';
import { describe, expect, it } from 'vitest';
import { build, buildTable, fitPlane, mapOf, toBox, toMath } from '../math/build';
import { environment, parseGraphExpression } from '../math/engine';
import { crossSection, trim, type Mesh, type V3 } from '../math/mesh';
import { criticalPoints, meshArea, meshVolume, volumeUnder } from '../math/analysis';
import { meet } from '../gl/graph';
import type { GraphStyle, Win } from '../types';

const st: GraphStyle = { color: '#000000', material: 'solid', opacity: 1, lines: true, extrude: false, size: 1 }, cube = (L: number): Win => ({ x: [-L, L], y: [-L, L], z: [-L, L] });
const make = (raw: string, win = cube(5), o = {}) => build({ id: 'a', parsed: parseGraphExpression(raw), style: { ...st, ...o } }, {}, win, 1);
const real = (m: Mesh, w: Win): Mesh => { const h = mapOf(w).h; return { ...m, pos: m.pos.map((v, i) => v * h[i % 3]) }; };

describe('geometry', () => {
  it('goes from maths to the box and back', () => { const m = mapOf({ x: [0, 10], y: [-1, 1], z: [5, 6] }), p: V3 = [2, 0.5, 5.25]; toMath(m, toBox(m, p)).forEach((v, i) => expect(v).toBeCloseTo(p[i])); });
  it('gets a ball right, and still does after moving and zooming', () => {
    const w = cube(5), b = make('x^2+y^2+z^2 <= 16', w)!; expect(Math.abs(meshVolume(real(b.mesh!, w)))).toBeCloseTo(4 / 3 * Math.PI * 64, -1);
    const w2: Win = { x: [95, 105], y: [-6, 6], z: [-5, 5] }, s = make('(x-100)^2+y^2+z^2 = 16', w2)!; expect(meshArea(real(s.mesh!, w2))).toBeCloseTo(4 * Math.PI * 16, 0);
  });
  it('stays fine when zoomed in a million times', () => { const w: Win = { x: [1 - 1e-6, 1 + 1e-6], y: [-1e-6, 1e-6], z: [1 - 2e-6, 1 + 2e-6] }, b = make('z = x^2', w)!; let bad = 0; for (let i = 0; i < b.mesh!.pos.length; i += 3) bad = Math.max(bad, Math.abs(b.mesh!.pos[i + 2] - b.mesh!.pos[i])); expect(bad).toBeLessThan(1e-3); });
  it('cuts by a restriction with a clean edge', () => { const b = make('z = 0*x {x^2 + y^2 < 9}')!; expect(meshArea(real(b.mesh!, cube(5)))).toBeCloseTo(9 * Math.PI, 1); let far = 0; for (let i = 0; i < b.mesh!.pos.length; i += 3) far = Math.max(far, Math.hypot(b.mesh!.pos[i], b.mesh!.pos[i + 1]) * 5); expect(far).toBeLessThan(3.0001); expect(trim(b.mesh, () => -1)).toBeNull(); });
  it('draws only the part of a path that shows', () => { const w: Win = { x: [0.99, 1.01], y: [-0.01, 0.01], z: [-0.01, 0.01] }, b = make('(cos(t), sin(t), 0)', w)!; expect(b.lines!.reduce((s, l) => s + l.length, 0)).toBeGreaterThan(300); });
  it('draws every kind of formula', () => { for (const r of ['z = x*y', 'y = x^2', 'x^2 + y^2 = 4', 'x < y', 'x^2 + z^2 = 4', 'x = 3', 'r = 2', 'r = 1 + cos(theta)', 'rho = 3', '(1,2,3)', '(0,0,0), (1,2,1)', '(cos(t), sin(t))', '(-y, x)', '(-y, x, z)', 'segment((0,0,0),(1,2,3))', 'vector((0,0,0),(1,2,3))', 'triangle((0,0,0),(3,0,0),(0,3,2))', 'polygon((0,0,0),(3,0,0),(3,3,0),(0,3,0))', 'sphere((1,1,1),2)', 'theta = 1', '1 < x^2+y^2 < 9', 'z > x^2 + y^2']) expect(make(r)?.mesh?.idx.length, r).toBeGreaterThan(10); for (const r of ['y = x^2', 'x^2 + y^2 = 4', 'x < y']) expect(make(r, cube(5), { extrude: true })?.mesh, r).toBeTruthy(); });
  it('finds slices, crossings and level points', () => {
    const b = make('x^2+y^2+z^2 = 16')!, c = crossSection(b.mesh!, 2, 0); expect(Math.hypot(c[0], c[1]) * 5).toBeCloseTo(4, 2); const line = meet(make('z = x')!.mesh!, (_x, _y, z) => z); expect(line.length).toBe(1); expect(line[0].every((p) => Math.abs(p[0]) < 1e-6)).toBe(true);
    const k = criticalPoints((x, y) => Math.sin(x) * Math.cos(y), 3); expect(k.filter((p) => p.kind === 'saddle').length).toBeGreaterThan(1); expect(volumeUnder(() => 1, 2)).toBeCloseTo(16);
  });
  it('fits a plane and reads a table', () => { const f = fitPlane([[0, 0, 1], [1, 0, 3], [0, 1, 0], [1, 1, 2]])!; expect(f.a).toBeCloseTo(2); expect(f.b).toBeCloseTo(-1); expect(f.c).toBeCloseTo(1); expect(f.r2).toBeCloseTo(1); expect(buildTable({ rows: [['1', '2', '3'], ['', '', ''], ['x', '1', '1']], join: true, fit: true }, st, cube(5))!.lines!.length).toBe(1); });
  it('uses sliders and functions in a build', () => { const env = environment(['f(x) = k*x', 'k = 2']), b = build({ id: 'a', parsed: parseGraphExpression('z = f(x)', env), style: st }, { k: 0.5 }, cube(5), 0.3)!; expect(b.mesh!.pos[2] / b.mesh!.pos[0]).toBeCloseTo(0.5); });
});

describe('marbles', () => {
  const run = (g: Ground[], p: [number, number, number], t: number) => { const b: Ball = { p: new Vector3(...p), v: new Vector3(), side: [], age: 0, still: 0 }; for (let k = 0; k < t; k += STEP) step(b, g, STEP); return b; };
  const bowl = (x: number, y: number) => x * x + y * y - 0.8, field = fieldGround((x, y, z) => z - bowl(x, y), false, bowl);
  it('come to rest at the bottom of a bowl', () => { const b = run([field], [0.6, 0.2, 0], 40); expect(Math.hypot(b.p.x, b.p.y)).toBeLessThan(0.05); expect(b.p.z).toBeCloseTo(-0.8 + R, 2); });
  it('roll straight down a slope, without sinking in', () => { const f = (x: number) => -0.5 * x, b = run([fieldGround((x, _y, z) => z - f(x), false)], [-0.8, 0.3, f(-0.8) + 0.1], 1); expect(b.p.x).toBeGreaterThan(-0.7); expect(b.p.y).toBeCloseTo(0.3, 6); expect((b.p.z - f(b.p.x)) / Math.hypot(1, 0.5)).toBeGreaterThan(R * 0.95); });
  it('go around a solid, never into it', () => { const b: Ball = { p: new Vector3(0.05, 0, 0.8), v: new Vector3(), side: [], age: 0, still: 0 }, g = [fieldGround((x, y, z) => x * x + y * y + z * z - 0.25, true)]; for (let k = 0; k < 700; k++) { step(b, g, STEP); expect(b.p.length()).toBeGreaterThan(0.5 + R * 0.9); } expect(b.p.z).toBeLessThan(0); });
  it('keep their place when you zoom', () => { const m = { list: [{ p: new Vector3(0.4, -0.2, 0.1), v: new Vector3(1, 0, 0), side: [], age: 0, still: 0, mesh: { position: new Vector3() } }], path: [], dots: { instanceMatrix: {} }, win: null, remove() { m.list = []; } } as unknown as Marbles, w = (l: number) => ({ x: [-l, l], y: [-l, l], z: [-l, l] }) as Win; Marbles.prototype.setWin.call(m, w(5)); Marbles.prototype.setWin.call(m, w(10)); expect(m.list[0].p.toArray()).toEqual([0.2, -0.1, 0.05]); expect(m.list[0].v.x).toBeCloseTo(0.5); Marbles.prototype.setWin.call(m, w(1)); expect(m.list.length).toBe(0); });
  it('feel (u, v) shapes and cut surfaces through their triangles', () => { const N = 40, pos = new Float32Array(3 * (N + 1) ** 2), idx: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = i / N * 1.8 - 0.9, y = j / N * 1.8 - 0.9, k = i * (N + 1) + j; pos.set([x, y, bowl(x, y)], k * 3); if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); } const b = run([meshGround({ pos, nor: pos, idx: new Uint32Array(idx) })], [0.5, 0.3, 0], 40); expect(Math.hypot(b.p.x, b.p.y)).toBeLessThan(0.09); expect(b.p.z).toBeGreaterThan(-0.8); });
});
