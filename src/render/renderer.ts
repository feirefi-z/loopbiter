import { T } from '../tuning';
import type { Game } from '../game/game';
import { wrapDelta } from '../game/space';
import type { Pt } from '../game/tail';
import {
  ATK, BOULDER, COIL, ENTER, FORM, HUSK, KNOT, LANCER, LATCH, MOTH, RIVAL, SEED, TELE, TICK, WEAVER,
  type Boss, type Enemy,
} from '../game/types';
import type { Effects } from './effects';
import { BONE, INK, MUSTARD, PINK, TEAL, VERMILION } from './palette';
import { nudge, project, projectRel, setView, viewAxes, type Projected } from './projection';
import { drawSprite, type Sprites } from './sprites';

export interface Frame {
  ctx: CanvasRenderingContext2D;
  sw: number;
  sh: number;
  top: number;
  u: number; // device pixels per CSS pixel
  g: Game;
  alpha: number;
  fx: Effects;
  sprites: Sprites;
  now: number; // free-running frame clock for idle motion
  reduced: boolean;
}

const TAU = Math.PI * 2;
const FAR_DIM = 0.38;
const JIT = [1, 0.8, 1.1, 0.86, 1.05, 0.9, 1.14, 0.82, 1.02];
const P: Projected = { x: 0, y: 0, s: 1, far: false };
const Q: Projected = { x: 0, y: 0, s: 1, far: false };

let ctx: CanvasRenderingContext2D;
let g: Game;
let A = 0;
let dim = 1;
let paper: CanvasPattern | null = null;

const ix = (o: { x: number; px: number }) => o.px + wrapDelta(o.x - o.px, g.w) * A;
const iy = (o: { y: number; py: number }) => o.py + wrapDelta(o.y - o.py, g.h) * A;
const alpha = (a: number) => (ctx.globalAlpha = a * dim);
const flat = () => ctx.setTransform(1, 0, 0, 1, 0, 0);

function makePaper(): CanvasPattern | null {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = INK;
  for (let i = 0; i < 420; i++) {
    x.globalAlpha = 0.03 + Math.random() * 0.06;
    const s = Math.random() < 0.9 ? 1 : 2;
    x.fillRect(Math.random() * 128, Math.random() * 128, s, s);
  }
  return ctx.createPattern(c, 'repeat');
}

function disc(x: number, y: number, r: number, fill: string | null, stroke: string | null = null, width = 0): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function blob(x: number, y: number, r: number, rot: number, n: number): void {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i * TAU) / n;
    const k = r * JIT[i % JIT.length];
    if (i) ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    else ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
}

// A world-space line that follows the curved surface. Pieces on the wrong side
// of the surface, or broken by the flat view's seam, are skipped.
function path(x0: number, y0: number, dx: number, dy: number, far: boolean, steps: number): void {
  ctx.beginPath();
  let open = false;
  let lx = 0;
  let ly = 0;
  for (let i = 0; i <= steps; i++) {
    project(x0 + (dx * i) / steps, y0 + (dy * i) / steps, 0, P);
    const ok = P.far === far && (!open || Math.hypot(P.x - lx, P.y - ly) < 300 * P.s);
    if (ok && open) ctx.lineTo(P.x, P.y);
    else if (P.far === far) ctx.moveTo(P.x, P.y);
    open = P.far === far;
    lx = P.x;
    ly = P.y;
  }
}

