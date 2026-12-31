import { useState } from 'react';
import { Icon } from './bits';
import { enter, nudge, press } from './type';

type K = [label: string, text: string, back?: number, cls?: string];
const MAIN: K[][] = [
  [['x', 'x', 0, 'v'], ['y', 'y', 0, 'v'], ['z', 'z', 0, 'v'], ['7', '7', 0, 'n'], ['8', '8', 0, 'n'], ['9', '9', 0, 'n'], ['÷', '/'], ['functions', 'fn']],
  [['a²', '^2'], ['aᵇ', '^'], ['√', 'sqrt()', 1], ['4', '4', 0, 'n'], ['5', '5', 0, 'n'], ['6', '6', 0, 'n'], ['×', '*'], ['(', '(']],
  [['=', ' = '], ['<', ' < '], ['≤', ' <= '], ['1', '1', 0, 'n'], ['2', '2', 0, 'n'], ['3', '3', 0, 'n'], ['−', ' - '], [')', ')']],
  [['π', 'pi'], ['{ }', ' {}', 1], ['|a|', 'abs()', 1], ['0', '0', 0, 'n'], ['.', '.', 0, 'n'], [',', ', ', 0, 'n'], ['+', ' + '], ['⌫', '\b']],
];
const FUNC: [string, K[]][] = [
  ['Trigonometry', [['sin', 'sin()', 1], ['cos', 'cos()', 1], ['tan', 'tan()', 1], ['asin', 'asin()', 1], ['acos', 'acos()', 1], ['atan', 'atan()', 1], ['sinh', 'sinh()', 1], ['cosh', 'cosh()', 1]]],
  ['Powers and logs', [['eˣ', 'exp()', 1], ['ln', 'ln()', 1], ['log', 'log()', 1], ['∛', 'cbrt()', 1], ['n!', '!'], ['min', 'min()', 1], ['max', 'max()', 1], ['mod', 'mod()', 1]]],
  ['Calculus', [['d/dx', 'd/dx()', 1], ['∫', 'int(, t, 0, x)', 10], ['Σ', 'sum(, n, 1, 5)', 10], ['Π', 'prod(, n, 1, 5)', 10]]],
  ['Letters', [['t', 't', 0, 'v'], ['u', 'u', 0, 'v'], ['v', 'v', 0, 'v'], ['r', 'r', 0, 'v'], ['θ', 'θ', 0, 'v'], ['ρ', 'ρ', 0, 'v'], ['φ', 'φ', 0, 'v'], ['e', 'e', 0, 'v']]],
  ['Shapes', [['sphere', 'sphere((0,0,0), 2)'], ['segment', 'segment((0,0,0), (1,2,3))'], ['vector', 'vector((0,0,0), (1,2,3))'], ['triangle', 'triangle((0,0,0), (3,0,0), (0,3,2))']]],
];

export function Keypad({ onClose, onAdd }: { onClose: () => void; onAdd: () => void }) {
  const [fn, setFn] = useState(false), hit = ([, t, b]: K) => { if (t === 'fn') { setFn(!fn); return; } if (!press(t, b)) { onAdd(); setTimeout(() => press(t, b), 60); } };
  const key = (k: K) => <button key={k[0]} type="button" className={`k ${k[3] ?? ''} ${k[1] === 'fn' ? `wide ${fn ? 'on' : ''}` : ''}`} aria-label={k[0] === '⌫' ? 'Delete' : k[0]} onPointerDown={(e) => e.preventDefault()} onClick={() => hit(k)}>{k[1] === 'fn' ? 'f(x)' : k[0]}</button>;
  return <div className="keypad" role="group" aria-label="Maths keys" onPointerDown={(e) => e.preventDefault()}>
    {fn && <div className="funcs">{FUNC.map(([n, l]) => <section key={n}><h4>{n}</h4><div>{l.map(key)}</div></section>)}</div>}
    <div className="kg">{MAIN.flat().map(key)}</div>
    <div className="kb"><button type="button" onPointerDown={(e) => e.preventDefault()} onClick={onClose}><Icon n="keys" s={18} /> Hide keys</button><button type="button" aria-label="Move left" onPointerDown={(e) => e.preventDefault()} onClick={() => nudge(-1)}><Icon n="back" s={18} /></button><button type="button" aria-label="Move right" onPointerDown={(e) => e.preventDefault()} onClick={() => nudge(1)}><Icon n="next" s={18} /></button><button type="button" className="go" onPointerDown={(e) => e.preventDefault()} onClick={enter}>Enter</button></div></div>;
}
