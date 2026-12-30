import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { COLORS, MATERIALS } from '../gl/palette';
import type { ExpressionEntry, GraphKind } from '../types';
import type { Section, Stage } from '../gl/stage';
import { Btn, Dialog, Formula, Icon, Range, fmt, save } from './bits';
import { useProgress } from '../game/progress';
import { lineLength, meshArea, meshVolume, volumeUnder } from '../math/analysis';

const KIND: Record<GraphKind, string> = { empty: '', error: '', parameter: 'Slider', point: 'Point', parametric2d: 'Path in the plane', parametric3d: 'Path in space', parametricSurface: 'Surface from u and v', vectorField: 'Vector field', explicit2d: 'Curve', implicit2d: 'Curve', inequality2d: 'Flat region', explicit3d: 'Surface', implicit3d: 'Surface', inequality3d: 'Solid' };
const IDEAS = ['z = sin(x*y/2)', 'z = 3/(1+x^2+y^2)', '(x^2+y^2-4)^2 + z^2 = 1', '|x| + |y| + |z| <= 4', '(-y, x, 0)', '(4*sin(2t), 4*sin(3t), 4*cos(t))', 'z = x > 0 ? 1 : -1', 'x^2 + y^2 < 9'];

function Row({ e, stage }: { e: ExpressionEntry; stage: Stage | null }) {
  const s = useStore(), [text, setText] = useState(e.raw), t = useRef(0), sel = s.selected === e.id, input = useRef<HTMLInputElement>(null), track = useProgress((p) => p.track);
  useEffect(() => { if (document.activeElement !== input.current) setText(e.raw); }, [e.raw]);
  useEffect(() => { if (sel && !e.raw && matchMedia('(pointer: fine)').matches) input.current?.focus(); }, [sel, e.raw]);
  const send = (v: string) => { clearTimeout(t.current); if (v !== e.raw) { s.edit(e.id, v); const k = useStore.getState().entries.find((x) => x.id === e.id)?.parsed.kind; if (k && !['empty', 'error', 'parameter'].includes(k)) track('typed'); } };
  const p = e.parsed, bad = p.kind === 'error' || (p.kind === 'empty' && !!p.error), flat = ['explicit2d', 'implicit2d', 'inequality2d'].includes(p.kind), graph = !['empty', 'error', 'parameter'].includes(p.kind);
  const dom = (k: 'u' | 'v' | 't', d: [number, number]) => { const v = e.domain?.[k] ?? d; return <div className="dom" key={k}><i>{k}</i> from <input type="number" step="0.1" aria-label={`${k} from`} value={+v[0].toFixed(4)} onChange={(x) => s.domain(e.id, { [k]: [Number(x.target.value), v[1]] })} /> to <input type="number" step="0.1" aria-label={`${k} to`} value={+v[1].toFixed(4)} onChange={(x) => s.domain(e.id, { [k]: [v[0], Number(x.target.value)] })} /></div>; };
  return <li className={`row ${sel ? 'sel' : ''} ${e.visible ? '' : 'dim'}`} onFocus={() => s.select(e.id)} onPointerDown={() => s.select(e.id)}>
    <div className="line"><span className="chip" style={{ background: graph ? e.style.color : 'transparent', borderColor: graph ? 'transparent' : undefined }} aria-hidden="true" />
      <input ref={input} className="fin" value={text} aria-label="Formula" aria-invalid={bad} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Type a formula, like z = x*y" onChange={(x) => { const v = x.target.value; setText(v); clearTimeout(t.current); t.current = window.setTimeout(() => send(v), 160); }} onBlur={() => send(text)} onKeyDown={(x) => { if (x.key === 'Enter') { send(text); s.add(''); } }} />
      <Btn i={e.visible ? 'eye' : 'off'} label={e.visible ? 'Hide' : 'Show'} onClick={() => s.toggle(e.id)} /><Btn i="x" label="Remove" onClick={() => s.remove(e.id)} /></div>
    {bad && text.trim() && <p className="err">{p.error}</p>}
    {sel && graph && <div className="opts">
      <div className="mats" role="radiogroup" aria-label="Material">{MATERIALS.map((m) => <button key={m.id} type="button" role="radio" aria-checked={e.style.material === m.id} aria-label={m.name} title={m.note ? `${m.name}: ${m.note}` : m.name} className={`mat m-${m.id}`} style={{ '--c': e.style.color } as React.CSSProperties} onClick={() => { if (e.style.material !== m.id) track('material'); s.style(e.id, { material: m.id }); }} />)}</div>
      <p className="mname">{MATERIALS.find((m) => m.id === e.style.material)?.name}<span>{MATERIALS.find((m) => m.id === e.style.material)?.note ?? KIND[p.kind]}</span></p>
      <div className="cols">{COLORS.map((c) => <button key={c} type="button" className={c === e.style.color ? 'on' : ''} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => s.style(e.id, { color: c })} />)}</div>
      {p.kind === 'parametricSurface' && <>{dom('u', [0, 2 * Math.PI])}{dom('v', [0, 2 * Math.PI])}</>}{(p.kind === 'parametric3d' || p.kind === 'parametric2d') && dom('t', [-10, 10])}
      <div className="flags"><label><input type="checkbox" checked={e.style.lines} onChange={(x) => s.style(e.id, { lines: x.target.checked })} /> Contour lines</label>{flat && <label><input type="checkbox" checked={e.style.extrude} onChange={(x) => s.style(e.id, { extrude: x.target.checked })} /> Extend into 3D</label>}<button type="button" className="link" onClick={() => s.copy(e.id)}>Duplicate</button></div>
      <Facts id={e.id} stage={stage} />
    </div>}
  </li>;
}

