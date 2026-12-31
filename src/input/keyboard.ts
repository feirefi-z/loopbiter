const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];

export class Keyboard {
  private down = new Set<string>();

  constructor(onKey: (code: string) => void) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      onKey(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }

  private any(codes: string[]): number {
    return codes.some((c) => this.down.has(c)) ? 1 : 0;
  }

  get x(): number {
    return this.any(RIGHT) - this.any(LEFT);
  }

  get y(): number {
    return this.any(DOWN) - this.any(UP);
  }
}
