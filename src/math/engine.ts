import { compile, known, NO_ENV, DEG, type Compiled, type Env, type Maker, type Params } from './compile';
import type { Axis, Domain, ParsedGraph, Plane, RelOp } from '../types';

const AXES: Axis[] = ['x', 'y', 'z'];
const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ⁿ': 'n' };

/** Accept what people really type or paste: superscripts, unicode signs, |x|, d/dx. */
export function normalizeExpression(raw: string): string {
  let s = raw.trim()
    .replace(/[⁰¹²³⁴-⁹⁻ⁿ]+/g, (m) => `^(${[...m].map((c) => SUP[c]).join('')})`)
    .replace(/π/g, ' pi ').replace(/τ/g, ' tau ').replace(/[φϕ]/g, ' phi ').replace(/θ/g, ' theta ').replace(/ρ/g, ' rho ')
    .replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/')
    .replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/=</g, '<=').replace(/=>/g, '>=')
    .replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([\w.]+)/g, 'sqrt($1)').replace(/\*\*/g, '^');
  s = s.replace(/\|([^|]+)\|/g, 'abs($1)');
  for (let i = 0; i < 6 && /\bd\s*\/\s*d[a-z]\s*\(/.test(s); i++) s = derivative(s);
  return s.trim();
}
/** d/dx(…) becomes diff(…, x) */
function derivative(s: string) {
  const m = s.match(/\bd\s*\/\s*d([a-z])\s*\(/); if (!m) return s; const open = m.index! + m[0].length; let d = 1, i = open;
  for (; i < s.length && d; i++) { if (s[i] === '(') d++; if (s[i] === ')') d--; }
  return `${s.slice(0, m.index)}diff(${s.slice(open, d ? i : i - 1)}, ${m[1]})${s.slice(i)}`;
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

/** Cut at the commas that are not inside brackets. */
export function commas(s: string): string[] | null {
  const out: string[] = []; let depth = 0, cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (depth < 0) return null; /* "(a)(b)" is a product, not a tuple */
    if (c === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim()); return out;
}
function splitTuple(s: string): string[] | null {
  const t = s.trim(); if (!/^[([].*[)\]]$/s.test(t)) return null;
  const out = commas(t.slice(1, -1)); return out && (out.length === 2 || out.length === 3) ? out : null;
}

const has = (cs: Compiled[], v: string) => cs.some((c) => c.used.includes(v));
const frees = (cs: Compiled[]) => [...new Set(cs.flatMap((c) => c.free))];
const planeOf = (vars: string[]): Plane => (!vars.includes('z') ? 'xy' : vars.includes('y') ? 'yz' : 'xz');
const none = (kind: 'empty' | 'error', error?: string): ParsedGraph => ({ kind, spatialVars: [], freeVars: [], error });
const NAME = /^[A-Za-z\u0370-\u03ff][\w\u0370-\u03ff]*$/;

/** t, u and v are ordinary letters unless the formula is a tuple. */
function plain(c: Compiled): Compiled {
  const extra = c.used.filter((s) => 'tuv'.includes(s));
  if (!extra.length) return c;
  return { ...c, used: c.used.filter((s) => !extra.includes(s)), free: [...c.free, ...extra], make: (p) => { const f = c.make(p), t = p.t ?? 1, u = p.u ?? 1, v = p.v ?? 1; return (x, y, z) => f(x, y, z, t, u, v); } };
}

interface Def { name: string; params: string[]; body: string }
/** f(x, y) = … or a = …: something other lines can use. */
export function definition(input: string): Def | null {
  const raw = normalizeExpression(input).replace(/\{[^{}]*\}\s*$/, ''), rel = splitRelation(raw); if (!rel || rel.op !== '=' || !rel.rhs.trim()) return null;
  const m = rel.lhs.trim().match(/^([A-Za-z\u0370-\u03ff][\w\u0370-\u03ff]*)\s*(?:\(([\w\s,]*)\))?$/); if (!m) return null;
  const name = m[1], params = m[2] === undefined ? [] : m[2].split(',').map((p) => p.trim());
  if (known(name) || (!m[2] && ['x', 'y', 'z', 'r', 'rho', 'theta', 'phi'].includes(name)) || params.some((p) => !NAME.test(p))) return null;
  if (m[2] !== undefined && AXES.includes(name as Axis)) return null;
  if (splitTuple(rel.rhs) || /^(sphere|segment|vector|triangle|polygon)\s*\(/.test(rel.rhs.trim())) return null;
  /* xy = 1 is an equation, not a new name */
  if (!params.length && /^[xyz]{2,}$/.test(name)) return null;
  return { name, params, body: rel.rhs.trim() };
}
const NUMBER = /^[-+]?\s*(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

/** Read a whole list at once, so that every line can use what the others define. */
export function environment(raws: string[]): Env {
  const env: Env = { fns: {}, names: new Set() };
  for (const r of raws) {
    const d = definition(r); if (!d || env.names.has(d.name) || Object.hasOwn(env.fns, d.name)) continue;
    if (!d.params.length && NUMBER.test(d.body)) { env.names.add(d.name); continue; }
    if (!d.params.length) { let c: Compiled; try { c = compile(d.body, { env: { fns: {}, names: new Set() } }); } catch { env.fns[d.name] = d; continue; } if (c.used.some((u) => 'xyz'.includes(u))) continue; }
    env.fns[d.name] = d;
  }
  return env;
}

export function parseGraphExpression(input: string, env: Env = NO_ENV): ParsedGraph {
  let raw = normalizeExpression(input);
  if (!raw) return none('empty');
  try {
    /* restrictions: z = x*y {x^2 + y^2 < 4} {0 < z < 2} */
    const limits: string[] = []; raw = raw.replace(/\{([^{}]*)\}/g, (_, c: string) => { limits.push(...(commas(c) ?? [c])); return ' '; }).trim();
    if (/[{}]/.test(raw)) return none('error', 'A curly bracket } is missing');
    const out = core(raw, env); if (!limits.length || ['error', 'empty', 'parameter'].includes(out.kind)) return out;
    return restrict(out, limits, env);
  } catch (e) {
    return none('error', friendly(e));
  }
}

function restrict(g: ParsedGraph, limits: string[], env: Env): ParsedGraph {
  const cuts: Maker[] = [], paramCuts: Maker[] = [], free = new Set(g.freeVars), tuple = !!g.parts;
  for (const l of limits) {
    if (!l.trim()) throw new Error('Write a condition inside { }, like {x > 0}');
    const parts = l.split(/(<=|>=|<|>|=)/).map((s) => s.trim()), ops = parts.filter((_, i) => i % 2), sides = parts.filter((_, i) => !(i % 2));
    if (!ops.length || ops.includes('=')) throw new Error('A restriction needs < or >, like {x > 0}');
    if (sides.some((s) => !s)) throw new Error('Finish the condition inside { }');
    const cs = sides.map((s) => compile(s, { env, coords: !tuple, ...(g.polar === 'cyl' && { rename: { theta: 'u' } }), ...(g.polar === 'sph' && { rename: { theta: 'u', phi: 'v' } }), ...(tuple && !g.polar && { rename: { theta: 't' } }) }));
    const inParam = tuple && cs.some((c) => c.used.some((u) => 'tuv'.includes(u))), use = inParam ? cs : cs.map(plain); use.forEach((c) => c.free.forEach((f) => free.add(f)));
    ops.forEach((op, i) => { const [a, b] = op[0] === '<' ? [use[i], use[i + 1]] : [use[i + 1], use[i]]; (inParam ? paramCuts : cuts).push((p) => { const f = a.make(p), h = b.make(p); return (x, y, z, t, u, v) => h(x, y, z, t, u, v) - f(x, y, z, t, u, v); }); });
  }
  return { ...g, freeVars: [...free], ...(cuts.length && { cuts }), ...(paramCuts.length && { paramCuts }) };
}

function core(raw: string, env: Env): ParsedGraph {
  const rel = splitRelation(raw), side = rel && rel.op === '=' && /^[A-Za-z]\w*(\s*\([\w\s,]*\))?$/.test(rel.lhs.trim()) ? rel.rhs.trim() : raw;
  const obj = side.match(/^(sphere|segment|vector|triangle|polygon)\s*\((.*)\)$/s); if (obj) return object(obj[1], obj[2], env);
  const tuple = splitTuple(side); if (tuple) return parseTuple(tuple, env);
  const many = commas(side)?.map(splitTuple); if (many && many.length > 1 && many.every(Boolean)) return corners('points', many as string[][], env);
  const o = { env, coords: true };

  if (!rel) {
    const c = plain(compile(raw, o));
    if (!c.used.length) return { kind: 'value', spatialVars: [], freeVars: c.free, value: c.make };
    return implicit(c.make, c.used, c.free, '=');
  }
  let lhs = rel.lhs.trim(); const rhs = rel.rhs.trim();
  if (!lhs || !rhs) return none('error', 'Finish the other side of the equation');

  const def = rel.op === '=' ? definition(raw) : null;
  if (def) {
    if (!def.params.length) {
      if (['e', 'pi'].includes(def.name)) return none('error', `${def.name} is already a constant`);
      if (NUMBER.test(def.body)) return { kind: 'parameter', spatialVars: [], freeVars: [], name: def.name, paramValue: Number(def.body.replace(/\s/g, '')) };
      const c = compile(def.body, { env });
      if (!c.used.some((u) => 'xyz'.includes(u))) { const q = plain(c); if (q.free.includes(def.name)) return none('error', `${def.name} is defined by itself`); return { kind: 'define', spatialVars: [], freeVars: q.free, name: def.name, params: [], value: q.make, body: def.body }; }
    } else {
      /* f(x, y) = … is also drawn, like z = f(x, y) */
      const drawn = def.params.every((p) => AXES.includes(p as Axis)) && new Set(def.params).size === def.params.length && def.params.length < 3;
      const c = compile(`${def.name}(${def.params.map((_, i) => 'xyz'[i]).join(',')})`, { env: { ...env, fns: { ...env.fns, [def.name]: def } } });
      if (!drawn) return { kind: 'define', spatialVars: [], freeVars: c.free, name: def.name, params: def.params, body: def.body };
      const [a, b] = def.params; lhs = b ? AXES.find((k) => k !== a && k !== b)! : a === 'y' ? 'x' : a === 'x' ? 'y' : 'x';
      const g = relation(lhs, '=', rhs, env); return { ...g, name: def.name, params: def.params, body: def.body };
    }
  }
  /* cylinder and ball coordinates */
  if (rel.op === '=' && (lhs === 'r' || lhs === 'rho')) {
    const ball = lhs === 'rho', c = compile(rhs, { env, rename: ball ? { theta: 'u', phi: 'v' } : { theta: 'u', z: 'v' } }), bad = c.used.some((u) => 'xyzt'.includes(u));
    if (!bad && !(ball ? /\br\b/ : /\br\b|\brho\b/).test(rhs)) {
      const R = c.make, k = (p: Params) => (p[DEG] ? Math.PI / 180 : 1);
      const parts: Maker[] = ball
        ? [(p) => { const f = R(p), d = k(p); return (_x, _y, _z, _t, u = 0, v = 0) => f(0, 0, 0, 0, u, v) * Math.sin(v * d) * Math.cos(u * d); }, (p) => { const f = R(p), d = k(p); return (_x, _y, _z, _t, u = 0, v = 0) => f(0, 0, 0, 0, u, v) * Math.sin(v * d) * Math.sin(u * d); }, (p) => { const f = R(p), d = k(p); return (_x, _y, _z, _t, u = 0, v = 0) => f(0, 0, 0, 0, u, v) * Math.cos(v * d); }]
        : [(p) => { const f = R(p), d = k(p); return (_x, _y, _z, _t, u = 0, v = 0) => f(0, 0, 0, 0, u, v) * Math.cos(u * d); }, (p) => { const f = R(p), d = k(p); return (_x, _y, _z, _t, u = 0, v = 0) => f(0, 0, 0, 0, u, v) * Math.sin(u * d); }, () => (_x, _y, _z, _t, _u, v = 0) => v];
      return { kind: 'parametricSurface', spatialVars: AXES, freeVars: c.free, parts, polar: ball ? 'sph' : 'cyl' };
    }
  }
  return relation(lhs, rel.op, rhs, env);
}

function relation(lhs: string, op: RelOp, rhs: string, env: Env): ParsedGraph {
  /* 0 < x^2 + y^2 < 4: both at once */
  if (op[0] !== '=' && /[<>]/.test(rhs)) {
    const next = splitRelation(rhs); if (next && next.op !== '=') { const a = relation(lhs, op, next.lhs, env), b = relation(next.lhs, next.op, next.rhs, env); if (a.diff && b.diff) { const sa = op[0] === '<' ? 1 : -1, sb = next.op[0] === '<' ? 1 : -1, used = [...new Set([...a.spatialVars, ...b.spatialVars])], A = a.diff, B = b.diff; return implicit((p) => { const f = A(p), g = B(p); return (x, y, z) => Math.max(sa * f(x, y, z), sb * g(x, y, z)); }, used, [...new Set([...a.freeVars, ...b.freeVars])], '<='); } }
  }
  const ball = /\brho\b/.test(lhs + rhs), o = { env, coords: true };
  const read = (s: string) => plain(ball ? compile(s.replace(/\bphi\b/g, 'acos(z/rho)'), o) : compile(s, o));
  const L = read(lhs), R = read(rhs), used = AXES.filter((a) => L.used.includes(a) || R.used.includes(a)), free = frees([L, R]);
  if (!used.length) return none('empty', 'Nothing to draw yet: use x, y or z');
  if (op === '=') {
    for (const [a, other] of [[lhs, R], [rhs, L]] as const) {
      if (!AXES.includes(a as Axis) || other.used.includes(a)) continue;
      const rest = used.filter((v) => v !== a);
      /* like the third axis itself, z = f(x) is a surface; y = f(x) is a curve on the floor */
      if (rest.length === 1 && a !== 'z' && !rest.includes('z')) return { kind: 'explicit2d', plane: 'xy', spatialVars: [a, ...rest], freeVars: free, explicitVar: a as Axis, value: other.make };
      return { kind: 'explicit3d', spatialVars: [a, ...AXES.filter((v) => v !== a)], freeVars: free, explicitVar: a as Axis, value: other.make };
    }
  }
  return implicit((p) => { const l = L.make(p), r = R.make(p); return (x, y, z) => l(x, y, z) - r(x, y, z); }, used, free, op);
}

function implicit(diff: ParsedGraph['diff'], used: string[], freeVars: string[], op: RelOp): ParsedGraph {
  const eq = op === '=', spatialVars = AXES.filter((a) => used.includes(a));
  if (spatialVars.includes('z') || spatialVars.length === 1) return { kind: eq ? 'implicit3d' : 'inequality3d', spatialVars, freeVars, op, diff };
  return { kind: eq ? 'implicit2d' : 'inequality2d', plane: planeOf(spatialVars), spatialVars, freeVars, op, diff };
}

function parseTuple(src: string[], env: Env): ParsedGraph {
  let cs = src.map((s) => compile(s, { env, rename: { theta: 't' } }));
  const spatial = AXES.filter((a) => has(cs, a)), uv = has(cs, 'u') && has(cs, 'v');
  const out = (kind: ParsedGraph['kind']): ParsedGraph => ({ kind, spatialVars: src.length === 3 ? ['x', 'y', 'z'] : ['x', 'y'], freeVars: frees(cs), parts: cs.map((c) => c.make) });
  if (spatial.length) { cs = cs.map(plain); return out('vectorField'); }
  if (uv && src.length === 3) return out('parametricSurface');
  if (has(cs, 't') || has(cs, 'u') || has(cs, 'v')) {
    const only = has(cs, 't') ? 't' : has(cs, 'u') ? 'u' : 'v';
    if (only !== 't') cs = cs.map((c) => ({ ...c, make: (p) => { const f = c.make(p); return (_x, _y, _z, t) => f(0, 0, 0, 0, t, t); } }));
    return out(src.length === 3 ? 'parametric3d' : 'parametric2d');
  }
  return out('point');
}

function corners(shape: ParsedGraph['shape'], list: string[][], env: Env): ParsedGraph {
  const cs = list.map((t) => t.map((s) => plain(compile(s, { env })))), all = cs.flat();
  if (all.some((c) => c.used.length)) throw new Error('These corners must be plain numbers or sliders');
  return { kind: shape === 'points' ? 'point' : 'object', shape, spatialVars: AXES, freeVars: frees(all), corners: cs.map((t) => t.map((c) => c.make)) };
}
function object(name: string, inside: string, env: Env): ParsedGraph {
  const a = commas(inside) ?? [];
  if (name === 'sphere') {
    const c = splitTuple(a[0] ?? ''); if (!c || c.length !== 3 || a.length !== 2 || !a[1]) throw new Error('Write sphere((x, y, z), radius)');
    const cs = [...c, a[1]].map((s) => plain(compile(s, { env }))); if (cs.some((k) => k.used.length)) throw new Error('The centre and radius must be numbers or sliders');
    const m = cs.map((k) => k.make), part = (i: number, f: (u: number, v: number) => number): Maker => (p) => { const o = m[i](p)(), r = m[3](p)(); return (_x, _y, _z, _t, u = 0, v = 0) => o + r * f(u, v); };
    return { kind: 'parametricSurface', spatialVars: AXES, freeVars: frees(cs), parts: [part(0, (u, v) => Math.sin(v) * Math.cos(u)), part(1, (u, v) => Math.sin(v) * Math.sin(u)), part(2, (_u, v) => Math.cos(v))], dom: { u: [0, 2 * Math.PI], v: [0, Math.PI] } as Domain, shape: 'polygon' };
  }
  const pts = a.map(splitTuple), need = name === 'polygon' ? 3 : name === 'triangle' ? 3 : 2;
  if (pts.some((p) => !p) || pts.length < need || (name !== 'polygon' && pts.length !== need)) throw new Error(name === 'polygon' ? 'Write polygon((0,0,0), (1,0,0), (0,1,0))' : name === 'triangle' ? 'A triangle needs three points' : `Write ${name}((0,0,0), (1,2,3))`);
  return corners(name === 'triangle' ? 'polygon' : name as 'segment', pts as string[][], env);
}

function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/Unexpected end|Value expected/i.test(m)) return 'Keep typing: something is missing at the end';
  if (/Parenthesis \)/i.test(m)) return 'A closing bracket ) is missing';
  if (/Unexpected|Syntax/i.test(m)) return `Check this part: ${m.replace(/^SyntaxError:\s*/, '').replace(/\(char (\d+)\)/, 'near character $1').toLowerCase()}`;
  return m;
}
