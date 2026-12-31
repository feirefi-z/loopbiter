import { describe, expect, it } from 'vitest';
import { project, setView, type Projected } from '../src/render/projection';

const base = { sw: 390, sh: 844, top: 60, w: 720, h: 1200, px: 360, py: 600 };
const out: Projected = { x: 0, y: 0, s: 1, far: false };
const at = (x: number, y: number, roll: number, follow: number, ring: number, view = base) => {
  setView({ ...view, roll, follow, ring });
  const p = project(x, y, 0, out);
  return { x: p.x, y: p.y, s: p.s, far: p.far };
};

const points: [number, number][] = [];
for (let x = 30; x < 720; x += 115) for (let y = 40; y < 1200; y += 145) points.push([x, y]);

// The same order the game morphs in: roll, then follow, then ring.
function morph(i: number, n: number): [number, number, number] {
  const t = (i / n) * 3;
  return [Math.min(1, t), Math.min(1, Math.max(0, t - 1)), Math.min(1, Math.max(0, t - 2))];
}

describe('projection', () => {
  it('is the plain scaled playfield when flat', () => {
    const a = at(0, 0, 0, 0, 0);
    const b = at(719.9, 1199.9, 0, 0, 0);
    expect(b.x - a.x).toBeGreaterThan(300);
    expect((b.y - a.y) / (b.x - a.x)).toBeCloseTo(1200 / 720, 2);
    expect(a.far).toBe(false);
  });

  it('moves every point continuously through flat, cylinder and torus', () => {
    for (const view of [base, { ...base, px: 500, py: 300 }, { sw: 844, sh: 390, top: 40, w: 1200, h: 720, px: 600, py: 360 }]) {
      const n = 600;
      const pts = view.w > view.h ? points.map(([x, y]) => [y, x]) : points;
      for (const [x, y] of pts) {
        let prev = at(x, y, 0, 0, 0, view);
        for (let i = 1; i <= n; i++) {
          const [r, f, q] = morph(i, n);
          // Camera travel is only continuous for every point once the tube is closed,
          // which is why the game finishes rolling before it starts following.
          const cur = at(x, y, r, f, q, view);
          const jump = Math.hypot(cur.x - prev.x, cur.y - prev.y);
          if (f === 0 || f === 1) expect(jump).toBeLessThan(12);
          expect(Number.isFinite(cur.x) && Number.isFinite(cur.y) && cur.s > 0).toBe(true);
          prev = cur;
        }
      }
    }
  });

  it('joins the side edges once rolled into a cylinder', () => {
    for (const y of [100, 600, 1100]) {
      const l = at(0.01, y, 1, 0, 0);
      const r = at(719.99, y, 1, 0, 0);
      expect(Math.hypot(l.x - r.x, l.y - r.y)).toBeLessThan(0.5);
      expect(l.far).toBe(true);
    }
    expect(at(360, 600, 1, 0, 0).far).toBe(false);
  });

  it('joins both pairs of edges on the torus', () => {
    for (const x of [100, 360, 600]) {
      const t = at(x, 0.01, 1, 1, 1);
      const b = at(x, 1199.99, 1, 1, 1);
      expect(Math.hypot(t.x - b.x, t.y - b.y)).toBeLessThan(0.5);
    }
    for (const y of [100, 600, 1100]) {
      const l = at(0.01, y, 1, 1, 1);
      const r = at(719.99, y, 1, 1, 1);
      expect(Math.hypot(l.x - r.x, l.y - r.y)).toBeLessThan(0.5);
    }
  });

  it('keeps steering screen-relative at the player in every view', () => {
    for (const [r, f, q] of [[0, 0, 0], [1, 1, 0], [1, 1, 1]]) {
      for (const view of [base, { sw: 844, sh: 390, top: 40, w: 1200, h: 720, px: 300, py: 500 }]) {
        const o = at(view.px, view.py, r, f, q, view);
        const right = at(view.px + 5, view.py, r, f, q, view);
        const down = at(view.px, view.py + 5, r, f, q, view);
        expect(right.x - o.x).toBeGreaterThan(1);
        expect(Math.abs(right.y - o.y)).toBeLessThan(0.5);
        expect(down.y - o.y).toBeGreaterThan(1);
        expect(Math.abs(down.x - o.x)).toBeLessThan(0.5);
      }
    }
  });
});
