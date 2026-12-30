import type { MaterialName } from '../types';

export const MATERIALS: { id: MaterialName; name: string; note?: string }[] = [
  { id: 'glaze', name: 'Glazed clay' }, { id: 'glass', name: 'Glass' }, { id: 'marble', name: 'Marble' }, { id: 'bronze', name: 'Bronze' }, { id: 'chrome', name: 'Chrome' }, { id: 'gold', name: 'Gold' }, { id: 'pearl', name: 'Pearl' },
  { id: 'height', name: 'Height map', note: 'colour shows how high' }, { id: 'slope', name: 'Slope map', note: 'colour shows how steep' }, { id: 'curvature', name: 'Curvature map', note: 'blue bends like a saddle, red like a dome' },
];
export const COLORS = ['#1F55D6', '#E2532F', '#F0A41C', '#12907F', '#8A3FB0', '#D43A6B', '#2E9BD6', '#6A8F1F', '#20303F', '#E9E4DA'];
