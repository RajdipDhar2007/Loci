import { useEffect, useMemo, useState } from 'react';
import { EXHIBITS, ROOMS, exhibit } from '../data/gallery';
import { useProgress } from '../game/progress';
import { useStore } from '../store';
import { Btn, Formula, Icon } from './bits';
import type { Exhibit } from '../data/gallery';

export const sceneOf = (e: Exhibit) => ({ ex: [{ raw: e.raw, color: e.color, material: e.material, lines: !!e.lines, domain: e.domain }], L: e.L });
const thumb = (id: string) => `${import.meta.env.BASE_URL}thumbs/${id}.webp`;

export function Gallery({ open, setOpen, fly }: { open: string | null; setOpen: (id: string | null) => void; fly: () => void }) {
  const seen = useProgress((p) => p.d.seen), track = useProgress((p) => p.track), mark = useProgress((p) => p.mark), show = useStore((s) => s.show), [q, setQ] = useState('');
  const e = open ? exhibit(open) : undefined;
  useEffect(() => { if (!e) return; show(sceneOf(e)); fly(); if (!useProgress.getState().d.seen.includes(e.id)) { mark((d) => ({ ...d, seen: [...d.seen, e.id] })); track('exhibit'); } }, [e, show, mark, track, fly]);
  const list = useMemo(() => EXHIBITS.filter((x) => `${x.name} ${x.fact} ${x.where} ${x.room}`.toLowerCase().includes(q.trim().toLowerCase())), [q]);
  if (e) {
    const i = EXHIBITS.indexOf(e), to = (d: number) => setOpen(EXHIBITS[(i + d + EXHIBITS.length) % EXHIBITS.length].id);
    return <article className="placard"><div className="pnav"><button type="button" className="link" onClick={() => setOpen(null)}><Icon n="back" s={16} /> All shapes</button><span>{i + 1} of {EXHIBITS.length}</span><Btn i="back" label="Previous shape" onClick={() => to(-1)} /><Btn i="next" label="Next shape" onClick={() => to(1)} /></div>
      <img className="pimg" src={thumb(e.id)} alt="" width={296} height={296} /><h2>{e.name}</h2><div className="pfx" tabIndex={0} role="group" aria-label={`Formula: ${e.raw}`}><Formula raw={e.raw} /></div><p>{e.fact}</p><p className="where">{e.where}</p>
      <button type="button" className="cta" onClick={() => { const s = useStore.getState(); s.go('studio'); s.entries.forEach((x) => { if (x.visible) useStore.getState().toggle(x.id); }); useStore.getState().setView({ L: e.L }); useStore.getState().add(e.raw, { color: e.color, material: e.material, lines: !!e.lines }, e.domain); }}>Take it to the studio</button></article>;
  }
  return <div className="gal"><p className="lead">{seen.length ? `${seen.length} of ${EXHIBITS.length} discovered` : `${EXHIBITS.length} famous shapes, each with its story`}</p><input className="search" type="search" placeholder="Search shapes" aria-label="Search shapes" value={q} onChange={(x) => setQ(x.target.value)} />
    {ROOMS.map((r) => { const l = list.filter((x) => x.room === r); return l.length ? <section key={r}><h3>{r}</h3><div className="grid">{l.map((x) => <button key={x.id} type="button" className={`ex ${seen.includes(x.id) ? 'seen' : ''}`} onClick={() => setOpen(x.id)}><img src={thumb(x.id)} alt="" width={148} height={148} loading="lazy" /><span>{x.name}</span>{seen.includes(x.id) && <i aria-label="Discovered"><Icon n="check" s={13} /></i>}</button>)}</div></section> : null; })}{!list.length && <p className="none">Nothing here by that name.</p>}</div>;
}
