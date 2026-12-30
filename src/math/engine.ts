import { compile, type Compiled } from './compile';
import type { Axis, ParsedGraph, Plane, RelOp } from '../types';

const AXES: Axis[] = ['x', 'y', 'z'];
const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ⁿ': 'n' };

/** Accept what people really type or paste: superscripts, unicode signs, |x|. */
export function normalizeExpression(raw: string): string {
  let s = raw.trim()
    .replace(/[⁰¹²³⁴-⁹⁻ⁿ]+/g, (m) => `^(${[...m].map((c) => SUP[c]).join('')})`)
    .replace(/π/g, ' pi ').replace(/τ/g, ' tau ').replace(/φ/g, ' phi ').replace(/θ/g, 't')
    .replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/')
    .replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/=</g, '<=').replace(/=>/g, '>=')
    .replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([\w.]+)/g, 'sqrt($1)').replace(/\*\*/g, '^');
  s = s.replace(/\|([^|]+)\|/g, 'abs($1)');
  return s.trim();
}

function splitRelation(s: string): { lhs: string; op: RelOp; rhs: string } | null {
  let depth = 0, piecewise = false;
  for (const c of s) { if (c === '(') depth++; else if (c === ')') depth--; else if (c === '?' && !depth) piecewise = true; }
  depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (depth) continue;
    if (c === '<' || c === '>') {
      const eq = s[i + 1] === '=';
      if (piecewise) return null; /* the test of a piecewise formula */
      return { lhs: s.slice(0, i), op: (eq ? c + '=' : c) as RelOp, rhs: s.slice(i + (eq ? 2 : 1)) };
    }
    if (c === '=' && s[i + 1] !== '=' && s[i - 1] !== '=') return { lhs: s.slice(0, i), op: '=', rhs: s.slice(i + 1) };
  }
  return null;
}

