import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { emptyTable, slider0, tidy, useStore } from '../store';
import { COLORS, MATERIALS } from '../gl/palette';
import type { Entry, GraphKind, Span } from '../types';
import type { Graph } from '../gl/graph';
import { Btn, Formula, Icon, Range, fmt } from './bits';
import { remember } from './type';
import { fitPlane, tableRows } from '../math/build';
import { lineLength, meshArea, meshVolume } from '../math/analysis';

const KIND: Partial<Record<GraphKind, string>> = { point: 'Point', parametric2d: 'Path on the floor', parametric3d: 'Path in space', parametricSurface: 'Surface', vectorField: 'Vector field', object: 'Shape', explicit2d: 'Curve', implicit2d: 'Curve', inequality2d: 'Region', explicit3d: 'Surface', implicit3d: 'Surface', inequality3d: 'Solid' };
const graphs = (e: Entry) => e.type === 'table' || !!KIND[e.parsed.kind];

/** A number you can edit in place. It accepts sums such as 2pi. */
export function Num({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const show = String(+value.toPrecision(6)), [t, setT] = useState(show); useEffect(() => setT(show), [show]);
  const send = () => { const m = t.replace(/−/g, '-').replace(/π/g, 'pi').match(/^\s*(-?[\d.]*)\s*\*?\s*(pi)?\s*(?:\/\s*([\d.]+))?\s*$/); const v = m && (m[1] || m[2]) ? (m[1] === '' ? 1 : m[1] === '-' ? -1 : Number(m[1])) * (m[2] ? Math.PI : 1) / (m[3] ? Number(m[3]) : 1) : NaN; if (Number.isFinite(v)) onChange(v); else setT(show); };
  return <input className="nm" aria-label={label} value={t} size={Math.max(3, t.length)} inputMode="text" spellCheck={false} onChange={(e) => setT(e.target.value)} onBlur={send} onKeyDown={(e) => { if (e.key === 'Enter') { send(); (e.target as HTMLInputElement).blur(); } e.stopPropagation(); }} />;
}

function Field({ e, keys }: { e: Entry; keys: boolean }) {
  const s = useStore.getState, sel = useStore((q) => q.selected === e.id), [text, setText] = useState(e.raw), [on, setOn] = useState(false), t = useRef(0), input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (document.activeElement !== input.current) setText(e.raw); else if (e.parsed.kind === 'parameter' && e.slider?.playing) setText(e.raw); }, [e.raw, e.parsed.kind, e.slider?.playing]);
  useEffect(() => { if (sel && document.activeElement !== input.current && !e.raw && matchMedia('(pointer: fine)').matches) input.current?.focus(); }, [sel, e.raw]);
  const send = (v: string) => { clearTimeout(t.current); if (v !== s().entries.find((x) => x.id === e.id)?.raw) s().edit(e.id, v); };
  const key = (x: React.KeyboardEvent) => {
    const l = s().entries, i = l.findIndex((q) => q.id === e.id), to = (k: number) => { const n = l[k]; if (n) { s().select(n.id); document.querySelector<HTMLInputElement>(`[data-id="${n.id}"] .fin,[data-id="${n.id}"] textarea`)?.focus(); } };
    if (x.key === 'Enter') { x.preventDefault(); send(text); const free = (s().entries.find((q) => q.id === e.id)?.parsed.freeVars ?? []).filter((f) => !(f in s().params)); if (free.length) s().sliders(free, e.id); const n = s().entries; const at = n.findIndex((q) => q.id === e.id), nx = n[at + 1]; if (nx && nx.type === 'expr' && !nx.raw) { s().select(nx.id); document.querySelector<HTMLInputElement>(`[data-id="${nx.id}"] .fin`)?.focus(); } else { let k = at; while (n[k + 1]?.parsed.kind === 'parameter') k++; s().add('', {}, n[k].id); } }
    else if (x.key === 'Backspace' && !text && l.length > 1) { x.preventDefault(); s().remove(e.id); setTimeout(() => document.querySelector<HTMLInputElement>(`[data-id="${s().selected}"] .fin`)?.focus(), 30); }
    else if (x.key === 'ArrowUp' && i > 0) { x.preventDefault(); send(text); to(i - 1); } else if (x.key === 'ArrowDown') { x.preventDefault(); send(text); if (i < l.length - 1) to(i + 1); } else if (x.key === 'Escape') input.current?.blur();
    /* brackets close themselves */
    else if ('([{'.includes(x.key) && x.key.length === 1) { const el = input.current!, a = el.selectionStart ?? 0, b = el.selectionEnd ?? 0; if (a === b && a === text.length) { x.preventDefault(); document.execCommand('insertText', false, x.key + { '(': ')', '[': ']', '{': '}' }[x.key]!); el.setSelectionRange(a + 1, a + 1); } } else if (')]}'.includes(x.key) && x.key.length === 1) { const el = input.current!, a = el.selectionStart ?? 0; if (a === el.selectionEnd && text[a] === x.key) { x.preventDefault(); el.setSelectionRange(a + 1, a + 1); } }
  };
  const pretty = !on && text.trim() && e.parsed.kind !== 'error';
  return <div className={`field ${pretty ? 'pretty' : ''}`} onPointerDown={(x) => { if (pretty && x.button === 0) { x.preventDefault(); s().select(e.id); const el = input.current!; el.focus(); el.setSelectionRange(text.length, text.length); } }}>
    <input ref={input} className="fin" value={text} aria-label="Formula" aria-invalid={e.parsed.kind === 'error'} spellCheck={false} autoComplete="off" autoCapitalize="off" autoCorrect="off" inputMode={keys ? 'none' : 'text'} placeholder={on ? 'Try z = x*y' : ''} onFocus={() => { setOn(true); remember(input.current); s().select(e.id); }} onChange={(x) => { const v = x.target.value; setText(v); clearTimeout(t.current); t.current = window.setTimeout(() => send(v), 90); }} onBlur={() => { setOn(false); send(text); }} onKeyDown={key} />{pretty && <Formula raw={text} />}</div>;
}

