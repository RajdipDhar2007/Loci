import { create } from 'zustand';
import type { Axis, Domain, Entry, EntryType, GraphStyle, MaterialName, Slider, Span, Table, Win } from './types';
import { definition, environment, parseGraphExpression } from './math/engine';
import { DEG, type Env, type Params } from './math/compile';
import { COLORS } from './gl/palette';
import type { View } from './gl/graph';
import type { QualityName } from './gl/engine';
import type { Scene } from './data/lessons';

export type Theme = 'light' | 'dark' | 'auto';
export interface Settings { theme: Theme; quality: QualityName | 'auto'; spin: boolean; done: string[]; hi: boolean }
interface Work { entries: Entry[]; win: Win; view: View; deg: boolean; title: string; /** where the camera should go, once */ look?: [number, number] | null }
interface S extends Work {
  params: Params; defs: string[]; selected: string | null; trace: boolean; marble: boolean; slice: { axis: Axis; c: number } | null; pins: boolean; cross: boolean; settings: Settings; kept: Work | null; past: string[]; future: string[];
  add: (raw?: string, o?: Partial<Entry>, after?: string) => string; edit: (id: string, raw: string) => void; remove: (id: string) => void; copy: (id: string) => void; toggle: (id: string) => void; patch: (id: string, p: Partial<Entry>) => void; style: (id: string, s: Partial<GraphStyle>) => void; domain: (id: string, d: Domain) => void; select: (id: string | null) => void; move: (id: string, to: number) => void;
  slide: (id: string, v: number) => void; sliders: (names: string[], after: string) => void; tick: (dt: number) => void;
  setWin: (w: Win) => void; setView: (v: Partial<View>) => void; setDeg: (d: boolean) => void; setTrace: (t: boolean) => void; setMarble: (m: boolean) => void; setSlice: (s: { axis: Axis; c: number } | null) => void; setPins: (v: boolean) => void; setCross: (v: boolean) => void; set: (s: Partial<Settings>) => void;
  show: (s: Scene) => void; keep: () => void; giveBack: () => void; open: (o: { raw: string; L: number; style?: Partial<GraphStyle>; domain?: Domain; title?: string }) => void; clear: () => void; undo: () => void; redo: () => void; cut: boolean; dump: (look?: [number, number]) => string; load: (json: string) => boolean; link: (look?: [number, number]) => string; looked: () => void; rename: (t: string) => void;
}
const KEY = 'loci.workspace.v4', OLD = ['loci.workspace.v3', 'graphcalc.workspace.v2'], SET = 'loci.settings.v2';
const uid = () => Math.random().toString(36).slice(2, 9);
const cube = (L: number): Win => ({ x: [-L, L], y: [-L, L], z: [-L, L] });
export const VIEW: View = { box: true, grid: true, axes: true, numbers: true, persp: 0.25 };
const styleAt = (i: number): GraphStyle => ({ color: COLORS[i % 8], material: 'solid', opacity: 1, lines: true, extrude: false, size: 1 });
export const slider0 = (v = 1): Slider => ({ min: Math.min(-5, v < 0 ? v * 2 : -5), max: Math.max(5, v * 2), step: 0, playing: false, speed: 1, dir: 1, loop: 'bounce' });
export const tidy = (v: number, s: Slider) => { const st = s.step || (s.max - s.min) / 1000, d = Math.max(0, Math.min(10, Math.ceil(-Math.log10(st)))); return +(s.step ? s.min + Math.round((v - s.min) / s.step) * s.step : v).toFixed(d); };
const blank = { kind: 'empty' as const, spatialVars: [], freeVars: [] };
const nextColor = (l: Entry[]) => { const n = l.filter((e) => e.type === 'table' || !['parameter', 'define', 'value', 'empty'].includes(e.parsed.kind)).length; return n; };
const make = (raw: string, i: number, o: Partial<Entry> = {}): Entry => ({ id: uid(), type: 'expr', raw, visible: true, parsed: blank, ...o, style: { ...styleAt(i), ...o.style } });

