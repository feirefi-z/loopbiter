// An original 5x5 display face, one string of 25 cells per glyph.
const G: Record<string, string> = {
  A: '.###.#...#######...##...#',
  B: '####.#...#####.#...#####.',
  C: '.#####....#....#.....####',
  D: '####.#...##...##...#####.',
  E: '######....###..#....#####',
  F: '######....###..#....#....',
  G: '.#####....#..###...#.####',
  H: '#...##...#######...##...#',
  I: '#####..#....#....#..#####',
  J: '..###...#....#.#..#..##..',
  K: '#...##..#.###..#..#.#...#',
  L: '#....#....#....#....#####',
  M: '#...###.###.#.##...##...#',
  N: '#...###..##.#.##..###...#',
  O: '.###.#...##...##...#.###.',
  P: '####.#...#####.#....#....',
  Q: '.###.#...##.#.##..#..##.#',
  R: '####.#...#####.#..#.#...#',
  S: '.#####.....###.....#####.',
  T: '#####..#....#....#....#..',
  U: '#...##...##...##...#.###.',
  V: '#...##...##...#.#.#...#..',
  W: '#...##...##.#.###.###...#',
  X: '#...#.#.#...#...#.#.#...#',
  Y: '#...#.#.#...#....#....#..',
  Z: '#####...#...#...#...#####',
  '0': '.###.#..###.#.###..#.###.',
  '1': '..#...##....#....#...###.',
  '2': '####.....#.###.#....#####',
  '3': '####.....#.###.....#####.',
  '4': '#..#.#..#.#####...#....#.',
  '5': '######....####.....#####.',
  '6': '.###.#....####.#...#.###.',
  '7': '#####...#...#...#....#...',
  '8': '.###.#...#.###.#...#.###.',
  '9': '.###.#...#.####....#.###.',
  '.': '....................#....',
  ':': '.......#.........#.......',
  '-': '...........###...........',
  '/': '....#...#...#...#...#....',
  '!': '..#....#....#.........#..',
  '+': '.......#...###...#.......',
  '>': '.#.....#.....#...#...#...',
  '<': '...#...#...#.....#.....#.',
  '?': '.###.....#..##.........#.',
};

export function textWidth(str: string, size: number): number {
  return (str.length * 6 - 1) * size;
}

// align: 0 left, 0.5 centre, 1 right. Coordinates and size are in screen pixels.
export function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, color: string, align = 0): void {
  ctx.fillStyle = color;
  let cx = Math.round(x - textWidth(str, size) * align);
  const cy = Math.round(y);
  for (const ch of str) {
    const g = G[ch];
    if (g) {
      for (let i = 0; i < 25; i++) {
        if (g[i] === '#') ctx.fillRect(cx + (i % 5) * size, cy + Math.floor(i / 5) * size, size, size);
      }
    }
    cx += 6 * size;
  }
}

// Two passes slightly out of register, like a cheap two-colour print.
export function print(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, color: string, under: string, align = 0): void {
  const off = Math.max(1, Math.round(size * 0.4));
  text(ctx, str, x + off, y + off, size, under, align);
  text(ctx, str, x, y, size, color, align);
}
