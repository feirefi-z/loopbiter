import type { Pt } from '../game/tail';
import type { Ev } from '../game/types';
import { print } from './font';
import { INK, MUSTARD, PINK, TEAL, VERMILION } from './palette';
import { project, type Projected } from './projection';

interface Fleck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

interface Bolt {
  pts: Pt[];
  life: number;
}

interface Note {
  x: number;
  y: number;
  str: string;
  life: number;
}

const FLECKS = 260;
const P: Projected = { x: 0, y: 0, s: 1, far: false };

// Everything here is decoration: it reads game events and never feeds back.
export class Effects {
  reduced = false;
  shake = 0;
  private flecks: Fleck[] = [];
  private next = 0;
  private rings: Ring[] = [];
  private bolts: Bolt[] = [];
  private notes: Note[] = [];
  private loop: { poly: Pt[]; cx: number; cy: number; t: number } | null = null;

  constructor() {
    for (let i = 0; i < FLECKS; i++) this.flecks.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: INK });
  }

  private burst(x: number, y: number, n: number, color: string, speed: number): void {
    if (this.reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const f = this.flecks[this.next];
      this.next = (this.next + 1) % FLECKS;
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      f.x = x;
      f.y = y;
      f.vx = Math.cos(a) * v;
      f.vy = Math.sin(a) * v;
      f.max = f.life = 14 + Math.random() * 16;
      f.size = 2 + Math.random() * 4;
      f.color = color;
    }
  }

  private ring(x: number, y: number, r: number, color: string, life = 14): void {
    this.rings.push({ x, y, r, life, max: life, color });
  }

  private note(x: number, y: number, str: string): void {
    this.notes.push({ x, y, str, life: 50 });
  }

  private jolt(n: number): void {
    if (!this.reduced) this.shake = Math.max(this.shake, n);
  }

  on(e: Ev): void {
    switch (e.k) {
      case 'boom':
        this.burst(e.x, e.y, 6 + e.n / 3, VERMILION, 2 + e.n / 12);
        this.ring(e.x, e.y, e.n * 1.6, INK, 10);
        if (e.n > 20) this.jolt(4);
        break;
      case 'capture':
        this.burst(e.x, e.y, 6, TEAL, 2);
        break;
      case 'loop': {
        const poly = e.pts ?? [];
        let cx = 0;
        let cy = 0;
        for (const p of poly) {
          cx += p.x;
          cy += p.y;
        }
        this.loop = { poly, cx: cx / (poly.length || 1), cy: cy / (poly.length || 1), t: 0 };
        if (e.n > 0) this.note(e.x, e.y - 30, `+${50 * e.n * e.n}`);
        this.jolt(2 + e.n);
        break;
      }
      case 'sever':
        this.burst(e.x, e.y, 12, INK, 3);
        this.ring(e.x, e.y, 34, VERMILION);
        this.jolt(5);
        break;
      case 'block':
        this.ring(e.x, e.y, 26, TEAL);
        this.burst(e.x, e.y, 6, TEAL, 2);
        break;
      case 'death':
        this.burst(e.x, e.y, 30, INK, 5);
        this.ring(e.x, e.y, 90, VERMILION, 24);
        this.jolt(9);
        break;
      case 'snap':
        this.note(e.x, e.y - 30, `+${e.n * e.n * 10}`);
        break;
      case 'pop':
        this.burst(e.x, e.y, 7, MUSTARD, 3.5);
        this.ring(e.x, e.y, 80, MUSTARD, 12);
        this.jolt(2 + Math.min(4, e.n / 6));
        break;
      case 'pickup':
        this.ring(e.x, e.y, 20, MUSTARD, 10);
        break;
      case 'tink':
        this.burst(e.x, e.y, 2, INK, 1.5);
        break;
      case 'shock':
        this.ring(e.x, e.y, e.n, TEAL, 10);
        break;
      case 'chain':
        if (e.pts) this.bolts.push({ pts: e.pts, life: 8 });
        break;
      case 'steal':
        this.ring(e.x, e.y, 24, PINK, 12);
        break;
      case 'bossHit':
        this.burst(e.x, e.y, 3, VERMILION, 2);
        break;
      case 'bossDown':
        this.burst(e.x, e.y, 60, VERMILION, 7);
        this.ring(e.x, e.y, 220, INK, 40);
        this.jolt(12);
        break;
      case 'life':
        this.note(e.x, e.y - 40, '+1 LIFE');
        break;
    }
  }

  // dt is in 60 Hz frames; frozen is true while the game holds a loop freeze.
  update(dt: number, frozen: boolean): void {
    this.shake = Math.max(0, this.shake - dt * 0.9);
    if (this.loop && (this.loop.t += dt) > 22) this.loop = null;
    if (frozen) return;
    for (const f of this.flecks) {
      if (f.life <= 0) continue;
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.93;
      f.vy *= 0.93;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) if ((this.rings[i].life -= dt) <= 0) this.rings.splice(i, 1);
    for (let i = this.bolts.length - 1; i >= 0; i--) if ((this.bolts[i].life -= dt) <= 0) this.bolts.splice(i, 1);
    for (let i = this.notes.length - 1; i >= 0; i--) {
      this.notes[i].y -= 0.6 * dt;
      if ((this.notes[i].life -= dt) <= 0) this.notes.splice(i, 1);
    }
  }

  // The closing loop: a held block of ink that snaps inward to its centre.
  drawLoop(ctx: CanvasRenderingContext2D): void {
    const l = this.loop;
    if (!l || l.poly.length < 3) return;
    const k = l.t < 5 ? 1 : Math.max(0, 1 - (l.t - 5) / 14);
    const shrink = this.reduced ? 1 : k * k;
    ctx.beginPath();
    for (let i = 0; i < l.poly.length; i++) {
      const p = l.poly[i];
      project(l.cx + (p.x - l.cx) * shrink, l.cy + (p.y - l.cy) * shrink, 0, P);
      if (i) ctx.lineTo(P.x, P.y);
      else ctx.moveTo(P.x, P.y);
    }
    ctx.closePath();
    ctx.globalAlpha = this.reduced ? 0.5 * k : 0.82;
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  draw(ctx: CanvasRenderingContext2D, u: number): void {
    for (const f of this.flecks) {
      if (f.life <= 0) continue;
      project(f.x, f.y, 0, P);
      const s = f.size * P.s * (f.life / f.max);
      ctx.fillStyle = f.color;
      ctx.fillRect(P.x - s / 2, P.y - s / 2, s, s);
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      project(r.x, r.y, 0, P);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, 5 * P.s * (1 - k));
      ctx.beginPath();
      ctx.arc(P.x, P.y, r.r * P.s * (0.3 + 0.7 * k), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = TEAL;
    for (const b of this.bolts) {
      ctx.lineWidth = Math.max(1, 3 * u * (b.life / 8));
      ctx.beginPath();
      let lx = 0;
      let ly = 0;
      b.pts.forEach((p, i) => {
        project(p.x, p.y, 0, P);
        if (i && Math.hypot(P.x - lx, P.y - ly) < 500 * u) ctx.lineTo(P.x, P.y);
        else ctx.moveTo(P.x, P.y);
        lx = P.x;
        ly = P.y;
      });
      ctx.stroke();
    }
    for (const n of this.notes) {
      project(n.x, n.y, 0, P);
      ctx.globalAlpha = Math.min(1, n.life / 15);
      print(ctx, n.str, P.x, P.y, Math.max(2, Math.round(2 * u)), MUSTARD, INK, 0.5);
    }
    ctx.globalAlpha = 1;
  }
}
