/**
 * Turns a parsed formula into a plain JavaScript function.
 *
 * The syntax tree comes from math.js. Only node types, operators, constants and function
 * names listed here are ever written out, so text typed by a user can never run as code.
 * The result is 30 to 100 times faster than walking the tree for every point.
 */
import { parse, type MathNode } from 'mathjs';

export type Params = Record<string, number>;
/** Every compiled function takes the same six slots, so callers never have to look up names. */
export type Fn = (x?: number, y?: number, z?: number, t?: number, u?: number, v?: number) => number;
export type Maker = (params: Params) => Fn;

export const SLOTS = ['x', 'y', 'z', 't', 'u', 'v'];
const GREEK = ['alpha', 'beta', 'delta', 'epsilon', 'lambda', 'mu', 'omega', 'sigma', 'theta', 'rho', 'phi', 'psi', 'xi', 'eta', 'zeta', 'kappa', 'nu', 'chi'];
/** What the other lines of the list have defined. */
export interface Env { fns: Record<string, { params: string[]; body: string }>; names: Set<string> }
export interface Options { env?: Env; /** r, theta, rho and phi mean places in space */ coords?: boolean; /** read these names as other slots */ rename?: Record<string, string> }
export const NO_ENV: Env = { fns: {}, names: new Set() };

export const LIB: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  cot: (x) => 1 / Math.tan(x), sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x),
  asin: Math.asin, acos: Math.acos, atan: (y, x) => (x === undefined ? Math.atan(y) : Math.atan2(y, x)), atan2: Math.atan2,
  acot: (x) => Math.PI / 2 - Math.atan(x), asec: (x) => Math.acos(1 / x), acsc: (x) => Math.asin(1 / x),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  coth: (x) => 1 / Math.tanh(x), sech: (x) => 1 / Math.cosh(x), csch: (x) => 1 / Math.sinh(x),
  asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  /* log is base 10 and ln is natural, as on a school calculator. log(x, b) takes any base. */
  log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)),
  log10: Math.log10, log2: Math.log2, ln: Math.log, exp: Math.exp,
  sqrt: Math.sqrt, cbrt: Math.cbrt, root: (x, n) => (x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)),
  abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  min: Math.min, max: Math.max, hypot: Math.hypot, pow: Math.pow,
  mod: (a, b) => a - b * Math.floor(a / b),
  gamma, factorial: (n) => gamma(n + 1),
  step: (x) => (x >= 0 ? 1 : 0), clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
};

function gamma(n: number): number {
  if (n < 0.5) return Math.PI / (Math.sin(Math.PI * n) * gamma(1 - n));
  n -= 1;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let a = c[0];
  for (let i = 1; i < 9; i++) a += c[i] / (n + i);
  const t = n + 7.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, n + 0.5) * Math.exp(-t) * a;
}

const CONST: Record<string, string> = { pi: 'Math.PI', PI: 'Math.PI', tau: '(2*Math.PI)', e: 'Math.E', phi: '1.618033988749895', infinity: 'Infinity', Infinity: 'Infinity' };
const BINARY: Record<string, string> = { add: '+', subtract: '-', multiply: '*', dotMultiply: '*', divide: '/', dotDivide: '/' };
const COMPARE: Record<string, string> = { smaller: '<', larger: '>', smallerEq: '<=', largerEq: '>=', equal: '===', unequal: '!==' };
const LOGIC: Record<string, string> = { and: '&&', or: '||' };

interface AnyNode { type: string; name?: string; value?: unknown; fn?: unknown; args?: MathNode[]; content?: MathNode; condition?: MathNode; trueExpr?: MathNode; falseExpr?: MathNode; conditionals?: string[]; params?: MathNode[] }

interface Ctx { free: Set<string>; used: Set<string>; scope: Map<string, string>; env: Env; coords: boolean; rename: Record<string, string>; stack: string[]; n: { k: number } }
export const known = (name: string) => Object.hasOwn(LIB, name) || Object.hasOwn(CONST, name) || ['diff', 'int', 'integral', 'sum', 'prod'].includes(name);
/** `xy`, `ab`: people write products without a sign. Names that mean something stay whole. */
const letters = (name: string, c: Ctx) => (name.length > 1 && /^[A-Za-z]+$/.test(name) && !GREEK.includes(name) && !known(name) && !c.env.names.has(name) && !Object.hasOwn(c.env.fns, name) && !c.scope.has(name) ? name.split('') : null);

