import { T } from '../tuning';
import { makeRng, type Rng } from './rng';
import { angDiff, clamp, wrapDelta } from './space';
import { findLoop, inLoop, placeSegs, type Loop, type Pt } from './tail';
import {
  ATK, ENTER, HUSK, KNOT, LATCH, MOTH, RIVAL, TELE, TICK, WEAVER,
  type Boss, type Bullet, type Enemy, type Ev, type EvKind, type Input, type Mode, type Phase, type Rock, type Seg,
} from './types';
import { fireGuns, updateEnemy } from './creatures';
import { buildWave, direct, squadsFor, stageInfo, STAGES } from './waves';
import { bossKill, spawnBoss, updateBoss } from './bosses';

export interface Opts {
  w: number;
  h: number;
  seed: number;
  mode: Mode;
  tutorial?: boolean;
  stage?: number;
}

const KEEP = T.tail.max * T.tail.spacing + T.tail.tip + 40;
const BULLETS = 400;

export class Game {
  readonly w: number;
  readonly h: number;
  readonly rollX: boolean;
  readonly mode: Mode;
  readonly rng: Rng;

  t = 0;
  score = 0;
  lives: number = T.lives;
  nextLife: number = T.lifeEvery;

  hx: number;
  hy: number;
  phx: number;
  phy: number;
  hvx = 0;
  hvy: number = -T.head.speed;
  ang = -Math.PI / 2;
  turned = 0;
  fireCd = 0;

  trail: Pt[] = [];
  segs: Seg[] = [];
  invuln = 0;
  tailSafe = 0;
  loopCd = 0;
  freeze = 0;
  snapLeft = 0;
  snapCd = 0;
  snapI = 0;

  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  rocks: Rock[] = [];
  events: Ev[] = [];
  nextId = 1;
  private nextBullet = 0;
  private anyDead = false;

  view = { mode: 0, roll: 0, follow: 0, ring: 0 };
  stage: number;
  phase: Phase;
  phaseT = 0;
  tut = 0;
  fx: number;
  fy: number;
  slotGap: number = T.wave.gap;
  atkCd = 0;
  waveAge = 0;
  boss: Boss | null = null;

  constructor(o: Opts) {
    this.w = o.w;
    this.h = o.h;
    this.rollX = o.w <= o.h;
    this.mode = o.mode;
    this.rng = makeRng(o.seed);
    this.fx = o.w / 2;
    this.fy = o.h * (this.rollX ? 0.27 : 0.3);
    this.hx = this.phx = o.w / 2;
    this.hy = this.phy = o.h * 0.72;
    for (let d = T.tail.start * T.tail.spacing + T.tail.tip; d >= 0; d -= 4) {
      this.trail.push({ x: this.hx, y: this.hy + d });
    }
    for (let i = 0; i < T.tail.start; i++) this.segs.push({ x: 0, y: 0, px: 0, py: 0, gun: 0, cd: 0 });
    placeSegs(this.trail, this.segs, T.tail.spacing, KEEP);
    for (const s of this.segs) {
      s.px = s.x;
      s.py = s.y;
    }
    for (let i = 0; i < BULLETS; i++) {
      this.bullets.push({ x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, life: 0, kind: 0, dmg: 0, last: 0, on: false });
    }
    this.stage = o.stage ?? 0;
    this.phase = o.tutorial ? 'tutorial' : 'intro';
    if (!o.tutorial) this.view.mode = stageInfo(this.mode, this.stage).view;
  }

  get morphing(): boolean {
    const v = this.view;
    const up = v.mode >= 1 ? 1 : 0;
    return v.roll !== up || v.follow !== up || v.ring !== (v.mode === 2 ? 1 : 0);
  }

  get timeScale(): number {
    return this.morphing ? T.view.slow : 1;
  }

  get tailArc(): number {
    return this.segs.length * T.tail.spacing + T.tail.tip;
  }

  get snapReady(): boolean {
    return !this.snapLeft && this.segs.length >= T.snap.min;
  }

  ev(k: EvKind, x: number, y: number, n = 0, pts?: Pt[]): void {
    if (this.events.length < 400) this.events.push({ k, x, y, n, pts });
  }

  dx(from: number, to: number): number {
    return wrapDelta(to - from, this.w);
  }

  dy(from: number, to: number): number {
    return wrapDelta(to - from, this.h);
  }

