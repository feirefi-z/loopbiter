import { T } from '../tuning';
import { angDiff, clamp } from './space';
import type { Game } from './game';
import {
  ATK, ENTER, FORM, HUSK, KNOT, LANCER, LATCH, MOTH, RET, RIVAL, SEED, TELE, TICK, WEAVER,
  type Enemy,
} from './types';

export function makeEnemy(g: Game, type: number, x: number, y: number): Enemy {
  const d = T.enemy[type];
  const e: Enemy = {
    id: g.nextId++, type, x, y, px: x, py: y, vx: 0, vy: 0, ang: Math.PI / 2, hp: d.hp, r: d.r,
    state: ENTER, t: 0, delay: 0, sx: 0, sy: 0, bez: null, tele: 0, link: 0, ax: 0, ay: 0, n: 0,
    trail: type === RIVAL ? [{ x, y }] : null, hit: 0,
    capt: type < KNOT, big: false, solid: false, harm: true, dead: false,
  };
  if (type === RIVAL) e.n = T.rival.tail;
  g.enemies.push(e);
  return e;
}

function slotX(g: Game, e: Enemy): number {
  return g.fx + Math.sin(g.t / 160) * 36 + e.sx * (1 + 0.07 * Math.sin(g.t / 45));
}

function slotY(g: Game, e: Enemy): number {
  return g.fy + e.sy * (1 + 0.07 * Math.sin(g.t / 45));
}

function seek(g: Game, e: Enemy, tx: number, ty: number, speed: number, ease = 0.12): number {
  const dx = g.dx(e.x, tx);
  const dy = g.dy(e.y, ty);
  const d = Math.hypot(dx, dy) || 1;
  const s = Math.min(speed, d);
  e.vx += ((dx / d) * s - e.vx) * ease;
  e.vy += ((dy / d) * s - e.vy) * ease;
  return d;
}

function turnTo(g: Game, e: Enemy, tx: number, ty: number, max: number): void {
  e.ang += clamp(angDiff(Math.atan2(g.dy(e.y, ty), g.dx(e.x, tx)), e.ang), -max, max);
}

function goHome(g: Game, e: Enemy): void {
  if (seek(g, e, slotX(g, e), slotY(g, e), 4.2) < 10) {
    e.state = FORM;
    e.t = 0;
  }
}

function enter(g: Game, e: Enemy): void {
  if (e.delay > 0) {
    e.delay--;
    e.t = 0;
    return;
  }
  const u = e.t / T.wave.enterTime;
  if (u >= 1 || !e.bez) {
    e.state = e.type === HUSK || e.type === RIVAL ? ATK : FORM;
    e.t = 0;
    return;
  }
  const v = 1 - u;
  const b = e.bez;
  const nx = v * v * v * b[0] + 3 * v * v * u * b[2] + 3 * v * u * u * b[4] + u * u * u * slotX(g, e);
  const ny = v * v * v * b[1] + 3 * v * v * u * b[3] + 3 * v * u * u * b[5] + u * u * u * slotY(g, e);
  e.ang = Math.atan2(g.dy(e.y, ny), g.dx(e.x, nx));
  e.x += g.dx(e.x, nx);
  e.y += g.dy(e.y, ny);
}

function moth(g: Game, e: Enemy): void {
  const m = T.moth;
  if (e.state === TELE) {
    e.tele = e.t / m.tele;
    if (e.t >= m.tele) {
      e.state = ATK;
      e.t = 0;
      e.tele = 0;
      e.ang = Math.atan2(g.dy(e.y, g.hy), g.dx(e.x, g.hx));
    }
  } else if (e.state === ATK) {
    if (e.t < m.home) turnTo(g, e, g.hx, g.hy, m.turn);
    e.vx = Math.cos(e.ang) * m.speed;
    e.vy = Math.sin(e.ang) * m.speed;
    if (e.t === m.fireAt && g.d2(e.x, e.y, g.hx, g.hy) > 140 * 140) {
      g.fire(e.x, e.y, Math.atan2(g.dy(e.y, g.hy), g.dx(e.x, g.hx)));
    }
    if (e.t >= m.end) e.state = RET;
  }
}

