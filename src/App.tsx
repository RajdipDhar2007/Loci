import { useCallback, useEffect, useRef, useState } from 'react';
import type { Section, Stage, Probe } from './gl/stage';
import { canRender } from './gl/can';
import { useStore, values, type Mode } from './store';
import { level, useProgress } from './game/progress';
import { play, setSound } from './game/sound';
import { Btn, Icon, fmt, usePhone } from './ui/bits';
import { StudioPanel, Tools } from './ui/Studio';
import { Gallery } from './ui/Gallery';
import { Learn } from './ui/Learn';
import { Play, type Game } from './ui/Play';
import { Progress, Ring, Settings, Toasts } from './ui/Me';
import type { Critical } from './math/analysis';

const TABS: [Mode, string, string][] = [['studio', 'Studio', 'cube'], ['gallery', 'Gallery', 'eye'], ['learn', 'Learn', 'help'], ['play', 'Play', 'marble']];
const route = () => { const m = location.hash.match(/^#(gallery|learn|play)(?:\/([\w-]+))?/); return m ? { mode: m[1] as Mode, id: m[2] ?? null } : null; };
const first = route();

export default function App() {
  const box = useRef<HTMLDivElement>(null), [stage, setStage] = useState<Stage | null>(null), [fail, setFail] = useState(''), [ready, setReady] = useState(false), [gen, setGen] = useState(0);
  const [probe, setProbe] = useState<Probe | null>(null), [sections, setSections] = useState<Section[]>([]), [pins, setPins] = useState<Critical[]>([]), [drops, setDrops] = useState(0), [dlg, setDlg] = useState<'me' | 'set' | null>(null), [open, setOpen] = useState<string | null>(first?.mode === 'gallery' ? first.id : null), [lesson, setLesson] = useState<string | null>(first?.mode === 'learn' ? first.id : null), [game, setGame] = useState<Game>(first?.mode === 'play' ? first.id as Game : null), [tall, setTall] = useState(true);
  const s = useStore(), { entries, vars, view, mode, slice, tool } = s, xp = useProgress((p) => p.d.xp), hints = useProgress((p) => p.d.hints), mark = useProgress((p) => p.mark), track = useProgress((p) => p.track), phone = usePhone(), panel = useRef<HTMLElement>(null);

  useEffect(() => { if (first) useStore.getState().go(first.mode); setSound(useStore.getState().settings.sound); }, []);
  /* the 3D part arrives separately so the page itself opens at once */
  useEffect(() => {
    let dead = false, st: Stage | null = null; setReady(false);
    if (!canRender()) { setFail('This browser cannot draw 3D (WebGL 2 is off or missing). The gallery still shows every shape as a picture with its story, but lessons and games need 3D.'); setReady(true); return; }
    void Promise.all([import('./gl/stage'), document.fonts.load('600 40px "Instrument Sans Variable"').catch(() => null)]).then(async ([m]) => {
      if (dead || !box.current) return;
      try { st = new m.Stage(box.current, useStore.getState().settings.quality); await st.setHour(useStore.getState().settings.hour); } catch { setFail('The 3D view could not start on this device. Closing other tabs often helps.'); setReady(true); return; }
      if (dead) { st.dispose(); return; }
      st.onProbe = setProbe; st.onSection = setSections; st.onPins = setPins; st.onDrop = () => { setDrops((n) => n + 1); play('drop'); useProgress.getState().track('drop'); }; st.e.onTick((dt) => useStore.getState().tick(dt)); (window as unknown as { loci: unknown }).loci = { stage: st, store: useStore, progress: useProgress }; setStage(st); setTimeout(() => { if (!dead) setReady(true); }, 250);
    }); return () => { dead = true; setStage(null); st?.dispose(); };
  }, [gen]);

  /* rough while a dial moves, fine as soon as it rests */
  const lastVars = useRef(vars), rest = useRef(0);
  useEffect(() => { if (!stage) return; const moved = lastVars.current !== vars && Object.keys(vars).length > 0; lastVars.current = vars; clearTimeout(rest.current); stage.setGraph(entries, values(vars), view.L, moved); if (moved) rest.current = window.setTimeout(() => stage.setGraph(useStore.getState().entries, values(useStore.getState().vars), useStore.getState().view.L), 170); }, [stage, entries, vars, view.L]);
  useEffect(() => stage?.setFrame({ box: view.box, axes: view.axes, labels: view.labels }), [stage, view.box, view.axes, view.labels]);
  useEffect(() => stage?.setSlice(slice), [stage, slice]);
  useEffect(() => stage?.setPins(s.pins), [stage, s.pins]);
  useEffect(() => { if (stage) stage.tool = tool; }, [stage, tool]);
  useEffect(() => { document.documentElement.dataset.hour = s.settings.hour; document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.settings.hour === 'day' ? '#f3ede1' : '#171d2b'); void stage?.setHour(s.settings.hour); }, [stage, s.settings.hour]);
  const busy = !!lesson || !!game; useEffect(() => { if (stage) stage.e.controls.autoRotate = s.settings.spin && !busy && tool === 'look' && !matchMedia('(prefers-reduced-motion: reduce)').matches; }, [stage, s.settings.spin, busy, tool, mode, open]);
  useEffect(() => { if (!stage || !panel.current) return; const f = () => { const r = panel.current!.getBoundingClientRect(); stage.e.setInset(phone ? { b: innerHeight - r.top, t: 56 } : { l: r.right, t: 60, b: 70 }); }; f(); const o = new ResizeObserver(f); o.observe(panel.current); addEventListener('resize', f); const t = setTimeout(f, 380); return () => { o.disconnect(); removeEventListener('resize', f); clearTimeout(t); }; }, [stage, phone, tall, mode]);

  const go = useCallback((m: Mode) => { setOpen(null); setLesson(null); setGame(null); useStore.getState().go(m); setTall(true); panel.current?.querySelector('.scroll')?.scrollTo(0, 0); }, []);
  const fly = useCallback(() => stage?.view(0.53, 0.42), [stage]);
  useEffect(() => { const id = mode === 'gallery' ? open : mode === 'learn' ? lesson : mode === 'play' ? game : null; const h = mode === 'studio' ? '' : `#${mode}${id ? `/${id}` : ''}`; if (location.hash !== h && !(mode === 'studio' && location.hash.startsWith('#g='))) history.replaceState(null, '', h || location.pathname + location.search); }, [mode, open, lesson, game]);
  useEffect(() => { const f = () => { if (location.hash.startsWith('#g=')) location.reload(); const r = route(); if (r) { setTall(true); useStore.getState().go(r.mode); setOpen(r.mode === 'gallery' ? r.id : null); setLesson(r.mode === 'learn' ? r.id : null); setGame(r.mode === 'play' ? r.id as Game : null); } }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, typing = /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !['range', 'checkbox'].includes((el as HTMLInputElement).type)); if (typing || document.querySelector('.dialog')) return; const S = useStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); S.undo(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
      const c = stage?.e, key = e.key.toLowerCase();
      if (key === 'n') { e.preventDefault(); if (S.mode !== 'studio') go('studio'); S.add(''); } else if ('1234'.includes(key)) go(TABS[+key - 1][0]); else if (key === 'g') S.setView({ box: !S.view.box }); else if (key === 'r') stage?.view(0.53, 0.42); else if (key === 't') stage?.view(0, 1.5); else if (key === 'm') S.setTool(S.tool === 'marble' ? 'look' : 'marble'); else if (key === 'c') { S.setSlice(S.slice ? null : { axis: 'y', c: 0 }); if (!S.slice) track('cut'); } else if (key === 'p') { S.setPins(!S.pins); if (!S.pins) track('peaks'); } else if (key === 'escape') { S.setTool('look'); S.setSlice(null); }
      else if (c && el.tagName !== 'INPUT' && (e.key.startsWith('Arrow') || '+=-_'.includes(e.key))) { e.preventDefault(); const p = c.camera.position.clone().sub(c.controls.target), r = p.length(); let th = Math.atan2(p.x, p.z), el2 = Math.asin(p.y / r), d = r; if (e.key === 'ArrowLeft') th -= 0.16; if (e.key === 'ArrowRight') th += 0.16; if (e.key === 'ArrowUp') el2 = Math.min(1.5, el2 + 0.12); if (e.key === 'ArrowDown') el2 = Math.max(-0.12, el2 - 0.12); if ('+='.includes(e.key)) d = Math.max(5, r * 0.88); if ('-_'.includes(e.key)) d = Math.min(23, r * 1.13); p.set(Math.sin(th) * Math.cos(el2), Math.sin(el2), Math.cos(th) * Math.cos(el2)).multiplyScalar(d).add(c.controls.target); c.fly(p, c.controls.target.clone(), 0.3); }
    }; addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [stage, go, track]);

  const hello = !hints.includes('hi') && mode === 'studio' && !first && !location.hash.startsWith('#g='), bye = () => mark((d) => ({ ...d, hints: [...d.hints, 'hi'] })), lv = level(xp);
  const say = tool === 'marble' ? (drops ? null : 'Tap the surface to drop a marble') : s.pins && pins.length ? `${pins.filter((p) => p.kind === 'peak').length} peaks, ${pins.filter((p) => p.kind === 'valley').length} valleys, ${pins.filter((p) => p.kind === 'saddle').length} saddles in view` : s.pins ? 'No peaks, valleys or saddles here' : tool === 'probe' && !probe ? 'Point at the surface to measure it' : null;
  const showTools = !(mode === 'play' && game) && !(mode === 'learn' && lesson && !slice), guest = mode !== 'studio';
  return <div className={`app ${phone ? 'phone' : ''} ${tall ? 'tall' : 'short'} ${stage && !fail ? '' : 'flat'}`}>
    <div className="stage" ref={box} role="img" aria-label="3D view of the current formula. Use the arrow keys to walk around it." tabIndex={0} />
    {!ready && <div className="wait"><div className="wm">Loci</div><i /></div>}{fail && <p className="fail" role="alert">{fail}</p>}
    <header className="top"><button type="button" className="wm" onClick={() => go('studio')} aria-label="Loci, go to the studio">Loci</button>
      <nav aria-label="Main">{TABS.map(([m, n, i]) => <button key={m} type="button" aria-current={mode === m ? 'page' : undefined} onClick={() => go(m)}><Icon n={i} s={20} /><span>{n}</span></button>)}</nav>
      <div className="tr"><button type="button" className="hour" aria-label={s.settings.hour === 'day' ? 'Switch to evening' : 'Switch to day'} title={s.settings.hour === 'day' ? 'Evening' : 'Day'} onClick={() => s.set({ hour: s.settings.hour === 'day' ? 'evening' : 'day' })}><i /></button><Btn i="gear" label="Settings and help" onClick={() => setDlg('set')} /><button type="button" className="mebtn" onClick={() => setDlg('me')} aria-label={`Your progress: ${lv.name}`}><Ring /><span>{lv.name}</span></button></div></header>
    <aside className={`panel m-${mode}`} ref={panel} aria-label={TABS.find((t) => t[0] === mode)![1]}>{phone && <button type="button" className="grab" aria-expanded={tall} aria-label={tall ? 'Lower the panel' : 'Raise the panel'} onClick={() => setTall(!tall)}><i /></button>}<div className="scroll">
      {hello && <div className="hello"><h1>Every formula is a sculpture.</h1><p>Type one and it appears on the plinth. Walk around it, cut it open, roll marbles over it.</p><div><button type="button" className="cta" onClick={() => { bye(); go('learn'); setLesson('third'); }}>Show me, 3 min</button><button type="button" className="ghostb" onClick={bye}>I&rsquo;ll explore</button></div></div>}
      {mode === 'studio' ? <StudioPanel stage={stage} /> : mode === 'gallery' ? <Gallery open={open} setOpen={setOpen} fly={fly} /> : mode === 'learn' ? <Learn open={lesson} setOpen={setLesson} stage={stage} drops={drops} /> : <Play stage={stage} game={game} setGame={setGame} />}
    </div></aside>
    {showTools && stage && <Tools stage={stage} sections={sections} minimal={guest} />}
    {say && <p className="say" role="status">{say}</p>}
    {probe && !(mode === 'play') && <div className={`probe ${probe.sx > innerWidth - 230 ? 'lft' : ''}`} style={{ left: probe.sx, top: probe.sy }}><b>({fmt(probe.x)}, {fmt(probe.y)}, {fmt(probe.z)})</b>{tool === 'probe' && probe.slope !== undefined && <><span>Slope {fmt(probe.slope)}, {fmt(Math.atan(probe.slope) * 180 / Math.PI, 0)}°</span><span>Along x {fmt(probe.fx!)}, along y {fmt(probe.fy!)}</span><span>{Math.abs(probe.gauss!) < 0.002 ? 'Flat in one direction' : probe.gauss! > 0 ? 'Bends like a dome' : 'Bends like a saddle'}</span></>}</div>}
    {dlg === 'me' && <Progress onClose={() => setDlg(null)} />}{dlg === 'set' && <Settings onClose={() => setDlg(null)} onQuality={() => setGen((g) => g + 1)} />}<Toasts />
  </div>;
}