  d2(ax: number, ay: number, bx: number, by: number): number {
    const dx = wrapDelta(bx - ax, this.w);
    const dy = wrapDelta(by - ay, this.h);
    return dx * dx + dy * dy;
  }

  // Curved views hide part of the world behind the surface. Nothing back there may fire.
  far(x: number, y: number): boolean {
    if (this.view.roll < 1) return false;
    const d = this.rollX ? wrapDelta(x - this.hx, this.w) : wrapDelta(y - this.hy, this.h);
    return Math.abs(d) > T.short * T.view.farAt;
  }

  hidden(e: Enemy): boolean {
    return e.delay > 0 || (e.state === ENTER && e.t < 20);
  }

  wrapEnt(o: { x: number; y: number; px: number; py: number }): void {
    if (o.x < 0) {
      o.x += this.w;
      o.px += this.w;
    } else if (o.x >= this.w) {
      o.x -= this.w;
      o.px -= this.w;
    }
    if (o.y < 0) {
      o.y += this.h;
      o.py += this.h;
    } else if (o.y >= this.h) {
      o.y -= this.h;
      o.py -= this.h;
    }
  }

  shoot(x: number, y: number, vx: number, vy: number, kind: number, dmg: number, life: number): void {
    for (let i = 0; i < BULLETS; i++) {
      const b = this.bullets[(this.nextBullet + i) % BULLETS];
      if (b.on) continue;
      this.nextBullet = (this.nextBullet + i + 1) % BULLETS;
      b.x = b.px = x;
      b.y = b.py = y;
      b.vx = vx;
      b.vy = vy;
      b.kind = kind;
      b.dmg = dmg;
      b.life = life;
      b.last = 0;
      b.on = true;
      return;
    }
  }

  // Enemy fire, aimed along `ang`. Refused from the far side of a curved view.
  fire(x: number, y: number, ang: number, speed: number = T.shot.speed): void {
    if (this.far(x, y)) return;
    this.shoot(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed, 1, 1, T.shot.life);
  }

  addScore(n: number): void {
    this.score += n;
    if (this.score >= this.nextLife) {
      this.nextLife += T.lifeEvery;
      if (this.lives < T.maxLives) {
        this.lives++;
        this.ev('life', this.hx, this.hy);
      }
    }
  }

  addSeg(gun: number): void {
    if (this.segs.length >= T.tail.max) {
      this.addScore(T.loop.overflow);
      return;
    }
    const last = this.segs[this.segs.length - 1] ?? { x: this.hx, y: this.hy };
    this.segs.push({ x: last.x, y: last.y, px: last.x, py: last.y, gun, cd: 30 });
  }

  addRock(x: number, y: number, vx: number, vy: number, segs: number[]): void {
    this.rocks.push({ x, y, px: x, py: y, vx, vy, segs, life: T.rock.life });
  }

  hurt(e: Enemy, dmg: number): void {
    if (e.dead) return;
    e.hp -= dmg;
    e.hit = 5;
    if (e.hp <= 0) this.kill(e, false);
    else if (e.type >= KNOT) this.ev('bossHit', e.x, e.y);
  }

  kill(e: Enemy, captured: boolean): void {
    if (e.dead) return;
    e.dead = true;
    this.anyDead = true;
    if (captured) this.ev('capture', e.x, e.y, e.type);
    else {
      this.addScore(T.enemy[e.type].score);
      this.ev('boom', e.x, e.y, e.r);
    }
    if (e.type === RIVAL && e.trail) {
      for (let i = 0; i < e.n; i++) {
        const p = e.trail[Math.max(0, e.trail.length - 1 - (i + 1) * 5)];
        this.addRock(p.x, p.y, (this.rng.next() - 0.5) * 0.6, (this.rng.next() - 0.5) * 0.6, [0]);
      }
    }
    if (e.type >= KNOT) bossKill(this, e);
  }

  drop(e: Enemy): void {
    e.dead = true;
    this.anyDead = true;
  }

