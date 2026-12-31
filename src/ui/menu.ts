import { print, text, textWidth } from '../render/font';
import { BONE, INK, PINK, TEAL } from '../render/palette';

export interface Item {
  label: () => string;
  act: () => void;
  off?: () => boolean;
}

export interface Screen {
  title: string;
  logo?: boolean;
  lines?: () => string[];
  items: Item[];
  back?: () => void;
  veil?: boolean; // draw over the live game instead of a blank sheet
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Menus are drawn on the game canvas in the game's own typeface.
export class Menu {
  screen: Screen | null = null;
  private sel = 0;
  private rects: Rect[] = [];

  open(screen: Screen | null): void {
    this.screen = screen;
    this.sel = 0;
    this.rects = [];
    if (screen) while (screen.items[this.sel]?.off?.()) this.sel++;
  }

  private move(d: number): void {
    const items = this.screen!.items;
    for (let i = 0; i < items.length; i++) {
      this.sel = (this.sel + d + items.length) % items.length;
      if (!items[this.sel].off?.()) return;
    }
  }

  // Returns true when the key was used.
  key(code: string): boolean {
    if (!this.screen) return false;
    if (code === 'ArrowUp' || code === 'KeyW') this.move(-1);
    else if (code === 'ArrowDown' || code === 'KeyS') this.move(1);
    else if (code === 'Enter' || code === 'Space') this.fire(this.sel);
    else if (code === 'Escape' || code === 'KeyP') this.screen.back?.();
    else return false;
    return true;
  }

  private fire(i: number): void {
    const item = this.screen?.items[i];
    if (item && !item.off?.()) {
      this.sel = i;
      item.act();
    }
  }

  tap(x: number, y: number): void {
    const i = this.rects.findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    if (i >= 0) this.fire(i);
  }

  hover(x: number, y: number): void {
    const i = this.rects.findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    if (i >= 0 && !this.screen?.items[i].off?.()) this.sel = i;
  }

  draw(ctx: CanvasRenderingContext2D, sw: number, sh: number, u: number, top: number, bottom: number): void {
    const s = this.screen;
    if (!s) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = s.veil ? 0.86 : 1;
    ctx.fillStyle = BONE;
    if (s.veil) ctx.fillRect(0, 0, sw, sh);
    ctx.globalAlpha = 1;

    const lines = s.lines?.() ?? [];
    const size = Math.max(2, Math.min(Math.round(3 * u), Math.floor((sw * 0.84) / (22 * 6))));
    const row = Math.max(46 * u, size * 11);
    const titleSize = s.logo
      ? Math.max(3, Math.min(Math.round(9 * u), Math.floor((sw * 0.88) / (s.title.length * 6))))
      : Math.max(3, Math.min(Math.round(5 * u), Math.floor((sw * 0.88) / (s.title.length * 6))));
    const block = titleSize * 5 + (lines.length ? size * 9 * lines.length + size * 4 : 0) + size * 8 + row * s.items.length;
    let y = top + Math.max(8 * u, (sh - top - bottom - block) / 2);

    print(ctx, s.title, sw / 2, y, titleSize, INK, PINK, 0.5);
    y += titleSize * 5 + size * 8;
    for (const line of lines) {
      text(ctx, line, sw / 2, y, size, INK, 0.5);
      y += size * 9;
    }
    y += size * 2;

    this.rects = [];
    s.items.forEach((item, i) => {
      const label = item.label();
      const w = Math.max(textWidth(label, size) + size * 10, 180 * u);
      const r = { x: sw / 2 - w / 2, y, w, h: row - 6 * u };
      this.rects.push(r);
      const off = item.off?.() ?? false;
      ctx.globalAlpha = off ? 0.35 : 1;
      if (i === this.sel && !off) {
        ctx.fillStyle = INK;
        ctx.fillRect(r.x + 3 * u, r.y + 3 * u, r.w, r.h);
        ctx.fillStyle = TEAL;
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
      text(ctx, label, sw / 2, r.y + (r.h - size * 5) / 2, size, i === this.sel && !off ? BONE : INK, 0.5);
      ctx.globalAlpha = 1;
      y += row;
    });
  }
}
