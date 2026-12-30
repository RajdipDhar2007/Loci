import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './ui/app.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(<App />);
/* The first visit loads before the worker is in charge, so hand it what has been loaded already: offline then works at once. */
const saveForOffline = async () => { await navigator.serviceWorker.ready; const c = await caches.open('loci-2'); await c.add(import.meta.env.BASE_URL); const parts: string[] = await (await fetch(`${import.meta.env.BASE_URL}parts.json`)).json(); for (const u of new Set([...performance.getEntriesByType('resource').map((e) => e.name.split('#')[0]), ...parts.map((f) => new URL(import.meta.env.BASE_URL + f, location.origin).href)])) if (u.startsWith(location.origin) && !(await c.match(u, { ignoreVary: true }))) await c.add(u).catch(() => undefined); };
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(() => setTimeout(() => void saveForOffline().catch(() => undefined), 3500)).catch(() => undefined); });