function Facts({ id, stage }: { id: string; stage: Stage | null }) {
  const vars = useStore((s) => s.vars), L = useStore((s) => s.view.L), e = useStore((s) => s.entries.find((q) => q.id === id)), raw = e?.raw, kind = e?.parsed.kind, ball = e?.domain?.r, [f, set] = useState<[string, string][]>([]);
  useEffect(() => { const t = setTimeout(() => { const p = stage?.list.find((q) => q.id === id); if (!p?.mesh) return set([]); const o: [string, string][] = [], M = p.mesh, about = (v: number) => fmt(v, 1);
    if (p.flow) return set([]);
    if (p.curve) { const n = p.curve.reduce((q, l) => q + lineLength(l), 0); if (n) o.push(['Length', about(n)]); }
    else if (p.closed) o.push(['Volume', about(Math.abs(meshVolume(M)))], ['Skin', about(meshArea(M))]);
    else if (p.height || kind === 'parametricSurface') { o.push(['Area', about(meshArea(M) / 2)]); if (p.height) o.push(['Volume over z = 0', about(volumeUnder(p.height, L))]); }
    else { o.push(['Area', about(meshArea(M))]); let far = 0; for (const v of M.pos) far = Math.max(far, Math.abs(v)); if (far < L * 0.99 && !ball) o.push(['Encloses', about(Math.abs(meshVolume(M)))]); }
    set(o); }, 260); return () => clearTimeout(t); }, [id, stage, vars, L, raw, kind, ball]);
  if (!f.length) return null; return <dl className="facts">{f.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}<p>About, inside the frame, measured on the drawn shape.</p></dl>;
}

export function Sliders({ only }: { only?: string[] }) {
  const vars = useStore((s) => s.vars), setVar = useStore((s) => s.setVar), list = Object.values(vars).filter((v) => !only || only.includes(v.name)); if (!list.length) return null;
  return <div className="sliders">{list.map((v) => <div className="sl" key={v.name}><label htmlFor={`v-${v.name}`}><i>{v.name}</i></label><Range id={`v-${v.name}`} label={v.name} min={v.min} max={v.max} step={v.step} value={v.value} onChange={(x) => setVar(v.name, { value: x, animating: false })} /><input className="num" type="number" step={v.step} aria-label={`${v.name} value`} value={+v.value.toFixed(3)} onChange={(x) => { const y = Number(x.target.value); if (Number.isFinite(y)) setVar(v.name, { value: y, min: Math.min(v.min, y), max: Math.max(v.max, y) }); }} />{!only && <Btn i={v.animating ? 'pause' : 'play'} label={v.animating ? `Stop ${v.name}` : `Animate ${v.name}`} on={v.animating} onClick={() => setVar(v.name, { animating: !v.animating })} />}</div>)}</div>;
}

