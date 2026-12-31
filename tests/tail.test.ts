import { describe, expect, it } from 'vitest';
import { findLoop, inLoop, placeSegs, polyArea, type Loop, type Pt } from '../src/game/tail';

const W = 720;
const H = 1200;

// Walks a circle one small step at a time, checking for a loop after each step.
function fly(cx: number, cy: number, r: number, turns: number, tailArc: number): Loop | null {
  const trail: Pt[] = [];
  const steps = Math.ceil((turns * 2 * Math.PI * r) / 4);
  for (let i = 0; i <= steps; i++) {
    const a = (i * 4) / r;
    trail.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    const loop = findLoop(trail, tailArc, 60, 1600, 10);
    if (loop) return loop;
  }
  return null;
}

describe('loop detection', () => {
  it('closes when the head bites its own tail', () => {
    const loop = fly(300, 300, 50, 1.2, 400);
    expect(loop).not.toBeNull();
    expect(polyArea(loop!.poly)).toBeGreaterThan(Math.PI * 50 * 50 * 0.9);
    expect(loop!.arc).toBeGreaterThan(280);
  });

  it('needs a tail long enough to reach around', () => {
    expect(fly(300, 300, 50, 1.2, 200)).toBeNull();
  });

  it('ignores loops too small to hold anything', () => {
    expect(fly(300, 300, 14, 2, 400)).toBeNull();
  });

  it('does not treat a lap around the wrapped world as a loop', () => {
    const trail: Pt[] = [];
    for (let x = 0; x < W * 2.5; x += 4) {
      trail.push({ x, y: 500 + Math.sin(x / 90) * 20 });
      expect(findLoop(trail, 900, 60, 1600, 10)).toBeNull();
    }
  });

  it('closes a loop that straddles a wrapped corner', () => {
    const loop = fly(0, 0, 50, 1.2, 400)!;
    expect(loop).not.toBeNull();
    expect(inLoop(loop, W - 10, H - 10, W, H)).toBe(true);
    expect(inLoop(loop, 10, H - 10, W, H)).toBe(true);
    expect(inLoop(loop, W - 10, 10, W, H)).toBe(true);
    expect(inLoop(loop, 10, 10, W, H)).toBe(true);
    expect(inLoop(loop, W / 2, H / 2, W, H)).toBe(false);
    expect(inLoop(loop, 80, 10, W, H)).toBe(false);
  });

  it('finds a wrapped point inside a loop flown many laps from the origin', () => {
    const loop = fly(W * 3 + 100, -H * 2 + 100, 50, 1.2, 400)!;
    expect(inLoop(loop, 100, 100, W, H)).toBe(true);
    expect(inLoop(loop, 200, 100, W, H)).toBe(false);
  });
});

describe('tail placement', () => {
  it('spaces segments evenly along the exact path', () => {
    const trail: Pt[] = [];
    for (let x = 0; x <= 400; x += 4) trail.push({ x, y: 0 });
    for (let y = 4; y <= 200; y += 4) trail.push({ x: 400, y });
    const segs = Array.from({ length: 12 }, () => ({ x: 0, y: 0 }));
    placeSegs(trail, segs, 18, 2000);
    for (let i = 0; i < 12; i++) {
      const d = (i + 1) * 18;
      const want = d <= 200 ? { x: 400, y: 200 - d } : { x: 400 - (d - 200), y: 0 };
      expect(segs[i].x).toBeCloseTo(want.x, 6);
      expect(segs[i].y).toBeCloseTo(want.y, 6);
    }
  });

  it('forgets path older than it needs', () => {
    const trail: Pt[] = [];
    for (let x = 0; x <= 5000; x += 4) trail.push({ x, y: 0 });
    placeSegs(trail, [{ x: 0, y: 0 }], 18, 300);
    expect(trail.length).toBeLessThan(90);
  });
});
