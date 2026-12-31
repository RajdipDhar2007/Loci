/** Works out geometry away from the screen, so turning and zooming never stutter. */
import { build, buildTable, type Built } from '../math/build';
import { environment, parseGraphExpression } from '../math/engine';
import type { Domain, GraphStyle, ParsedGraph, Table, Win } from '../types';
import type { Env, Params } from '../math/compile';

export interface Ask { n: number; id: string; raw: string; defs: string[]; params: Params; style: GraphStyle; domain?: Domain; table?: Table; win: Win; q: number }
export interface Answer { n: number; id: string; built: Built | null; ms: number }
let defsKey = '', env: Env = environment([]); const cache = new Map<string, ParsedGraph>();
export function answer(a: Ask): Answer {
  const t = performance.now(), key = a.defs.join('\n'); if (key !== defsKey) { defsKey = key; env = environment(a.defs); cache.clear(); }
  let built: Built | null = null;
  try { if (a.table) built = buildTable(a.table, a.style, a.win); else { let p = cache.get(a.raw); if (!p) { p = parseGraphExpression(a.raw, env); if (cache.size > 200) cache.clear(); cache.set(a.raw, p); } built = build({ id: a.id, parsed: p, style: a.style, domain: a.domain }, a.params, a.win, a.q); } } catch { built = null; }
  return { n: a.n, id: a.id, built, ms: performance.now() - t };
}
if (typeof document === 'undefined' && typeof self !== 'undefined' && 'postMessage' in self) self.onmessage = (e: MessageEvent<Ask>) => { const r = answer(e.data), m = r.built?.mesh, move = m ? [m.pos.buffer, m.nor.buffer, m.idx.buffer, ...(r.built!.val ? [r.built!.val.buffer] : [])] : []; (self as unknown as Worker).postMessage(r, [...new Set(move)] as Transferable[]); };
