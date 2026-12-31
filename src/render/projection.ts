import { wrapDelta } from '../game/space';

// One projection for every view. The world is always a flat wrapped rectangle;
// `roll` bends its short axis into a tube, `ring` bends that tube into a torus,
// and `follow` moves the camera from the world centre onto the player.
export interface ViewIn {
  sw: number;
  sh: number;
  top: number; // screen px reserved above the playfield
  w: number;
  h: number;
  px: number;
  py: number;
  roll: number;
  follow: number;
  ring: number;
}

export interface Projected {
  x: number;
  y: number;
  s: number;
  far: boolean;
}

const TAU = Math.PI * 2;
const FOCAL = 1100;

let rollX = true;
let A = 720; // around the tube
let B = 1200; // along the tube
let camA = 0;
let camB = 0;
let roll = 0;
let ring = 0;
let zoom = 1;
let cx = 0;
let cy = 0;

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function setView(v: ViewIn): void {
  rollX = v.w <= v.h;
  A = rollX ? v.w : v.h;
  B = rollX ? v.h : v.w;
  roll = smooth(v.roll);
  ring = smooth(v.ring);
  const follow = smooth(v.follow);
  camA = A / 2 + wrapDelta((rollX ? v.px : v.py) - A / 2, A) * follow;
  camB = B / 2 + wrapDelta((rollX ? v.py : v.px) - B / 2, B) * follow;
  const fitH = v.sh - v.top;
  const cw = rollX ? v.sw : fitH;
  const ch = rollX ? fitH : v.sw;
  const ra = A / TAU;
  const rb = B / TAU;
  const flat = Math.min(cw / A, ch / B) * 0.97;
  const tube = Math.min((0.62 * cw) / (2 * ra), flat * 1.7);
  const donut = (0.9 * Math.min(cw, ch)) / (2 * (ra + rb));
  zoom = mix(mix(flat, tube, follow), donut, ring);
  cx = v.sw / 2;
  cy = v.top + fitH / 2;
}

// Screen shake: shifts the whole projected world without touching the HUD.
export function nudge(dx: number, dy: number): void {
  cx += dx;
  cy += dy;
}

// a, b are camera-relative distances around and along the tube.
export function projectRel(a: number, b: number, height: number, out: Projected): Projected {
  let side = a;
  let depth = -height;
  let cos = 1;
  if (roll > 1e-4) {
    const R = A / TAU / roll;
    const th = a / R;
    cos = Math.cos(th);
    side = (R + height) * Math.sin(th);
    depth = R - (R + height) * cos;
  }
  let X = side;
  let Y = b;
  if (ring > 1e-4) {
    const R = B / TAU / ring;
    const ph = b / R;
    X = R * (1 - Math.cos(ph)) + side * Math.cos(ph);
    Y = R * Math.sin(ph) - side * Math.sin(ph);
  }
  const p = FOCAL / (FOCAL + depth);
  const s = zoom * p;
  const u = (X - ring * (B / TAU)) * s;
  const v = Y * s;
  out.x = cx + (rollX ? u : v);
  out.y = cy + (rollX ? v : u);
  out.s = s;
  out.far = roll > 0.6 && cos < -0.08;
  return out;
}

export function project(x: number, y: number, height: number, out: Projected): Projected {
  return projectRel(wrapDelta((rollX ? x : y) - camA, A), wrapDelta((rollX ? y : x) - camB, B), height, out);
}

export function viewAxes(): { A: number; B: number; camA: number; camB: number; rollX: boolean; roll: number; ring: number; zoom: number } {
  return { A, B, camA, camB, rollX, roll, ring, zoom };
}
