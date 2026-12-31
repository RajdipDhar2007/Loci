import { useEffect, useMemo, useState } from 'react';
import { EXHIBITS, ROOMS, type Exhibit } from '../data/gallery';
import { LESSONS, type Task } from '../data/lessons';
import { useStore } from '../store';
import type { Graph } from '../gl/graph';
import { CutPanel } from './Tools';
import { Btn, Dialog, Formula, Icon, Range, fmt } from './bits';
import type { Section } from '../gl/graph';

const thumb = (id: string) => `${import.meta.env.BASE_URL}thumbs/${id}.webp`;
export function Examples({ onClose, onOpen }: { onClose: () => void; onOpen: (e: Exhibit) => void }) {
  const [q, setQ] = useState(''), list = useMemo(() => EXHIBITS.filter((x) => `${x.name} ${x.fact} ${x.where} ${x.room} ${x.raw}`.toLowerCase().includes(q.trim().toLowerCase())), [q]);
  return <Dialog title="Examples" wide onClose={onClose}><input className="search" type="search" placeholder={`Search ${EXHIBITS.length} shapes`} aria-label="Search shapes" value={q} onChange={(x) => setQ(x.target.value)} />
    {ROOMS.map((r) => { const l = list.filter((x) => x.room === r); return l.length ? <section key={r}><h3>{r}</h3><div className="grid">{l.map((x) => <button key={x.id} type="button" className="ex" onClick={() => onOpen(x)}><img src={thumb(x.id)} alt="" width={148} height={148} loading="lazy" /><span>{x.name}</span></button>)}</div></section> : null; })}{!list.length && <p className="none">Nothing here by that name.</p>}</Dialog>;
}
export function Card({ e, onClose }: { e: Exhibit; onClose: () => void }) { return <aside className="card" aria-label={e.name}><header><h2>{e.name}</h2><Btn i="x" label="Close" onClick={onClose} /></header><p>{e.fact}</p><p className="where">{e.where}</p></aside>; }

export function Lessons({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const done = useStore((s) => s.settings.done);
  return <Dialog title="Lessons" onClose={onClose}><p className="lead">Eight short lessons on the real graph. Your own work waits and comes back untouched.</p><ol className="lessons">{LESSONS.map((l, i) => <li key={l.id}><button type="button" onClick={() => onOpen(l.id)}><i>{i + 1}</i><b>{l.name}</b><span>{l.blurb}, {l.minutes} min</span>{done.includes(l.id) ? <em aria-label="Finished"><Icon n="check" s={16} /></em> : <Icon n="next" s={18} />}</button></li>)}</ol></Dialog>;
}

export function Lesson({ id, graph, sections, onExit, onNext }: { id: string; graph: Graph | null; sections: Section[]; onExit: () => void; onNext: (id: string) => void }) {
  const les = LESSONS.find((l) => l.id === id)!, [i, setI] = useState(0), [ok, setOk] = useState(false), [wrong, setWrong] = useState<number[]>([]), step = les.steps[i], t: Task = step.task, entries = useStore((s) => s.entries), slice = useStore((s) => s.slice), last = i === les.steps.length - 1, s = useStore.getState;
  useEffect(() => { s().show(step.scene); const [a, e] = step.scene.cam ?? [0.53, 0.42]; graph?.look(a, Math.PI / 2 - e); setOk(t.kind === 'read'); setWrong([]); }, [step, graph, t.kind, s]);
  const dial = t.kind === 'set' ? entries.find((e) => e.parsed.name === t.name) : undefined, met = t.kind === 'set' ? Math.abs((dial?.parsed.paramValue ?? 1e9) - t.to) <= t.tol : t.kind === 'slice' ? !!slice && slice.axis === t.axis && Math.abs(slice.c - t.to) <= t.tol : false; useEffect(() => { if (met) setOk(true); }, [met]);
  const next = () => { if (!last) { setI(i + 1); return; } const d = s().settings.done; if (!d.includes(id)) s().set({ done: [...d, id] }); const n = LESSONS[LESSONS.indexOf(les) + 1]; if (n) onNext(n.id); else onExit(); };
  return <div className="lesson"><header><b>{les.name}</b><Btn i="x" label="Leave the lesson" onClick={onExit} /></header>
    <div className="dots" role="progressbar" aria-valuemin={1} aria-valuemax={les.steps.length} aria-valuenow={i + 1} aria-label="Lesson progress">{les.steps.map((_, k) => <i key={k} className={k < i ? 'was' : k === i ? 'now' : ''} />)}</div>
    <h2>{step.title}</h2><div className="lfx">{step.scene.ex.map((e) => <Formula key={e.raw} raw={e.raw} />)}</div><p>{step.text}</p>{t.kind !== 'read' && <p className="ask">{t.ask}</p>}
    {dial?.slider && <div className="ls"><i>{dial.parsed.name}</i><Range label={dial.parsed.name!} min={dial.slider.min} max={dial.slider.max} step={0.01} value={dial.parsed.paramValue!} onChange={(v) => s().slide(dial.id, v)} /><output>{fmt(dial.parsed.paramValue!, 2)}</output></div>}
    {slice && <CutPanel sections={sections} />}
    {t.kind === 'ask' && <div className="opts2">{t.options.map((o, k) => <button key={o} type="button" disabled={ok || wrong.includes(k)} className={ok && k === t.right ? 'right' : wrong.includes(k) ? 'wrong' : ''} onClick={() => { if (k === t.right) setOk(true); else setWrong([...wrong, k]); }}>{o}</button>)}</div>}
    <div aria-live="polite">{ok && t.kind !== 'read' && <p className="yes">{t.done}</p>}{!ok && wrong.length > 0 && <p className="no">Not that one. Turn the graph and look again.</p>}</div>
    <div className="foot">{i > 0 && <button type="button" className="ghostb" onClick={() => setI(i - 1)}>Back</button>}<button type="button" className="cta" disabled={!ok} onClick={next}>{last ? 'Finish lesson' : 'Continue'}</button></div></div>;
}
