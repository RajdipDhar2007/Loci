/** A few small sounds, made on the spot. */
let ctx: AudioContext | null = null; let on = true;
export const setSound = (v: boolean) => { on = v; };
function tone(f: number, at: number, len: number, gain: number, type: OscillatorType = 'sine') { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.05); }
export function play(name: 'star' | 'win' | 'drop' | 'wrong' | 'right' | 'cut', k = 0) {
  if (!on) return; try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); } catch { return; }
  const n = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; if (name === 'star') { tone(n[Math.min(5, k)], 0, 0.7, 0.09); tone(n[Math.min(5, k)] * 2.76, 0, 0.25, 0.02); } else if (name === 'win') [0, 2, 3, 5].forEach((i, j) => { tone(n[i], j * 0.09, 1, 0.08); tone(n[i] * 2, j * 0.09, 0.5, 0.02); }); else if (name === 'right') { tone(n[2], 0, 0.4, 0.07); tone(n[4], 0.08, 0.5, 0.07); } else if (name === 'wrong') tone(196, 0, 0.3, 0.06, 'triangle'); else if (name === 'drop') tone(330 + Math.random() * 90, 0, 0.16, 0.05, 'triangle'); else tone(740, 0, 0.12, 0.03);
}