  // The first few segments are bone: a bite never takes them.
  sever(i: number, force = false): void {
    i = Math.max(i, T.snap.keep);
    if (i >= this.segs.length) return;
    if (!force) {
      let guard = -1;
      for (let k = 0; k < this.segs.length; k++) {
        if (this.segs[k].gun === HUSK && (guard < 0 || Math.abs(k - i) < Math.abs(guard - i))) guard = k;
      }
      if (guard >= 0) {
        this.segs[guard].gun = 0;
        this.tailSafe = T.tail.safe;
        this.ev('block', this.segs[guard].x, this.segs[guard].y);
        return;
      }
    }
    const cut = this.segs.splice(i);
    for (let k = 0; k < cut.length; k += T.rock.chunk) {
      const part = cut.slice(k, k + T.rock.chunk);
      const a = part[0];
      this.addRock(a.x, a.y, (this.rng.next() - 0.5) * 1.6, (this.rng.next() - 0.5) * 1.6, part.map((s) => s.gun));
    }
    for (const e of this.enemies) {
      if (e.state === LATCH && e.link >= i) {
        e.state = TELE;
        e.t = 0;
      }
    }
    this.tailSafe = T.tail.safe;
    this.ev('sever', cut[0].x, cut[0].y, cut.length);
  }

  hitHead(): void {
    if (this.invuln > 0 || this.morphing || this.phase === 'over' || this.phase === 'won') return;
    this.lives--;
    this.invuln = T.invuln;
    this.snapLeft = 0;
    this.ev('death', this.hx, this.hy);
    this.sever(T.snap.keep, true);
    const r2 = T.deathClear * T.deathClear;
    for (const b of this.bullets) {
      if (b.on && b.kind === 1 && this.d2(b.x, b.y, this.hx, this.hy) < r2) b.on = false;
    }
    for (const e of this.enemies) if (e.state === LATCH) this.kill(e, false);
    if (this.lives <= 0) {
      this.phase = 'over';
      this.phaseT = 0;
      this.ev('over', this.hx, this.hy);
    }
  }

  trySnap(): void {
    if (!this.snapReady) return;
    const n = this.segs.length;
    this.snapLeft = n - T.snap.keep;
    this.snapCd = 0;
    this.snapI = 0;
    this.addScore(n * n * 10);
    this.ev('snap', this.hx, this.hy, n);
    if (this.phase === 'tutorial') this.tut = 3;
  }

  private stepSnap(): void {
    if (!this.snapLeft || --this.snapCd > 0) return;
    const s = this.segs.pop()!;
    this.snapLeft--;
    this.snapI++;
    const r = T.snap.radius;
    for (const b of this.bullets) {
      if (b.on && b.kind === 1 && this.d2(b.x, b.y, s.x, s.y) < r * r) b.on = false;
    }
    for (const e of this.enemies) {
      if (e.dead || e.solid || e.delay > 0) continue;
      if (this.d2(e.x, e.y, s.x, s.y) < (r + e.r) * (r + e.r)) this.hurt(e, T.snap.dmg);
    }
    this.ev('pop', s.x, s.y, this.snapI);
    this.snapCd = Math.max(1, T.snap.first - this.snapI * T.snap.accel);
    if (!this.snapLeft) this.ev('snapEnd', this.hx, this.hy);
  }