export function StudioPanel({ stage }: { stage: Stage | null }) {
  const s = useStore(), [menu, setMenu] = useState(false), file = useRef<HTMLInputElement>(null), toast = useProgress((p) => p.toast), track = useProgress((p) => p.track);
  const ideas = useMemo(() => IDEAS.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]), []);
  return <>
    <ul className="rows">{s.entries.map((e) => <Row key={e.id} e={e} stage={stage} />)}</ul>
    <div className="addline"><button type="button" className="add" onClick={() => s.add('')}><Icon n="plus" s={18} /> New formula</button><Btn i="undo" label="Undo" onClick={s.undo} disabled={!s.past.length} /><Btn i="share" label="Save and share" onClick={() => setMenu(true)} /></div>
    <Sliders />
    <div className="ideas"><p>Try one of these</p>{ideas.map((r) => <button key={r} type="button" onClick={() => { const only = s.entries.length === 1 && !s.entries[0].raw; if (only) s.edit(s.entries[0].id, r); else { s.entries.forEach((e) => { if (e.visible && e.parsed.kind !== 'parameter') s.toggle(e.id); }); s.add(r); } }}><Formula raw={r} /></button>)}</div>
    {menu && <Dialog title="Save and share" onClose={() => setMenu(false)}><div className="menu">
      <button type="button" onClick={async () => { const l = s.link(); try { await navigator.clipboard.writeText(l); toast({ kind: 'xp', title: 'Link copied', sub: 'It opens exactly this scene' }); } catch { history.replaceState(null, '', l); toast({ kind: 'xp', title: 'Link is in the address bar' }); } setMenu(false); }}><b>Copy a link</b><span>Anyone who opens it sees this scene</span></button>
      <button type="button" onClick={async () => { const b = await stage?.e.snapshot(); if (b) save(b, 'loci.png'); setMenu(false); }}><b>Save a picture</b><span>PNG, exactly as you see it</span></button>
      <button type="button" onClick={() => { const b = stage?.stl(); if (b) { save(b, 'loci.stl'); track('print'); } setMenu(false); }}><b>Export for 3D printing</b><span>STL, 80 mm wide</span></button>
      <button type="button" onClick={() => { save(new Blob([s.dump()], { type: 'application/json' }), 'loci-scene.json'); setMenu(false); }}><b>Save to a file</b><span>JSON, to open again later</span></button>
      <button type="button" onClick={() => file.current?.click()}><b>Open a file</b><span>Also reads scenes from the first version</span></button>
      <button type="button" onClick={() => { s.clear(); setMenu(false); }}><b>Start fresh</b><span>Undo brings everything back</span></button>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const ok = s.load(await f.text()); toast({ kind: 'xp', title: ok ? 'Scene opened' : 'That file is not a Loci scene' }); setMenu(false); } }} />
    </div></Dialog>}
  </>;
}