/** Read the whole list: every formula may use what the others define. */
let envKey = '', env: Env = environment([]);
function settle(entries: Entry[], deg: boolean, force = false): Pick<S, 'entries' | 'params' | 'defs'> {
  const defs = entries.flatMap((e) => { const d = e.type === 'expr' ? e.parsed.kind === 'parameter' ? { name: e.parsed.name, params: [], body: '1' } : definition(e.raw) : null; return d ? [!d.params.length && /^[-+]?[\d.]+(e[-+]?\d+)?$/i.test(d.body.replace(/\s/g, '')) ? `${d.name}=1` : e.raw] : []; }), key = defs.join('\n'), changed = force || key !== envKey; if (changed) { envKey = key; env = environment(defs); }
  const list = entries.map((e) => { if (e.type !== 'expr') return e; if (!changed && e.parsed !== blank) return e; const parsed = parseGraphExpression(e.raw, env); return { ...e, parsed, slider: parsed.kind === 'parameter' ? e.slider ?? slider0(parsed.paramValue) : e.slider }; });
  const seen = new Set<string>(); for (const e of list) if (e.parsed.kind === 'parameter') { if (seen.has(e.parsed.name!)) e.parsed = { kind: 'error', spatialVars: [], freeVars: [], error: `${e.parsed.name} already has a value above` }; else seen.add(e.parsed.name!); }
  return { entries: list, defs, params: paramsOf(list, deg) };
}
const paramsOf = (l: Entry[], deg: boolean): Params => { const p: Params = deg ? { [DEG]: 1 } : {}; for (const e of l) if (e.parsed.kind === 'parameter') p[e.parsed.name!] = e.parsed.paramValue!; return p; };