function emit(node: MathNode, c: Ctx): string {
  const n = node as unknown as AnyNode;
  const go = (m: MathNode) => emit(m, c);
  const symbol = (raw: string): string => {
    if (c.scope.has(raw)) return c.scope.get(raw)!;
    const name = c.rename[raw] ?? raw;
    if (SLOTS.includes(name)) { c.used.add(name); return name; }
    if (Object.hasOwn(c.env.fns, name)) { const f = c.env.fns[name]; if (f.params.length) throw new Error(`${name} needs brackets, like ${name}(${f.params.join(', ')})`); return call(name, []); }
    if (c.coords && !c.env.names.has(name)) {
      if (name === 'r') { c.used.add('x').add('y'); return 'M.hypot(x,y)'; }
      if (name === 'theta') { c.used.add('x').add('y'); return 'M.turn(y,x)'; }
      if (name === 'rho') { c.used.add('x').add('y').add('z'); return 'M.hypot(x,y,z)'; }
    }
    if (Object.hasOwn(CONST, name)) return CONST[name];
    const parts = letters(name, c);
    if (parts) return `(${parts.map(symbol).join('*')})`;
    if (Object.hasOwn(LIB, name)) throw new Error(`${name} needs brackets, like ${name}(x)`);
    if (!/^[A-Za-z\u0370-\u03ff][\w\u0370-\u03ff]*$/.test(name)) throw new Error(`Unknown symbol ${name}`);
    c.free.add(name);
    return `P_${encode(name)}`;
  };
  /** a user's own function, written out in place */
  const call = (name: string, args: string[]): string => {
    const f = c.env.fns[name]; if (c.stack.includes(name)) throw new Error(`${name} is defined by itself`);
    if (args.length !== f.params.length) throw new Error(`${name} takes ${f.params.length} value${f.params.length === 1 ? '' : 's'}`);
    const scope = new Map(f.params.map((p) => [p, `L${c.n.k++}`])), body = emit(parse(f.body), { ...c, scope, rename: {}, stack: [...c.stack, name] });
    return args.length ? `((${[...scope.values()].join(',')})=>${body})(${args.join(',')})` : `(${body})`;
  };
  /** diff, int, sum and prod give one letter a meaning of its own inside */
  const bound = (a: MathNode[], k: number) => { const v = (a[1] as unknown as AnyNode)?.name; if (!v || a.length !== k) return null; const l = `L${c.n.k++}`; return { v, l, body: emit(a[0], { ...c, scope: new Map(c.scope).set(v, l) }) }; };
  switch (n.type) {
    case 'ConstantNode': {
      if (n.value === true) return '1';
      if (n.value === false) return '0';
      if (typeof n.value !== 'number' || Number.isNaN(n.value)) throw new Error('Only numbers are allowed here');
      return n.value < 0 ? `(${n.value})` : String(n.value);
    }
    case 'ParenthesisNode': return `(${go(n.content!)})`;
    case 'SymbolNode': return symbol(n.name!);
    case 'OperatorNode': {
      const fn = n.fn as string; const a = n.args!.map(go);
      if (fn === 'unaryMinus') return `(-${a[0]})`;
      if (fn === 'unaryPlus') return a[0];
      if (Object.hasOwn(BINARY, fn)) return `(${a[0]}${BINARY[fn]}${a[1]})`;
      if (fn === 'pow' || fn === 'dotPow') {
        const k = Number(a[1]);
        if (k === 2 || k === 3 || k === 4) return `M.p${k}(${a[0]})`;
        return `Math.pow(${a[0]},${a[1]})`;
      }
      if (fn === 'factorial') return `M.factorial(${a[0]})`;
      if (fn === 'mod') return `M.mod(${a[0]},${a[1]})`;
      if (Object.hasOwn(COMPARE, fn)) return `(${a[0]}${COMPARE[fn]}${a[1]}?1:0)`;
      if (Object.hasOwn(LOGIC, fn)) return `((${a[0]})${LOGIC[fn]}(${a[1]})?1:0)`;
      if (fn === 'not') return `(${a[0]}?0:1)`;
      throw new Error(`"${fn}" is not supported`);
    }
    case 'FunctionNode': {
      const f = n.fn as { name?: string } | string; const name = typeof f === 'string' ? f : f.name ?? '', A = n.args!;
      if (name === 'diff') { const b = bound(A, 2); if (!b) throw new Error('Write diff(formula, x)'); return `M.diff((${b.l})=>${b.body},${symbol(b.v)})`; }
      if (name === 'int' || name === 'integral') { const b = bound(A, 4); if (!b) throw new Error('Write int(formula, t, from, to)'); return `M.int((${b.l})=>${b.body},${go(A[2])},${go(A[3])})`; }
      if (name === 'sum' || name === 'prod') { const b = bound(A, 4); if (!b) throw new Error(`Write ${name}(formula, n, from, to)`); return `M.${name}((${b.l})=>${b.body},${go(A[2])},${go(A[3])})`; }
      const a = A.map(go);
      if (Object.hasOwn(c.env.fns, name) && c.env.fns[name].params.length) return call(name, a);
      if (Object.hasOwn(LIB, name)) {
        if (!a.length) throw new Error(`${name} needs a value inside the brackets`);
        return `M.${name}(${a.join(',')})`;
      }
      /* x(y + 1) and a(x + 2) mean multiplication, not a function call */
      if (a.length === 1 && (name.length === 1 || GREEK.includes(name) || Object.hasOwn(CONST, name) || c.env.names.has(name) || c.scope.has(name))) return `(${symbol(name)}*(${a[0]}))`;
      /* xsin(y) is x times sin(y) */
      for (let k = 1; k < name.length; k++) { const tail = name.slice(k); if (/^[A-Za-z]+$/.test(name.slice(0, k)) && (Object.hasOwn(LIB, tail) || (Object.hasOwn(c.env.fns, tail) && c.env.fns[tail].params.length))) return `(${name.slice(0, k).split('').map(symbol).join('*')}*${Object.hasOwn(LIB, tail) ? `M.${tail}(${a.join(',')})` : call(tail, a)})`; }
      const parts = letters(name, c); if (a.length === 1 && parts && parts.length < 4) return `(${parts.map(symbol).join('*')}*(${a[0]}))`;
      throw new Error(`Unknown function ${name}`);
    }
    case 'ConditionalNode': return `(${go(n.condition!)}?${go(n.trueExpr!)}:${go(n.falseExpr!)})`;
    case 'RelationalNode': {
      const p = n.params!.map(go);
      return `(${n.conditionals!.map((k, i) => `(${p[i]}${COMPARE[k]}${p[i + 1]})`).join('&&')}?1:0)`;
    }
    default: throw new Error('That kind of expression is not supported');
  }
}