  private closeLoop(loop: Loop): void {
    const gained: number[] = [];
    let n = 0;
    for (const e of this.enemies) {
      if (e.dead || this.hidden(e)) continue;
      const riding = e.state === LATCH && (e.link + 1) * T.tail.spacing <= loop.arc;
      if (!riding && !inLoop(loop, e.x, e.y, this.w, this.h)) continue;
      if (e.capt) {
        this.kill(e, true);
        gained.push(e.type);
        n++;
      } else if (e.big) {
        this.hurt(e, T.loop.bigDmg);
        n++;
      }
    }
    let extra = 0;
    for (const b of this.bullets) {
      if (b.on && b.kind === 1 && inLoop(loop, b.x, b.y, this.w, this.h)) {
        b.on = false;
        extra++;
        this.addScore(T.loop.bulletScore);
      }
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i];
      if (!inLoop(loop, r.x, r.y, this.w, this.h)) continue;
      for (const gun of r.segs) gained.push(gun);
      this.rocks.splice(i, 1);
      extra++;
    }
    this.loopCd = T.loop.cooldown;
    if (!n && !extra) return;
    this.addScore(T.loop.score * n * n);
    for (const gun of gained) this.addSeg(gun);
    this.freeze = T.loop.freeze;
    this.ev('loop', this.hx, this.hy, n, loop.poly);
  }

  private savePrev(): void {
    this.phx = this.hx;
    this.phy = this.hy;
    for (const s of this.segs) {
      s.px = s.x;
      s.py = s.y;
    }
    for (const e of this.enemies) {
      e.px = e.x;
      e.py = e.y;
    }
    for (const b of this.bullets) {
      if (b.on) {
        b.px = b.x;
        b.py = b.y;
      }
    }
    for (const r of this.rocks) {
      r.px = r.x;
      r.py = r.y;
    }
  }

  step(inp: Input): void {
    this.savePrev();
    if (this.freeze > 0) {
      this.freeze--;
      return;
    }
    if (this.phase === 'over' || this.phase === 'won') {
      this.phaseT++;
      return;
    }
    this.t++;
    this.stepView();
    this.stepHead(inp);
    placeSegs(this.trail, this.segs, T.tail.spacing, KEEP);
    if (this.invuln > 0) this.invuln--;
    if (this.tailSafe > 0) this.tailSafe--;
    if (this.loopCd > 0) this.loopCd--;
    else {
      const loop = findLoop(this.trail, this.tailArc, T.loop.skip, T.loop.minArea, T.loop.bite);
      if (loop) this.closeLoop(loop);
    }
    if (inp.snap) this.trySnap();
    this.stepSnap();
    fireGuns(this);
    this.stepFlow();
    for (const e of this.enemies) if (!e.dead) updateEnemy(this, e);
    this.stepBullets();
    this.stepRocks();
    this.collide();
    if (this.anyDead) {
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.anyDead = false;
    }
  }

  private stepView(): void {
    const v = this.view;
    const up = v.mode >= 1 ? 1 : 0;
    const ring = v.mode === 2 ? 1 : 0;
    if (v.ring > ring) v.ring = Math.max(ring, v.ring - T.view.ring);
    else if (v.follow > up) v.follow = Math.max(up, v.follow - T.view.follow);
    else if (v.roll > up) v.roll = Math.max(up, v.roll - T.view.roll);
    else if (v.roll < up) v.roll = Math.min(up, v.roll + T.view.roll);
    else if (v.follow < up) v.follow = Math.min(up, v.follow + T.view.follow);
    else if (v.ring < ring) v.ring = Math.min(ring, v.ring + T.view.ring);
  }

  private stepHead(inp: Input): void {
    if (Math.hypot(inp.x, inp.y) > 0.2) {
      const d = clamp(angDiff(Math.atan2(inp.y, inp.x), this.ang), -T.head.turn, T.head.turn);
      this.ang += d;
      this.turned += Math.abs(d);
    }
    const c = Math.cos(this.ang);
    const s = Math.sin(this.ang);
    this.hvx += (c * T.head.speed - this.hvx) * T.head.grip;
    this.hvy += (s * T.head.speed - this.hvy) * T.head.grip;
    // Drift bends the direction of travel, never the speed.
    const k = T.head.speed / (Math.hypot(this.hvx, this.hvy) || 1);
    this.hvx *= k;
    this.hvy *= k;
    this.hx += this.hvx;
    this.hy += this.hvy;
    this.trail.push({ x: this.hx, y: this.hy });
    if (--this.fireCd <= 0) {
      this.fireCd = T.head.fireEvery;
      // Fire along the direction of travel so circling prey does not shoot it.
      const ux = this.hvx / T.head.speed;
      const uy = this.hvy / T.head.speed;
      this.shoot(this.hx + ux * 10, this.hy + uy * 10, ux * T.head.shotSpeed, uy * T.head.shotSpeed, 0, 1, T.head.shotLife);
      this.ev('shoot', this.hx, this.hy);
    }
  }

  private stepBullets(): void {
    for (const b of this.bullets) {
      if (!b.on) continue;
      if (--b.life <= 0) {
        b.on = false;
        continue;
      }
      b.x += b.vx;
      b.y += b.vy;
      this.wrapEnt(b);
    }
  }

  private stepRocks(): void {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i];
      r.x += r.vx;
      r.y += r.vy;
      r.vx *= 0.985;
      r.vy *= 0.985;
      this.wrapEnt(r);
      if (--r.life <= 0) {
        this.rocks.splice(i, 1);
        continue;
      }
      if (r.segs.length === 1 && this.d2(r.x, r.y, this.hx, this.hy) < T.rock.pickup * T.rock.pickup) {
        this.addSeg(r.segs[0]);
        this.ev('pickup', r.x, r.y);
        this.rocks.splice(i, 1);
      }
    }
  }

  private splitRock(i: number, b: Bullet): void {
    const r = this.rocks[i];
    const half = Math.ceil(r.segs.length / 2);
    const len = Math.hypot(b.vx, b.vy) || 1;
    const nx = (-b.vy / len) * 1.3;
    const ny = (b.vx / len) * 1.3;
    this.rocks.splice(i, 1);
    this.addRock(r.x, r.y, r.vx + nx, r.vy + ny, r.segs.slice(0, half));
    this.addRock(r.x, r.y, r.vx - nx, r.vy - ny, r.segs.slice(half));
    this.ev('tink', r.x, r.y);
  }

  // Returns the partner when this weaver holds one end of a live thread.
  thread(e: Enemy): Enemy | null {
    if (e.type !== WEAVER || e.n !== 1 || e.state !== ATK) return null;
    const p = this.enemies.find((o) => o.id === e.link);
    if (!p || p.dead || p.state !== ATK) return null;
    return this.d2(e.x, e.y, p.x, p.y) < T.weaver.maxLen * T.weaver.maxLen ? p : null;
  }

  private nearThread(e: Enemy, p: Enemy, x: number, y: number, r: number): boolean {
    const bx = this.dx(e.x, p.x);
    const by = this.dy(e.y, p.y);
    const qx = this.dx(e.x, x);
    const qy = this.dy(e.y, y);
    const u = clamp((qx * bx + qy * by) / (bx * bx + by * by || 1), 0, 1);
    const ox = qx - bx * u;
    const oy = qy - by * u;
    return ox * ox + oy * oy < r * r;
  }

  private collide(): void {
    const safe = this.morphing;
    const tailOpen = !safe && this.tailSafe === 0 && !this.snapLeft;
    const hr = T.head.r;
    const sr = T.tail.r;

    for (const b of this.bullets) {
      if (!b.on) continue;
      if (b.kind === 1) {
        if (safe) continue;
        if (this.d2(b.x, b.y, this.hx, this.hy) < (hr + T.shot.r) * (hr + T.shot.r) * 0.6) {
          b.on = false;
          this.hitHead();
        } else if (tailOpen) {
          for (let i = 0; i < this.segs.length; i++) {
            const s = this.segs[i];
            if (this.d2(b.x, b.y, s.x, s.y) < (sr + T.shot.r) * (sr + T.shot.r)) {
              b.on = false;
              this.sever(i);
              break;
            }
          }
        }
        continue;
      }
      for (const e of this.enemies) {
        if (e.dead || b.last === e.id || this.hidden(e)) continue;
        if (this.d2(b.x, b.y, e.x, e.y) >= (e.r + 4) * (e.r + 4)) continue;
        b.last = e.id;
        const armored = e.type === HUSK && b.vx * Math.cos(e.ang) + b.vy * Math.sin(e.ang) < -0.25 * Math.hypot(b.vx, b.vy);
        if (e.solid || armored) {
          this.ev('tink', b.x, b.y);
          b.on = false;
          break;
        }
        this.hurt(e, b.dmg);
        if (b.kind === 0) {
          b.on = false;
          break;
        }
      }
      if (!b.on || b.kind !== 0) continue;
      for (let i = this.rocks.length - 1; i >= 0; i--) {
        const r = this.rocks[i];
        if (r.segs.length < 2) continue;
        const rr = 8 + r.segs.length * 4;
        if (this.d2(b.x, b.y, r.x, r.y) < rr * rr) {
          b.on = false;
          this.splitRock(i, b);
          break;
        }
      }
    }

    for (const e of this.enemies) {
      if (e.dead || e.state === LATCH || this.hidden(e)) continue;
      if (e.type === TICK && e.state === ATK) {
        if (this.d2(e.x, e.y, this.hx, this.hy) < (e.r + hr) * (e.r + hr)) {
          this.kill(e, false);
          if (!safe) this.hitHead();
          continue;
        }
        for (let i = 0; i < this.segs.length; i++) {
          const s = this.segs[i];
          if (this.d2(e.x, e.y, s.x, s.y) < (e.r + sr) * (e.r + sr)) {
            e.state = LATCH;
            e.link = i;
            e.t = 0;
            this.ev('latch', e.x, e.y);
            break;
          }
        }
        continue;
      }
      // Squads are not solid until they finish swooping in; no cheap entry deaths.
      if (!e.harm || safe || e.state === ENTER) continue;
      const hit = (e.r + hr * 0.7) * (e.r + hr * 0.7);
      if (this.d2(e.x, e.y, this.hx, this.hy) < hit) this.hitHead();
      else if (tailOpen) {
        const reach = (e.r + sr * 0.8) * (e.r + sr * 0.8);
        for (let i = 0; i < this.segs.length; i++) {
          const s = this.segs[i];
          if (this.d2(e.x, e.y, s.x, s.y) < reach) {
            this.sever(i);
            break;
          }
        }
      }
    }

    if (safe) return;
    for (const e of this.enemies) {
      if (e.dead || e.t < T.weaver.arm) continue;
      const p = this.thread(e);
      if (!p || p.t < T.weaver.arm) continue;
      if (this.nearThread(e, p, this.hx, this.hy, T.weaver.width + hr * 0.7)) this.hitHead();
      else if (this.tailSafe === 0 && !this.snapLeft) {
        for (let i = 0; i < this.segs.length; i++) {
          if (this.nearThread(e, p, this.segs[i].x, this.segs[i].y, T.weaver.width + sr * 0.7)) {
            this.sever(i);
            break;
          }
        }
      }
    }
  }

  private stepFlow(): void {
    this.phaseT++;
    if (this.phase === 'tutorial') this.stepTutorial();
    else if (this.phase === 'intro') {
      const info = stageInfo(this.mode, this.stage);
      if (this.view.mode !== info.view) {
        this.view.mode = info.view;
        this.ev('morph', this.hx, this.hy, info.view);
      }
      if (this.phaseT < T.flow.intro || this.morphing) return;
      this.phase = 'fight';
      this.phaseT = 0;
      this.waveAge = 0;
      this.atkCd = T.wave.enterTime + 60;
      this.slotGap = T.wave.gap;
      this.fx = this.w / 2;
      this.fy = this.h * (this.rollX ? 0.27 : 0.3);
      if (info.boss) spawnBoss(this, info.boss, info.level);
      else buildWave(this, squadsFor(this, info));
      this.ev('stage', this.hx, this.hy, info.boss);
    } else if (this.phase === 'fight') {
      this.waveAge++;
      if (this.boss) updateBoss(this);
      direct(this);
      if (!this.boss && this.enemies.length === 0) {
        this.phase = 'clear';
        this.phaseT = 0;
        this.ev('clear', this.hx, this.hy);
      }
    } else if (this.phase === 'clear' && this.phaseT >= T.flow.clear) {
      this.stage++;
      this.phaseT = 0;
      if (this.mode !== 'endless' && this.stage >= STAGES) {
        this.phase = 'won';
        this.ev('win', this.hx, this.hy);
      } else this.phase = 'intro';
    }
  }

  // Three beats: steer, loop, snap. Each waits for the player to do it.
  private stepTutorial(): void {
    if (this.tut === 0) {
      if (this.turned > 5 || this.phaseT > 300) this.nextTut(1);
    } else if (this.tut === 1) {
      if (this.segs.length >= T.snap.min) this.nextTut(2);
      else if (this.phaseT > 1500) this.endTutorial();
      else if (this.phaseT % 40 === 1 && this.enemies.length < 3) {
        this.slotGap = 42;
        buildWave(this, [{ type: MOTH, n: 5 }]);
      }
    } else if (this.tut === 2) {
      if (this.phaseT > 500) this.endTutorial();
    } else if (!this.snapLeft) this.endTutorial();
  }

  private nextTut(n: number): void {
    this.tut = n;
    this.phaseT = 0;
  }

  private endTutorial(): void {
    for (const e of this.enemies) this.kill(e, false);
    this.phase = 'intro';
    this.phaseT = 0;
  }

  // Development aid: jump straight to a stage.
  skipTo(stage: number): void {
    for (const e of this.enemies) e.dead = true;
    this.enemies = [];
    this.boss = null;
    for (const b of this.bullets) b.on = false;
    this.stage = Math.max(0, stage);
    this.phase = 'intro';
    this.phaseT = 0;
  }
}
