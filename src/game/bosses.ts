import { T } from '../tuning';
import { wrap } from './space';
import { placeSegs } from './tail';
import type { Game } from './game';
import { makeEnemy } from './creatures';
import { buildWave } from './waves';
import {
  ATK, BOULDER, COIL, EBODY, EHEAD, ENTER, ETAIL, FORM, KNOT, LANCER, MOTH, RET, SEED, TELE, TICK,
  type Boss, type Enemy,
} from './types';

const ARM = 70; // frames a boss spends materialising, harmless
const TAU = Math.PI * 2;

function part(g: Game, type: number, x: number, y: number, link: number, hpScale: number): Enemy {
  const e = makeEnemy(g, type, x, y);
  e.link = link;
  e.hp = Math.ceil(e.hp * hpScale);
  e.capt = false;
  e.harm = false;
  e.solid = type !== BOULDER && type !== ETAIL;
  e.big = type === BOULDER || type === SEED || type === ETAIL;
  return e;
}

function adds(g: Game, every: number): void {
  if (g.boss!.t % every !== 0) return;
  if (g.enemies.filter((e) => e.type === MOTH).length < 3) buildWave(g, [{ type: MOTH, n: 3 }]);
}

function endPos(g: Game, b: Boss, along: number): { x: number; y: number } {
  const o = T.otherEnd;
  const across = T.short / 2 + o.amp * Math.sin((along * TAU * o.waves) / T.long + b.a);
  return g.rollX ? { x: across, y: along } : { x: along, y: across };
}

export function spawnBoss(g: Game, kind: number, level: number): void {
  const hp = 1 + 0.4 * level;
  const b: Boss = {
    kind, t: 0, x: g.fx, y: g.fy, vx: 0, vy: 0, a: g.rng.next() * TAU, left: 0, cd: 200, cd2: 150,
    speed: 0, head: null, parts: [], trail: [],
  };
  g.boss = b;
  if (kind === 1) {
    b.left = T.knot.coils;
    b.head = part(g, KNOT, b.x, b.y, 0, 1);
    for (let i = 0; i < T.knot.coils; i++) b.parts.push(part(g, COIL, b.x, b.y, i, hp));
    g.fy = wrap(b.y - 150, g.h);
  } else if (kind === 2) {
    b.left = T.orchard.boulders;
    const dir = g.rng.next() * TAU;
    b.vx = Math.cos(dir) * T.orchard.drift;
    b.vy = Math.sin(dir) * T.orchard.drift;
    for (let i = 0; i < T.orchard.boulders; i++) {
      const e = part(g, BOULDER, b.x, b.y, i, hp);
      e.ax = T.orchard.budMin * (0.5 + i * 0.4);
      b.parts.push(e);
    }
  } else {
    const o = T.otherEnd;
    b.left = o.stages;
    b.speed = o.speed;
    b.cd = o.fire;
    b.x = (g.rollX ? g.hy : g.hx) + T.long / 2;
    for (let d = o.parts * o.spacing; d >= 0; d -= 4) b.trail.push(endPos(g, b, b.x - d));
    const at = endPos(g, b, b.x);
    b.head = part(g, EHEAD, at.x, at.y, 0, 1);
    for (let i = 1; i < o.parts; i++) b.parts.push(part(g, i === o.parts - 1 ? ETAIL : EBODY, at.x, at.y, i, hp));
    placeSegs(b.trail, b.parts, o.spacing, o.parts * o.spacing + 60);
    for (const e of [b.head, ...b.parts]) {
      g.wrapEnt(e);
      e.px = e.x;
      e.py = e.y;
    }
  }
}

function moveTo(g: Game, e: Enemy, x: number, y: number, ease: number): void {
  e.x += g.dx(e.x, x) * ease;
  e.y += g.dy(e.y, y) * ease;
  g.wrapEnt(e);
}

