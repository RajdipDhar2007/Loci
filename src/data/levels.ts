import type { MaterialName } from '../types';

export interface Slider { min: number; max: number; from: number; to: number }
/** The stars sit on the path a marble takes over the solved landscape, so every level can be won. */
export interface MarbleLevel { id: string; name: string; brief: string; learn: string; raw: string; start: [number, number]; sliders: Record<string, Slider>; stars: number; until: number; color: string; material: MaterialName }
const s = (min: number, max: number, from: number, to: number): Slider => ({ min, max, from, to });

export const MARBLE: MarbleLevel[] = [
  { id: 'tilt', name: 'Tilt', brief: 'Tip the board so the marble rolls through the stars.', learn: 'a is the slope: how far you climb for each step along x.', raw: 'z = a*x', start: [-3.4, 0], sliders: { a: s(-1, 1, 0.3, -0.3) }, stars: 3, until: 1.6, color: '#1F55D6', material: 'glaze' },
  { id: 'corner', name: 'Corner to corner', brief: 'Two slopes at once. Aim for the far corner.', learn: 'a tilts the board along x, b tilts it along y. Together they choose the direction.', raw: 'z = a*x + b*y', start: [-3.2, -2.6], sliders: { a: s(-1, 1, 0.2, -0.28), b: s(-1, 1, 0.2, -0.22) }, stars: 3, until: 1.7, color: '#12907F', material: 'glaze' },
  { id: 'gutter', name: 'Gutter', brief: 'Make a channel that carries the marble along.', learn: 'y² makes a trough. A bigger a makes it steeper, so the marble swings faster.', raw: 'z = a*y^2 - 0.18*x', start: [-3.8, 1.8], sliders: { a: s(-0.4, 0.6, 0.02, 0.24) }, stars: 4, until: 2.6, color: '#E2532F', material: 'glaze' },
  { id: 'bowl', name: 'Bowl', brief: 'Roll down one side and up the other.', learn: 'x² + y² depends only on the distance from the centre, so it is round.', raw: 'z = a*(x^2 + y^2) + b*x', start: [-3, 2], sliders: { a: s(-0.3, 0.4, -0.05, 0.13), b: s(-0.6, 0.6, 0, -0.2) }, stars: 4, until: 2.4, color: '#8A3FB0', material: 'marble' },
  { id: 'wave', name: 'Between the waves', brief: 'Turn the ridges so the marble can pass.', learn: 'sin(y) makes ridges along x. Moving it by c slides the ridges sideways.', raw: 'z = 0.7*sin(1.5*y + c) - a*x', start: [-3.8, 0.4], sliders: { c: s(-3, 3, 1.4, -1.9), a: s(-0.5, 0.5, 0, 0.24) }, stars: 4, until: 2.4, color: '#2E9BD6', material: 'glaze' },
  { id: 'saddle', name: 'Mountain pass', brief: 'Over the pass without falling back.', learn: 'x² − y² goes up along x and down along y. The middle is a saddle point.', raw: 'z = a*x^2 - b*y^2', start: [0.6, -0.5], sliders: { a: s(-0.4, 0.5, -0.1, 0.3), b: s(-0.4, 0.4, 0, 0.12) }, stars: 4, until: 2, color: '#F0A41C', material: 'bronze' },
  { id: 'hill', name: 'Round the hill', brief: 'A hill stands in the way. Bend the path around it.', learn: 'exp(−(x² + y²)) is a bump. Its height is the number in front.', raw: 'z = h*exp(-((x)^2 + (y - k)^2)/2) - 0.24*x', start: [-3.6, 0.3], sliders: { h: s(-2, 2.5, 0, 1.5), k: s(-3, 3, 0, -0.9) }, stars: 4, until: 2.2, color: '#12907F', material: 'marble' },
  { id: 'pit', name: 'Slingshot', brief: 'Use a pit to swing the marble round a corner.', learn: 'A negative height turns the hill into a well. Things curve towards it, as planets do.', raw: 'z = -d*exp(-((x - 0.5)^2 + (y - 1)^2)/3) - 0.16*x', start: [-3.6, -0.6], sliders: { d: s(-1, 3, 0, 1.3) }, stars: 4, until: 2.4, color: '#1F55D6', material: 'chrome' },
  { id: 'twist', name: 'Snake', brief: 'Let the channel do the steering.', learn: 'Replace y by y − sin(x) and the whole trough bends into a snake.', raw: 'z = 0.35*(y - a*sin(k*x))^2 - 0.3*x', start: [-3.8, 0.4], sliders: { a: s(-2, 2, 0, 1), k: s(0, 1.6, 0.3, 0.9) }, stars: 5, until: 2.6, color: '#D43A6B', material: 'glaze' },
  { id: 'ripple', name: 'Ripples', brief: 'Pick the ripple that lines up.', learn: 'cos(r) makes rings. Changing k packs them closer together.', raw: 'z = 0.45*cos(k*sqrt(x^2 + y^2)) + a*y', start: [1.2, 3.6], sliders: { k: s(0.2, 3, 0.6, 1.6), a: s(-0.5, 0.6, 0, 0.32) }, stars: 4, until: 2.4, color: '#2E9BD6', material: 'glaze' },
  { id: 'stairs', name: 'Terraces', brief: 'Steps, but smooth enough to roll on.', learn: 'x + sin(x) is a slope that pauses: level, steep, level, steep.', raw: 'z = -a*(x + b*sin(2*x)) + 0.1*y^2', start: [-3.7, 1], sliders: { a: s(-0.4, 0.6, 0.05, 0.3), b: s(-0.6, 0.6, 0, 0.36) }, stars: 5, until: 2.5, color: '#E2532F', material: 'marble' },
  { id: 'spiral', name: 'Grand finale', brief: 'Three dials. One perfect run.', learn: 'You are shaping a landscape with a formula. That is what machine learning does, with billions of dials.', raw: 'z = a*(x^2 + y^2) + b*sin(x*y*c) - 0.12*y', start: [-3, -2.2], sliders: { a: s(-0.2, 0.3, 0, 0.11), b: s(-1, 1, 0, 0.42), c: s(0.1, 1, 0.2, 0.55) }, stars: 5, until: 3, color: '#8A3FB0', material: 'gold' },
];

