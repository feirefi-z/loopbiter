export interface Pt {
  x: number;
  y: number;
}

export interface Loop {
  poly: Pt[];
  arc: number; // path distance from the head back to the crossing
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// Places segments at even path distances behind the newest trail point and
// drops trail points older than `keep`.
export function placeSegs(trail: Pt[], segs: Pt[], spacing: number, keep: number): void {
  let i = trail.length - 1;
  let acc = 0;
  let k = 0;
  let next = spacing;
  while (i > 0 && acc <= keep) {
    const a = trail[i];
    const b = trail[i - 1];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    while (k < segs.length && acc + d >= next) {
      const f = d > 0 ? (next - acc) / d : 0;
      segs[k].x = a.x + (b.x - a.x) * f;
      segs[k].y = a.y + (b.y - a.y) * f;
      k++;
      next += spacing;
    }
    acc += d;
    i--;
  }
  for (; k < segs.length; k++) {
    segs[k].x = trail[i].x;
    segs[k].y = trail[i].y;
  }
  if (i > 0) trail.splice(0, i);
}

// Closest point to `q` on segment a-b, or null when farther than `reach`.
function biteAt(q: Pt, a: Pt, b: Pt, reach: number): Pt | null {
  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const len = sx * sx + sy * sy;
  const u = len > 0 ? Math.min(1, Math.max(0, ((q.x - a.x) * sx + (q.y - a.y) * sy) / len)) : 0;
  const x = a.x + sx * u;
  const y = a.y + sy * u;
  return (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) <= reach * reach ? { x, y } : null;
}

export function polyArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  }
  return Math.abs(a) / 2;
}

// Trail is in unwrapped coordinates, newest point last. A loop closes when the
// head bites the part of the trail its tail still occupies. Paths that only
// meet after wrapping wind around the world and enclose nothing, so they are
// not loops.
export function findLoop(trail: Pt[], tailArc: number, skip: number, minArea: number, bite: number): Loop | null {
  const n = trail.length;
  if (n < 4) return null;
  const head = trail[n - 1];
  let acc = 0;
  for (let i = n - 1; i > 0 && acc <= tailArc; i--) {
    const a = trail[i];
    const b = trail[i - 1];
    const hit = acc >= skip ? biteAt(head, a, b, bite) : null;
    acc += Math.hypot(a.x - b.x, a.y - b.y);
    if (!hit) continue;
    const poly = [hit, ...trail.slice(i)];
    if (polyArea(poly) < minArea) continue;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const v of poly) {
      if (v.x < x0) x0 = v.x;
      if (v.x > x1) x1 = v.x;
      if (v.y < y0) y0 = v.y;
      if (v.y > y1) y1 = v.y;
    }
    return { poly, arc: acc, x0, y0, x1, y1 };
  }
  return null;
}

function inPoly(poly: Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// The loop lives in unwrapped space, so test every wrapped copy of the point
// that can fall inside its bounding box.
export function inLoop(loop: Loop, x: number, y: number, w: number, h: number): boolean {
  for (let kx = Math.ceil((loop.x0 - x) / w); kx <= Math.floor((loop.x1 - x) / w); kx++) {
    for (let ky = Math.ceil((loop.y0 - y) / h); ky <= Math.floor((loop.y1 - y) / h); ky++) {
      if (inPoly(loop.poly, x + kx * w, y + ky * h)) return true;
    }
  }
  return false;
}
