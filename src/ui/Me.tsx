import { useState } from 'react';
import { BADGES, RANKS, level, questById, useProgress } from '../game/progress';
import { EXHIBITS } from '../data/gallery';
import { LESSONS } from '../data/lessons';
import { MARBLE, MATCH } from '../data/levels';
import { useStore } from '../store';
import { setSound } from '../game/sound';
import { Dialog, Icon } from './bits';

export function Ring({ size = 40 }: { size?: number }) { const l = level(useProgress((p) => p.d.xp)); const r = size / 2 - 3, c = 2 * Math.PI * r; return <svg width={size} height={size} className="ring" aria-hidden="true"><circle cx={size / 2} cy={size / 2} r={r} /><circle className="p" cx={size / 2} cy={size / 2} r={r} strokeDasharray={`${c * l.part} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /><text x="50%" y="50%" dy=".36em" textAnchor="middle" fontSize={size * 0.38}>{l.l + 1}</text></svg>; }
export function Progress({ onClose }: { onClose: () => void }) {
  const d = useProgress((p) => p.d), l = level(d.xp), bars: [string, number, number][] = [['Shapes discovered', d.seen.length, EXHIBITS.length], ['Lessons', d.lessons.length, LESSONS.length], ['Marble runs', Object.keys(d.marble).length, MARBLE.length], ['Shapes matched', MATCH.filter((m) => d.match[m.id]).length, MATCH.length]];
  return <Dialog title="Your progress" onClose={onClose} wide><div className="me"><div className="rank"><Ring size={84} /><div><b>{l.name}</b><span>{l.to ? `${l.to - d.xp} points to ${RANKS[l.l + 1]}` : 'The highest rank there is'}</span></div></div>
    <section><h3>Today</h3><ul className="quests">{d.day.ids.map((id) => { const q = questById(id), n = d.day.n[id] ?? 0, ok = d.day.done.includes(id); return <li key={id} className={ok ? 'ok' : ''}><i>{ok && <Icon n="check" s={15} />}</i><span>{q.text}</span><em>{ok ? '+30' : q.n > 1 ? `${n} of ${q.n}` : ''}</em></li>; })}</ul><p className="small">Three small ideas a day. Skip any day you like, nothing is lost.</p></section>
    <section className="bars">{bars.map(([n, a, b]) => <div key={n}><span>{n}</span><em>{a} of {b}</em><i><u style={{ width: `${a / b * 100}%` }} /></i></div>)}</section>
    <section><h3>Medals</h3><ul className="medals">{BADGES.map((b) => <li key={b.id} className={d.badges.includes(b.id) ? 'got' : ''}><i><Icon n={d.badges.includes(b.id) ? 'star' : 'lock'} s={20} /></i><b>{b.name}</b><span>{b.how}</span></li>)}</ul></section></div></Dialog>;
}
export function Settings({ onClose, onQuality }: { onClose: () => void; onQuality: () => void }) {
  const s = useStore((x) => x.settings), set = useStore((x) => x.set), [sure, setSure] = useState(false);
  return <Dialog title="Settings" onClose={onClose}><div className="sets">
    <div><b>Time of day</b><div className="seg">{(['day', 'evening'] as const).map((h) => <button key={h} type="button" className={s.hour === h ? 'on' : ''} aria-pressed={s.hour === h} onClick={() => set({ hour: h })}>{h === 'day' ? 'Day' : 'Evening'}</button>)}</div></div>
    <div><b>Picture quality</b><div className="seg">{(['auto', 'low', 'medium', 'high'] as const).map((q) => <button key={q} type="button" className={s.quality === q ? 'on' : ''} aria-pressed={s.quality === q} onClick={() => { set({ quality: q }); onQuality(); }}>{q[0].toUpperCase() + q.slice(1)}</button>)}</div></div>
    <div><b>Sounds</b><div className="seg">{[true, false].map((v) => <button key={String(v)} type="button" className={s.sound === v ? 'on' : ''} aria-pressed={s.sound === v} onClick={() => { set({ sound: v }); setSound(v); }}>{v ? 'On' : 'Off'}</button>)}</div></div>
    <section><h3>Keyboard</h3><dl className="keys">{[['N', 'New formula'], ['1 2 3 4', 'Studio, Gallery, Learn, Play'], ['M', 'Marbles'], ['C', 'Cut'], ['P', 'Peaks'], ['R', 'Reset the view'], ['T', 'From the top'], ['G', 'Frame on or off'], ['Arrows', 'Walk around'], ['+ −', 'Closer, further'], ['Ctrl Z', 'Undo']].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
    <section><h3>What you can type</h3><p className="small">sin cos tan, asin acos atan, sinh cosh tanh, sqrt, exp, ln, log (base 10), abs or |x|, floor, min, max, mod, sign, pi, e. Any other letter becomes a slider. A bracket with commas is a point, a path in t, a surface in u and v, or a vector field in x, y and z. Use {'<'} or {'<='} to fill space, and a ? b : c for cases.</p></section>
    <section><h3>How exact is it?</h3><p className="small">Shapes are drawn as fine meshes, so lengths, areas and volumes are close approximations, usually within about 1%. Marbles follow real gravity along the surface, slowed down so you can watch, with a little friction. Very thin or very fast wiggling details can be missed.</p></section>
    <section><h3>Credits</h3><p className="small">Sky, stone and plaster: Poly Haven, CC0. Built with three.js, mathjs, React and KaTeX. Everything runs in your browser and nothing you do is sent anywhere.</p></section>
    <button type="button" className="link danger" onClick={() => { if (sure) { useProgress.getState().reset(); setSure(false); onClose(); } else setSure(true); }}>{sure ? 'Tap again to erase all progress' : 'Reset my progress'}</button></div></Dialog>;
}
export function Toasts() { const t = useProgress((p) => p.toasts), drop = useProgress((p) => p.drop); return <div className="toasts" role="status">{t.map((x) => <button key={x.id} type="button" className={`toast ${x.kind}`} onClick={() => drop(x.id)}><i><Icon n={x.kind === 'badge' ? 'star' : x.kind === 'level' ? 'cube' : 'check'} s={18} /></i><b>{x.title}</b>{x.sub && <span>{x.sub}</span>}</button>)}</div>; }
