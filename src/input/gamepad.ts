const DEAD = 0.25;

// Left stick steers; face button A is Snap and confirm; Start pauses.
export class Gamepad {
  x = 0;
  y = 0;
  private held = [false, false];

  poll(onButton: (which: 'a' | 'start') => void): void {
    this.x = this.y = 0;
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      const [ax = 0, ay = 0] = pad.axes;
      if (Math.hypot(ax, ay) > DEAD) {
        this.x = ax;
        this.y = ay;
      }
      const now = [!!pad.buttons[0]?.pressed, !!pad.buttons[9]?.pressed];
      if (now[0] && !this.held[0]) onButton('a');
      if (now[1] && !this.held[1]) onButton('start');
      this.held = now;
      return;
    }
  }
}
