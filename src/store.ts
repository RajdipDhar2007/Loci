import { create } from 'zustand';
import type { Domain, ExpressionEntry, GraphStyle, VariableDef, Axis } from './types';
import { parseGraphExpression } from './math/engine';
import { COLORS } from './gl/palette';
import type { Tool } from './gl/stage';
import type { Hour } from './gl/hall';
import type { QualityName } from './gl/engine';
import type { Scene } from './data/lessons';

export type Mode = 'studio' | 'gallery' | 'learn' | 'play';
export interface View { L: number; box: boolean; axes: boolean; labels: boolean }
export interface Settings { hour: Hour; quality: QualityName | 'auto'; sound: boolean; spin: boolean }
interface Work { entries: ExpressionEntry[]; vars: Record<string, VariableDef>; view: View }
interface S extends Work {
  mode: Mode; selected: string | null; tool: Tool; slice: { axis: Axis; c: number } | null; pins: boolean; settings: Settings; kept: Work | null; past: string[];
  add: (raw?: string, style?: Partial<GraphStyle>, domain?: Domain) => string; edit: (id: string, raw: string) => void; remove: (id: string) => void; copy: (id: string) => void; toggle: (id: string) => void; style: (id: string, s: Partial<GraphStyle>) => void; domain: (id: string, d: Domain) => void; select: (id: string | null) => void;
  setVar: (n: string, v: Partial<VariableDef>) => void; tick: (dt: number) => void; setView: (v: Partial<View>) => void; setTool: (t: Tool) => void; setSlice: (s: { axis: Axis; c: number } | null) => void; setPins: (v: boolean) => void; set: (s: Partial<Settings>) => void;
  go: (m: Mode) => void; show: (s: Scene) => void; clear: () => void; undo: () => void; dump: () => string; load: (json: string) => boolean; link: () => string; keep: () => void; giveBack: () => void;
}
const KEY = 'loci.workspace.v3', OLD = 'graphcalc.workspace.v2', SET = 'loci.settings.v1';
const uid = () => Math.random().toString(36).slice(2, 9);
export const values = (v: Record<string, VariableDef>) => Object.fromEntries(Object.values(v).map((x) => [x.name, x.value]));
const styleAt = (i: number): GraphStyle => ({ color: COLORS[i % COLORS.length], material: 'glaze', opacity: 1, lines: true, extrude: false });
const newVar = (name: string, value = 1): VariableDef => ({ name, value, min: Math.min(-5, value * 2), max: Math.max(5, value * 2), step: 0.01, animating: false, speed: 1, direction: 1 });

/** Re-read every formula and keep one slider for each unknown letter. */
function settle(w: Pick<Work, 'entries' | 'vars'>, edited?: string): Pick<Work, 'entries' | 'vars'> {
  const vals = values(w.vars), entries = w.entries.map((e) => (e.parsed && e.id !== edited ? e : { ...e, parsed: parseGraphExpression(e.raw, vals) })), vars: Record<string, VariableDef> = {};
  for (const e of entries) if (e.parsed.kind === 'parameter' && e.parsed.paramName) { const n = e.parsed.paramName, old = w.vars[n], v = e.parsed.paramValue ?? 1; vars[n] = old ? (e.id === edited ? { ...old, value: v, min: Math.min(old.min, v), max: Math.max(old.max, v) } : old) : newVar(n, v); }
  for (const e of entries) for (const f of e.parsed.freeVars) vars[f] ??= w.vars[f] ?? newVar(f); return { entries, vars };
}
const entry = (raw: string, i: number, style?: Partial<GraphStyle>, domain?: Domain): ExpressionEntry => ({ id: uid(), raw, visible: true, style: { ...styleAt(i), ...style }, domain, parsed: parseGraphExpression(raw) });
const VIEW: View = { L: 5, box: true, axes: false, labels: true };
const start = (): Work => { const w = settle({ entries: [entry('z = a*sin(x)*cos(y)', 0)], vars: {} }); w.vars.a = { ...newVar('a', 1.3), min: -3, max: 3 }; return { ...w, view: { ...VIEW } }; };

