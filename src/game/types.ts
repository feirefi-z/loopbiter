import type { Pt } from './tail';

export const MOTH = 1;
export const TICK = 2;
export const LANCER = 3;
export const WEAVER = 4;
export const HUSK = 5;
export const RIVAL = 6;
export const KNOT = 7;
export const COIL = 8;
export const BOULDER = 9;
export const SEED = 10;
export const EHEAD = 11;
export const EBODY = 12;
export const ETAIL = 13;

export const ENTER = 0;
export const FORM = 1;
export const TELE = 2;
export const ATK = 3;
export const RET = 4;
export const LATCH = 5;

export interface Seg extends Pt {
  px: number;
  py: number;
  gun: number;
  cd: number;
}

export interface Enemy extends Pt {
  id: number;
  type: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  ang: number;
  hp: number;
  r: number;
  state: number;
  t: number;
  delay: number;
  sx: number; // formation slot offset
  sy: number;
  bez: number[] | null; // entry curve control points
  tele: number; // 0..1 attack warning, read by the renderer
  link: number; // weaver partner id, tick segment index, boss part index
  ax: number; // per-type scratch: anchor, aim, timers
  ay: number;
  n: number; // rival tail length, weaver side
  trail: Pt[] | null;
  hit: number; // frames of hit squash left
  capt: boolean; // a loop captures it
  big: boolean; // a loop damages it instead
  solid: boolean; // shots bounce off
  harm: boolean; // contact hurts
  dead: boolean;
}

export interface Bullet extends Pt {
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  kind: number; // 0 player, 1 enemy, 2 player piercing
  dmg: number;
  last: number;
  on: boolean;
}

export interface Rock extends Pt {
  px: number;
  py: number;
  vx: number;
  vy: number;
  segs: number[];
  life: number;
}

export interface Boss {
  kind: number; // 1 knot, 2 orchard, 3 other end
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  left: number;
  cd: number;
  cd2: number;
  speed: number;
  head: Enemy | null;
  parts: Enemy[];
  trail: Pt[];
}

export type EvKind =
  | 'shoot' | 'gun' | 'tink' | 'boom' | 'capture' | 'loop' | 'sever' | 'block' | 'death' | 'over'
  | 'snap' | 'pop' | 'snapEnd' | 'pickup' | 'life' | 'tele' | 'fire' | 'shock' | 'chain' | 'latch'
  | 'morph' | 'stage' | 'clear' | 'win' | 'bossHit' | 'bossDown' | 'steal';

export interface Ev {
  k: EvKind;
  x: number;
  y: number;
  n: number;
  pts?: Pt[];
}

export interface Input {
  x: number;
  y: number;
  snap: boolean;
}

export type Mode = 'campaign' | 'daily' | 'endless';
export type Phase = 'tutorial' | 'intro' | 'fight' | 'clear' | 'over' | 'won';
