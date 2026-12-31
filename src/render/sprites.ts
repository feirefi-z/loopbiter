import { HUSK, LANCER, MOTH, RIVAL, TICK, WEAVER } from '../game/types';
import { BONE, INK, MUSTARD, PINK, TEAL, VERMILION } from './palette';

// Original creatures, drawn nose-up. '#' is the body ink, 'o' the detail ink.
const ART: Record<number, string[]> = {
  [MOTH]: [
    '#...o.o...#',
    '##..ooo..##',
    '###.#o#.###',
    '#####o#####',
    '.####o####.',
    '..###o###..',
    '..##.o.##..',
    '...#...#...',
  ],
  [TICK]: [
    'o..ooo..o',
    '.o#####o.',
    '..#####..',
    'oo#o#o#oo',
    '..#####..',
    'oo#####oo',
    '..#####..',
    '.o.###.o.',
    'o.......o',
  ],
  [LANCER]: [
    '...#...',
    '...#...',
    '..###..',
    '..###..',
    '..#o#..',
    '.##o##.',
    '.##o##.',
    '###o###',
    '###o###',
    '#.###.#',
    '#..#..#',
    '..o.o..',
  ],
  [WEAVER]: [
    '....o....',
    '...###...',
    '..#####..',
    '.##o#o##.',
    'o#######o',
    '.##o#o##.',
    '..#####..',
    '...###...',
    '....o....',
  ],
  [HUSK]: [
    '.ooooooooo.',
    'ooooooooooo',
    'oo#######oo',
    'o#########o',
    '.#########.',
    '.###o#o###.',
    '..#######..',
    '...#####...',
    '....#.#....',
  ],
  [RIVAL]: [
    '..###..',
    '.#####.',
    '##o#o##',
    '#######',
    '#######',
    '.#####.',
    '..#.#..',
  ],
};

const HEAD = [
  '....#....',
  '...###...',
  '..#####..',
  '.##o#o##.',
  '.#######.',
  '#########',
  '#########',
  '.###.###.',
  '..#...#..',
];

export type Sprite = HTMLCanvasElement;

// Each sprite carries its own off-register underprint, one pixel down and right.
function bake(rows: string[], body: string, detail: string, under: string): Sprite {
  const c = document.createElement('canvas');
  c.width = rows[0].length + 1;
  c.height = rows.length + 1;
  const ctx = c.getContext('2d')!;
  for (let pass = 0; pass < 2; pass++) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '.') continue;
        ctx.fillStyle = pass === 0 ? under : row[x] === '#' ? body : detail;
        ctx.fillRect(x + 1 - pass, y + 1 - pass, 1, 1);
      }
    });
  }
  return c;
}

export interface Sprites {
  foe: Sprite[];
  gun: Sprite[];
  head: Sprite;
}

export function makeSprites(): Sprites {
  const foe: Sprite[] = [];
  const gun: Sprite[] = [];
  for (const k of Object.keys(ART)) {
    foe[+k] = bake(ART[+k], VERMILION, INK, PINK);
    gun[+k] = bake(ART[+k], TEAL, INK, MUSTARD);
  }
  return { foe, gun, head: bake(HEAD, INK, BONE, TEAL) };
}

export function drawSprite(ctx: CanvasRenderingContext2D, img: Sprite, x: number, y: number, px: number, rot: number, sx = 1, sy = 1): void {
  const c = Math.cos(rot) * px;
  const s = Math.sin(rot) * px;
  ctx.setTransform(c * sx, s * sx, -s * sy, c * sy, x, y);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
}
