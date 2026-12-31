export function wrap(v: number, size: number): number {
  return ((v % size) + size) % size;
}

// Shortest signed distance on a wrapped axis, in [-size/2, size/2).
export function wrapDelta(d: number, size: number): number {
  return wrap(d + size / 2, size) - size / 2;
}

export function angDiff(to: number, from: number): number {
  return wrapDelta(to - from, Math.PI * 2);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
