import type { MaterialName } from '../types';

export const MATERIALS: { id: MaterialName; name: string; note?: string }[] = [
  { id: 'solid', name: 'Solid' }, { id: 'glass', name: 'Glass' }, { id: 'marble', name: 'Marble' }, { id: 'metal', name: 'Metal' }, { id: 'pearl', name: 'Pearl' }, { id: 'wire', name: 'Wire net' },
  { id: 'height', name: 'Height map', note: 'colour shows how high' }, { id: 'slope', name: 'Slope map', note: 'colour shows how steep' }, { id: 'curvature', name: 'Curvature map', note: 'blue bends like a saddle, red like a dome' },
];
export const COLORS = ['#2F62F0', '#E5482D', '#12A07F', '#F2A516', '#8B46D9', '#E0407F', '#1FA3DB', '#6E9A1C', '#3B4657', '#D9DCE3'];
