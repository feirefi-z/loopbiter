const RADIUS = 46; // CSS px of drag for full deflection

export interface TouchHooks {
  // Return true when the press was used by a button or a menu.
  press: (x: number, y: number) => boolean;
  second: () => void;
  hover: (x: number, y: number) => void;
}

// A floating relative stick: wherever the first finger lands is the centre, so
// the thumb never has to sit on the serpent. A second finger is the Snap.
export class Touch {
  x = 0;
  y = 0;
  active = false;
  ox = 0;
  oy = 0;
  kx = 0;
  ky = 0;
  used = false;
  private id = -1;

  constructor(el: HTMLElement, hooks: TouchHooks) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType !== 'mouse') this.used = true;
      if (hooks.press(e.clientX, e.clientY)) return;
      if (this.id >= 0) {
        hooks.second();
        return;
      }
      this.id = e.pointerId;
      this.active = true;
      this.ox = this.kx = e.clientX;
      this.oy = this.ky = e.clientY;
      this.x = this.y = 0;
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.id) {
        if (e.pointerType === 'mouse') hooks.hover(e.clientX, e.clientY);
        return;
      }
      let dx = e.clientX - this.ox;
      let dy = e.clientY - this.oy;
      const d = Math.hypot(dx, dy);
      if (d > RADIUS) {
        this.ox += (dx / d) * (d - RADIUS);
        this.oy += (dy / d) * (d - RADIUS);
        dx = e.clientX - this.ox;
        dy = e.clientY - this.oy;
      }
      this.kx = e.clientX;
      this.ky = e.clientY;
      this.x = dx / RADIUS;
      this.y = dy / RADIUS;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.id) return;
      this.id = -1;
      this.active = false;
      this.x = this.y = 0;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  release(): void {
    this.id = -1;
    this.active = false;
    this.x = this.y = 0;
  }
}
