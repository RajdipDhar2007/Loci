import { parse } from 'mathjs';
import { commas, normalizeExpression } from '../math/engine';

let katex: typeof import('katex').default | null = null; let loading: Promise<void> | null = null;
export const ready = () => (loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => { katex = m.default; }).catch(() => { loading = null; }));
const side = (s: string) => parse(s).toTex({ parenthesis: 'auto', implicit: 'hide', handler: (n: { type: string; name?: string; fn?: { name?: string }; args?: { toTex: (o: unknown) => string }[] }, o: unknown) => {
  if (n.type === 'SymbolNode' && /^[a-z]$/i.test(n.name!)) return n.name;
  if (n.type !== 'FunctionNode' || !n.args) return undefined; const f = n.fn?.name ?? '', a = n.args.map((x) => x.toTex(o));
  if (f === 'diff' && a.length === 2) return `\\frac{d}{d${a[1]}}\\left(${a[0]}\\right)`; if ((f === 'int' || f === 'integral') && a.length === 4) return `\\int_{${a[2]}}^{${a[3]}}${a[0]}\\,d${a[1]}`; if ((f === 'sum' || f === 'prod') && a.length === 4) return `\\${f}_{${a[1]}=${a[2]}}^{${a[3]}}${a[0]}`;
  if (/^[a-z]$/i.test(f)) return `${f}\\left(${a.join(', ')}\\right)`; if (['sphere', 'segment', 'vector', 'triangle', 'polygon', 'hypot', 'mod', 'round', 'sign', 'erf'].includes(f)) return `\\operatorname{${f}}\\left(${a.join(', ')}\\right)`; return undefined;
} } as never).replace(/\\cdot\s*/g, '\\,').replace(/\\mathrm\{(\w)\}/g, '$1').replace(/~/g, '\\,').replace(/\\left\|/g, '|').replace(/\\right\|/g, '|');
const chain = (s: string): string => s.split(/(<=|>=|=|<|>)/).map((p) => ({ '<=': '\\le ', '>=': '\\ge ', '=': '=', '<': '<', '>': '>' })[p] ?? tuple(p)).join(' ');
const tuple = (p: string): string => { const l = commas(p.trim()), one = l && l.length === 1 && /^\(.*\)$/s.test(p.trim()) ? commas(p.trim().slice(1, -1)) : null; if (one && one.length > 1) return `\\left(${one.map(side).join(',\\; ')}\\right)`; return l && l.length > 1 ? l.map(tuple).join(',\\; ') : side(p); };
/** Set a typed formula like a printed one. Falls back to the plain text while it is unfinished. */
export function typeset(raw: string): string | null {
  if (!katex || !raw.trim()) return null;
  try {
    const limits: string[] = [], s = normalizeExpression(raw).replace(/\{([^{}]*)\}/g, (_, c: string) => { limits.push(c); return ' '; }).trim(); let tex: string; const obj = s.match(/^(sphere|segment|vector|triangle|polygon)\s*\((.*)\)$/s);
    if (obj) tex = `\\operatorname{${obj[1]}}\\left(${commas(obj[2])!.map(tuple).join(',\\; ')}\\right)`; else if (s.includes('?')) { const k = s.search(/(?<![<>])=/); tex = k > 0 && k < s.indexOf('?') ? `${side(s.slice(0, k))} = ${side(s.slice(k + 1))}` : side(s); } else tex = chain(s);
    for (const l of limits) tex += `\\;\\left\\{${commas(l)!.map(chain).join(',\\;')}\\right\\}`;
    return katex.renderToString(tex, { throwOnError: true, displayMode: false });
  } catch { return null; }
}
