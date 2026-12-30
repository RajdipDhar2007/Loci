import { parse } from 'mathjs';
import { normalizeExpression } from '../math/engine';

let katex: typeof import('katex').default | null = null; let loading: Promise<void> | null = null;
export const ready = () => (loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => { katex = m.default; }).catch(() => { loading = null; }));
const side = (s: string) => parse(s).toTex({ parenthesis: 'auto', implicit: 'hide' }).replace(/\\cdot\s*/g, '\\,').replace(/\\mathrm\{(\w)\}/g, '$1').replace(/~/g, '\\,').replace(/\\left\|/g, '|').replace(/\\right\|/g, '|');
/** Set a typed formula like a printed one. Falls back to the plain text while it is unfinished. */
export function typeset(raw: string): string | null {
  if (!katex) return null;
  try {
    const s = normalizeExpression(raw), t = s.match(/^(?:\w+\s*=\s*)?\((.*)\)$/s); let tex: string;
    if (t && splits(t[1]).length > 1) tex = `\\left(${splits(t[1]).map(side).join(',\\; ')}\\right)`;
    else if (s.includes('?')) { const k = s.search(/(?<![<>])=/); tex = k > 0 && k < s.indexOf('?') ? `${side(s.slice(0, k))} = ${side(s.slice(k + 1))}` : side(s); } else tex = s.split(/(<=|>=|=|<|>)/).map((p) => ({ '<=': '\\le ', '>=': '\\ge ', '=': '=', '<': '<', '>': '>' })[p] ?? side(p)).join(' ');
    return katex.renderToString(tex, { throwOnError: true, displayMode: false });
  } catch { return null; }
}
function splits(s: string) { const o = ['']; let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')') { d--; if (d < 0) return [s]; } if (c === ',' && !d) o.push(''); else o[o.length - 1] += c; } return o; }