function SliderRow({ e }: { e: Entry }) {
  const s = useStore.getState, v = e.parsed.paramValue!, k = e.slider ?? slider0(v), sel = useStore((q) => q.selected === e.id), set = (p: Partial<typeof k>) => s().patch(e.id, { slider: { ...k, ...p } }), lo = Math.min(k.min, v), hi = Math.max(k.max, v);
  return <div className="slide"><div className="sl"><Num label={`Smallest ${e.parsed.name}`} value={lo} onChange={(x) => set({ min: Math.min(x, k.max - 1e-9) })} /><Range label={`Slider for ${e.parsed.name}`} min={lo} max={hi} step={k.step || (hi - lo) / 1000} value={v} onChange={(x) => { if (k.playing) set({ playing: false }); s().slide(e.id, tidy(x, { ...k, min: lo, max: hi })); }} /><Num label={`Largest ${e.parsed.name}`} value={hi} onChange={(x) => set({ max: Math.max(x, k.min + 1e-9) })} /></div>
    {sel && <div className="slo"><label>Step <Num label="Step" value={k.step} onChange={(x) => set({ step: Math.max(0, x) })} /></label><div className="seg" role="group" aria-label="Speed">{[0.25, 0.5, 1, 2, 4].map((q) => <button key={q} type="button" className={k.speed === q ? 'on' : ''} aria-pressed={k.speed === q} onClick={() => set({ speed: q })}>{q}×</button>)}</div><Btn i={k.loop === 'bounce' ? 'loop' : 'repeat'} label={k.loop === 'bounce' ? 'Goes back and forth' : 'Starts over at the end'} onClick={() => set({ loop: k.loop === 'bounce' ? 'repeat' : 'bounce' })} /></div>}</div>;
}