function tick(g: Game, e: Enemy): void {
  const k = T.tick;
  if (e.state === TELE) {
    e.tele = e.t / k.tele;
    e.vx *= 0.8;
    e.vy *= 0.8;
    if (e.t >= k.tele) {
      e.state = ATK;
      e.t = 0;
      e.tele = 0;
    }
  } else if (e.state === ATK) {
    let tx = g.hx;
    let ty = g.hy;
    let best = Infinity;
    for (const s of g.segs) {
      const d = g.d2(e.x, e.y, s.x, s.y);
      if (d < best) {
        best = d;
        tx = s.x;
        ty = s.y;
      }
    }
    seek(g, e, tx, ty, k.speed);
    if (e.t > k.giveUp) e.state = RET;
  } else if (e.state === LATCH) {
    const s = g.segs[e.link];
    if (!s) {
      e.state = TELE;
      e.t = 0;
      return;
    }
    e.vx = e.vy = 0;
    e.x += g.dx(e.x, s.x);
    e.y += g.dy(e.y, s.y);
    e.tele = Math.max(0, (e.t - (k.crawl - 15)) / 15);
    if (e.t >= k.crawl) {
      e.t = 0;
      if (--e.link < 0) {
        g.kill(e, false);
        g.hitHead();
      }
    }
  }
}

function lancer(g: Game, e: Enemy): void {
  const l = T.lancer;
  if (e.state === TELE) {
    e.tele = e.t / l.tele;
    e.vx *= 0.85;
    e.vy *= 0.85;
    if (e.t === 1) g.ev('tele', e.x, e.y);
    if (e.t < l.aim) turnTo(g, e, g.hx, g.hy, 0.2);
    if (e.t >= l.tele) {
      e.state = ATK;
      e.t = 0;
      e.tele = 0;
    }
  } else if (e.state === ATK) {
    e.vx = Math.cos(e.ang) * l.speed;
    e.vy = Math.sin(e.ang) * l.speed;
    if (e.t >= l.run) e.state = RET;
  }
}

function weaver(g: Game, e: Enemy): void {
  const w = T.weaver;
  if (e.state === TELE) {
    e.tele = e.t / w.tele;
    if (e.t >= w.tele) {
      e.state = ATK;
      e.t = 0;
    }
  } else if (e.state === ATK) {
    if (!e.link) {
      // No partner left to spin a thread with: it hunts alone.
      seek(g, e, g.hx, g.hy, w.lone);
      if (e.t > w.last) e.state = RET;
      return;
    }
    const p = g.enemies.find((o) => o.id === e.link);
    if (!p || p.dead || (p.state !== ATK && p.state !== TELE) || e.t > w.last) {
      e.state = RET;
      e.tele = 0;
      e.link = 0;
      return;
    }
    const lead = e.n === 1 ? e : p;
    if (e === lead) {
      const dx = g.dx(e.ax, g.hx);
      const dy = g.dy(e.ay, g.hy);
      const d = Math.hypot(dx, dy) || 1;
      e.ax += (dx / d) * w.drift;
      e.ay += (dy / d) * w.drift;
      e.ang += w.spin;
    }
    e.tele = Math.min(1, e.t / w.arm);
    seek(g, e, lead.ax + Math.cos(lead.ang) * w.span * e.n, lead.ay + Math.sin(lead.ang) * w.span * e.n, w.speed);
  }
}

function husk(g: Game, e: Enemy): void {
  const h = T.husk;
  if (e.state !== ATK) return;
  turnTo(g, e, g.hx, g.hy, h.turn);
  e.vx = Math.cos(e.ang) * h.speed;
  e.vy = Math.sin(e.ang) * h.speed;
  const c = e.t % h.cycle;
  e.tele = c > h.cycle - h.tele ? (c - (h.cycle - h.tele)) / h.tele : 0;
  if (c === h.cycle - 1) {
    for (let i = -1; i <= 1; i++) g.fire(e.x + Math.cos(e.ang) * e.r, e.y + Math.sin(e.ang) * e.r, e.ang + i * h.spread);
    g.ev('fire', e.x, e.y);
  }
}