export interface MatchLevel { id: string; name: string; raw: string; sliders: Record<string, Slider>; tip: string }
export const MATCH: MatchLevel[] = [
  { id: 'm1', name: 'Lift', raw: 'z = c', sliders: { c: s(-4, 4, -3, 2) }, tip: 'A constant is a level floor.' },
  { id: 'm2', name: 'Ramp', raw: 'z = a*x + c', sliders: { a: s(-1.5, 1.5, 0, 0.8), c: s(-3, 3, 0, -1) }, tip: 'Match the tilt first, then the height.' },
  { id: 'm3', name: 'Dish', raw: 'z = a*(x^2 + y^2) + c', sliders: { a: s(-0.4, 0.4, 0.02, 0.2), c: s(-5, 5, 0, -3) }, tip: 'Look at the lowest point: it sits at c.' },
  { id: 'm4', name: 'Moved', raw: 'z = 0.25*((x - h)^2 + (y - k)^2) - 3', sliders: { h: s(-4, 4, 0, 1.6), k: s(-4, 4, 0, -1.2) }, tip: 'x − h moves the shape to the right by h.' },
  { id: 'm5', name: 'Waves', raw: 'z = a*sin(k*x)', sliders: { a: s(-3, 3, 0.5, 1.8), k: s(0.2, 3, 0.5, 1.5) }, tip: 'k sets how many waves fit. a sets how tall they are.' },
  { id: 'm6', name: 'Pass', raw: 'z = a*x^2 + b*y^2', sliders: { a: s(-0.4, 0.4, 0.1, 0.18), b: s(-0.4, 0.4, 0.1, -0.15) }, tip: 'Opposite signs make a saddle.' },
  { id: 'm7', name: 'Bell', raw: 'z = h*exp(-(x^2 + y^2)/w)', sliders: { h: s(-4, 4, 1, 3.4), w: s(0.3, 9, 1, 4.5) }, tip: 'w is the width, h the height.' },
  { id: 'm8', name: 'Crossing seas', raw: 'z = a*sin(p*x)*cos(q*y)', sliders: { a: s(0, 3, 1, 1.6), p: s(0.2, 2.5, 0.5, 1.2), q: s(0.2, 2.5, 0.5, 0.7) }, tip: 'Look along one axis at a time.' },
  { id: 'm9', name: 'Turned saddle', raw: 'z = a*x*y + b*x', sliders: { a: s(-0.6, 0.6, 0, 0.32), b: s(-1, 1, 0, -0.5) }, tip: 'xy is a saddle turned by 45°.' },
  { id: 'm10', name: 'Pond', raw: 'z = a*cos(k*sqrt(x^2 + y^2) + c)', sliders: { a: s(0, 2, 0.5, 1), k: s(0.3, 3, 1, 1.9), c: s(-3, 3, 0, -1.3) }, tip: 'Count the rings to find k.' },
  { id: 'm11', name: 'Two hills', raw: 'z = a*exp(-((x+2)^2+y^2)/2) + b*exp(-((x-2)^2+y^2)/2) + c', sliders: { a: s(-4, 4, 1, 3), b: s(-4, 4, 1, -2.2), c: s(-2, 2, 0, 0.5) }, tip: 'Each hill has its own height. One is a hole.' },
  { id: 'm12', name: 'Flag', raw: 'z = a*(x + 4)*sin(k*x + m*y)', sliders: { a: s(0, 0.6, 0.1, 0.26), k: s(0, 2.5, 0.6, 1.3), m: s(-1.5, 1.5, 0, 0.6) }, tip: 'It is pinned on one side, so it moves more towards the other.' },
];

