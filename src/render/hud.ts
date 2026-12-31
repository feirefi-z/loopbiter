import { T } from '../tuning';
import type { Game } from '../game/game';
import { stageInfo } from '../game/waves';
import { print, text, textWidth } from './font';
import { BONE, INK, MUSTARD, PINK, TEAL } from './palette';
import { drawSprite, type Sprites } from './sprites';

export interface Ui {
  sw: number;
  sh: number;
  u: number;
  safe: { t: number; r: number; b: number; l: number };
  touch: boolean;
  left: boolean;
}

export interface Layout {
  top: number;
  snap: { x: number; y: number; r: number };
  pause: { x: number; y: number; r: number };
}

export function layout(ui: Ui): Layout {
  const { u, safe } = ui;
  return {
    top: safe.t + 52 * u,
    snap: { x: ui.left ? safe.l + 60 * u : ui.sw - safe.r - 60 * u, y: ui.sh - safe.b - 66 * u, r: 40 * u },
    pause: { x: ui.sw / 2, y: safe.t + 24 * u, r: 22 * u },
  };
}

const PROMPTS = [
  ['ARROWS TO STEER', 'DRAG TO STEER'],
  ['FLY A LOOP AROUND THEM', 'FLY A LOOP AROUND THEM'],
  ['SPACE TO SNAP', 'TAP SNAP'],
];

function banner(ctx: CanvasRenderingContext2D, ui: Ui, str: string, y: number, fade: number): void {
  const size = Math.max(2, Math.min(Math.round(5 * ui.u), Math.floor((ui.sw * 0.86) / (str.length * 6))));
  ctx.globalAlpha = fade;
  const w = textWidth(str, size);
  ctx.fillStyle = BONE;
  ctx.fillRect(ui.sw / 2 - w / 2 - 2 * size, y - 2 * size, w + 4 * size, 9 * size);
  print(ctx, str, ui.sw / 2, y, size, INK, PINK, 0.5);
  ctx.globalAlpha = 1;
}

// Score, lives, tail length and Snap readiness. Nothing else lives up here.
export function drawHud(ctx: CanvasRenderingContext2D, g: Game, ui: Ui, sprites: Sprites, now: number): void {
  const { u, safe } = ui;
  const L = layout(ui);
  const big = Math.round(3 * u);
  const small = Math.max(1, Math.round(2 * u));
  const x0 = safe.l + 12 * u;
  const y0 = safe.t + 10 * u;
  print(ctx, String(g.score), x0, y0, big, INK, PINK);

  for (let i = 0; i < Math.min(g.lives, T.maxLives); i++) {
    drawSprite(ctx, sprites.head, ui.sw - safe.r - (20 + i * 24) * u, y0 + 8 * u, 2 * u, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const n = g.segs.length;
  const ready = g.snapReady;
  const bw = Math.min(150 * u, ui.sw * 0.4);
  const by = y0 + big * 5 + 7 * u;
  const bh = 6 * u;
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.18;
  ctx.fillRect(x0, by, bw, bh);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ready ? TEAL : INK;
  ctx.fillRect(x0, by, (bw * n) / T.tail.max, bh);
  ctx.fillStyle = MUSTARD;
  ctx.fillRect(x0 + (bw * T.snap.min) / T.tail.max - u, by - 2 * u, 2 * u, bh + 4 * u);
  const pulse = ready && Math.floor(now / 20) % 2 === 0;
  text(ctx, ready ? `SNAP +${n * n * 10}` : `TAIL ${n}`, x0 + bw + 8 * u, by - (small * 5 - bh) / 2, small, ready ? (pulse ? TEAL : INK) : INK);

  if (ui.touch) {
    const s = L.snap;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.globalAlpha = ready ? 0.95 : 0.25;
    ctx.fillStyle = ready ? TEAL : BONE;
    ctx.fill();
    ctx.lineWidth = 3 * u;
    ctx.strokeStyle = INK;
    ctx.stroke();
    text(ctx, 'SNAP', s.x, s.y - small * 2.5, small, ready ? BONE : INK, 0.5);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = INK;
    ctx.fillRect(L.pause.x - 6 * u, L.pause.y - 8 * u, 4 * u, 16 * u);
    ctx.fillRect(L.pause.x + 2 * u, L.pause.y - 8 * u, 4 * u, 16 * u);
    ctx.globalAlpha = 1;
  }

  const mid = L.top + (ui.sh - L.top) * 0.3;
  if (g.phase === 'intro' && !g.morphing) {
    const t = g.phaseT / T.flow.intro;
    banner(ctx, ui, stageInfo(g.mode, g.stage).label, mid, Math.min(1, t * 5, (1 - t) * 5 + 0.2));
  } else if (g.phase === 'tutorial' && g.tut < 3) {
    banner(ctx, ui, PROMPTS[g.tut][ui.touch ? 1 : 0], L.top + (ui.sh - L.top) * 0.42, Math.min(1, g.phaseT / 20));
  }
}