function knot(g: Game, b: Boss): void {
  const k = T.knot;
  const core = b.head!;
  b.a += 0.008;
  if (b.left <= 2) {
    const dx = g.dx(b.x, g.hx);
    const dy = g.dy(b.y, g.hy);
    const d = Math.hypot(dx, dy) || 1;
    b.x = wrap(b.x + (dx / d) * 0.45, g.w);
    b.y = wrap(b.y + (dy / d) * 0.45, g.h);
  }
  moveTo(g, core, b.x, b.y, 1);
  let out = 0;
  for (const c of b.parts) {
    if (c.dead) continue;
    c.t++;
    let rad: number = k.rest;
    if (c.state === TELE) {
      c.tele = c.t / k.tele;
      if (c.t >= k.tele) {
        c.state = ATK;
        c.t = 0;
        c.tele = 0;
        c.solid = false;
        c.big = true;
      }
    } else if (c.state === ATK) {
      rad = k.rest + (k.reach - k.rest) * Math.min(1, c.t / 30);
      c.ay += 0.004;
      if (c.t >= k.expose) {
        c.state = RET;
        c.t = 0;
        c.solid = true;
        c.big = false;
      }
    } else if (c.state === RET) {
      rad = k.reach - (k.reach - k.rest) * Math.min(1, c.t / 30);
      if (c.t >= 30) c.state = FORM;
    }
    if (c.state !== FORM) out++;
    const ang = b.a + (c.link * TAU) / k.coils + c.ay;
    moveTo(g, c, b.x + Math.cos(ang) * rad, b.y + Math.sin(ang) * rad, 0.3);
  }
  if (--b.cd <= 0) {
    const resting = b.parts.filter((c) => !c.dead && c.state === FORM);
    if (resting.length && out < (b.left <= 2 ? 2 : 1)) {
      const c = g.rng.pick(resting);
      c.state = TELE;
      c.t = 0;
      g.ev('tele', c.x, c.y);
      b.cd = b.left <= 2 ? k.everyLate : k.every;
    }
  }
  core.tele = b.cd2 < k.ringTele ? 1 - b.cd2 / k.ringTele : 0;
  if (--b.cd2 <= 0) {
    const n = k.ringShots + 2 * (k.coils - b.left);
    const phase = g.rng.next() * TAU;
    for (let i = 0; i < n; i++) {
      const a = phase + (i * TAU) / n;
      g.fire(b.x + Math.cos(a) * core.r, b.y + Math.sin(a) * core.r, a, 2);
    }
    g.ev('fire', b.x, b.y);
    b.cd2 = k.ring;
  }
  adds(g, k.adds);
}

function orchard(g: Game, b: Boss): void {
  const o = T.orchard;
  b.a += 0.004;
  b.x = wrap(b.x + b.vx, g.w);
  b.y = wrap(b.y + b.vy, g.h);
  g.fx = b.x;
  g.fy = b.y;
  const crowd = g.enemies.filter((e) => e.type < KNOT).length;
  for (const c of b.parts) {
    if (c.dead) continue;
    c.t++;
    const ang = b.a + (c.link * TAU) / o.boulders;
    if (c.type === SEED) {
      c.x += c.vx;
      c.y += c.vy;
      c.vx *= 0.99;
      c.vy *= 0.99;
      g.wrapEnt(c);
      c.tele = Math.max(0, (c.t - (o.regrow - 120)) / 120);
      if (c.t >= o.regrow) {
        g.drop(c);
        const e = part(g, BOULDER, c.x, c.y, c.link, 1);
        e.state = FORM;
        e.harm = true;
        e.ax = o.budMax;
        b.parts[b.parts.indexOf(c)] = e;
      }
      continue;
    }
    moveTo(g, c, b.x + Math.cos(ang) * o.orbit, b.y + Math.sin(ang) * o.orbit, 0.2);
    if (crowd < o.maxAdds) c.ax--;
    c.tele = c.ax < o.budTele ? 1 - Math.max(0, c.ax) / o.budTele : 0;
    c.ang = ang;
    if (c.ax <= 0) {
      const roll = g.rng.next();
      const e = makeEnemy(g, roll < 0.55 ? MOTH : roll < 0.85 ? TICK : LANCER, c.x + Math.cos(ang) * c.r, c.y + Math.sin(ang) * c.r);
      g.wrapEnt(e);
      const at = g.rng.next() * TAU;
      e.sx = Math.cos(at) * o.slotR;
      e.sy = Math.sin(at) * o.slotR;
      e.state = RET;
      c.ax = o.budMin + g.rng.next() * (o.budMax - o.budMin);
      g.ev('fire', c.x, c.y);
    }
  }
}