/** Endless and daily puzzles: a family of shapes with a target chosen by a seeded random number. */
export function randomMatch(seed: number): MatchLevel {
  let q = seed >>> 0 || 1; const r = () => { q = (q + 0x6d2b79f5) >>> 0; let t = q; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const base = MATCH[2 + Math.floor(r() * (MATCH.length - 2))], sliders: MatchLevel['sliders'] = {};
  for (const [k, v] of Object.entries(base.sliders)) { const span = v.max - v.min, step = span > 4 ? 0.1 : 0.02; let to = 0; for (let i = 0; i < 20; i++) { to = Math.round((v.min + span * (0.12 + 0.76 * r())) / step) * step; if (Math.abs(to - v.from) > span * 0.15 && Math.abs(to) > span * 0.06) break; } sliders[k] = { ...v, to: +to.toFixed(3) }; }
  return { ...base, id: `r${seed}`, sliders };
}

/** Name that shape: groups of formulas that are easy to mix up. */
export const QUIZ: { raw: string; L: number; why: string; /** also draw along the axis the formula leaves out */ sheet?: boolean; domain?: { t?: [number, number] } }[][] = [
  [{ raw: 'z = x^2/4 + y^2/4 - 3', L: 4, why: 'A bowl: up in every direction.' }, { raw: 'z = 3 - x^2/4 - y^2/4', L: 4, why: 'A dome: the minus signs turn the bowl over.' }, { raw: 'z = x^2/4 - y^2/4', L: 4, why: 'A saddle: up along x, down along y.' }, { raw: 'z = x^2/4 - 2', sheet: true, L: 4, why: 'A trough: y is missing, so nothing changes along y.' }],
  [{ raw: 'x^2 + y^2 + z^2 = 9', L: 4, why: 'All plus signs and equal: a sphere.' }, { raw: 'x^2 + y^2 - z^2 = 2', L: 4, why: 'One minus sign, equals plus: one piece with a waist.' }, { raw: 'z^2 - x^2 - y^2 = 1', L: 4, why: 'Two minus signs: two separate bowls.' }, { raw: 'x^2 + y^2 = z^2', L: 4, why: 'Equal to zero when gathered: a double cone.' }],
  [{ raw: 'z = sin(2x)', sheet: true, L: 4, why: 'Only x: straight ridges running along y.' }, { raw: 'z = sin(2x)*sin(2y)', L: 4, why: 'A product: bumps in a chessboard.' }, { raw: 'z = sin(2x + 2y)', L: 4, why: 'x + y together: ridges running diagonally.' }, { raw: 'z = sin(x^2 + y^2)', L: 4, why: 'Depends on distance from the centre: rings that get tighter.' }],
  [{ raw: 'x^2 + y^2 = 6', L: 4, why: 'z is missing, but this is drawn on the xy plane: a circle.' }, { raw: 'x^2 + z^2 = 6', L: 4, why: 'x and z: a circle standing up.' }, { raw: 'y^2 + z^2 = 6', L: 4, why: 'y and z: a circle facing along x.' }, { raw: 'x^2/9 + y^2/2 = 1', L: 4, why: 'Different numbers under x and y: an ellipse.' }],
  [{ raw: 'z = |x| + |y| - 3', L: 4, why: 'Absolute values make flat faces: an upside-down pyramid.' }, { raw: 'z = sqrt(x^2 + y^2) - 2', L: 4, why: 'Height equals distance from the centre: a cone.' }, { raw: 'z = (x^2 + y^2)/3 - 2', L: 4, why: 'Squares are flat at the bottom: a bowl, not a point.' }, { raw: 'z = max(|x|, |y|) - 2', L: 4, why: 'The larger of the two: a square pyramid lined up with the axes.' }],
  [{ raw: '(2*cos(t), 2*sin(t), 0.3*t)', L: 4, why: 'A circle in x and y while z climbs: a helix.', domain: { t: [-12, 12] } }, { raw: '(2*cos(t), 2*sin(t), 0)', L: 4, why: 'z stays 0: a flat circle.', domain: { t: [0, 6.2832] } }, { raw: '(t/3*cos(2t), t/3*sin(2t), 0)', L: 4, why: 'The radius grows with t: a flat spiral.', domain: { t: [0, 11] } }, { raw: '(t/3*cos(2t), t/3*sin(2t), t/3 - 2)', L: 4, why: 'Radius and height both grow: a spiral on a cone.', domain: { t: [0, 11] } }],
  [{ raw: 'z = 3*exp(-x^2 - y^2)', L: 3, why: 'A single narrow bell.' }, { raw: 'z = 3*exp(-x^2)', sheet: true, L: 3, why: 'No y: the bell is stretched into a ridge.' }, { raw: 'z = -3*exp(-x^2 - y^2)', L: 3, why: 'Negative: a pit.' }, { raw: 'z = 4*x*exp(-x^2 - y^2)', L: 3, why: 'Multiplying by x: a hill on one side and a pit on the other.' }],
  [{ raw: 'x^2 + y^2 + z^2 <= 9', L: 4, why: '≤ fills the inside: a solid ball.' }, { raw: 'x^2 + y^2 + z^2 >= 20', L: 4, why: '≥ keeps the outside: a block with a ball-shaped hole.' }, { raw: 'z <= sin(x)*cos(y)', L: 4, why: 'Everything below the surface is filled.' }, { raw: '|x| + |y| + |z| <= 3.5', L: 4, why: 'Absolute values: a solid with flat faces, the octahedron.' }],
];
