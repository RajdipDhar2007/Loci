import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import type { Graph, Section } from '../gl/graph';
import type { Axis, Win } from '../types';
import { Btn, Icon, Range, fmt } from './bits';
import { Num } from './List';

const HOME: Win = { x: [-5, 5], y: [-5, 5], z: [-5, 5] };
const LOOK: [string, number, number][] = [['3D', 0.42, 1.12], ['Top', 0, 0], ['Front', 0, Math.PI / 2], ['Side', Math.PI / 2, Math.PI / 2]];

export function GraphBar({ graph, sections }: { graph: Graph; sections: Section[] }) {
  const s = useStore(), [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null), w = s.win, all = (['x', 'y', 'z'] as const).every((a) => w[a][0] === w.x[0] && w[a][1] === w.x[1]), far = !(['x', 'y', 'z'] as const).every((a) => w[a][0] === -5 && w[a][1] === 5), [apart, setEach] = useState(false), each = apart || !all;
  useEffect(() => { if (!open) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, [open]);
  const bound = (a: Axis | 'all', i: 0 | 1, v: number) => { const o = { ...w } as Win; for (const k of a === 'all' ? ['x', 'y', 'z'] as const : [a]) { const r: [number, number] = [...w[k]]; r[i] = v; if (r[0] < r[1]) o[k] = r; } s.setWin(o); };
  return <><div className="gbar" ref={ref}>
    <div className="stack"><Btn i="plus" label="Zoom in" onClick={() => graph.zoom(0.5)} /><Btn i="minus" label="Zoom out" onClick={() => graph.zoom(2)} />{far && <Btn i="home" label="Back to −5 to 5" onClick={() => { s.setWin(HOME); }} />}</div>
    <div className="stack"><Btn i="wrench" label="Graph settings" on={open} onClick={() => setOpen(!open)} /></div>
    <div className="stack words">{LOOK.map(([n, a, p]) => <button key={n} type="button" title={`Look from: ${n}`} onClick={() => graph.look(a, p)}>{n}</button>)}</div>
    {open && <div className="pop gset"><h3>Range</h3>{each ? (['x', 'y', 'z'] as const).map((a) => <div className="dom" key={a}><Num label={`${a} from`} value={w[a][0]} onChange={(v) => bound(a, 0, v)} /> ≤ <i>{a}</i> ≤ <Num label={`${a} to`} value={w[a][1]} onChange={(v) => bound(a, 1, v)} /></div>) : <div className="dom"><Num label="From" value={w.x[0]} onChange={(v) => bound('all', 0, v)} /> ≤ <i>x, y, z</i> ≤ <Num label="To" value={w.x[1]} onChange={(v) => bound('all', 1, v)} /></div>}<button type="button" className="link" onClick={() => { if (each && !all) { const r = Math.max(...(['x', 'y', 'z'] as const).map((a) => (w[a][1] - w[a][0]) / 2)); s.setWin({ x: [-r, r], y: [-r, r], z: [-r, r] }); } setEach(!each); }}>{each ? 'Set all together' : 'Set each axis'}</button>
      <h3>Show</h3><div className="flags">{([['grid', 'Floor grid'], ['axes', 'Axes'], ['numbers', 'Numbers'], ['box', 'Box']] as const).map(([k, n]) => <label key={k}><input type="checkbox" checked={s.view[k]} onChange={(e) => s.setView({ [k]: e.target.checked })} /> {n}</label>)}<label><input type="checkbox" checked={s.settings.spin} onChange={(e) => s.set({ spin: e.target.checked })} /> Turn slowly</label></div>
      <h3>Perspective</h3><Range label="Perspective, from flat to deep" min={0} max={1} step={0.01} value={s.view.persp} onChange={(v) => s.setView({ persp: v })} /><h3>Angles</h3><div className="seg"><button type="button" className={s.deg ? '' : 'on'} aria-pressed={!s.deg} onClick={() => s.setDeg(false)}>Radians</button><button type="button" className={s.deg ? 'on' : ''} aria-pressed={s.deg} onClick={() => s.setDeg(true)}>Degrees</button></div></div>}</div>
    <div className="belt" role="toolbar" aria-label="Tools">
      <button type="button" className={s.trace ? 'on' : ''} aria-pressed={s.trace} onClick={() => s.setTrace(!s.trace)}><Icon n="probe" /><span>Slope</span></button>
      <button type="button" className={s.slice ? 'on' : ''} aria-pressed={!!s.slice} onClick={() => s.setSlice(s.slice ? null : { axis: 'y', c: (w.y[0] + w.y[1]) / 2 })}><Icon n="cut" /><span>Slice</span></button>
      <button type="button" className={s.pins ? 'on' : ''} aria-pressed={s.pins} onClick={() => s.setPins(!s.pins)}><Icon n="peak" /><span>Peaks</span></button>
      <button type="button" className={s.cross ? 'on' : ''} aria-pressed={s.cross} onClick={() => s.setCross(!s.cross)}><Icon n="cross" /><span>Crossings</span></button>
      <button type="button" className={s.marble ? 'on' : ''} aria-pressed={s.marble} onClick={() => s.setMarble(!s.marble)}><Icon n="marble" /><span>Marbles</span></button></div>
    {s.marble && <MarblePanel graph={graph} up={!!s.slice} />}
    {s.slice && <CutPanel sections={sections} />}</>;
}

function MarblePanel({ graph, up }: { graph: Graph; up: boolean }) {
  const [n, setN] = useState(graph.marbles.list.length), [none, setNone] = useState(false); useEffect(() => { graph.marbles.onCount = (k) => { setN(k); if (k) setNone(false); }; return () => { graph.marbles.onCount = undefined; }; }, [graph]);
  return <div className={`roll ${up ? 'up' : ''}`}><p role="status">{none ? 'Marbles need a surface. Try z = x² − y².' : n ? `${n} ${n === 1 ? 'marble' : 'marbles'} on the graph` : 'Tap the surface to drop a marble'}</p><button type="button" onClick={() => setNone(!graph.pour())}>Pour 12</button><button type="button" disabled={!n} onClick={() => graph.clearMarbles()}>Clear</button></div>;
}

export function CutPanel({ sections }: { sections: Section[] }) {
  const s = useStore(), { axis, c } = s.slice!, [lo, hi] = s.win[axis], other = (['x', 'y', 'z'] as const).filter((a) => a !== axis), X = (v: number) => 100 + v * 92, Y = (v: number) => 100 - v * 92, z = other.map((a) => { const [p, q] = s.win[a]; return Math.max(-1, Math.min(1, -(p + q) / (q - p))); });
  return <div className="cut"><svg viewBox="0 0 200 200" role="img" aria-label={`The slice at ${axis} = ${fmt(c)}, drawn flat`}><rect x="8" y="8" width="184" height="184" /><path className="ax" d={`M8 ${Y(z[1])}H192M${X(z[0])} 8V192`} />
    {sections.map((q, i) => { let d = ''; if (q.tris) for (let k = 0; k < q.tris.length; k += 6) d += `M${X(q.tris[k]).toFixed(1)} ${Y(q.tris[k + 1]).toFixed(1)}L${X(q.tris[k + 2]).toFixed(1)} ${Y(q.tris[k + 3]).toFixed(1)}L${X(q.tris[k + 4]).toFixed(1)} ${Y(q.tris[k + 5]).toFixed(1)}Z`; return <g key={i}>{d && <path d={d} fill={q.color} stroke={q.color} strokeWidth=".5" opacity=".3" />}{q.lines.map((l, j) => { let p = ''; for (let k = 0; k < l.length; k += 2) p += `${k ? 'L' : 'M'}${X(l[k]).toFixed(1)} ${Y(l[k + 1]).toFixed(1)}`; return <path key={j} d={p} fill="none" stroke={q.color} strokeWidth="2.4" strokeLinejoin="round" />; })}</g>; })}<text x="184" y={Math.min(188, Y(z[1]) - 4)}>{other[0]}</text><text x={Math.min(184, X(z[0]) + 5)} y="20">{other[1]}</text></svg>
    <div className="cutc"><div className="seg" role="radiogroup" aria-label="Slice across">{(['x', 'y', 'z'] as const).map((a) => <button key={a} type="button" role="radio" aria-checked={a === axis} className={a === axis ? 'on' : ''} onClick={() => s.setSlice({ axis: a, c: a === axis ? c : (s.win[a][0] + s.win[a][1]) / 2 })}><i>{a}</i></button>)}</div><output><i>{axis}</i> = {fmt(c)}</output><Range label={`Slice at ${axis}`} min={lo} max={hi} step={(hi - lo) / 400} value={Math.min(hi, Math.max(lo, c))} onChange={(v) => s.setSlice({ axis, c: Math.abs(v) < (hi - lo) / 180 ? 0 : +v.toPrecision(4) })} /></div></div>;
}
