import { create } from 'zustand';
import { EXHIBITS } from '../data/gallery';
import { LESSONS } from '../data/lessons';
import { MARBLE, MATCH } from '../data/levels';

export type Event = 'exhibit' | 'marble-win' | 'match-win' | 'match-perfect' | 'lesson' | 'quiz-right' | 'cut' | 'drop' | 'typed' | 'material' | 'print' | 'peaks';
interface Quest { id: string; text: string; on: Event; n: number }
const QUESTS: Quest[] = [
  { id: 'q1', text: 'Discover 3 new exhibits', on: 'exhibit', n: 3 }, { id: 'q2', text: 'Win a marble run', on: 'marble-win', n: 1 }, { id: 'q3', text: 'Match a shape', on: 'match-win', n: 1 },
  { id: 'q4', text: 'Cut a shape open', on: 'cut', n: 1 }, { id: 'q5', text: 'Drop 5 marbles', on: 'drop', n: 5 }, { id: 'q6', text: 'Name 4 shapes', on: 'quiz-right', n: 4 },
  { id: 'q7', text: 'Try 3 materials', on: 'material', n: 3 }, { id: 'q8', text: 'Type a formula of your own', on: 'typed', n: 1 }, { id: 'q9', text: 'Finish a lesson', on: 'lesson', n: 1 }, { id: 'q10', text: 'Find the peaks of a surface', on: 'peaks', n: 1 },
];
export const RANKS = ['Visitor', 'Sketcher', 'Apprentice', 'Carver', 'Sculptor', 'Geometer', 'Curator', 'Master'];
const NEED = [0, 60, 180, 380, 680, 1100, 1700, 2500];
const XP: Partial<Record<Event, number>> = { exhibit: 10, 'marble-win': 40, 'match-win': 25, 'match-perfect': 15, lesson: 50, 'quiz-right': 5, print: 5 };

export interface Data { xp: number; seen: string[]; lessons: string[]; marble: Record<string, number>; match: Record<string, number>; streak: number; counts: Partial<Record<Event, number>>; badges: string[]; day: { date: string; ids: string[]; n: Record<string, number>; done: string[] }; hints: string[] }
interface Badge { id: string; name: string; how: string; ok: (d: Data) => boolean }
const inRoom = (d: Data, room: string) => EXHIBITS.filter((e) => e.room === room).every((e) => d.seen.includes(e.id));
export const BADGES: Badge[] = [
  { id: 'first', name: 'First look', how: 'Open an exhibit', ok: (d) => d.seen.length > 0 }, { id: 'half', name: 'Half the hall', how: 'Discover 20 exhibits', ok: (d) => d.seen.length >= 20 }, { id: 'all', name: 'The whole gallery', how: 'Discover every exhibit', ok: (d) => d.seen.length >= EXHIBITS.length },
  { id: 'soap', name: 'Bubble reader', how: 'See every soap film', ok: (d) => inRoom(d, 'Soap films') }, { id: 'twist', name: 'Inside out', how: 'See every one-sided shape', ok: (d) => inRoom(d, 'One-sided and knotted') },
  { id: 'roll', name: 'Rolling', how: 'Win your first marble run', ok: (d) => Object.keys(d.marble).length > 0 }, { id: 'pilot', name: 'Marble pilot', how: 'Win every marble run', ok: (d) => Object.keys(d.marble).length >= MARBLE.length }, { id: 'one', name: 'One shot', how: 'Win a run on the first launch', ok: (d) => Object.values(d.marble).includes(1) },
  { id: 'eye', name: 'Good eye', how: 'Match a shape to 99%', ok: (d) => Object.values(d.match).some((v) => v >= 0.99) }, { id: 'forger', name: 'Forger', how: 'Match every shape', ok: (d) => MATCH.every((m) => d.match[m.id]) },
  { id: 'ten', name: 'Ten in a row', how: 'Name 10 shapes without a miss', ok: (d) => d.streak >= 10 }, { id: 'scholar', name: 'Scholar', how: 'Finish every lesson', ok: (d) => d.lessons.length >= LESSONS.length }, { id: 'surgeon', name: 'Surgeon', how: 'Make 10 cuts', ok: (d) => (d.counts.cut ?? 0) >= 10 }, { id: 'maker', name: 'Maker', how: 'Export a shape for 3D printing', ok: (d) => !!d.counts.print },
];
export const level = (xp: number) => { let l = 0; while (l < NEED.length - 1 && xp >= NEED[l + 1]) l++; return { l, name: RANKS[l], from: NEED[l], to: NEED[l + 1] ?? null, part: NEED[l + 1] ? (xp - NEED[l]) / (NEED[l + 1] - NEED[l]) : 1 }; };
export const questById = (id: string) => QUESTS.find((q) => q.id === id)!;