function TableRow({ e }: { e: Entry }) {
  const s = useStore.getState, t = e.table!, put = (p: Partial<typeof t>) => s().patch(e.id, { table: { ...t, ...p } }), ref = useRef<HTMLDivElement>(null), f = useMemo(() => (t.fit ? fitPlane(tableRows(t)) : null), [t]);
  const cell = (r: number, c: number, v: string) => { const rows = t.rows.map((q) => [...q]); rows[r][c] = v; if (r === rows.length - 1 && v) rows.push(['', '', '']); put({ rows }); };
  const paste = (r: number, c: number, x: React.ClipboardEvent) => { const txt = x.clipboardData.getData('text'); if (!/[\n\t]/.test(txt.trim())) return; x.preventDefault(); const rows = t.rows.map((q) => [...q]); txt.trim().split(/\r?\n/).forEach((l, i) => l.split(/\t|,|;| +/).forEach((v, j) => { while (rows.length <= r + i) rows.push(['', '', '']); if (c + j < 3) rows[r + i][c + j] = v.trim(); })); if (rows[rows.length - 1].some(Boolean)) rows.push(['', '', '']); put({ rows }); };
  return <div className="table" ref={ref}><div className="th"><i>x</i><i>y</i><i>z</i></div><div className="tb">{t.rows.map((r, i) => <div className="tr1" key={i}>{[0, 1, 2].map((c) => <input key={c} value={r[c]} aria-label={`${'xyz'[c]}, row ${i + 1}`} aria-invalid={!!r[c].trim() && !Number.isFinite(Number(r[c].replace('−', '-')))} inputMode="decimal" onFocus={(x) => { s().select(e.id); x.target.select(); }} onPaste={(x) => paste(i, c, x)} onChange={(x) => cell(i, c, x.target.value)} onKeyDown={(x) => { const go = (q: number) => { const l = ref.current!.querySelectorAll<HTMLInputElement>('.tb input'); l[q]?.focus(); x.preventDefault(); }; if (x.key === 'Enter' || x.key === 'ArrowDown') go((i + 1) * 3 + c); else if (x.key === 'ArrowUp') go((i - 1) * 3 + c); else if (x.key === 'Backspace' && r.every((k) => !k) && t.rows.length > 1) { put({ rows: t.rows.filter((_, k) => k !== i) }); go(Math.max(0, (i - 1) * 3 + c)); } x.stopPropagation(); }} />)}</div>)}</div>
    <div className="flags"><label><input type="checkbox" checked={t.join} onChange={(x) => put({ join: x.target.checked })} /> Join the points</label><label><input type="checkbox" checked={t.fit} onChange={(x) => put({ fit: x.target.checked })} /> Best-fit plane</label></div>{t.fit && <p className="fit">{f ? `z = ${fmt(f.a)}x ${f.b < 0 ? '−' : '+'} ${fmt(Math.abs(f.b))}y ${f.c < 0 ? '−' : '+'} ${fmt(Math.abs(f.c))},  R² = ${fmt(f.r2)}` : 'A plane needs three points that are not in one line'}</p>}</div>;
}