function grid(f: Frame): void {
  const v = viewAxes();
  const curved = v.roll > 0.001;
  const ringed = v.ring > 0.001;
  const na = curved ? 28 : 1;
  const nb = ringed ? 44 : 1;
  ctx.lineWidth = Math.max(1, f.u);
  for (let pass = 0; pass < 2; pass++) {
    const far = pass === 0;
    if (far && v.roll <= 0.6) continue;
    const lines: [boolean, number, boolean][] = [];
    for (let k = 0; k < 6; k++) lines.push([true, wrapDelta((k * v.A) / 6 - v.camA, v.A), k === 0 && v.roll < 1]);
    if (v.roll < 1) lines.push([true, v.A / 2, true]);
    for (let k = 0; k < 10; k++) lines.push([false, wrapDelta((k * v.B) / 10 - v.camB, v.B), k === 0 && v.ring < 1]);
    if (v.ring < 1) lines.push([false, v.B / 2, true]);
    for (const [along, at, edge] of lines) {
      const n = along ? nb : na;
      const span = along ? v.B : v.A;
      ctx.beginPath();
      let open = false;
      for (let i = 0; i <= n; i++) {
        const t = -span / 2 + (span * i) / n;
        projectRel(along ? at : t, along ? t : at, 0, P);
        if (P.far === far && open) ctx.lineTo(P.x, P.y);
        else if (P.far === far) ctx.moveTo(P.x, P.y);
        open = P.far === far;
      }
      ctx.strokeStyle = edge ? INK : TEAL;
      ctx.globalAlpha = (edge ? 0.5 : 0.16) * (far ? 0.4 : 1);
      ctx.setLineDash(edge ? [6 * f.u, 6 * f.u] : []);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function trailPoint(trail: Pt[], dist: number, out: Pt): void {
  let acc = 0;
  for (let i = trail.length - 1; i > 0; i--) {
    const a = trail[i];
    const b = trail[i - 1];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (acc + d >= dist && d > 0) {
      const k = (dist - acc) / d;
      out.x = a.x + (b.x - a.x) * k;
      out.y = a.y + (b.y - a.y) * k;
      return;
    }
    acc += d;
  }
  out.x = trail[0].x;
  out.y = trail[0].y;
}

const chain: Pt[] = [];
const TIP = 10;

function tail(f: Frame, far: boolean): void {
  const n = g.segs.length;
  while (chain.length < n + 1 + TIP) chain.push({ x: 0, y: 0 });
  chain[0].x = g.phx + (g.hx - g.phx) * A;
  chain[0].y = g.phy + (g.hy - g.phy) * A;
  for (let i = 0; i < n; i++) {
    const s = g.segs[i];
    chain[i + 1].x = s.px + (s.x - s.px) * A;
    chain[i + 1].y = s.py + (s.y - s.py) * A;
  }
  for (let i = 1; i <= TIP; i++) trailPoint(g.trail, n * T.tail.spacing + (T.tail.tip * i) / TIP, chain[n + i]);
  const count = n + 1 + TIP;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const off = pass === 0 ? 2.5 * f.u : 0;
    ctx.strokeStyle = pass === 0 ? TEAL : INK;
    alpha(pass === 0 ? 0.6 : 1);
    for (let i = 0; i < count - 1; i++) {
      project(chain[i].x, chain[i].y, 0, P);
      project(chain[i + 1].x, chain[i + 1].y, 0, Q);
      if (P.far !== far || Math.hypot(P.x - Q.x, P.y - Q.y) > 60 * P.s) continue;
      const taper = i < n ? 1 : 0.5 * (1 - (i - n) / TIP);
      ctx.lineWidth = Math.max(1.5, 13 * P.s * taper);
      ctx.beginPath();
      ctx.moveTo(P.x + off, P.y + off);
      ctx.lineTo(Q.x + off, Q.y + off);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
  const doomed = n - g.snapLeft;
  for (let i = 0; i < n; i++) {
    const s = g.segs[i];
    project(chain[i + 1].x, chain[i + 1].y, 0, P);
    if (P.far !== far) continue;
    if (g.snapLeft && i >= doomed) disc(P.x, P.y, (9 + 3 * Math.sin(f.now * 0.6 + i)) * P.s, MUSTARD, INK, 2 * f.u);
    if (s.gun) {
      const a = Math.atan2(chain[i].y - chain[i + 1].y, chain[i].x - chain[i + 1].x);
      drawSprite(ctx, f.sprites.gun[s.gun], P.x, P.y, 2.3 * P.s, a + Math.PI / 2);
      flat();
    } else disc(P.x, P.y, 3.2 * P.s, BONE);
  }
  alpha(1);
}

function rocks(f: Frame, far: boolean): void {
  for (const r of g.rocks) {
    if (r.life < 180 && Math.floor(r.life / 8) % 2) continue;
    project(ix(r), iy(r), 0, P);
    if (P.far !== far) continue;
    const n = r.segs.length;
    if (n === 1) {
      disc(P.x, P.y, 6.5 * P.s, MUSTARD, INK, 2 * f.u);
      continue;
    }
    blob(P.x, P.y, (8 + n * 4) * P.s, r.life * 0.01, 7);
    ctx.fillStyle = INK;
    ctx.fill();
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + r.life * 0.01;
      disc(P.x + Math.cos(a) * n * 2.4 * P.s, P.y + Math.sin(a) * n * 2.4 * P.s, 3 * P.s, MUSTARD);
    }
  }
}

function warnings(f: Frame, far: boolean): void {
  ctx.strokeStyle = VERMILION;
  for (const e of g.enemies) {
    if (e.dead || e.delay > 0) continue;
    const x = ix(e);
    const y = iy(e);
    if (e.type === LANCER && e.state === TELE) {
      const len = T.lancer.run * T.lancer.speed * e.tele;
      ctx.lineWidth = (1 + 5 * e.tele) * f.u;
      ctx.setLineDash([10 * f.u, 8 * f.u]);
      path(x, y, Math.cos(e.ang) * len, Math.sin(e.ang) * len, far, 10);
      ctx.stroke();
    } else if ((e.type === HUSK || e.type === RIVAL) && e.tele > 0) {
      ctx.lineWidth = (1 + 3 * e.tele) * f.u;
      ctx.setLineDash([]);
      const fan = e.type === HUSK ? 1 : 0;
      for (let i = -fan; i <= fan; i++) {
        const a = e.ang + i * T.husk.spread;
        path(x + Math.cos(a) * e.r, y + Math.sin(a) * e.r, Math.cos(a) * 70 * e.tele, Math.sin(a) * 70 * e.tele, far, 3);
        ctx.stroke();
      }
    } else if ((e.type === MOTH || e.type === TICK || e.type === COIL) && e.tele > 0) {
      project(x, y, 0, P);
      if (P.far !== far) continue;
      ctx.setLineDash([]);
      disc(P.x, P.y, (e.r + 18 - 14 * e.tele) * P.s, null, VERMILION, 2.5 * f.u);
    }
    const p = g.thread(e);
    if (p) {
      const live = e.t >= T.weaver.arm && p.t >= T.weaver.arm;
      ctx.lineWidth = (live ? 5 : 2) * f.u;
      ctx.setLineDash(live ? [] : [3 * f.u, 9 * f.u]);
      const wob = live ? Math.sin(f.now * 0.7) * 3 : 0;
      path(x + wob, y, g.dx(e.x, p.x), g.dy(e.y, p.y), far, 12);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}

function creatures(f: Frame, far: boolean): void {
  for (const e of g.enemies) {
    if (e.dead || e.delay > 0 || e.type >= KNOT) continue;
    if (e.type === RIVAL && e.trail && e.trail.length > 2) {
      ctx.strokeStyle = PINK;
      ctx.lineCap = 'round';
      for (let i = e.trail.length - 1; i >= 5; i -= 5) {
        const a = e.trail[i];
        const b = e.trail[i - 5];
        project(a.x, a.y, 0, P);
        project(b.x, b.y, 0, Q);
        if (P.far !== far || Math.hypot(P.x - Q.x, P.y - Q.y) > 60 * P.s) continue;
        ctx.lineWidth = 7 * P.s;
        ctx.beginPath();
        ctx.moveTo(P.x, P.y);
        ctx.lineTo(Q.x, Q.y);
        ctx.stroke();
        disc(Q.x, Q.y, 2 * P.s, INK);
      }
      ctx.lineCap = 'butt';
    }
    let hop = 0;
    let sx = e.hit > 0 ? 1.3 : 1;
    let sy = e.hit > 0 ? 0.75 : 1;
    let px = 2.8;
    let rot = e.ang + Math.PI / 2;
    if (e.state === ENTER && e.t < 20) px *= e.t / 20;
    if (e.type === MOTH) {
      sx *= 1 - (e.tele > 0 ? 0.55 * Math.abs(Math.sin(f.now * 0.9)) : 0.18 * Math.abs(Math.sin(f.now * 0.12 + e.id)));
      hop = e.tele * 12;
    } else if (e.type === TICK) {
      sx *= 1 + 0.4 * e.tele;
      sy *= 1 - 0.3 * e.tele;
      if (e.state === LATCH) px *= 0.85;
    } else if (e.type === LANCER) {
      sy *= 1 + 0.5 * e.tele;
      sx *= 1 - 0.25 * e.tele;
    } else if (e.type === WEAVER) {
      rot = e.state === FORM ? 0 : f.now * 0.04 + e.id;
      px *= 1 + 0.12 * e.tele * Math.sin(f.now * 0.5);
    } else if (e.type === HUSK) px *= 1.15 + 0.18 * e.tele * Math.abs(Math.sin(f.now * 0.5));
    else if (e.type === RIVAL) sx *= 1 + 0.35 * e.tele;
    if (f.reduced) {
      sx = sy = 1;
      hop = 0;
    }
    project(ix(e), iy(e), hop, P);
    if (P.far !== far) continue;
    alpha(e.state === ENTER ? 0.5 : 1);
    drawSprite(ctx, f.sprites.foe[e.type], P.x, P.y, px * P.s, rot, sx, sy);
  }
  alpha(1);
  flat();
}

function link(a: Enemy, b: Enemy, far: boolean, width: number): void {
  project(ix(a), iy(a), 0, P);
  project(ix(b), iy(b), 0, Q);
  if (P.far !== far || Math.hypot(P.x - Q.x, P.y - Q.y) > 300 * P.s) return;
  ctx.lineWidth = width * P.s;
  ctx.beginPath();
  ctx.moveTo(P.x, P.y);
  ctx.lineTo(Q.x, Q.y);
  ctx.stroke();
}

function knot(f: Frame, b: Boss, far: boolean): void {
  const core = b.head!;
  const live = b.parts.filter((c) => !c.dead);
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  for (const c of live) if (c.state !== FORM && c.state !== ENTER) link(core, c, far, 5);
  ctx.strokeStyle = VERMILION;
  const star = [0, 2, 4, 1, 3].map((i) => live.find((c) => c.link === i)).filter((c): c is Enemy => !!c && c.state === FORM);
  for (let i = 0; i < star.length; i++) link(star[i], star[(i + 1) % star.length], far, 11);
  for (const c of star) link(core, c, far, 11);
  ctx.lineCap = 'butt';
  project(ix(core), iy(core), 0, P);
  if (P.far === far && !core.dead) {
    const r = core.r * (1 - 0.25 * core.tele) * P.s;
    disc(P.x, P.y, r, VERMILION, INK, 3 * f.u);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(P.x, P.y, r * 0.8, r * 0.34, b.a * 2 + (i * Math.PI) / 3, 0, TAU);
      ctx.stroke();
    }
  }
  for (const c of live) {
    const shake = c.state === TELE ? Math.sin(f.now * 1.3) * 3 * c.tele : 0;
    project(ix(c) + shake, iy(c), 0, P);
    if (P.far !== far) continue;
    const r = c.r * (c.hit > 0 ? 1.2 : 1) * P.s;
    if (c.state === ATK) {
      disc(P.x, P.y, r, MUSTARD, VERMILION, 5 * P.s);
      disc(P.x, P.y, r * 0.3 * (c.hp / T.enemy[COIL].hp), INK);
    } else disc(P.x, P.y, r * 0.8, VERMILION, INK, 2.5 * f.u);
  }
}

function orchard(f: Frame, b: Boss, far: boolean): void {
  for (const c of b.parts) {
    if (c.dead) continue;
    project(ix(c), iy(c), 0, P);
    if (P.far !== far) continue;
    const r = c.r * P.s;
    if (c.type === SEED) {
      if (c.tele > 0) disc(P.x, P.y, (42 - 28 * c.tele) * P.s, null, INK, 2 * f.u);
      disc(P.x, P.y, r, MUSTARD, INK, 3 * f.u);
      disc(P.x, P.y, r * 0.35, INK);
      continue;
    }
    if (c.tele > 0) {
      const br = (4 + 12 * c.tele) * P.s;
      disc(P.x + Math.cos(c.ang) * (r + br * 0.4), P.y + Math.sin(c.ang) * (r + br * 0.4), br, VERMILION, INK, 2 * f.u);
    }
    blob(P.x, P.y, r * (c.hit > 0 ? 1.1 : 1), c.link, 9);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 4 * P.s;
    ctx.stroke();
    const cracks = Math.floor((1 - c.hp / T.enemy[BOULDER].hp) * 4);
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 2 * f.u;
    for (let i = 0; i < cracks; i++) {
      const a = c.link + i * 1.9;
      ctx.beginPath();
      ctx.moveTo(P.x + Math.cos(a) * r * 0.15, P.y + Math.sin(a) * r * 0.15);
      ctx.lineTo(P.x + Math.cos(a + 0.4) * r * 0.75, P.y + Math.sin(a + 0.4) * r * 0.75);
      ctx.stroke();
    }
  }
}

function otherEnd(f: Frame, b: Boss, far: boolean): void {
  const head = b.head!;
  if (head.dead) return;
  ctx.lineCap = 'round';
  ctx.strokeStyle = VERMILION;
  let prev = head;
  for (const c of b.parts) {
    link(prev, c, far, 32);
    prev = c;
  }
  ctx.lineCap = 'butt';
  for (let i = 0; i < b.parts.length; i++) {
    const c = b.parts[i];
    project(ix(c), iy(c), 0, P);
    if (P.far !== far) continue;
    if (i === b.parts.length - 1) {
      const r = c.r * (c.hit > 0 ? 1.25 : 1 + 0.08 * Math.sin(f.now * 0.2)) * P.s;
      ctx.beginPath();
      ctx.moveTo(P.x, P.y - r * 1.3);
      ctx.lineTo(P.x + r * 1.3, P.y);
      ctx.lineTo(P.x, P.y + r * 1.3);
      ctx.lineTo(P.x - r * 1.3, P.y);
      ctx.closePath();
      ctx.fillStyle = MUSTARD;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3 * f.u;
      ctx.stroke();
      disc(P.x, P.y, r * 0.4 * (c.hp / T.enemy[c.type].hp), INK);
    } else if (i % 2 === 0) disc(P.x, P.y, 5 * P.s, INK);
  }
  project(ix(head), iy(head), 0, P);
  if (P.far !== far) return;
  const r = head.r * (1 + 0.3 * head.tele) * P.s;
  disc(P.x, P.y, r, VERMILION, INK, 3 * f.u);
  for (const side of [-1, 1]) {
    const a = head.ang + side * 0.7;
    disc(P.x + Math.cos(a) * r * 0.55, P.y + Math.sin(a) * r * 0.55, r * 0.22, BONE, INK, 2 * f.u);
  }
  if (head.tele > 0) disc(P.x + Math.cos(head.ang) * r, P.y + Math.sin(head.ang) * r, r * 0.4 * head.tele, INK);
}

function boss(f: Frame, far: boolean): void {
  const b = g.boss;
  if (!b) return;
  const fade = dim;
  dim *= 0.25 + 0.75 * Math.min(1, b.t / 70);
  alpha(1);
  if (b.kind === 1) knot(f, b, far);
  else if (b.kind === 2) orchard(f, b, far);
  else otherEnd(f, b, far);
  dim = fade;
  alpha(1);
}

function shots(f: Frame, far: boolean, hostile: boolean): void {
  for (const b of g.bullets) {
    if (!b.on || (b.kind === 1) !== hostile) continue;
    project(ix(b), iy(b), 0, P);
    if (P.far !== far) continue;
    if (hostile) {
      disc(P.x, P.y, 6.5 * P.s, VERMILION, INK, 1.5 * f.u);
      disc(P.x, P.y, 2.2 * P.s, BONE);
    } else if (b.kind === 2) {
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 4 * P.s;
      ctx.beginPath();
      ctx.moveTo(P.x, P.y);
      ctx.lineTo(P.x - b.vx * 1.6 * P.s, P.y - b.vy * 1.6 * P.s);
      ctx.stroke();
    } else {
      const s = 6 * P.s;
      ctx.fillStyle = INK;
      ctx.fillRect(P.x - s / 2, P.y - s / 2, s, s);
    }
  }
}

function head(f: Frame, far: boolean): void {
  project(g.phx + (g.hx - g.phx) * A, g.phy + (g.hy - g.phy) * A, 0, P);
  if (P.far !== far) return;
  if (g.invuln > 0) {
    disc(P.x, P.y, (20 + 4 * Math.sin(f.now * 0.4)) * P.s, null, TEAL, 2.5 * f.u);
    if (Math.floor(f.now / 4) % 2) return;
  }
  drawSprite(ctx, f.sprites.head, P.x, P.y, 3.1 * P.s, Math.atan2(g.hvy, g.hvx) + Math.PI / 2);
  flat();
}

export function drawWorld(f: Frame): void {
  ctx = f.ctx;
  g = f.g;
  A = f.alpha;
  flat();
  ctx.globalAlpha = 1;
  ctx.fillStyle = BONE;
  ctx.fillRect(0, 0, f.sw, f.sh);
  paper ??= makePaper();
  if (paper) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, f.sw, f.sh);
  }
  ctx.imageSmoothingEnabled = false;
  const v = g.view;
  setView({
    sw: f.sw, sh: f.sh, top: f.top, w: g.w, h: g.h,
    px: g.phx + (g.hx - g.phx) * A, py: g.phy + (g.hy - g.phy) * A,
    roll: v.roll, follow: v.follow, ring: v.ring,
  });
  if (f.fx.shake > 0) nudge((Math.random() - 0.5) * f.fx.shake * f.u, (Math.random() - 0.5) * f.fx.shake * f.u);
  grid(f);
  const curved = v.roll > 0.6;
  for (const far of curved ? [true, false] : [false]) {
    dim = far ? FAR_DIM : 1;
    alpha(1);
    rocks(f, far);
    boss(f, far);
    warnings(f, far);
    creatures(f, far);
    shots(f, far, false);
    tail(f, far);
  }
  dim = 1;
  alpha(1);
  f.fx.drawLoop(ctx);
  f.fx.draw(ctx, f.u);
  // Danger and the head go on last so nothing decorative can cover them.
  for (const far of curved ? [true, false] : [false]) {
    dim = far ? FAR_DIM : 1;
    alpha(1);
    shots(f, far, true);
    head(f, far);
  }
  dim = 1;
  ctx.globalAlpha = 1;
}
