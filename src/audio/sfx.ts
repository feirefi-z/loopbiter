import type { Ev } from '../game/types';
import type { Synth } from './synth';

const PENT = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27];
const note = (semi: number) => 293.66 * Math.pow(2, semi / 12);

export function playSfx(s: Synth, e: Ev): void {
  if (!s.ctx) return;
  const t = s.now;
  const b = s.sfx;
  switch (e.k) {
    case 'shoot':
      s.tone(b, 'square', 900, t, 0.03, 0.012, 500);
      break;
    case 'gun':
      s.tone(b, 'square', 1300, t, 0.03, 0.012, 800);
      break;
    case 'tink':
      s.tone(b, 'sine', 2600, t, 0.04, 0.05);
      break;
    case 'boom':
      s.noise(b, t, 0.14, 0.2, 900);
      s.tone(b, 'triangle', 170, t, 0.14, 0.2, 60);
      break;
    case 'loop':
      // The inward snap, then one rising note for each capture.
      s.tone(b, 'sawtooth', 700, t, 0.12, 0.12, 110);
      s.noise(b, t, 0.08, 0.14, 3000, 'highpass');
      for (let i = 0; i < Math.min(e.n, PENT.length); i++) s.tone(b, 'triangle', note(PENT[i]), t + 0.09 + i * 0.055, 0.32, 0.16);
      break;
    case 'sever':
      s.noise(b, t, 0.2, 0.28, 500);
      s.tone(b, 'sawtooth', 320, t, 0.2, 0.16, 70);
      break;
    case 'block':
      s.tone(b, 'triangle', 520, t, 0.1, 0.2, 780);
      break;
    case 'death':
      s.tone(b, 'sawtooth', 330, t, 0.7, 0.3, 36);
      s.noise(b, t, 0.5, 0.3, 300);
      break;
    case 'over':
      [12, 7, 3, 0].forEach((n, i) => s.tone(b, 'square', note(n - 12), t + 0.3 + i * 0.16, 0.3, 0.12));
      break;
    case 'snap':
      s.noise(b, t, 0.25, 0.12, 5000, 'highpass');
      break;
    case 'pop':
      s.tone(b, 'square', 196 * Math.pow(2, Math.min(e.n, 36) / 12), t, 0.09, 0.14);
      s.noise(b, t, 0.06, 0.16, 1400);
      break;
    case 'snapEnd':
      s.tone(b, 'sine', 120, t, 0.4, 0.4, 40);
      break;
    case 'pickup':
      s.tone(b, 'sine', 660, t, 0.1, 0.14, 990);
      break;
    case 'life':
      s.tone(b, 'triangle', note(12), t, 0.15, 0.2);
      s.tone(b, 'triangle', note(19), t + 0.12, 0.3, 0.2);
      break;
    case 'tele':
      s.tone(b, 'square', 170, t, 0.22, 0.09, 300);
      break;
    case 'fire':
      s.noise(b, t, 0.07, 0.12, 2400);
      break;
    case 'shock':
      s.tone(b, 'sine', 240, t, 0.12, 0.16, 90);
      break;
    case 'chain':
      s.tone(b, 'square', 1500, t, 0.06, 0.05, 500);
      break;
    case 'latch':
      s.tone(b, 'square', 130, t, 0.07, 0.14);
      break;
    case 'steal':
      s.tone(b, 'square', 500, t, 0.14, 0.08, 220);
      break;
    case 'morph':
      s.tone(b, 'sine', 110, t, 1.8, 0.2, 440);
      s.tone(b, 'triangle', 165, t, 1.8, 0.1, 660);
      break;
    case 'clear':
      [0, 7, 12].forEach((n, i) => s.tone(b, 'triangle', note(n), t + i * 0.09, 0.25, 0.14));
      break;
    case 'bossHit':
      s.tone(b, 'square', 220, t, 0.05, 0.08, 140);
      break;
    case 'bossDown':
      s.noise(b, t, 1.2, 0.35, 400);
      [0, 3, 7, 12, 15].forEach((n, i) => s.tone(b, 'sawtooth', note(n - 12), t + i * 0.12, 0.6, 0.12));
      break;
    case 'win':
      [0, 5, 7, 12, 17, 19, 24].forEach((n, i) => s.tone(b, 'triangle', note(n), t + i * 0.13, 0.5, 0.16));
      break;
  }
}
