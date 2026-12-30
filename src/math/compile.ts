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

const SLOTS = ['x', 'y', 'z', 't', 'u', 'v'];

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

/** `xy`, `xyz`: students write products without a sign. Split those, and nothing else. */
const splitProduct = (name: string) => (/^[xyz]{2,}$/.test(name) ? name.split('') : null);

function emit(node: MathNode, free: Set<string>, used: Set<string>): string {
  const n = node as unknown as AnyNode;
  const go = (m: MathNode) => emit(m, free, used);
  const symbol = (name: string): string => {
    if (SLOTS.includes(name)) { used.add(name); return name; }
    if (Object.hasOwn(CONST, name)) return CONST[name];
    const parts = splitProduct(name);
    if (parts) return `(${parts.map(symbol).join('*')})`;
    if (Object.hasOwn(LIB, name)) throw new Error(`${name} needs brackets, like ${name}(x)`);
    if (!/^[A-Za-z\u0370-\u03ff][\w\u0370-\u03ff]*$/.test(name)) throw new Error(`Unknown symbol ${name}`);
    free.add(name);
    return `P_${encode(name)}`;
  };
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
      const f = n.fn as { name?: string } | string; const name = typeof f === 'string' ? f : f.name ?? '';
      const a = n.args!.map(go);
      if (Object.hasOwn(LIB, name)) {
        if (!a.length) throw new Error(`${name} needs a value inside the brackets`);
        return `M.${name}(${a.join(',')})`;
      }
      /* x(y + 1) and a(x + 2) mean multiplication, not a function call */
      if (a.length === 1 && (name.length === 1 || splitProduct(name) || Object.hasOwn(CONST, name))) return `(${symbol(name)}*(${a[0]}))`;
      throw new Error(`Unknown function ${name}`);
    }
    case 'ConditionalNode': return `(${go(n.condition!)}?${go(n.trueExpr!)}:${go(n.falseExpr!)})`;
    case 'RelationalNode': {
      const p = n.params!.map(go);
      return `(${n.conditionals!.map((c, i) => `(${p[i]}${COMPARE[c]}${p[i + 1]})`).join('&&')}?1:0)`;
    }
    default: throw new Error('That kind of expression is not supported');
  }
}

const encode = (s: string) => [...s].map((c) => (/\w/.test(c) ? c : `$${c.charCodeAt(0)}`)).join('');
const M = Object.freeze({ ...LIB, p2: (a: number) => a * a, p3: (a: number) => a * a * a, p4: (a: number) => { const b = a * a; return b * b; } });

export interface Compiled { make: Maker; free: string[]; used: string[]; node: MathNode }

export function compile(src: string): Compiled {
  const node = parse(src);
  const free = new Set<string>(), used = new Set<string>();
  const body = emit(node, free, used);
  const head = [...free].map((f) => `const P_${encode(f)}=P[${JSON.stringify(f)}]===undefined?1:+P[${JSON.stringify(f)}];`).join('');
  const outer = new Function('M', 'P', `"use strict";${head}return (x,y,z,t,u,v)=>${body};`) as (m: typeof M, p: Params) => Fn;
  return { make: (p) => outer(M, p), free: [...free], used: [...used], node };
}
