import { useRef, useState } from 'react';
import { useStore, type Theme } from '../store';
import type { Graph } from '../gl/graph';
import { Dialog, Formula, save } from './bits';

export function Share({ graph, onClose, say }: { graph: Graph | null; onClose: () => void; say: (t: string) => void }) {
  const s = useStore(), file = useRef<HTMLInputElement>(null), name = (s.title.trim() || 'loci-graph').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'loci-graph', link = () => s.link(graph?.e.angles);
  return <Dialog title="Save and share" onClose={onClose}><label className="tname">Name <input value={s.title} maxLength={80} placeholder="Untitled graph" onChange={(e) => s.rename(e.target.value)} /></label><div className="menu">
    <button type="button" onClick={async () => { const l = link(); try { await navigator.clipboard.writeText(l); say('Link copied'); } catch { history.replaceState(null, '', l); say('The link is in the address bar'); } onClose(); }}><b>Copy a link</b><span>Opens this graph for anyone, seen from the same side</span></button>
    {'share' in navigator && <button type="button" onClick={() => { navigator.share({ title: s.title.trim() || 'Loci graph', url: link() }).then(onClose, (e: Error) => { if (e.name !== 'AbortError') say('Sharing did not work here. Copy the link instead.'); }); }}><b>Send to an app</b><span>Messages, mail and more</span></button>}
    <button type="button" disabled={!graph} onClick={async () => { const b = await graph?.e.snapshot(); if (b) save(b, `${name}.png`); onClose(); }}><b>Save a picture</b><span>PNG, exactly as you see it</span></button>
    <button type="button" disabled={!graph} onClick={() => { const b = graph?.stl(); if (b) save(b, `${name}.stl`); else say('There is nothing to export yet'); onClose(); }}><b>Export for 3D printing</b><span>STL, 80 mm wide</span></button>
    <button type="button" onClick={() => { save(new Blob([s.dump(graph?.e.angles)], { type: 'application/json' }), `${name}.json`); onClose(); }}><b>Save to a file</b><span>JSON, to open again later</span></button>
    <button type="button" onClick={() => file.current?.click()}><b>Open a file</b><span>Also reads files from older versions</span></button>
    <button type="button" onClick={() => { s.clear(); onClose(); }}><b>New graph</b><span>Undo brings this one back</span></button>
    <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { say(s.load(await f.text()) ? 'Graph opened' : 'That file is not a Loci graph'); onClose(); } }} /></div></Dialog>;
}

const TYPES: [string, string[]][] = [
  ['Surfaces', ['z = x^2 - y^2', 'x^2 + y^2 + z^2 = 9', 'r = 2 + sin(3θ)', 'ρ = 3 + sin(5θ)*sin(4φ)', '(cos(u)*(3+cos(v)), sin(u)*(3+cos(v)), sin(v))']],
  ['Solids', ['x^2 + y^2 < 4', '1 < x^2 + y^2 + z^2 < 9 {x > 0}', 'sphere((1, 0, 0), 2)']],
  ['Curves and points', ['y = x^2', '(cos(t), sin(t), t/5)', '(1, 2, 3)', '(0,0,0), (1,2,1), (3,1,2)', 'segment((0,0,0), (1,2,3))', 'vector((0,0,0), (1,2,3))']],
  ['Fields', ['(-y, x, 0)']],
  ['Only a part', ['z = x*y {x^2 + y^2 < 9}', '(u, v, u*v) {u + v > 0}']],
  ['Your own functions', ['f(x, y) = sin(x) + y^2/4', 'z = f(x, y) + 1', 'b = 2a']],
  ['Calculus', ['z = d/dx(x^3*y)', 'z = int(t^2, t, 0, x)', 'z = sum(sin(n*x)/n, n, 1, 5)']],
  ['Answers', ['sqrt(2) + 5!']],
];
const KEYS: [string, string][] = [['Drag', 'Turn'], ['Scroll or pinch', 'Zoom'], ['Shift + drag, right drag or two fingers', 'Move'], ['Alt + scroll', 'Stretch z only'], ['Double click', 'Zoom in there'], ['Arrow keys', 'Turn'], ['+ and −', 'Zoom'], ['0', 'Back to the start'], ['M', 'Marbles'], ['Enter', 'Next formula'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo']];
export function Help({ onClose, onQuality }: { onClose: () => void; onQuality: () => void }) {
  const s = useStore(), [tab, setTab] = useState<'type' | 'keys' | 'set'>('type');
  return <Dialog title="Help and settings" wide onClose={onClose}><div className="seg big" role="tablist">{([['type', 'What you can type'], ['keys', 'Moving around'], ['set', 'Settings']] as const).map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'type' && <div className="types"><p className="lead">Press any line to add it to your graph.</p>{TYPES.map(([n, l]) => <section key={n}><h3>{n}</h3>{l.map((r) => <button key={r} type="button" onClick={() => { const e = s.entries, b = e[e.length - 1]; if (b?.type === 'expr' && !b.raw) s.edit(b.id, r); else s.add(r); onClose(); }}><code>{r}</code><Formula raw={r} /></button>)}</section>)}<p className="fine">log is base 10 and ln is natural. For arcsine, type asin(x). For a times sin(x), type a*sin(x). r and θ are cylinder coordinates, ρ and φ are ball coordinates with φ measured from the z axis. Slopes and integrals are worked out numerically, to about eight digits.</p></div>}
    {tab === 'keys' && <dl className="klist">{KEYS.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
    {tab === 'set' && <div className="sets"><h3>Theme</h3><div className="seg">{(['light', 'dark', 'auto'] as Theme[]).map((t) => <button key={t} type="button" className={s.settings.theme === t ? 'on' : ''} aria-pressed={s.settings.theme === t} onClick={() => s.set({ theme: t })}>{{ light: 'Light', dark: 'Dark', auto: 'Same as device' }[t]}</button>)}</div>
      <h3>Picture quality</h3><div className="seg">{(['auto', 'low', 'medium', 'high'] as const).map((t) => <button key={t} type="button" className={s.settings.quality === t ? 'on' : ''} aria-pressed={s.settings.quality === t} onClick={() => { s.set({ quality: t }); onQuality(); }}>{{ auto: 'Automatic', low: 'Light', medium: 'Good', high: 'Best' }[t]}</button>)}</div>
      <p className="fine">Loci keeps your graph on this device only. It works offline after the first visit. Areas, volumes and lengths are measured on the drawn shape, so they are close estimates.</p><p className="fine">Made by Rajdip Dhar with three.js, math.js and KaTeX. The <a href="https://github.com/RajdipDhar2007/Loci" target="_blank" rel="noreferrer">code is on GitHub</a>.</p></div>}</Dialog>;
}
