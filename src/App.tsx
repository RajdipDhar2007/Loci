import { useCallback, useEffect, useRef, useState } from 'react';
import type { Graph, Probe, Section } from './gl/graph';
import { canRender } from './gl/can';
import { isLink, useStore } from './store';
import { Btn, Icon, fmt, usePhone } from './ui/bits';
import { List } from './ui/List';
import { GraphBar } from './ui/Tools';
import { Keypad } from './ui/Keypad';
import { Card, Examples, Lesson, Lessons } from './ui/Library';
import { Help, Share } from './ui/Menus';
import { exhibit, type Exhibit } from './data/gallery';
import { LESSONS } from './data/lessons';
import type { Critical } from './math/analysis';

type Dlg = 'examples' | 'lessons' | 'share' | 'help' | null;
const dark = matchMedia('(prefers-color-scheme: dark)');
const route = () => { const m = location.hash.match(/^#(example|gallery|lesson|learn)\/([\w-]+)/); return m ? { ex: /^e|^g/.test(m[1]) ? exhibit(m[2]) : undefined, le: /^l/.test(m[1]) && LESSONS.some((l) => l.id === m[2]) ? m[2] : null } : null; };

export default function App() {
  const box = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null), [graph, setGraph] = useState<Graph | null>(null), [fail, setFail] = useState(''), [ready, setReady] = useState(false), [gen, setGen] = useState(0), [dlg, setDlg] = useState<Dlg>(null), [probe, setProbe] = useState<Probe | null>(null), [sections, setSections] = useState<Section[]>([]), [pins, setPins] = useState<Critical[]>([]), [busy, setBusy] = useState(false), [card, setCard] = useState<Exhibit | null>(null), [lesson, setLesson] = useState<string | null>(null), [toast, setToast] = useState(''), [open, setOpen] = useState(true), [keys, setKeys] = useState(false);
  const phone = usePhone(), slice = useStore((s) => s.slice), pinsOn = useStore((s) => s.pins), cross = useStore((s) => s.cross), trace = useStore((s) => s.trace), marble = useStore((s) => s.marble), spin = useStore((s) => s.settings.spin), theme = useStore((s) => s.settings.theme), title = useStore((s) => s.title), s = useStore.getState, [sys, setSys] = useState(dark.matches), night = theme === 'dark' || (theme === 'auto' && sys), t = useRef(0);
  const say = useCallback((m: string, ms = 2600) => { setToast(m); clearTimeout(t.current); t.current = window.setTimeout(() => setToast(''), ms); }, []), look = useStore((q) => q.look);
  useEffect(() => { if (graph && look) { graph.look(look[0], look[1]); s().looked(); } }, [graph, look, s]);
  useEffect(() => { if (s().cut) { history.replaceState(null, '', location.pathname + location.search); say('This link is incomplete, so the shared graph cannot open. Ask for the link again.', 15000); } }, [s, say]);
  useEffect(() => { const f = () => setSys(dark.matches); dark.addEventListener('change', f); return () => dark.removeEventListener('change', f); }, []);

  useEffect(() => {
    let dead = false, g: Graph | null = null, off = () => {}; setReady(false); if (!canRender()) { setFail('This browser cannot draw 3D: WebGL 2 is off or missing. Formulas still give answers, and Examples shows every shape as a picture.'); setReady(true); return; }
    void Promise.all([import('./gl/graph'), document.fonts.load('600 40px "Instrument Sans Variable"').catch(() => null)]).then(([m]) => {
      if (dead || !box.current) return; try { g = new m.Graph(box.current, s().settings.quality); } catch { setFail('The 3D view could not start on this device. Closing other tabs often helps.'); setReady(true); return; }
      g.onProbe = setProbe; g.onSection = setSections; g.onPins = setPins; g.onBusy = setBusy; g.onWin = (w) => s().setWin(w); g.e.onTick((dt) => s().tick(dt)); const send = () => { const q = s(); g!.sync({ entries: q.entries, params: q.params, defs: q.defs, win: q.win, view: q.view }); }; send(); let was = s(); off = useStore.subscribe((q) => { if (q.entries !== was.entries || q.params !== was.params || q.win !== was.win || q.view !== was.view) send(); was = q; }); (window as unknown as { loci: unknown }).loci = { graph: g, store: useStore }; setGraph(g); setReady(true);
    }); return () => { dead = true; off(); setGraph(null); g?.dispose(); };
  }, [gen, s]);
  useEffect(() => { document.documentElement.dataset.theme = night ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', night ? '#151a26' : '#ffffff'); graph?.theme(night); }, [graph, night]);
  useEffect(() => graph?.setSlice(slice), [graph, slice]); useEffect(() => graph?.setPins(pinsOn), [graph, pinsOn]); useEffect(() => graph?.setCross(cross), [graph, cross]); useEffect(() => { if (graph) { graph.tool = marble ? 'marble' : trace ? 'trace' : 'look'; graph.clearProbe(); if (!marble) graph.clearMarbles(); } }, [graph, trace, marble]); useEffect(() => graph?.setSpin(spin), [graph, spin]);
  useEffect(() => { if (!graph) return; const f = () => { const r = panel.current?.getBoundingClientRect(), l = document.querySelector('.lesson')?.getBoundingClientRect(), q = l ?? r; graph.e.setInset(phone ? { b: q ? innerHeight - q.top : 0, t: 52 } : { l: open || lesson ? q?.right ?? 0 : 0, t: 52, b: 62 }); }; f(); const o = new ResizeObserver(f); if (panel.current) o.observe(panel.current); const q = document.querySelector('.lesson'); if (q) o.observe(q); addEventListener('resize', f); const k = setTimeout(f, 320); return () => { o.disconnect(); removeEventListener('resize', f); clearTimeout(k); }; }, [graph, phone, open, lesson, keys]);

  const example = useCallback((e: Exhibit) => { s().open({ raw: e.raw, L: e.L, domain: e.domain, style: { color: e.color, material: e.material, lines: !!e.lines }, title: e.name }); setCard(e); setDlg(null); setLesson(null); graph?.look(0.42, 1.12); }, [graph, s]);
  useEffect(() => { const f = () => { if (isLink(location.hash)) { location.reload(); return; } const r = route(); if (r?.ex) example(r.ex); if (r?.le) setLesson(r.le); }; if (route()) f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, [example]);
  useEffect(() => { const h = lesson ? `#lesson/${lesson}` : ''; if (isLink(location.hash) ? !!lesson : location.hash !== h) history.replaceState(null, '', h || location.pathname + location.search); }, [lesson, card]);
  /* a shared graph becomes yours as soon as you change it */
  useEffect(() => useStore.subscribe((q, p) => { if (q.past.length > p.past.length && isLink(location.hash)) history.replaceState(null, '', location.pathname + location.search); }), []);
  const leave = () => { setLesson(null); s().giveBack(); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, typing = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['range', 'checkbox'].includes((el as HTMLInputElement).type)); if (document.querySelector('.dialog')) return; const q = s(), key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) { if (key === 'z' || key === 'y') { e.preventDefault(); if (lesson) return; if (key === 'y' || e.shiftKey) q.redo(); else q.undo(); } else if (key === 's') { e.preventDefault(); setDlg('share'); } else if (key === 'o') { e.preventDefault(); setDlg('examples'); } return; }
      if (typing || e.altKey || !graph) return; const [a, p] = graph.e.angles; if (el.tagName === 'INPUT' && e.key.startsWith('Arrow')) return;
      if (e.key === 'ArrowLeft') graph.look(a - 0.22, p); else if (e.key === 'ArrowRight') graph.look(a + 0.22, p); else if (e.key === 'ArrowUp') graph.look(a, p - 0.18); else if (e.key === 'ArrowDown') graph.look(a, p + 0.18); else if (key === '+' || key === '=') graph.zoom(0.75); else if (key === '-' || key === '_') graph.zoom(1 / 0.75); else if (key === '0') { q.setWin({ x: [-5, 5], y: [-5, 5], z: [-5, 5] }); graph.look(0.42, 1.12); } else if (key === 'm' && !lesson) q.setMarble(!q.marble); else if (key === 'n') { setOpen(true); q.add(''); } else if (key === 'escape') { q.setSlice(null); q.setTrace(false); q.setMarble(false); } else return; e.preventDefault();
    }; addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [graph, lesson, s]);

  const count = (k: string) => pins.filter((p) => p.kind === k).length, note = pinsOn && !lesson ? (pins.length ? [['peak', 'peak'], ['valley', 'valley'], ['saddle', 'saddle point']].filter(([k]) => count(k)).map(([k, n]) => `${count(k)} ${n}${count(k) > 1 ? 's' : ''}`).join(', ') : 'No peaks, valleys or saddle points here') : trace && !probe ? 'Point at a surface to see its slope' : '';
  return <div className={`app ${phone ? 'phone' : ''} ${open ? 'open' : 'shut'} ${fail ? 'flat' : ''} ${keys ? 'keys' : ''}`}>
    <div className="stage" ref={box} role="img" aria-label="The 3D graph. Arrow keys turn it, plus and minus zoom." tabIndex={0}>{probe && <div className={`probe ${probe.sx > innerWidth - 240 ? 'lft' : ''}`} style={{ left: probe.sx, top: probe.sy, '--c': probe.color } as React.CSSProperties}><b>({probe.p.map((v) => fmt(v)).join(', ')})</b>{trace && probe.slope !== undefined && <><span>Steepest slope {fmt(probe.slope)}, {fmt(Math.atan(probe.slope) * 180 / Math.PI, 1)}°</span><span>Along x {fmt(probe.fx!)}, along y {fmt(probe.fy!)}</span></>}{trace && probe.slope === undefined && <span>Slope works on z = … surfaces</span>}</div>}</div>
    {fail && <p className="fail" role="alert">{fail}</p>}{!ready && <div className="wait" role="status">Starting the graph</div>}
    <header className="top"><div className="mark"><button type="button" className="wm" onClick={() => { if (lesson) leave(); setCard(null); }} aria-label="Loci">Loci</button><p className="by">A Rajdip Dhar Project</p></div>{!phone && <input className="title" aria-label="Name of this graph" placeholder="Untitled graph" value={title} maxLength={80} disabled={!!lesson} onChange={(e) => s().rename(e.target.value)} />}<span className="sp" />
      <button type="button" className="tb" onClick={() => setDlg('examples')}><Icon n="cube" s={19} /><span>Examples</span></button><button type="button" className="tb" onClick={() => setDlg('lessons')}><Icon n="book" s={19} /><span>Lessons</span></button><button type="button" className="tb pri" onClick={() => setDlg('share')}><Icon n="share" s={18} /><span>Share</span></button><Btn i={night ? 'sun' : 'moon'} label={night ? 'Light theme' : 'Dark theme'} onClick={() => s().set({ theme: night ? 'light' : 'dark' })} /><Btn i="help" label="Help and settings" onClick={() => setDlg('help')} /></header>
    {lesson ? <Lesson key={lesson} id={lesson} graph={graph} sections={sections} onExit={leave} onNext={setLesson} /> : <aside className="panel" ref={panel} aria-label="Formulas">{phone && <button type="button" className="grab" aria-expanded={open} aria-label={open ? 'Lower the list' : 'Raise the list'} onClick={() => setOpen(!open)}><i /></button>}<List graph={graph} keys={keys} setKeys={setKeys} onHide={phone ? undefined : () => setOpen(false)} onLibrary={() => setDlg('examples')} />{keys && <Keypad onClose={() => setKeys(false)} onAdd={() => s().add('')} />}</aside>}
    {!open && !phone && !lesson && <button type="button" className="reopen" aria-label="Show the list" title="Show the list" onClick={() => setOpen(true)}><Icon n="show" /></button>}
    {graph && !lesson && <GraphBar graph={graph} sections={sections} />}{card && !lesson && <Card e={card} onClose={() => setCard(null)} />}
    {(note || toast) && <p className="say" role="status">{toast || note}</p>}{busy && <i className="busy" aria-hidden="true" />}
    {dlg === 'examples' && <Examples onClose={() => setDlg(null)} onOpen={example} />}{dlg === 'lessons' && <Lessons onClose={() => setDlg(null)} onOpen={(id) => { setDlg(null); setCard(null); setLesson(id); }} />}{dlg === 'share' && <Share graph={graph} onClose={() => setDlg(null)} say={say} />}{dlg === 'help' && <Help onClose={() => setDlg(null)} onQuality={() => setGen((g) => g + 1)} />}
  </div>;
}