function splitTuple(s: string): string[] | null {
  const t = s.trim();
  if (!/^[([].*[)\]]$/s.test(t)) return null;
  const out: string[] = []; let depth = 0, cur = '';
  for (const c of t.slice(1, -1)) {
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (depth < 0) return null; /* "(a)(b)" is a product, not a tuple */
    if (c === ',' && !depth) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.length === 2 || out.length === 3 ? out.map((p) => p.trim()) : null;
}

const has = (cs: Compiled[], v: string) => cs.some((c) => c.used.includes(v));
const frees = (cs: Compiled[]) => [...new Set(cs.flatMap((c) => c.free))];
const planeOf = (vars: string[]): Plane => (!vars.includes('z') ? 'xy' : vars.includes('y') ? 'yz' : 'xz');
const none = (kind: 'empty' | 'error', error?: string): ParsedGraph => ({ kind, spatialVars: [], freeVars: [], error });
const isName = (s: string) => /^[A-Za-z\u0370-\u03ff][\w\u0370-\u03ff]*$/.test(s);

/** t, u and v are ordinary sliders unless the formula is a tuple. */
function plain(c: Compiled): Compiled {
  const extra = c.used.filter((s) => 'tuv'.includes(s));
  if (!extra.length) return c;
  return { ...c, used: c.used.filter((s) => !extra.includes(s)), free: [...c.free, ...extra], make: (p) => { const f = c.make(p), t = p.t ?? 1, u = p.u ?? 1, v = p.v ?? 1; return (x, y, z) => f(x, y, z, t, u, v); } };
}

export function parseGraphExpression(input: string, params: Record<string, number> = {}): ParsedGraph {
  const raw = normalizeExpression(input);
  if (!raw) return none('empty');
  try {
    const rel = splitRelation(raw);
    const tuple = splitTuple(rel && rel.op === '=' && /^[A-Za-z]\w*(\s*\([\w\s,]*\))?$/.test(rel.lhs.trim()) ? rel.rhs : raw);
    if (tuple) return parseTuple(tuple);

    if (!rel) {
      const c = plain(compile(raw));
      if (!c.used.length) return none('empty', 'Nothing to draw yet: use x, y or z');
      return implicit(c.make, c.used, c.free, '=');
    }
    /* z = f(x, y) may also be written f(x, y) = … */
    let lhs = rel.lhs.trim(); const rhs = rel.rhs.trim();
    const call = lhs.match(/^[fgh]\s*\(\s*([xyz])\s*(?:,\s*([xyz])\s*)?\)$/);
    if (call && rel.op === '=') lhs = call[2] ? AXES.find((a) => a !== call[1] && a !== call[2])! : call[1] === 'y' ? 'x' : call[1] === 'x' ? 'y' : 'x';
    if (!lhs || !rhs) return none('error', 'Finish the other side of the equation');

    const R = plain(compile(rhs));
    if (rel.op === '=' && isName(lhs) && !AXES.includes(lhs as Axis) && !R.used.length && !/^[xyz]{2,}$/.test(lhs)) {
      const v = R.make(params)();
      if (['e', 'pi'].includes(lhs)) return none('error', `${lhs} is already a constant`);
      return { kind: 'parameter', spatialVars: [], freeVars: R.free.filter((f) => f !== lhs), paramName: lhs, paramValue: Number.isFinite(v) ? v : 0 };
    }
    const L = plain(compile(lhs));
    const used = AXES.filter((a) => L.used.includes(a) || R.used.includes(a)), free = frees([L, R]);
    if (!used.length) return none('empty', 'Nothing to draw yet: use x, y or z');

    if (rel.op === '=') {
      for (const [a, other] of [[lhs, R], [rhs, L]] as const) {
        if (!AXES.includes(a as Axis) || other.used.includes(a)) continue;
        const rest = used.filter((v) => v !== a);
        if (rest.length === 1) return { kind: 'explicit2d', plane: planeOf([a, ...rest]), spatialVars: [a, ...rest], freeVars: free, explicitVar: a as Axis, value: other.make };
        return { kind: 'explicit3d', spatialVars: [a, ...AXES.filter((v) => v !== a)], freeVars: free, explicitVar: a as Axis, value: other.make };
      }
    }
    return implicit((p) => { const l = L.make(p), r = R.make(p); return (x, y, z) => l(x, y, z) - r(x, y, z); }, used, free, rel.op);
  } catch (e) {
    return none('error', friendly(e));
  }
}

function implicit(diff: ParsedGraph['diff'], used: string[], freeVars: string[], op: RelOp): ParsedGraph {
  const eq = op === '=', spatialVars = AXES.filter((a) => used.includes(a));
  if (spatialVars.length === 3) return { kind: eq ? 'implicit3d' : 'inequality3d', spatialVars, freeVars, op, diff };
  return { kind: eq ? 'implicit2d' : 'inequality2d', plane: planeOf(spatialVars), spatialVars, freeVars, op, diff };
}

function parseTuple(src: string[]): ParsedGraph {
  let cs = src.map(compile);
  const spatial = AXES.filter((a) => has(cs, a)), uv = has(cs, 'u') && has(cs, 'v');
  const out = (kind: ParsedGraph['kind'], freeVars = frees(cs)): ParsedGraph => ({ kind, spatialVars: src.length === 3 ? ['x', 'y', 'z'] : ['x', 'y'], freeVars, parts: cs.map((c) => c.make) });
  if (spatial.length) { cs = cs.map(plain); return out('vectorField'); }
  if (uv && src.length === 3) return out('parametricSurface');
  if (has(cs, 't') || has(cs, 'u') || has(cs, 'v')) {
    const only = has(cs, 't') ? 't' : has(cs, 'u') ? 'u' : 'v';
    if (only !== 't') cs = cs.map((c) => ({ ...c, make: (p) => { const f = c.make(p); return (_x, _y, _z, t) => f(0, 0, 0, 0, t, t); } }));
    return out(src.length === 3 ? 'parametric3d' : 'parametric2d');
  }
  return out('point');
}

function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/Unexpected end|Value expected/i.test(m)) return 'Keep typing: something is missing at the end';
  if (/Parenthesis \)/i.test(m)) return 'A closing bracket ) is missing';
  if (/Unexpected|Syntax/i.test(m)) return `Check this part: ${m.replace(/^SyntaxError:\s*/, '').replace(/\(char (\d+)\)/, 'near character $1').toLowerCase()}`;
  return m;
}