/* ---------------------------------------------------------------- saving */
const MAT: Record<string, MaterialName> = { glaze: 'solid', bronze: 'metal', chrome: 'metal', gold: 'metal' };
const MATS = ['solid', 'glass', 'marble', 'metal', 'pearl', 'height', 'slope', 'curvature', 'wire'];
interface Saved { look?: unknown; title?: string; deg?: boolean; win?: Win; expressions?: (Partial<Entry> & { style?: Partial<GraphStyle> })[]; variables?: { name: string; value?: number; min?: number; max?: number; speed?: number }[]; view?: Partial<View> & { L?: number; axisLimit?: number } }
/** Reads files from this version and from both older ones. */
export function read(json: string): Work | null {
  try {
    const d = JSON.parse(json) as Saved; if (!Array.isArray(d.expressions)) return null; const n = (v: unknown, o: number, a = -Infinity, b = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : o), span = (s: unknown, o: Span): Span => (Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1]) && s[0] < s[1] ? [s[0], s[1]] : o);
    const entries = d.expressions.slice(0, 200).map((x, i) => { const s: Partial<GraphStyle> = x.style ?? {}, b = styleAt(i), type: EntryType = ['note', 'folder', 'table'].includes(x.type as string) ? x.type! : 'expr', m = MAT[s.material as string] ?? s.material; return make(String(x.raw ?? '').slice(0, 4000), i, { type, visible: x.visible !== false, closed: !!x.closed, domain: x.domain && typeof x.domain === 'object' ? x.domain : undefined, ...(x.slider && { slider: { ...slider0(), min: n(x.slider.min, -5), max: n(x.slider.max, 5), step: n(x.slider.step, 0, 0), speed: n(x.slider.speed, 1, 0.05, 20), loop: x.slider.loop === 'repeat' ? 'repeat' : 'bounce' } }), ...(type === 'table' && { table: { rows: (Array.isArray(x.table?.rows) ? x.table!.rows : []).slice(0, 5000).map((r) => [0, 1, 2].map((k) => String(r?.[k] ?? '').slice(0, 40))), join: !!x.table?.join, fit: !!x.table?.fit } }), style: { color: /^#[0-9a-f]{6}$/i.test(s.color ?? '') ? s.color! : b.color, material: MATS.includes(m as string) ? m as MaterialName : 'solid', opacity: n(s.opacity, 1, 0.1, 1), lines: s.lines ?? true, extrude: !!s.extrude, size: n(s.size, 1, 0.3, 4) } }); });
    for (const v of d.variables ?? []) if (v && typeof v.name === 'string' && /^[A-Za-z]\w*$/.test(v.name) && !entries.some((e) => new RegExp(`^\\s*${v.name}\\s*=`).test(e.raw))) entries.push(make(`${v.name} = ${n(v.value, 1)}`, 0, { slider: { ...slider0(n(v.value, 1)), min: n(v.min, -5), max: n(v.max, 5), speed: n(v.speed, 1) } }));
    const v = d.view ?? {}, L = n(v.L ?? v.axisLimit, 5, 1e-6, 1e8), w = cube(L); const c = d.look, look: [number, number] | null = Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[0], c[1]] : null; return { look, title: String(d.title ?? '').slice(0, 80), deg: !!d.deg, entries, win: d.win ? { x: span(d.win.x, w.x), y: span(d.win.y, w.y), z: span(d.win.z, w.z) } : w, view: { box: v.box ?? true, grid: v.grid ?? true, axes: d.win ? v.axes ?? true : true, numbers: v.numbers ?? true, persp: n(v.persp, 0.25, 0, 1) } };
  } catch { return null; }
}
const pack = (w: Work) => ({ app: 'loci', version: 3, title: w.title, deg: w.deg, win: w.win, view: w.view, expressions: w.entries.map(({ raw, type, visible, style, domain, slider, table, closed }) => ({ raw, type, visible, style, domain, slider: slider && { min: slider.min, max: slider.max, step: slider.step, speed: slider.speed, loop: slider.loop }, table, closed })) });
const b64 = (s: string) => btoa([...new TextEncoder().encode(s)].map((c) => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nothing to do in a private window */ } };
const get0 = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const start = (): Work => ({ title: '', deg: false, win: cube(5), view: { ...VIEW }, entries: [make('z = a*sin(x)*cos(y)', 0), make('a = 1.5', 1, { slider: { ...slider0(), min: -4, max: 4 } }), make('', 1)] });
/* A link leaves out everything that has its usual value, so it stays short enough for chat apps. */
type Look = [number, number];
type Small = [string, Record<string, unknown>?] | string;
const TYPES: Record<string, EntryType> = { n: 'note', f: 'folder', t: 'table' }, LINK = /^#([gs])=(.*)$/;
export const isLink = (h: string) => LINK.test(h);
const near = (v: number, s: Span) => +v.toFixed(Math.max(0, Math.min(20, 6 - Math.floor(Math.log10(s[1] - s[0])))));
function shrink(w: Work, look?: Look | null): string {
  const e = w.entries.map((x, i): Small => {
    const o: Record<string, unknown> = {}, s = x.style, b = styleAt(i), l = x.slider, q = x.parsed.kind === 'parameter' ? slider0(x.parsed.paramValue) : null;
    if (x.type !== 'expr') o.k = x.type[0]; if (!x.visible) o.h = 1; if (x.closed) o.z = 1; if (x.domain && Object.keys(x.domain).length) o.d = x.domain; if (x.table) o.t = [x.table.rows, x.table.join ? 1 : 0, x.table.fit ? 1 : 0];
    if (l && !(q && l.min === q.min && l.max === q.max && l.step === q.step && l.speed === q.speed && l.loop === q.loop)) o.s = [l.min, l.max, l.step, l.speed, l.loop === 'repeat' ? 1 : 0];
    if (s.color !== b.color) o.c = s.color.slice(1); if (s.material !== b.material) o.m = s.material; if (s.opacity !== 1) o.o = s.opacity; if (!s.lines) o.l = 0; if (s.extrude) o.x = 1; if (s.size !== 1) o.w = s.size;
    return Object.keys(o).length ? [x.raw, o] : x.raw;
  }), a = [w.win.x, w.win.y, w.win.z], v = w.view;
  while (e.length > 1 && e[e.length - 1] === '') e.pop();
  return JSON.stringify({ e, ...(w.title && { t: w.title }), ...(w.deg && { d: 1 }), ...(a.some((s) => s[0] !== -5 || s[1] !== 5) && { w: a.flatMap((s) => [near(s[0], s), near(s[1], s)]) }), ...((Object.keys(VIEW) as (keyof View)[]).some((k) => v[k] !== VIEW[k]) && { v: [+v.box, +v.grid, +v.axes, +v.numbers, v.persp] }), ...(look && { c: look.map((n) => +n.toFixed(3)) }) });
}
function grow(json: string): Work | null {
  const d = JSON.parse(json) as { e: Small[]; t?: string; d?: number; w?: number[]; v?: number[]; c?: Look }; if (!Array.isArray(d.e)) return null; const { w, v } = d;
  const expressions = d.e.map((q) => {
    const [raw, o] = (Array.isArray(q) ? q : [q, {}]) as [string, Record<string, never>], p = o ?? {}, t = p.t as unknown as [string[][], number, number] | undefined, s = p.s as unknown as number[] | undefined;
    return { raw, type: TYPES[p.k] ?? 'expr', visible: !p.h, closed: !!p.z, domain: p.d, table: t && { rows: t[0], join: !!t[1], fit: !!t[2] }, slider: s && { min: s[0], max: s[1], step: s[2], speed: s[3], loop: s[4] ? 'repeat' : 'bounce' }, style: { ...(p.c ? { color: `#${String(p.c)}` } : {}), material: p.m, opacity: p.o, lines: p.l !== 0, extrude: !!p.x, size: p.w } };
  });
  return read(JSON.stringify({ title: d.t, deg: !!d.d, expressions, look: d.c, win: w ? { x: [w[0], w[1]], y: [w[2], w[3]], z: [w[4], w[5]] } : cube(5), view: v && { box: !!v[0], grid: !!v[1], axes: !!v[2], numbers: !!v[3], persp: v[4] } }));
}
/** The graph inside a link, or null if the link was cut or changed on the way. */
export function unlink(hash: string): Work | null { const m = hash.match(LINK), code = m?.[2].match(/^[\w-]+/)?.[0]; if (!m || !code) return null; try { return (m[1] === 'g' ? read : grow)(un64(code)); } catch { return null; } }
let cut = false;
function first(): Work { if (isLink(location.hash)) { const w = unlink(location.hash); if (w) return w; cut = true; } for (const k of [KEY, ...OLD]) { const s = get0(k), w = s && read(s); if (w && w.entries.length) return w; } return start(); }
const settings0 = (): Settings => { const d: Settings = { theme: 'auto', quality: 'auto', spin: false, done: [], hi: false }; try { return { ...d, ...JSON.parse(get0(SET) ?? '{}') }; } catch { return d; } };

export const useStore = create<S>((set, get) => {
  let t = 0, last = 0, lastKind = '';
  const save = () => { clearTimeout(t); t = window.setTimeout(() => { const s = get(); store(KEY, JSON.stringify(pack(s.kept ?? s))); }, 200); };
  /** remember this moment for undo; quick changes of the same kind count as one */
  const note = (kind = '') => { const now = Date.now(); if (kind && kind === lastKind && now - last < 900) { last = now; return; } last = now; lastKind = kind; const s = get(); if (!s.kept) set({ past: [...s.past.slice(-59), JSON.stringify(pack(s))], future: [] }); };
  const put = (entries: Entry[], more: Partial<S> = {}) => { set({ ...settle(entries, more.deg ?? get().deg), ...more }); save(); };
  const load = (w: Work, more: Partial<S> = {}) => { envKey = '\0'; set({ ...w, ...settle(w.entries, w.deg, true), ...more }); save(); };
  const map = (id: string, f: (e: Entry) => Entry) => get().entries.map((e) => (e.id === id ? f(e) : e));
  const w0 = first();
  return {
    ...w0, ...settle(w0.entries, w0.deg, true), selected: null, trace: false, marble: false, slice: null, pins: false, cross: false, settings: settings0(), kept: null, past: [], future: [],
    add: (raw = '', o, after) => { note(); const l = get().entries, e = make(raw, nextColor(l), o), i = after ? l.findIndex((x) => x.id === after) + 1 : l.length; put([...l.slice(0, i), e, ...l.slice(i)], { selected: e.id }); return e.id; },
    edit: (id, raw) => { note(`edit${id}`); put(map(id, (e) => ({ ...e, raw, parsed: blank }))); },
    remove: (id) => { note(); const l = get().entries, i = l.findIndex((e) => e.id === id), rest = l.filter((e) => e.id !== id); put(rest.length ? rest : [make('', 0)], { selected: rest[Math.max(0, i - 1)]?.id ?? null }); },
    copy: (id) => { const l = get().entries, i = l.findIndex((x) => x.id === id), e = l[i]; if (!e) return; note(); const c = make(e.raw, nextColor(l), { ...e, id: uid(), parsed: blank, table: e.table && { ...e.table, rows: e.table.rows.map((r) => [...r]) }, style: { ...e.style, color: COLORS[nextColor(l) % 8] } }); put([...l.slice(0, i + 1), c, ...l.slice(i + 1)], { selected: c.id }); },
    toggle: (id) => { note(); const l = get().entries, i = l.findIndex((e) => e.id === id), on = !l[i].visible; let end = i + 1; if (l[i].type === 'folder') while (end < l.length && l[end].type !== 'folder') end++; put(l.map((e, k) => (k === i || (k > i && k < end) ? { ...e, visible: on } : e))); },
    patch: (id, p) => { note(`patch${id}`); put(map(id, (e) => ({ ...e, ...p }))); },
    style: (id, s) => { note(`style${id}`); put(map(id, (e) => ({ ...e, style: { ...e.style, ...s } }))); },
    domain: (id, d) => { note(`dom${id}`); put(map(id, (e) => ({ ...e, domain: { ...e.domain, ...d } }))); },
    select: (selected) => { if (get().selected !== selected) set({ selected }); },
    move: (id, to) => { const l = [...get().entries], i = l.findIndex((e) => e.id === id); if (i < 0 || to < 0 || to >= l.length || to === i) return; note(`move${id}`); const [e] = l.splice(i, 1); l.splice(to, 0, e); put(l); },
    slide: (id, v) => { note(`slide${id}`); const s = get(), entries = map(id, (e) => ({ ...e, raw: `${e.parsed.name} = ${v}`, parsed: { ...e.parsed, paramValue: v } })); set({ entries, params: paramsOf(entries, s.deg) }); save(); },
    sliders: (names, after) => { note(); const l = get().entries, i = l.findIndex((e) => e.id === after) + 1; put([...l.slice(0, i), ...names.map((n) => make(`${n} = 1`, 0)), ...l.slice(i)]); },
    tick: (dt) => { const l = get().entries; if (!l.some((e) => e.slider?.playing && e.parsed.kind === 'parameter')) return; const entries = l.map((e) => { const s = e.slider; if (!s?.playing || e.parsed.kind !== 'parameter') return e; let d = s.dir, y = e.parsed.paramValue! + d * s.speed * (s.max - s.min) / 8 * dt; if (s.loop === 'repeat') { d = 1; if (y > s.max) y = s.min; } else if (y >= s.max) { y = s.max; d = -1; } else if (y <= s.min) { y = s.min; d = 1; } return { ...e, slider: { ...s, dir: d }, parsed: { ...e.parsed, paramValue: y }, raw: `${e.parsed.name} = ${+y.toPrecision(4)}` }; }); set({ entries, params: paramsOf(entries, get().deg) }); },
    setWin: (win) => { note('win'); set({ win }); save(); }, setView: (v) => { set((s) => ({ view: { ...s.view, ...v } })); save(); }, setDeg: (deg) => { note(); set({ deg, params: paramsOf(get().entries, deg) }); save(); },
    setTrace: (trace) => set({ trace, ...(trace && { marble: false }) }), setMarble: (marble) => set({ marble, ...(marble && { trace: false }) }), setSlice: (slice) => set({ slice }), setPins: (pins) => set({ pins }), setCross: (cross) => set({ cross }), rename: (title) => { set({ title }); save(); },
    set: (s) => { set((o) => ({ settings: { ...o.settings, ...s } })); store(SET, JSON.stringify(get().settings)); },
    /* lessons borrow the graph; your own work waits and comes back untouched */
    keep: () => { const s = get(); if (!s.kept) set({ kept: { entries: s.entries, win: s.win, view: s.view, deg: s.deg, title: s.title } }); },
    giveBack: () => { const k = get().kept; if (k) load(k, { kept: null }); set({ slice: null, pins: false, trace: false, marble: false, cross: false }); },
    show: (sc) => { get().keep(); const e = sc.ex.map((x, i) => make(x.raw, i, { domain: x.domain, style: { ...styleAt(i), ...(x.color && { color: x.color }), ...(x.material && { material: x.material }), ...(x.lines !== undefined && { lines: x.lines }), extrude: !!x.extrude } })), v = Object.entries(sc.vars ?? {}).map(([n, [value, min, max]]) => make(`${n} = ${value}`, 0, { slider: { ...slider0(value), min, max } })); load({ entries: [...e, ...v], win: cube(sc.L), view: { ...VIEW }, deg: false, title: '' }, { slice: sc.slice ? { axis: sc.slice[0], c: sc.slice[1] } : null, pins: !!sc.pins, trace: !!sc.trace, marble: false, cross: false, selected: null }); },
    open: (o) => { get().giveBack(); note(); load({ entries: [make(o.raw, 0, { domain: o.domain, style: { ...styleAt(0), ...o.style } })], win: cube(o.L), view: { ...get().view }, deg: false, title: o.title ?? '' }, { slice: null, pins: false, cross: false, selected: null }); },
    clear: () => { note(); load({ entries: [make('', 0)], win: cube(5), view: { ...VIEW }, deg: get().deg, title: '' }, { slice: null, pins: false, cross: false, trace: false, marble: false }); set({ selected: get().entries[0].id }); },
    undo: () => { const s = get(), w = s.past.length ? read(s.past[s.past.length - 1]) : null; if (w) { load(w, { past: s.past.slice(0, -1), future: [...s.future, JSON.stringify(pack(s))] }); lastKind = ''; } },
    redo: () => { const s = get(), w = s.future.length ? read(s.future[s.future.length - 1]) : null; if (w) { load(w, { future: s.future.slice(0, -1), past: [...s.past, JSON.stringify(pack(s))] }); lastKind = ''; } },
    dump: (look) => JSON.stringify({ ...pack(get()), look }, null, 2), load: (j) => { const w = read(j); if (!w) return false; note(); load(w, { slice: null }); return true; },
    link: (look) => `${location.origin}${location.pathname}#s=${b64(shrink(get(), look))}`, looked: () => set({ look: null }), cut,
  };
});
export const values = () => useStore.getState().params;
export const emptyTable = (): Table => ({ rows: [['0', '0', '0'], ['1', '2', '1'], ['', '', '']], join: false, fit: false });