function Style({ e, graph }: { e: Entry; graph: Graph | null }) {
  const s = useStore.getState, p = e.parsed, flat = ['explicit2d', 'implicit2d', 'inequality2d'].includes(p.kind) && !e.style.extrude, line = flat || ['parametric2d', 'parametric3d', 'point', 'vectorField'].includes(p.kind) || e.type === 'table' || p.kind === 'object', deg = useStore((q) => q.deg), win = useStore((q) => q.win), full = deg ? 360 : 2 * Math.PI, M = line ? MATERIALS.filter((m) => ['solid', 'metal', 'pearl'].includes(m.id)) : MATERIALS;
  const dom = (k: 'u' | 'v' | 't', d: Span, name: string = k) => { const v = e.domain?.[k] ?? d; return <div className="dom" key={k}><Num label={`${name} from`} value={v[0]} onChange={(x) => s().domain(e.id, { [k]: [x, Math.max(v[1], x + 1e-6)] })} /> ≤ <i>{name}</i> ≤ <Num label={`${name} to`} value={v[1]} onChange={(x) => s().domain(e.id, { [k]: [Math.min(v[0], x - 1e-6), x] })} /></div>; };
  return <div className="opts">
    <div className="cols" role="radiogroup" aria-label="Colour">{COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={c === e.style.color} className={c === e.style.color ? 'on' : ''} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => s().style(e.id, { color: c })} />)}<label className="any" title="Any colour" style={{ background: COLORS.includes(e.style.color) ? undefined : e.style.color }}><input type="color" aria-label="Any colour" value={e.style.color} onChange={(x) => s().style(e.id, { color: x.target.value })} /></label></div>
    <div className="mats" role="radiogroup" aria-label="Look">{M.map((m) => <button key={m.id} type="button" role="radio" aria-checked={e.style.material === m.id} title={m.note ?? m.name} className={e.style.material === m.id ? 'on' : ''} onClick={() => s().style(e.id, { material: m.id })}><span className={`ball m-${m.id}`} style={{ '--c': e.style.color } as React.CSSProperties} />{m.name}</button>)}</div>
    <div className="pair">{!line && e.style.material !== 'glass' && <label>Opacity <Range label="Opacity" min={0.1} max={1} step={0.05} value={e.style.opacity} onChange={(v) => s().style(e.id, { opacity: v })} /></label>}{(line || flat) && <label>{p.kind === 'point' || e.type === 'table' ? 'Size' : 'Thickness'} <Range label="Thickness" min={0.4} max={3} step={0.1} value={e.style.size} onChange={(v) => s().style(e.id, { size: v })} /></label>}</div>
    {p.polar === 'cyl' && <>{dom('u', [0, full], 'θ')}{dom('v', win.z, 'z')}</>}{p.polar === 'sph' && <>{dom('u', [0, full], 'θ')}{dom('v', [0, full / 2], 'φ')}</>}{p.kind === 'parametricSurface' && !p.polar && !p.dom && <>{dom('u', [0, full])}{dom('v', [0, full])}</>}{(p.kind === 'parametric3d' || p.kind === 'parametric2d') && dom('t', deg ? [0, 360] : [-10, 10])}
    <div className="flags">{!line && <label><input type="checkbox" checked={e.style.lines} onChange={(x) => s().style(e.id, { lines: x.target.checked })} /> Grid lines</label>}{['explicit2d', 'implicit2d', 'inequality2d'].includes(p.kind) && <label><input type="checkbox" checked={e.style.extrude} onChange={(x) => s().style(e.id, { extrude: x.target.checked })} /> Extend to 3D</label>}</div>
    <Facts id={e.id} graph={graph} />
  </div>;
}

/** Sizes measured on what is drawn inside the box. */
function Facts({ id, graph }: { id: string; graph: Graph | null }) {
  const params = useStore((s) => s.params), win = useStore((s) => s.win), e = useStore((s) => s.entries.find((q) => q.id === id)), [f, set] = useState<[string, string][]>([]);
  useEffect(() => { const t = setTimeout(() => { const p = graph?.piece(id), b = p?.built; if (!p || !b?.mesh || !e || e.type !== 'expr') return set([]); const o: [string, string][] = [], h = p.map.h, pos = b.mesh.pos.slice(); for (let i = 0; i < pos.length; i++) pos[i] *= h[i % 3]; const M = { ...b.mesh, pos }, a = (v: number) => fmt(v, 2);
    if (b.curve) { if (e.parsed.kind !== 'vectorField' && e.parsed.kind !== 'point') { const n = (b.lines ?? []).reduce((q, l) => q + lineLength(l.map((v) => [v[0] * h[0], v[1] * h[1], v[2] * h[2]])), 0); if (n) o.push([e.parsed.kind === 'inequality2d' || e.parsed.shape === 'polygon' ? 'Outline' : 'Length', a(n)]); } } else if (b.closed) o.push(['Volume', a(Math.abs(meshVolume(M)))], ['Surface area', a(meshArea(M))]); else o.push(['Surface area', a(meshArea(M))]); set(o); }, 350); return () => clearTimeout(t); }, [id, graph, params, win, e]);
  return f.length ? <dl className="facts">{f.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>≈ {b}</dd></div>)}<p>Inside the box</p></dl> : null;
}