function rival(g: Game, e: Enemy): void {
  const r = T.rival;
  if (e.state === TELE) {
    e.tele = e.t / r.tele;
    e.vx *= 0.8;
    e.vy *= 0.8;
    if (e.t >= r.tele) {
      e.state = ATK;
      e.t = 0;
      e.tele = 0;
      e.ax = r.lungeFor;
      e.ay = r.rest;
    }
  } else if (e.state === ATK) {
    if (e.ay > 0) e.ay--;
    let speed: number = r.speed;
    if (e.ax > 0) {
      e.ax--;
      speed = r.lunge;
    } else {
      let tx = g.fx;
      let ty = g.fy;
      let best = 500 * 500;
      let rock = -1;
      for (let i = 0; i < g.rocks.length; i++) {
        const d = g.d2(e.x, e.y, g.rocks[i].x, g.rocks[i].y);
        if (d < best) {
          best = d;
          rock = i;
        }
      }
      if (rock >= 0) {
        tx = g.rocks[rock].x;
        ty = g.rocks[rock].y;
        if (best < (e.r + 14) * (e.r + 14)) {
          e.n += g.rocks[rock].segs.length;
          g.rocks.splice(rock, 1);
          g.ev('steal', e.x, e.y);
        }
      } else if (g.segs.length) {
        const tip = g.segs[g.segs.length - 1];
        tx = tip.x;
        ty = tip.y;
        if (e.ay <= 0 && g.d2(e.x, e.y, tx, ty) < r.sense * r.sense) {
          e.state = TELE;
          e.t = 0;
          g.ev('tele', e.x, e.y);
        }
      }
      turnTo(g, e, tx, ty, r.turn);
      e.ang += Math.sin(g.t / 14 + e.id) * 0.03;
    }
    e.vx = Math.cos(e.ang) * speed;
    e.vy = Math.sin(e.ang) * speed;
  }
  if (e.trail && e.delay <= 0) {
    e.trail.push({ x: e.x, y: e.y });
    const keep = e.n * 5 + 6;
    if (e.trail.length > keep) e.trail.splice(0, e.trail.length - keep);
  }
}

export function updateEnemy(g: Game, e: Enemy): void {
  if (e.hit > 0) e.hit--;
  if (e.type >= KNOT) return; // boss parts are driven by the boss
  e.t++;
  if (e.state === ENTER) enter(g, e);
  else if (e.state === FORM) {
    e.vx = e.vy = 0;
    e.x += g.dx(e.x, slotX(g, e)) * 0.15;
    e.y += g.dy(e.y, slotY(g, e)) * 0.15;
    e.ang = Math.PI / 2;
  } else if (e.state === RET) goHome(g, e);
  if (e.type === MOTH) moth(g, e);
  else if (e.type === TICK) tick(g, e);
  else if (e.type === LANCER) lancer(g, e);
  else if (e.type === WEAVER) weaver(g, e);
  else if (e.type === HUSK) husk(g, e);
  else if (e.type === RIVAL) rival(g, e);
  if (e.state !== ENTER && e.state !== FORM && e.state !== LATCH) {
    e.x += e.vx;
    e.y += e.vy;
  }
  g.wrapEnt(e);
}

function nearest(g: Game, x: number, y: number, range: number, skip: Enemy[] = []): Enemy | null {
  let best = range * range;
  let found: Enemy | null = null;
  for (const e of g.enemies) {
    if (e.dead || e.solid || e.type === SEED || g.hidden(e) || skip.includes(e)) continue;
    const d = g.d2(x, y, e.x, e.y);
    if (d < best) {
      best = d;
      found = e;
    }
  }
  return found;
}

// Captured creatures keep working for you, one weapon per segment.
export function fireGuns(g: Game): void {
  const G = T.gun;
  for (const s of g.segs) {
    if (s.gun === 0 || s.gun >= HUSK || --s.cd > 0) continue;
    s.cd = 10;
    if (s.gun === MOTH || s.gun === LANCER) {
      const c = s.gun === MOTH ? G.moth : G.lancer;
      const e = nearest(g, s.x, s.y, c.range);
      if (!e) continue;
      const a = Math.atan2(g.dy(s.y, e.y), g.dx(s.x, e.x));
      g.shoot(s.x, s.y, Math.cos(a) * c.speed, Math.sin(a) * c.speed, s.gun === MOTH ? 0 : 2, c.dmg, c.life);
      s.cd = c.every;
      g.ev('gun', s.x, s.y, s.gun);
    } else if (s.gun === TICK) {
      if (!nearest(g, s.x, s.y, G.tick.range)) continue;
      for (const e of g.enemies) {
        if (!e.dead && !e.solid && !g.hidden(e) && g.d2(s.x, s.y, e.x, e.y) < (G.tick.radius + e.r) ** 2) g.hurt(e, G.tick.dmg);
      }
      s.cd = G.tick.every;
      g.ev('shock', s.x, s.y, G.tick.radius);
    } else if (s.gun === WEAVER) {
      const hits: Enemy[] = [];
      let from = { x: s.x, y: s.y };
      let range: number = G.weaver.range;
      while (hits.length < G.weaver.links) {
        const e = nearest(g, from.x, from.y, range, hits);
        if (!e) break;
        hits.push(e);
        from = e;
        range = G.weaver.hop;
      }
      if (!hits.length) continue;
      g.ev('chain', s.x, s.y, hits.length, [{ x: s.x, y: s.y }, ...hits.map((e) => ({ x: e.x, y: e.y }))]);
      for (const e of hits) g.hurt(e, G.weaver.dmg);
      s.cd = G.weaver.every;
    }
  }
}