function otherEnd(g: Game, b: Boss): void {
  const o = T.otherEnd;
  const head = b.head!;
  b.x += b.speed;
  const at = endPos(g, b, b.x);
  const from = b.trail[b.trail.length - 1];
  head.ang = Math.atan2(at.y - from.y, at.x - from.x);
  b.trail.push(at);
  moveTo(g, head, at.x, at.y, 1);
  placeSegs(b.trail, b.parts, o.spacing, o.parts * o.spacing + 60);
  for (const e of b.parts) g.wrapEnt(e);
  head.tele = b.cd < o.fireTele ? 1 - b.cd / o.fireTele : 0;
  if (--b.cd <= 0) {
    const aim = Math.atan2(g.dy(head.y, g.hy), g.dx(head.x, g.hx));
    for (let i = 0; i < o.fan; i++) g.fire(head.x, head.y, aim + (i - (o.fan - 1) / 2) * 0.22, 2.6);
    g.ev('fire', head.x, head.y);
    b.cd = o.fire;
  }
  adds(g, o.adds);
}

export function updateBoss(g: Game): void {
  const b = g.boss!;
  b.t++;
  if (b.t === ARM) {
    for (const e of g.enemies) {
      if (e.type < KNOT || e.state !== ENTER) continue;
      e.state = FORM;
      e.t = 0;
      e.harm = e.type !== ETAIL;
    }
  }
  if (b.t < ARM && b.kind !== 3) return;
  if (b.kind === 1) knot(g, b);
  else if (b.kind === 2) orchard(g, b);
  else otherEnd(g, b);
}

function endBoss(g: Game, e: Enemy): void {
  g.boss = null;
  for (const o of g.enemies) g.kill(o, false);
  g.ev('bossDown', e.x, e.y);
}

export function bossKill(g: Game, e: Enemy): void {
  const b = g.boss;
  if (!b) return;
  if (e.type === BOULDER) {
    const s = part(g, SEED, e.x, e.y, e.link, 1);
    const ang = Math.atan2(g.dy(b.y, e.y), g.dx(b.x, e.x));
    s.vx = Math.cos(ang) * 0.9;
    s.vy = Math.sin(ang) * 0.9;
    s.state = FORM;
    b.parts[b.parts.indexOf(e)] = s;
    return;
  }
  if (e.type !== COIL && e.type !== SEED && e.type !== ETAIL) return;
  if (--b.left <= 0) {
    endBoss(g, e);
    return;
  }
  if (e.type !== ETAIL) return;
  const cut = b.parts.splice(b.parts.length - T.otherEnd.shed);
  for (const c of cut) g.kill(c, false);
  for (let i = 0; i < 3; i++) g.addRock(e.x, e.y, (g.rng.next() - 0.5) * 2, (g.rng.next() - 0.5) * 2, [0]);
  const tip = b.parts[b.parts.length - 1];
  tip.type = ETAIL;
  tip.hp = T.enemy[ETAIL].hp;
  tip.r = T.enemy[ETAIL].r;
  tip.solid = false;
  tip.big = true;
  tip.harm = false;
  b.speed += T.otherEnd.speedUp;
}
