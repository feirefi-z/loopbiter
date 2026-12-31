import type { Synth } from './synth';

const _ = -99;
const ROOT = 73.42; // D2
const hz = (semi: number) => ROOT * Math.pow(2, semi / 12);

interface Groove {
  bpm: number;
  roots: number[]; // one per bar
  bass: number[]; // 16 steps
  kick: number[];
}

// An original bass-led groove, and one variation per boss.
const GROOVES: Groove[] = [
  { bpm: 124, roots: [0, 0, -4, -2], bass: [0, _, 0, 12, _, 0, _, 10, 0, _, 7, _, 0, 3, _, 5], kick: [0, 4, 8, 12] },
  { bpm: 116, roots: [0, 1, 0, 1], bass: [0, _, _, 0, 12, _, 0, _, 1, _, _, 1, 13, _, 10, _], kick: [0, 6, 8, 14] },
  { bpm: 132, roots: [0, -2, 3, -4], bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 12, _, _, 10, 7], kick: [0, 3, 6, 8, 11, 14] },
  { bpm: 144, roots: [0, 0, 5, 3], bass: [0, 12, 0, 12, 0, 12, 10, 12, 0, 12, 0, 12, 7, 12, 10, 15], kick: [0, 4, 8, 10, 12] },
];
const ARP = [0, 7, 12, 15, 12, 7, 3, 7];
const LEAD = [7, _, _, 10, _, 7, _, 5, _, _, 3, _, 5, _, 7, _, 12, _, _, 10, _, 7, _, 10, _, _, _, _, 15, 14, 12, 10];

// Lookahead scheduler: a coarse timer queues notes slightly ahead on the audio clock.
export class Music {
  layers = 0; // grows with the tail
  groove = 0;
  private drop = 0; // steps left of the post-Snap breakdown
  private step = 0;
  private next = 0;
  private timer = 0;

  constructor(private synth: Synth) {}

  start(): void {
    if (this.timer || !this.synth.ctx) return;
    this.next = this.synth.now + 0.06;
    this.timer = window.setInterval(() => this.pump(), 25);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
  }

  breakdown(): void {
    this.drop = 32;
  }

  private pump(): void {
    const s = this.synth;
    if (!s.ctx || s.ctx.state !== 'running') return;
    if (this.next < s.now) this.next = s.now + 0.03;
    while (this.next < s.now + 0.12) {
      this.play(this.step, this.next);
      this.next += 60 / GROOVES[this.groove].bpm / 4;
      this.step++;
      if (this.drop > 0) this.drop--;
    }
  }

  private play(step: number, at: number): void {
    const s = this.synth;
    const g = GROOVES[this.groove];
    const bus = s.music;
    const i = step % 16;
    const root = g.roots[Math.floor(step / 16) % g.roots.length];
    const layers = this.drop > 0 ? 0 : this.layers;
    const len = 60 / g.bpm / 4;

    if (g.bass[i] !== _) {
      s.tone(bus, 'sawtooth', hz(root + g.bass[i]), at, len * 1.7, 0.16);
      s.tone(bus, 'square', hz(root + g.bass[i] - 12), at, len * 1.5, 0.1);
    }
    if (g.kick.includes(i)) s.tone(bus, 'sine', 150, at, 0.14, 0.5, 40);
    if (i === 4 || i === 12) s.noise(bus, at, 0.11, 0.16, 1800);
    if (i % 2 === 0 || layers >= 3) s.noise(bus, at, 0.03, i % 4 === 2 ? 0.07 : 0.035, 7000, 'highpass');
    if (layers >= 1) s.tone(bus, 'square', hz(root + 24 + ARP[step % ARP.length]), at, len * 0.9, 0.035);
    if (layers >= 2 && LEAD[step % 32] !== _) s.tone(bus, 'triangle', hz(root + 36 + LEAD[step % 32]), at, len * 2.4, 0.09);
    if (layers >= 3 && i === 0) {
      for (const n of [24, 31, 34]) s.tone(bus, 'sawtooth', hz(root + n) * 1.004, at, len * 7, 0.03);
    }
  }
}
