import { describe, it, expect } from 'vitest';
import { EXHIBITS } from '../data/gallery';
import { LESSONS } from '../data/lessons';
import { MARBLE, MATCH, QUIZ, randomMatch, type Slider } from '../data/levels';
import { parseGraphExpression } from '../math/engine';
import { buildPiece } from '../gl/pieces';
import { likeness } from '../math/analysis';
import { collects, simulate, starSpots } from '../gl/stage';
import type { ExpressionEntry, GraphStyle } from '../types';

const style: GraphStyle = { color: '#1f55d6', material: 'glaze', opacity: 1, lines: true, extrude: false };
const build = (raw: string, L: number, domain?: ExpressionEntry['domain'], vars = {}) => { const parsed = parseGraphExpression(raw); expect(parsed.kind, raw + ' ' + parsed.error).not.toMatch(/error|empty/); return buildPiece({ id: 'a', parsed, style, domain }, vars, { L, quality: 0.5, glass: false, clip: [], live: false }); };
const at = (s: Record<string, Slider>, k: 'from' | 'to') => Object.fromEntries(Object.entries(s).map(([n, v]) => [n, v[k]]));

describe('every exhibit is a real object', () => { for (const e of EXHIBITS) it(e.name, () => { const p = build(e.raw, e.L, e.domain); expect(p?.mesh?.idx.length ?? 0).toBeGreaterThan(300); expect(p!.mesh!.pos.every(Number.isFinite)).toBe(true); expect(p!.mesh!.nor.every(Number.isFinite)).toBe(true); }); });
describe('every lesson step can be drawn and answered', () => { for (const l of LESSONS) for (const s of l.steps) it(`${l.name}: ${s.title}`, () => {
  const v = Object.fromEntries(Object.entries(s.scene.vars ?? {}).map(([k, x]) => [k, x[0]])); for (const x of s.scene.ex) expect(build(x.raw, s.scene.L, x.domain, v)?.mesh).toBeTruthy();
  const t = s.task; if (t.kind === 'set') { const [a, lo, hi] = s.scene.vars![t.name]; expect(t.to).toBeGreaterThanOrEqual(lo); expect(t.to).toBeLessThanOrEqual(hi); expect(Math.abs(a - t.to)).toBeGreaterThan(t.tol); expect(parseGraphExpression(s.scene.ex[0].raw).freeVars).toContain(t.name); }
  if (t.kind === 'slice') { expect(s.scene.slice).toBeTruthy(); expect(t.axis !== s.scene.slice![0] || Math.abs(s.scene.slice![1] - t.to) > t.tol).toBe(true); } if (t.kind === 'ask') expect(t.options[t.right]).toBeTruthy();
}); });
describe('marble levels can be won, and are not won already', () => { for (const l of MARBLE) it(l.name, () => {
  const mk = parseGraphExpression(l.raw).value!, win = mk(at(l.sliders, 'to')), stars = starSpots(win, 5, l.start, l.stars, l.until);
  expect(stars.length).toBe(l.stars); stars.forEach((s) => expect(Math.max(Math.abs(s.x), Math.abs(s.z))).toBeLessThan(3.6));
  for (let i = 1; i < stars.length; i++) expect(stars[i].distanceTo(stars[i - 1]), 'stars apart').toBeGreaterThan(0.45);
  const drawn = buildPiece({ id: 'a', parsed: parseGraphExpression(l.raw), style: { ...style, extrude: true } }, at(l.sliders, 'to'), { L: 5, quality: 0.5, glass: false, clip: [], live: false })!; expect(drawn.height!(1, 1)).toBeCloseTo(win(1, 1)); expect(drawn.field!(1, 1, win(1, 1))).toBeCloseTo(0);
  expect(collects(simulate(win, 5, l.start, 8), stars)).toBe(true); expect(collects(simulate(mk(at(l.sliders, 'from')), 5, l.start, 8), stars)).toBe(false);
}); });
describe('shape puzzles', () => {
  const check = (m: (typeof MATCH)[number]) => { const mk = parseGraphExpression(m.raw).value!; expect(parseGraphExpression(m.raw).freeVars.sort()).toEqual(Object.keys(m.sliders).sort()); expect(likeness(mk(at(m.sliders, 'to')), mk(at(m.sliders, 'to')), 5)).toBe(1); expect(likeness(mk(at(m.sliders, 'from')), mk(at(m.sliders, 'to')), 5)).toBeLessThan(0.95); for (const s of Object.values(m.sliders)) { expect(s.to).toBeGreaterThanOrEqual(s.min); expect(s.to).toBeLessThanOrEqual(s.max); } };
  for (const m of MATCH) it(m.name, () => check(m)); it('random ones are fair too', () => { for (let i = 1; i < 120; i++) check(randomMatch(i * 7919)); });
  it('quiz shapes all draw', () => { for (const g of QUIZ) { expect(g.length).toBe(4); for (const q of g) expect(build(q.raw, q.L, q.domain)?.mesh).toBeTruthy(); } });
});
