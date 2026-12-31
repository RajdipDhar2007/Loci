import './setup';
import { describe, expect, it } from 'vitest';
import { EXHIBITS } from '../data/gallery';
import { LESSONS } from '../data/lessons';
import { parseGraphExpression } from '../math/engine';
import { build } from '../math/build';
import { isLink, read, unlink, useStore } from '../store';
import type { GraphStyle } from '../types';

const PICS = import.meta.glob('/public/thumbs/*.webp');
const st: GraphStyle = { color: '#000000', material: 'solid', opacity: 1, lines: true, extrude: false, size: 1 };
describe('content', () => {
  it.each(EXHIBITS)('$name draws and has a picture', (e) => { const L = e.L, b = build({ id: e.id, parsed: parseGraphExpression(e.raw), style: st, domain: e.domain }, {}, { x: [-L, L], y: [-L, L], z: [-L, L] }, 0.4); expect(b!.mesh!.idx.length).toBeGreaterThan(300); expect(Object.hasOwn(PICS, `/public/thumbs/${e.id}.webp`)).toBe(true); });
  it('has lessons that can be finished', () => { for (const l of LESSONS) for (const s of l.steps) { for (const e of s.scene.ex) expect(['error', 'empty', 'value'], `${l.id}: ${e.raw}`).not.toContain(parseGraphExpression(e.raw).kind); const t = s.task; if (t.kind === 'set') { const v = s.scene.vars![t.name]; expect(t.to).toBeGreaterThanOrEqual(v[1]); expect(t.to).toBeLessThanOrEqual(v[2]); expect(Math.abs(v[0] - t.to)).toBeGreaterThan(t.tol); } if (t.kind === 'ask') expect(t.options[t.right]).toBeTruthy(); } });
});
describe('store', () => {
  const s = useStore.getState;
  it('reads files from older versions', () => { const w = read(JSON.stringify({ expressions: [{ raw: 'z = a*x', style: { material: 'bronze', color: '#ff0000' } }], variables: [{ name: 'a', value: 2, min: -3, max: 3 }], view: { L: 8 } }))!; expect(w.win.x).toEqual([-8, 8]); expect(w.entries[0].style.material).toBe('metal'); expect(w.entries[1].raw).toBe('a = 2'); expect(read('nonsense')).toBeNull(); });
  describe('links', () => {
    const hash = (l: string) => l.slice(l.indexOf('#')), plain = (w: ReturnType<typeof unlink>) => w && { title: w.title, deg: w.deg, win: w.win, view: w.view, e: w.entries.map(({ raw, type, visible, closed, domain, table, style }) => ({ raw, type, visible, closed, domain, table, style })) };
    const full = JSON.stringify({ title: 'Café π 😀', deg: true, look: [0.5, 1.2], win: { x: [-0.001234567, 0.002], y: [-1, 1], z: [-900, 900] }, view: { box: false, grid: true, axes: false, numbers: true, persp: 0 }, expressions: [
      { raw: 'z = b*sin(θ) {x > 0}', style: { color: '#123456', material: 'glass', opacity: 0.4, lines: false, extrude: true, size: 2 }, visible: false }, { raw: 'b = 2.5', slider: { min: -1, max: 9, step: 0.5, speed: 3, loop: 'repeat' } }, { raw: 'c = 7' }, { raw: 'my note', type: 'note' }, { raw: 'group', type: 'folder', closed: true }, { raw: '', type: 'table', table: { rows: [['1', '2', '3'], ['4', '', '6']], join: true, fit: true } }, { raw: '(cos(u), sin(u), v)', domain: { u: [0, 3], v: [-1, 1] } }] });
    it('keeps everything', () => { s().load(full); const w = unlink(hash(s().link([0.5, 1.2])))!, a = plain(read(full))!, b = plain(w)!; expect(b.win.x[0]).toBeCloseTo(-0.001234567, 9); expect({ ...b, win: 0 }).toEqual({ ...a, win: 0 }); expect(w.look).toEqual([0.5, 1.2]); expect(w.entries[1].slider).toMatchObject({ min: -1, max: 9, step: 0.5, speed: 3, loop: 'repeat' }); });
    it('is short', () => { s().clear(); s().edit(s().entries[0].id, 'z = x^2 - y^2'); expect(hash(s().link([0.42, 1.12])).length).toBeLessThan(80); expect(plain(unlink(hash(s().link())))!.e[0].raw).toBe('z = x^2 - y^2'); });
    it('opens every shape in the gallery the same', () => { for (const e of EXHIBITS) { s().open({ raw: e.raw, L: e.L, domain: e.domain, style: { color: e.color, material: e.material, lines: !!e.lines }, title: e.name }); expect(plain(unlink(hash(s().link())))).toEqual(plain(read(s().dump()))); } });
    it('still opens links from before', () => { s().load(full); const old = btoa(String.fromCharCode(...new TextEncoder().encode(s().dump()))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); expect(plain(unlink(`#g=${old}`))).toEqual(plain(read(full))); });
    it('notices a cut link at any place', () => { s().load(full); const h = hash(s().link([1, 1])); for (let i = 3; i < h.length; i++) expect(unlink(h.slice(0, i))).toBeNull(); expect(isLink('#s=')).toBe(true); expect(isLink('#lesson/x')).toBe(false); expect(unlink(`${h})`)).not.toBeNull(); });
  });
  it('keeps everything through a file', () => { s().clear(); s().edit(s().entries[0].id, 'z = b*x {x > 0}'); s().sliders(['b'], s().entries[0].id); s().slide(s().entries[1].id, 2.5); s().setWin({ x: [0, 3], y: [-1, 1], z: [-9, 9] }); const d = s().dump(); s().clear(); expect(s().load(d)).toBe(true); expect(s().params.b).toBe(2.5); expect(s().win.x).toEqual([0, 3]); expect(s().entries[0].parsed.kind).toBe('explicit3d'); });
  it('undoes and redoes', () => { s().clear(); const id = s().add('z = 1'); s().remove(id); expect(s().entries.some((e) => e.raw === 'z = 1')).toBe(false); s().undo(); expect(s().entries.some((e) => e.raw === 'z = 1')).toBe(true); s().redo(); expect(s().entries.some((e) => e.raw === 'z = 1')).toBe(false); });
  it('does not confuse a second value for the same letter', () => { s().clear(); s().add('q = 1'); const b = s().add('q = 2'); expect(s().entries.find((e) => e.id === b)!.parsed.kind).toBe('error'); });
  it('gives your work back after a lesson', () => { s().clear(); s().add('z = 7'); s().show(LESSONS[0].steps[1].scene); expect(s().entries.some((e) => e.raw === 'z = 7')).toBe(false); s().giveBack(); expect(s().entries.some((e) => e.raw === 'z = 7')).toBe(true); });
});
