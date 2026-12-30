import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MARBLE, MATCH, QUIZ, randomMatch, type MatchLevel, type Slider } from '../data/levels';
import { daySeed, useProgress } from '../game/progress';
import { useStore, values } from '../store';
import { play } from '../game/sound';
import { likeness } from '../math/analysis';
import { parseGraphExpression } from '../math/engine';
import type { Stage } from '../gl/stage';
import { Formula, Icon, fmt } from './bits';
import { Sliders } from './Studio';

export type Game = 'run' | 'match' | 'name' | null;
const L = 5, dial = (s: Record<string, Slider>): Record<string, [number, number, number]> => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, [v.from, v.min, v.max]])), goal = (s: Record<string, Slider>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.to]));
const live = (raw: string, v: Record<string, number>) => raw.replace(/\b([a-z])\b/g, (m) => (m in v ? `(${+v[m].toFixed(2)})` : m)).replace(/\((\d[\d.]*)\)/g, '$1');

export function Play({ stage, game, setGame }: { stage: Stage | null; game: Game; setGame: (g: Game) => void }) {
  const d = useProgress((p) => p.d); if (game === 'run') return <Run stage={stage} exit={() => setGame(null)} />; if (game === 'match') return <Match stage={stage} exit={() => setGame(null)} />; if (game === 'name') return <Name stage={stage} exit={() => setGame(null)} />;
  return <div className="play"><p className="lead">Three games. Each one trains your eye for formulas.</p>
    <button type="button" className="game g1" onClick={() => setGame('run')}><b>Marble run</b><span>Shape the ground so the marble rolls through every star.</span><em>{Object.keys(d.marble).length} of {MARBLE.length} won</em></button>
    <button type="button" className="game g2" onClick={() => setGame('match')}><b>Shape match</b><span>A ghost floats over the plinth. Tune your surface until they become one.</span><em>{MATCH.filter((m) => d.match[m.id]).length} of {MATCH.length} matched, plus one new shape a day</em></button>
    <button type="button" className="game g3" onClick={() => setGame('name')}><b>Name that shape</b><span>Walk around it, then pick its formula.</span><em>Best run {d.streak}</em></button></div>;
}
const Head = ({ exit, back, title }: { exit: () => void; back: string; title: string }) => <div className="pnav"><button type="button" className="link" onClick={exit}><Icon n="back" s={16} /> {back}</button><span>{title}</span></div>;