const encode = (s: string) => [...s].map((c) => (/\w/.test(c) ? c : `$${c.charCodeAt(0)}`)).join('');
type F1 = (x: number) => number;
const GX = [0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363], GW = [0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763];
const series = (f: F1, a: number, b: number, s: number, op: (p: number, q: number) => number) => { a = Math.round(a); b = Math.min(Math.round(b), a + 5000); for (let k = a; k <= b; k++) s = op(s, f(k)); return s; };
const EXTRA = {
  p2: (a: number) => a * a, p3: (a: number) => a * a * a, p4: (a: number) => { const b = a * a; return b * b; },
  turn: (y: number, x: number) => { const a = Math.atan2(y, x); return a < 0 ? a + 2 * Math.PI : a; },
  diff: (f: F1, x: number) => { const h = 1e-3 * Math.max(1, Math.abs(x)); return (8 * (f(x + h) - f(x - h)) - f(x + 2 * h) + f(x - 2 * h)) / (12 * h); },
  int: (f: F1, a: number, b: number) => { let s = 0; const n = 6, h = (b - a) / n / 2; for (let i = 0; i < n; i++) { const m = a + h * (2 * i + 1); for (let k = 0; k < 4; k++) s += GW[k] * (f(m - h * GX[k]) + f(m + h * GX[k])); } return s * h; },
  sum: (f: F1, a: number, b: number) => series(f, a, b, 0, (p, q) => p + q), prod: (f: F1, a: number, b: number) => series(f, a, b, 1, (p, q) => p * q),
};
const M = Object.freeze({ ...LIB, ...EXTRA });
const D = Math.PI / 180, into = Object.fromEntries(['sin', 'cos', 'tan', 'cot', 'sec', 'csc'].map((k) => [k, (x: number) => LIB[k](x * D)])), from = Object.fromEntries(['asin', 'acos', 'acot', 'asec', 'acsc'].map((k) => [k, (x: number) => LIB[k](x) / D]));
const MDEG = Object.freeze({ ...M, ...into, ...from, atan: (y: number, x?: number) => (x === undefined ? Math.atan(y) : Math.atan2(y, x)) / D, atan2: (y: number, x: number) => Math.atan2(y, x) / D, turn: (y: number, x: number) => EXTRA.turn(y, x) / D });
/** Set this in the values to work in degrees. */
export const DEG = '\u00b0';

export interface Compiled { make: Maker; free: string[]; used: string[]; node: MathNode }

export function compile(src: string, o: Options = {}): Compiled {
  const node = parse(src), c: Ctx = { free: new Set(), used: new Set(), scope: new Map(), env: o.env ?? NO_ENV, coords: !!o.coords, rename: o.rename ?? {}, stack: [], n: { k: 0 } };
  const body = emit(node, c), free = [...c.free];
  const head = free.map((f) => `const P_${encode(f)}=P[${JSON.stringify(f)}]===undefined?1:+P[${JSON.stringify(f)}];`).join('');
  const outer = new Function('M', 'P', `"use strict";${head}return (x,y,z,t,u,v)=>${body};`) as (m: typeof M, p: Params) => Fn;
  return { make: (p) => outer(p[DEG] ? MDEG as typeof M : M, p), free, used: [...c.used], node };
}