const Row = memo(function Row({ e, n, graph, keys, params, have }: { have: string | null; e: Entry; n: number; graph: Graph | null; keys: boolean; params: Record<string, number> | null }) {
  const s = useStore.getState, sel = useStore((q) => q.selected === e.id), [st, setSt] = useState(false), p = e.parsed, bad = p.kind === 'error' || (p.kind === 'empty' && !!p.error), g = graphs(e), drag = useRef({ y: 0, on: false });
  useEffect(() => { if (!sel) setSt(false); }, [sel]); const missing = have === null ? p.freeVars : p.freeVars.filter((f) => !have.split(',').includes(f)), val = (p.kind === 'value' || (p.kind === 'define' && p.value)) && params ? p.value!(params)() : null;
  return <li className={`row t-${e.type} ${sel ? 'sel' : ''} ${e.visible ? '' : 'dim'}`} data-id={e.id} onPointerDown={() => s().select(e.id)}>
    <div className="gut" onPointerDown={(x) => { drag.current = { y: x.clientY, on: true }; x.currentTarget.setPointerCapture(x.pointerId); }} onPointerMove={(x) => { if (!drag.current.on || Math.abs(x.clientY - drag.current.y) < 8) return; const over = [...document.querySelectorAll<HTMLElement>('.rows > li')].find((q) => { const r = q.getBoundingClientRect(); return x.clientY > r.top && x.clientY < r.bottom; }); if (over && over.dataset.id !== e.id) { s().move(e.id, s().entries.findIndex((q) => q.id === over.dataset.id)); drag.current.y = x.clientY; } }} onPointerUp={() => { drag.current.on = false; }}>
      <span className="ix">{n}</span>
      {g ? <button type="button" className={`disc ${e.visible ? '' : 'off'}`} style={{ '--c': e.style.color } as React.CSSProperties} aria-label={e.visible ? 'Hide this graph' : 'Show this graph'} title={e.visible ? 'Hide' : 'Show'} aria-pressed={e.visible} onPointerDown={(x) => x.stopPropagation()} onClick={() => s().toggle(e.id)}><i /></button>
        : p.kind === 'parameter' ? <button type="button" className="pp" aria-label={e.slider?.playing ? `Stop ${p.name}` : `Play ${p.name}`} title={e.slider?.playing ? 'Stop' : 'Play'} onPointerDown={(x) => x.stopPropagation()} onClick={() => s().patch(e.id, { slider: { ...(e.slider ?? slider0(p.paramValue)), playing: !e.slider?.playing } })}><Icon n={e.slider?.playing ? 'pause' : 'play'} s={15} /></button>
          : e.type === 'folder' ? <button type="button" className="pp" aria-label={e.closed ? 'Open folder' : 'Fold folder'} aria-expanded={!e.closed} onPointerDown={(x) => x.stopPropagation()} onClick={() => s().patch(e.id, { closed: !e.closed })}><Icon n={e.closed ? 'next' : 'down'} s={16} /></button>
            : e.type === 'note' ? <Icon n="note" s={16} /> : bad && e.raw.trim() ? <b className="warn" title={p.error}>!</b> : null}</div>
    <div className="mid">
      {e.type === 'expr' && <Field e={e} keys={keys} />}
      {e.type === 'note' && <textarea className="note" aria-label="Note" placeholder="Write a note" value={e.raw} rows={Math.max(1, e.raw.split('\n').length)} onFocus={() => s().select(e.id)} onChange={(x) => s().edit(e.id, x.target.value)} />}
      {e.type === 'folder' && <input className="fold fin" aria-label="Folder name" placeholder="Folder" value={e.raw} onFocus={() => s().select(e.id)} onChange={(x) => s().edit(e.id, x.target.value)} />}
      {e.type === 'table' && <TableRow e={e} />}
      {bad && e.raw.trim() && <p className="err" role="status">{p.error}</p>}
      {val !== null && <p className="val">= {fmt(val, 6)}</p>}
      {missing.length > 0 && e.type === 'expr' && <p className="need">Add slider: {missing.map((m) => <button key={m} type="button" onClick={() => s().sliders([m], e.id)}><i>{m}</i></button>)}{missing.length > 1 && <button type="button" onClick={() => s().sliders(missing, e.id)}>all</button>}</p>}
      {p.kind === 'parameter' && <SliderRow e={e} />}
      {sel && st && g && <Style e={e} graph={graph} />}</div>
    <div className="act"><Btn i="x" label="Delete" onClick={() => s().remove(e.id)} />{sel && g && <Btn i="sliders" label="Colour and style" on={st} onClick={() => setSt(!st)} />}{sel && g && <Btn i="copy" label="Duplicate" onClick={() => s().copy(e.id)} />}{e.type === 'folder' && <Btn i={e.visible ? 'eye' : 'off'} label={e.visible ? 'Hide all inside' : 'Show all inside'} onClick={() => s().toggle(e.id)} />}</div>
  </li>;
});

