import { useEffect, useMemo, useState } from 'react';
import { LESSONS, type Task } from '../data/lessons';
import { useProgress } from '../game/progress';
import { useStore } from '../store';
import { play } from '../game/sound';
import { Icon } from './bits';
import { Sliders } from './Studio';
import type { Stage } from '../gl/stage';

export function Learn({ open, setOpen, stage, drops }: { open: string | null; setOpen: (id: string | null) => void; stage: Stage | null; drops: number }) {
  const done = useProgress((p) => p.d.lessons), les = LESSONS.find((l) => l.id === open);
  if (les) return <Lesson key={les.id} id={les.id} stage={stage} drops={drops} onExit={() => setOpen(null)} onNext={(id) => setOpen(id)} />;
  return <div className="learn"><p className="lead">Eight short lessons. You do the maths with your hands.</p><ol>{LESSONS.map((l) => <li key={l.id}><button type="button" className="les" onClick={() => setOpen(l.id)}><b>{l.name}</b><span>{l.blurb}, {l.minutes} min</span>{done.includes(l.id) ? <i className="ok" aria-label="Finished"><Icon n="check" s={16} /></i> : <Icon n="next" s={18} />}</button></li>)}</ol></div>;
}

function Lesson({ id, stage, drops, onExit, onNext }: { id: string; stage: Stage | null; drops: number; onExit: () => void; onNext: (id: string) => void }) {
  const les = LESSONS.find((l) => l.id === id)!, [i, setI] = useState(0), [ok, setOk] = useState(false), [wrong, setWrong] = useState<number[]>([]), [d0, setD0] = useState(drops), step = les.steps[i], t: Task = step.task, vars = useStore((s) => s.vars), slice = useStore((s) => s.slice), last = i === les.steps.length - 1, track = useProgress((p) => p.track), mark = useProgress((p) => p.mark);
  useEffect(() => { useStore.getState().show(step.scene); stage?.marbles.clear(); if (t.kind === 'marble') useStore.getState().setTool('marble'); const [a, e] = step.scene.cam ?? [0.53, 0.42]; stage?.view(a, e); setOk(t.kind === 'read'); setWrong([]); }, [step, stage, t.kind]);
  const met = useMemo(() => (t.kind === 'set' ? Math.abs((vars[t.name]?.value ?? 1e9) - t.to) <= t.tol : t.kind === 'slice' ? !!slice && slice.axis === t.axis && Math.abs(slice.c - t.to) <= t.tol : t.kind === 'marble' ? drops > d0 : false), [t, vars, slice, drops, d0]);
  useEffect(() => { if (met && !ok) { setOk(true); play('right'); } }, [met, ok]);
  const next = () => { if (!last) { setD0(drops); setI(i + 1); return; } if (!useProgress.getState().d.lessons.includes(id)) mark((d) => ({ ...d, lessons: [...d.lessons, id] })); track('lesson'); play('win'); const n = LESSONS[LESSONS.indexOf(les) + 1]; if (n) onNext(n.id); else onExit(); };
  return <div className="lesson"><div className="pnav"><button type="button" className="link" onClick={onExit}><Icon n="back" s={16} /> Lessons</button><span>{les.name}</span></div>
    <div className="dots" role="progressbar" aria-valuemin={1} aria-valuemax={les.steps.length} aria-valuenow={i + 1} aria-label="Lesson progress">{les.steps.map((_, k) => <i key={k} className={k < i ? 'was' : k === i ? 'now' : ''} />)}</div>
    <h2>{step.title}</h2><p>{step.text}</p>{t.kind !== 'read' && <p className="ask">{t.ask}</p>}{t.kind === 'set' && <Sliders only={[t.name]} />}
    {t.kind === 'ask' && <div className="opts2">{t.options.map((o, k) => <button key={o} type="button" disabled={ok || wrong.includes(k)} className={ok && k === t.right ? 'right' : wrong.includes(k) ? 'wrong' : ''} onClick={() => { if (k === t.right) { setOk(true); play('right'); } else { setWrong([...wrong, k]); play('wrong'); } }}>{o}</button>)}</div>}
    <div aria-live="polite">{ok && t.kind !== 'read' && <p className="yes">{t.done}</p>}{!ok && wrong.length > 0 && <p className="no">Not that one. Turn the shape and look again.</p>}</div>
    <div className="foot">{i > 0 && <button type="button" className="ghostb" onClick={() => setI(i - 1)}>Back</button>}<button type="button" className="cta" disabled={!ok} onClick={next}>{last ? 'Finish lesson' : 'Continue'}</button></div></div>;
}