const KEY = 'loci.progress.v1', today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const daySeed = () => { let h = 7; for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const fresh = (): Data => ({ xp: 0, seen: [], lessons: [], marble: {}, match: {}, streak: 0, counts: {}, badges: [], day: { date: '', ids: [], n: {}, done: [] }, hints: [] });
function load(): Data { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return fresh(); } }
function roll(d: Data): Data { if (d.day.date === today()) return d; const s = daySeed(), pool = [...QUESTS].filter((q) => !(q.on === 'exhibit' && d.seen.length > EXHIBITS.length - 3) && !(q.on === 'lesson' && d.lessons.length >= LESSONS.length)), ids: string[] = []; let k = s; while (ids.length < 3) { k = (k * 1103515245 + 12345) >>> 0; const q = pool.splice(Math.floor((k / 4294967296) * pool.length), 1)[0]; ids.push(q.id); } return { ...d, day: { date: today(), ids, n: {}, done: [] } }; }

export interface Toast { id: number; title: string; sub?: string; kind: 'xp' | 'badge' | 'quest' | 'level' }
interface P { d: Data; toasts: Toast[]; track: (e: Event, by?: number) => void; mark: (f: (d: Data) => Data) => void; toast: (t: Omit<Toast, 'id'>) => void; drop: (id: number) => void; reset: () => void }
let tid = 1;
export const useProgress = create<P>((set, get) => ({
  d: roll(load()), toasts: [],
  toast: (t) => { const id = tid++; set((s) => ({ toasts: [...s.toasts.slice(-2), { ...t, id }] })); setTimeout(() => get().drop(id), 4200); },
  drop: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  mark: (f) => { const d = f(get().d); set({ d }); settle(); },
  track: (e, by = 1) => {
    let d = roll(get().d); const before = level(d.xp).l; d = { ...d, counts: { ...d.counts, [e]: (d.counts[e] ?? 0) + by }, xp: d.xp + (XP[e] ?? 0) * by };
    for (const id of d.day.ids) { const q = questById(id); if (q.on !== e || d.day.done.includes(id)) continue; const n = Math.min(q.n, (d.day.n[id] ?? 0) + by); d = { ...d, day: { ...d.day, n: { ...d.day.n, [id]: n } } }; if (n >= q.n) { d = { ...d, xp: d.xp + 30, day: { ...d.day, done: [...d.day.done, id] } }; get().toast({ kind: 'quest', title: q.text, sub: 'Done today. +30' }); } }
    set({ d }); settle(); const now = level(get().d.xp); if (now.l > before) get().toast({ kind: 'level', title: now.name, sub: 'You reached a new rank' });
  },
  reset: () => { set({ d: roll(fresh()) }); settle(); },
}));
function settle() { const s = useProgress.getState(); let d = s.d; for (const b of BADGES) if (!d.badges.includes(b.id) && b.ok(d)) { d = { ...d, badges: [...d.badges, b.id] }; s.toast({ kind: 'badge', title: b.name, sub: b.how }); } if (d !== s.d) useProgress.setState({ d }); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private window: progress lasts for this visit */ } }