const ADD: [string, string, string][] = [['fx', 'Formula', 'expr'], ['table', 'Table of points', 'table'], ['note', 'Note', 'note'], ['folder', 'Folder', 'folder']];
export function List({ graph, keys, setKeys, onHide, onLibrary }: { graph: Graph | null; keys: boolean; setKeys: (v: boolean) => void; onHide?: () => void; onLibrary: () => void }) {
  const entries = useStore((s) => s.entries), params = useStore((s) => s.params), past = useStore((s) => s.past.length), future = useStore((s) => s.future.length), s = useStore.getState, [menu, setMenu] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!menu) return; const f = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.addm')) setMenu(false); }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, [menu]);
  const have = Object.keys(params).join(','); let shut = false; const rows = entries.map((e, i) => { if (e.type === 'folder') shut = !!e.closed; else if (shut) return null; return <Row key={e.id} e={e} n={i + 1} graph={graph} keys={keys} have={have} params={e.parsed.value && ['value', 'define'].includes(e.parsed.kind) ? params : null} />; });
  const tail = entries[entries.length - 1], blank = tail?.type === 'expr' && !tail.raw;
  return <><div className="bar"><div className="addm"><Btn i="plus" label="Add" on={menu} onClick={() => setMenu(!menu)} />{menu && <div className="pop" role="menu">{ADD.map(([i, n, t]) => <button key={t} type="button" role="menuitem" onClick={() => { setMenu(false); s().add('', t === 'table' ? { type: 'table', table: emptyTable() } : { type: t as 'expr' }); }}><Icon n={i} s={19} />{n}</button>)}<button type="button" role="menuitem" onClick={() => { setMenu(false); onLibrary(); }}><Icon n="cube" s={19} />Example</button></div>}</div>
      <span className="sp" /><Btn i="undo" label="Undo" disabled={!past} onClick={s().undo} /><Btn i="redo" label="Redo" disabled={!future} onClick={s().redo} /><span className="sp" /><Btn i="keys" label="Maths keys" on={keys} onClick={() => setKeys(!keys)} />{onHide && <Btn i="hide" label="Hide the list" onClick={onHide} />}</div>
    <div className="scroll" ref={box}><ul className="rows">{rows}</ul>{!blank && <button type="button" className="ghost" onClick={() => s().add('')}><span>{entries.length + 1}</span>New formula</button>}</div></>;
}