interface Saved { expressions?: { raw: string; visible?: boolean; style?: Partial<GraphStyle> & { showBoundary?: boolean }; domain?: Domain }[]; variables?: (Partial<VariableDef> & { name: string })[]; view?: Partial<View> & { axisLimit?: number } }
/** Reads files from this version and from the first one. */
function read(json: string): Work | null {
  try {
    const d = JSON.parse(json) as Saved; if (!Array.isArray(d.expressions)) return null; const num = (v: unknown, o: number) => (typeof v === 'number' && Number.isFinite(v) ? v : o);
    const entries = d.expressions.slice(0, 40).map((x, i) => { const s = x.style ?? {}, b = styleAt(i); return { ...entry(String(x.raw ?? '').slice(0, 600), i), visible: x.visible !== false, domain: x.domain, style: { color: /^#[0-9a-f]{6}$/i.test(s.color ?? '') ? s.color! : b.color, material: s.material ?? b.material, opacity: Math.min(1, Math.max(0.1, num(s.opacity, 1))), lines: s.lines ?? true, extrude: !!s.extrude } }; });
    const vars = Object.fromEntries((d.variables ?? []).filter((v) => v && typeof v.name === 'string').map((v) => { const x = newVar(v.name, num(v.value, 1)); return [v.name, { ...x, min: num(v.min, x.min), max: num(v.max, x.max), speed: num(v.speed, 1) }]; }));
    const w = settle({ entries, vars }), v = d.view ?? {}; return { ...w, view: { ...VIEW, L: Math.min(1e5, Math.max(0.01, num(v.L ?? v.axisLimit, 5))), box: v.box ?? true, axes: !!v.axes, labels: v.labels ?? true } };
  } catch { return null; }
}
const pack = (w: Work) => ({ app: 'loci', expressions: w.entries.map(({ raw, visible, style, domain }) => ({ raw, visible, style, domain })), variables: Object.values(w.vars).map(({ name, value, min, max, speed }) => ({ name, value, min, max, speed })), view: w.view });
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nothing to do in a private window */ } };
const get0 = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

function first(): Work { const m = location.hash.match(/#g=([\w-]+)/); if (m) { try { const w = read(un64(m[1])); if (w) return w; } catch { /* broken link: open normally */ } } for (const k of [KEY, OLD]) { const s = get0(k), w = s && read(s); if (w && w.entries.length) return w; } return start(); }
const settings0 = (): Settings => { const d: Settings = { hour: 'day', quality: 'auto', sound: true, spin: true }; try { return { ...d, ...JSON.parse(get0(SET) ?? '{}') }; } catch { return d; } };

export const useStore = create<S>((set, get) => {
  const save = () => { const s = get(); if (!s.kept) store(KEY, JSON.stringify(pack(s))); };
  const note = () => { const s = get(); if (!s.kept) set({ past: [...s.past.slice(-29), JSON.stringify(pack(s))] }); };
  const put = (w: Partial<Work>, edited?: string) => { const s = get(); set(settle({ entries: w.entries ?? s.entries, vars: w.vars ?? s.vars }, edited)); save(); };
  return {
    ...first(), mode: 'studio', selected: null, tool: 'look', slice: null, pins: false, settings: settings0(), kept: null, past: [],
    add: (raw = '', style, domain) => { note(); const e = entry(raw, get().entries.length, style, domain); put({ entries: [...get().entries, e] }); set({ selected: e.id }); return e.id; },
    edit: (id, raw) => { note(); put({ entries: get().entries.map((e) => (e.id === id ? { ...e, raw } : e)) }, id); },
    remove: (id) => { note(); put({ entries: get().entries.filter((e) => e.id !== id) }); },
    copy: (id) => { const e = get().entries.find((x) => x.id === id); if (e) { note(); const i = get().entries.indexOf(e), n = { ...e, id: uid(), style: { ...e.style } }; put({ entries: [...get().entries.slice(0, i + 1), n, ...get().entries.slice(i + 1)] }); } },
    toggle: (id) => put({ entries: get().entries.map((e) => (e.id === id ? { ...e, visible: !e.visible } : e)) }),
    style: (id, s) => { put({ entries: get().entries.map((e) => (e.id === id ? { ...e, style: { ...e.style, ...s } } : e)) }); },
    domain: (id, d) => put({ entries: get().entries.map((e) => (e.id === id ? { ...e, domain: { ...e.domain, ...d } } : e)) }),
    select: (selected) => set({ selected }),
    setVar: (n, v) => { set((s) => ({ vars: { ...s.vars, [n]: { ...s.vars[n], ...v } } })); save(); },
    tick: (dt) => { const v = get().vars; if (!Object.values(v).some((x) => x.animating)) return; const vars = { ...v }; for (const k in vars) { const x = vars[k]; if (!x.animating) continue; let d = x.direction, y = x.value + d * x.speed * (x.max - x.min) / 9 * dt; if (y >= x.max) { y = x.max; d = -1; } else if (y <= x.min) { y = x.min; d = 1; } vars[k] = { ...x, value: y, direction: d }; } set({ vars }); },
    setView: (v) => { set((s) => ({ view: { ...s.view, ...v, L: Math.min(1e5, Math.max(0.01, v.L ?? s.view.L)) } })); save(); },
    setTool: (tool) => set({ tool }), setSlice: (slice) => set({ slice }), setPins: (pins) => set({ pins }),
    set: (s) => { set((o) => ({ settings: { ...o.settings, ...s } })); store(SET, JSON.stringify(get().settings)); },
    /* lessons, games and exhibits borrow the plinth; your own work waits and comes back untouched */
    keep: () => { const s = get(); if (!s.kept) set({ kept: { entries: s.entries, vars: s.vars, view: s.view } }); },
    giveBack: () => { const k = get().kept; if (k) set({ ...k, kept: null }); set({ slice: null, pins: false, tool: 'look' }); },
    go: (mode) => { const s = get(); if (mode === 'studio') s.giveBack(); else s.keep(); set({ mode, slice: null, pins: false, tool: 'look' }); },
    show: (sc) => { get().keep(); const e = sc.ex.map((x, i) => entry(x.raw, i, { ...(x.color && { color: x.color }), ...(x.material && { material: x.material }), ...(x.lines !== undefined && { lines: x.lines }), ...(x.opacity && { opacity: x.opacity }), extrude: !!x.extrude }, x.domain)), vars = Object.fromEntries(Object.entries(sc.vars ?? {}).map(([n, [value, min, max]]) => [n, { ...newVar(n, value), min, max }])); set({ ...settle({ entries: e, vars }), view: { ...VIEW, L: sc.L }, slice: sc.slice ? { axis: sc.slice[0], c: sc.slice[1] } : null, pins: !!sc.pins, tool: 'look', selected: null }); },
    clear: () => { note(); set({ entries: [entry('', 0)], vars: {}, view: { ...VIEW }, slice: null, pins: false }); save(); },
    undo: () => { const p = get().past, w = p.length ? read(p[p.length - 1]) : null; if (w) { set({ ...w, past: p.slice(0, -1) }); save(); } },
    dump: () => JSON.stringify(pack(get()), null, 2), load: (j) => { const w = read(j); if (!w) return false; note(); set({ ...w, slice: null }); save(); return true; },
    link: () => `${location.origin}${location.pathname}#g=${b64(JSON.stringify(pack(get())))}`,
  };
});