function Run({ stage, exit }: { stage: Stage | null; exit: () => void }) {
  const best = useProgress((p) => p.d.marble), mark = useProgress((p) => p.mark), track = useProgress((p) => p.track), [i, setI] = useState<number | null>(null), [n, setN] = useState(0), [left, setLeft] = useState(0), [state, setState] = useState<'set' | 'roll' | 'won' | 'miss'>('set'), lv = i === null ? null : MARBLE[i], vars = useStore((s) => s.vars), N = useRef(0), won = useRef(false);
  const unlocked = (k: number) => k === 0 || !!best[MARBLE[k - 1].id] || !!best[MARBLE[k].id];
  useEffect(() => { if (!lv || !stage) return; const mk = parseGraphExpression(lv.raw).value!; useStore.getState().show({ ex: [{ raw: lv.raw, color: lv.color, material: lv.material, lines: true, extrude: true }], L, vars: dial(lv.sliders) }); stage.marbles.clear(); const at = stage.constructor as typeof Stage, st = at.start(mk(goal(lv.sliders)), L, lv.start); stage.setStars(at.spots(mk(goal(lv.sliders)), L, lv.start, lv.stars, lv.until), st); stage.view(0.35, 0.6, 18.5); N.current = 0; won.current = false; setN(0); setLeft(lv.stars); setState('set');
    stage.onStar = (k) => { setLeft(k); play('star', lv.stars - k - 1); if (!k) { won.current = true; setState('won'); play('win'); track('marble-win'); mark((d) => ({ ...d, marble: { ...d.marble, [lv.id]: Math.min(d.marble[lv.id] ?? 99, N.current) } })); } }; stage.onRunEnd = () => { if (!won.current) setState('miss'); };
    return () => { stage.setStars(null); stage.marbles.clear(); stage.onStar = stage.onRunEnd = undefined; }; }, [lv, stage, mark, track]);
  const go = useCallback(() => { if (!lv || !stage) return; won.current = false; N.current++; setN(N.current); setLeft(lv.stars); setState('roll'); play('drop'); const at = stage.constructor as typeof Stage; stage.launch(at.start(parseGraphExpression(lv.raw).value!({}), L, lv.start)); }, [lv, stage]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Space' && lv && !/^(BUTTON|INPUT)$/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); go(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [go, lv]);
  if (!lv) return <div className="levels"><Head exit={exit} back="Games" title="Marble run" /><ol className="lvs">{MARBLE.map((m, k) => <li key={m.id}><button type="button" disabled={!unlocked(k)} onClick={() => setI(k)} className={best[m.id] ? 'won' : ''}><b>{k + 1}</b><span>{m.name}</span>{unlocked(k) ? best[m.id] ? <em>{best[m.id] === 1 ? 'First try' : `${best[m.id]} launches`}</em> : <em>Play</em> : <Icon n="lock" s={16} />}</button></li>)}</ol></div>;
  return <div className="lesson"><Head exit={() => setI(null)} back="Levels" title={`Level ${i! + 1}`} /><h2>{lv.name}</h2><p>{lv.brief}</p><div className="pfx"><Formula raw={live(lv.raw, values(vars))} /></div><Sliders only={Object.keys(lv.sliders)} />
    <div className="starsl" aria-live="polite" aria-label={`${lv.stars - left} of ${lv.stars} stars`}>{Array.from({ length: lv.stars }, (_, k) => <i key={k} className={k < lv.stars - left ? 'got' : ''}><Icon n="star" s={22} /></i>)}<span>{n ? `Launch ${n}` : ''}</span></div>
    {state === 'won' && <p className="yes">{n === 1 ? 'First try. ' : ''}{lv.learn}</p>}{state === 'miss' && <p className="no">{left} left. Change a dial and launch again.</p>}
    <div className="foot">{state === 'won' ? <><button type="button" className="ghostb" onClick={go}>Watch again</button><button type="button" className="cta" onClick={() => setI(i! + 1 < MARBLE.length ? i! + 1 : null)}>{i! + 1 < MARBLE.length ? 'Next level' : 'All levels'}</button></> : <button type="button" className="cta" onClick={go}>{state === 'roll' ? 'Launch again' : 'Launch'}</button>}</div></div>;
}

function Match({ stage, exit }: { stage: Stage | null; exit: () => void }) {
  const best = useProgress((p) => p.d.match), mark = useProgress((p) => p.mark), track = useProgress((p) => p.track), [lv, setLv] = useState<MatchLevel | null>(null), [kind, setKind] = useState<'level' | 'daily' | 'endless'>('level'), [tip, setTip] = useState(false), [won, setWon] = useState(false), vars = useStore((s) => s.vars), dayId = `r${daySeed()}`;
  const mk = useMemo(() => (lv ? parseGraphExpression(lv.raw).value! : null), [lv]), target = useMemo(() => (lv && mk ? mk(goal(lv.sliders)) : null), [lv, mk]);
  useEffect(() => { if (!lv || !target || !stage) return; useStore.getState().show({ ex: [{ raw: lv.raw, color: '#1F55D6', material: 'glaze', lines: false, extrude: true }], L, vars: dial(lv.sliders) }); stage.setGhost(target); stage.view(0.5, 0.45, 18.5); setTip(false); setWon(false); return () => stage.setGhost(null); }, [lv, target, stage]);
  const ready = lv && Object.keys(lv.sliders).every((k) => k in vars), score = ready && mk && target ? likeness(mk(values(vars)), target, L) : 0, pct = Math.floor(score * 100);
  useEffect(() => { if (!lv || !ready || won || score < 0.97) return; const t = setTimeout(() => { setWon(true); play('win'); const old = best[lv.id] ?? 0; track('match-win'); if (score >= 0.99) track('match-perfect'); mark((d) => ({ ...d, match: { ...d.match, [lv.id]: Math.max(old, score) } })); }, 550); return () => clearTimeout(t); }, [score, lv, ready, won, best, track, mark]);
  if (!lv) return <div className="levels"><Head exit={exit} back="Games" title="Shape match" /><button type="button" className="game g2" onClick={() => { setKind('daily'); setLv(randomMatch(daySeed())); }}><b>Today&rsquo;s shape</b><span>{best[dayId] ? `Matched to ${Math.floor(best[dayId] * 100)}%. A new one arrives tomorrow.` : 'The same for everyone, new every day.'}</span></button><ol className="lvs">{MATCH.map((m, k) => <li key={m.id}><button type="button" className={best[m.id] ? 'won' : ''} onClick={() => { setKind('level'); setLv(m); }}><b>{k + 1}</b><span>{m.name}</span><em>{best[m.id] ? `${Math.floor(best[m.id] * 100)}%` : 'Play'}</em></button></li>)}</ol><button type="button" className="ghostb wide" onClick={() => { setKind('endless'); setLv(randomMatch(Math.floor(Math.random() * 1e9))); }}>Endless practice</button></div>;
  const next = () => { if (kind === 'level') { const k = MATCH.indexOf(lv) + 1; setLv(MATCH[k] ?? null); } else if (kind === 'endless') setLv(randomMatch(Math.floor(Math.random() * 1e9))); else setLv(null); };
  return <div className="lesson"><Head exit={() => setLv(null)} back="Shapes" title={kind === 'daily' ? 'Today’s shape' : kind === 'endless' ? 'Endless' : lv.name} /><h2>Become the ghost</h2><div className="pfx"><Formula raw={lv.raw} /></div><Sliders only={Object.keys(lv.sliders)} />
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Likeness"><i style={{ width: `${pct}%` }} className={won ? 'full' : ''} /><b>{pct}%</b></div>
    {won ? <p className="yes">{score >= 0.99 ? 'You cannot tell them apart.' : 'Matched. Reach 99% for a perfect score.'}</p> : tip ? <p className="ask">{lv.tip}</p> : <button type="button" className="link" onClick={() => setTip(true)}>Give me a hint</button>}
    <div className="foot"><button type="button" className={won ? 'cta' : 'ghostb'} onClick={next}>{won ? (kind === 'daily' ? 'All shapes' : 'Next shape') : 'Skip'}</button></div></div>;
}

const deal = (was: string) => { for (;;) { const g = QUIZ[Math.floor(Math.random() * QUIZ.length)], q = g[Math.floor(Math.random() * 4)]; if (q.raw !== was) return { q, opts: g.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]) }; } };
function Name({ stage, exit }: { stage: Stage | null; exit: () => void }) {
  const [r, setR] = useState(() => deal('')), [pick, setPick] = useState<string | null>(null), [run, setRun] = useState(0), top = useProgress((p) => p.d.streak), mark = useProgress((p) => p.mark), track = useProgress((p) => p.track);
  useEffect(() => { useStore.getState().show({ ex: [{ raw: r.q.raw, color: '#E2532F', lines: true, extrude: r.q.sheet, domain: r.q.domain }], L: r.q.L }); stage?.view(0.55, 0.4); setPick(null); }, [r, stage]);
  const choose = (raw: string) => { setPick(raw); if (raw === r.q.raw) { play('right'); const n = run + 1; setRun(n); mark((d) => ({ ...d, streak: Math.max(d.streak, n) })); track('quiz-right'); } else { play('wrong'); setRun(0); } };
  return <div className="lesson"><Head exit={exit} back="Games" title={`In a row: ${run}, best ${fmt(top)}`} /><h2>Which formula made this?</h2><p>Turn it. Look from the top. Then choose.</p><div className="opts2 fxs">{r.opts.map((o) => <button key={o.raw} type="button" disabled={!!pick} className={pick ? (o.raw === r.q.raw ? 'right' : o.raw === pick ? 'wrong' : '') : ''} onClick={() => choose(o.raw)}><Formula raw={o.raw} /></button>)}</div>
    <div aria-live="polite">{pick && <p className={pick === r.q.raw ? 'yes' : 'no'}>{pick === r.q.raw ? r.q.why : <>You picked: {r.opts.find((o) => o.raw === pick)!.why} This one: {r.q.why}</>}</p>}</div><div className="foot"><button type="button" className="cta" disabled={!pick} onClick={() => setR(deal(r.q.raw))}>Next shape</button></div></div>;
}