const VIEWS: [string, number, number][] = [['Corner', 0.53, 0.42], ['Front', 0, 0.02], ['Side', Math.PI / 2, 0.02], ['Top', 0, 1.5]];
export function Tools({ stage, sections, minimal }: { stage: Stage | null; sections: Section[]; minimal?: boolean }) {
  const s = useStore(), track = useProgress((p) => p.track), [open, setOpen] = useState(false), L = s.view.L;
  return <div className="tools">
    {s.slice && <CutPanel sections={sections} />}
    <div className="belt" role="toolbar" aria-label="Tools">
      <button type="button" className={s.tool === 'probe' ? 'on' : ''} aria-pressed={s.tool === 'probe'} onClick={() => s.setTool(s.tool === 'probe' ? 'look' : 'probe')}><Icon n="probe" /><span>Measure</span></button>
      <button type="button" className={s.tool === 'marble' ? 'on' : ''} aria-pressed={s.tool === 'marble'} onClick={() => { s.setTool(s.tool === 'marble' ? 'look' : 'marble'); stage?.marbles.clear(); }}><Icon n="marble" /><span>Marble</span></button>
      <button type="button" className={s.slice ? 'on' : ''} aria-pressed={!!s.slice} onClick={() => { s.setSlice(s.slice ? null : { axis: 'y', c: 0 }); if (!s.slice) track('cut'); }}><Icon n="cut" /><span>Cut</span></button>
      <button type="button" className={s.pins ? 'on' : ''} aria-pressed={s.pins} onClick={() => { s.setPins(!s.pins); if (!s.pins) track('peaks'); }}><Icon n="peak" /><span>Peaks</span></button>
      <button type="button" className={open ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(!open)}><Icon n="look" /><span>View</span></button>
    </div>
    {open && <div className="viewpop"><div className="seg">{VIEWS.map(([n, a, e]) => <button key={n} type="button" onClick={() => stage?.view(a, e)}>{n}</button>)}</div>
      {!minimal && <label className="rng">Reach <Range label="Reach of the axes" min={0} max={1} step={0.002} value={Math.log(L / 0.5) / Math.log(200)} onChange={(v) => { const x = 0.5 * 200 ** v; s.setView({ L: +x.toPrecision(2) }); }} /><output>±{fmt(L)}</output></label>}
      <div className="flags">{(['box', 'axes', 'labels'] as const).map((k) => <label key={k}><input type="checkbox" checked={s.view[k]} onChange={(e) => s.setView({ [k]: e.target.checked })} /> {{ box: 'Frame', axes: 'Axes', labels: 'Numbers' }[k]}</label>)}<label><input type="checkbox" checked={s.settings.spin} onChange={(e) => s.set({ spin: e.target.checked })} /> Turn slowly</label></div></div>}
  </div>;
}

function CutPanel({ sections }: { sections: Section[] }) {
  const s = useStore(), { axis, c } = s.slice!, L = s.view.L, other = (['x', 'y', 'z'] as const).filter((a) => a !== axis), X = (v: number) => 100 + v / L * 92, Y = (v: number) => 100 - v / L * 92;
  return <div className="cut"><svg viewBox="0 0 200 200" role="img" aria-label={`The cut at ${axis} = ${fmt(c)}, drawn flat`}><rect x="8" y="8" width="184" height="184" /><path className="ax" d="M8 100H192M100 8V192" />
    {sections.map((q, i) => { let d = ''; if (q.tris) for (let k = 0; k < q.tris.length; k += 6) d += `M${X(q.tris[k]).toFixed(1)} ${Y(q.tris[k + 1]).toFixed(1)}L${X(q.tris[k + 2]).toFixed(1)} ${Y(q.tris[k + 3]).toFixed(1)}L${X(q.tris[k + 4]).toFixed(1)} ${Y(q.tris[k + 5]).toFixed(1)}Z`; return <g key={i}>{d && <path d={d} fill={q.color} stroke={q.color} strokeWidth=".5" opacity=".3" />}{q.lines.map((l, j) => { let p = ''; for (let k = 0; k < l.length; k += 2) p += `${k ? 'L' : 'M'}${X(l[k]).toFixed(1)} ${Y(l[k + 1]).toFixed(1)}`; return <path key={j} d={p} fill="none" stroke={q.color} strokeWidth="2.4" strokeLinejoin="round" />; })}</g>; })}<text x="186" y="96">{other[0]}</text><text x="105" y="19">{other[1]}</text></svg>
    <div className="cutc"><div className="seg" role="radiogroup" aria-label="Cut across">{(['x', 'y', 'z'] as const).map((a) => <button key={a} type="button" role="radio" aria-checked={a === axis} className={a === axis ? 'on' : ''} onClick={() => s.setSlice({ axis: a, c: a === axis ? c : 0 })}><i>{a}</i></button>)}</div><output><i>{axis}</i> = {fmt(c)}</output><Range label={`Cut at ${axis}`} min={-L} max={L} step={L / 200} value={c} onChange={(v) => s.setSlice({ axis, c: Math.abs(v) < L / 90 ? 0 : v })} /></div></div>;
}
