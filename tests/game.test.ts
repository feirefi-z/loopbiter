import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { makeEnemy } from '../src/game/creatures';
import { makeRng } from '../src/game/rng';
import { CAMPAIGN, genWave, stageInfo } from '../src/game/waves';
import { BOULDER, HUSK, MOTH, TICK, type Enemy } from '../src/game/types';
import { T } from '../src/tuning';

const W = 720;
const H = 1200;
const INERT = 99; // a state no creature acts in

// A quiet arena: no waves arrive until the test asks for them.
function arena(segs = 10): Game {
  const g = new Game({ w: W, h: H, seed: 7, mode: 'campaign' });
  g.phaseT = -1e9;
  while (g.segs.length < segs) g.addSeg(0);
  return g;
}

function straight(g: Game, steps: number): void {
  for (let i = 0; i < steps; i++) g.step({ x: 0, y: 0, snap: false });
}

function dummy(g: Game, type: number, x: number, y: number): Enemy {
  const e = makeEnemy(g, type, x, y);
  g.wrapEnt(e);
  e.state = INERT;
  e.harm = false;
  return e;
}

// Turns at a steady rate until a loop closes; returns the centre it circled.
function circleCentre(g: Game, r: number): { x: number; y: number } {
  return { x: g.hx - (g.hvy / T.head.speed) * r, y: g.hy + (g.hvx / T.head.speed) * r };
}

function circle(g: Game, r: number, steps = 400): boolean {
  const rate = T.head.speed / r;
  for (let i = 0; i < steps; i++) {
    g.events.length = 0;
    g.step({ x: Math.cos(g.ang + rate), y: Math.sin(g.ang + rate), snap: false });
    if (g.events.some((e) => e.k === 'loop')) return true;
  }
  return false;
}

describe('capture', () => {
  it('captures what is inside the loop and leaves what is outside', () => {
    const g = arena();
    straight(g, 80);
    const c = circleCentre(g, 40);
    const inside = dummy(g, MOTH, c.x, c.y);
    const outside = dummy(g, MOTH, c.x + 160, c.y);
    expect(circle(g, 40)).toBe(true);
    expect(inside.dead).toBe(true);
    expect(outside.dead).toBe(false);
    expect(g.segs.length).toBe(11);
    expect(g.segs[10].gun).toBe(MOTH);
    expect(g.score).toBe(T.loop.score);
  });

  it('captures across the wrapped edge', () => {
    const g = arena();
    g.ang = 0;
    straight(g, 60);
    while (g.hx % W < W - 30 || g.hx % W > W - 20) straight(g, 1);
    const c = circleCentre(g, 40);
    const seam = dummy(g, TICK, c.x + 30, c.y);
    expect(seam.x).toBeLessThan(60);
    expect(circle(g, 40)).toBe(true);
    expect(seam.dead).toBe(true);
  });

  it('damages large enemies instead of capturing them', () => {
    const g = arena();
    straight(g, 80);
    const c = circleCentre(g, 40);
    const rock = dummy(g, BOULDER, c.x, c.y);
    rock.capt = false;
    rock.big = true;
    rock.r = 10;
    expect(circle(g, 40)).toBe(true);
    expect(rock.dead).toBe(false);
    expect(rock.hp).toBe(T.enemy[BOULDER].hp - T.loop.bigDmg);
    expect(g.score).toBe(T.loop.score);
    expect(g.segs.length).toBe(10);
  });

  it('turns enemy bullets inside the loop into points', () => {
    const g = arena();
    straight(g, 80);
    const c = circleCentre(g, 40);
    for (let i = 0; i < 3; i++) g.shoot(c.x + i, c.y, 0, 0, 1, 1, 9999);
    expect(circle(g, 40)).toBe(true);
    expect(g.bullets.filter((b) => b.on && b.kind === 1).length).toBe(0);
    expect(g.score).toBe(3 * T.loop.bulletScore);
  });

  it('never hurts the player for crossing their own tail', () => {
    const g = arena(30);
    straight(g, 200);
    for (let i = 0; i < 5; i++) circle(g, 45, 200);
    expect(g.lives).toBe(T.lives);
    expect(g.segs.length).toBe(30);
  });
});

describe('severing', () => {
  it('cuts everything behind the hit into drifting rocks', () => {
    const g = arena(14);
    straight(g, 120);
    g.sever(5);
    expect(g.segs.length).toBe(5);
    expect(g.rocks.map((r) => r.segs.length)).toEqual([4, 4, 1]);
  });

  it('lets a husk segment absorb one hit', () => {
    const g = arena(12);
    g.segs[9].gun = HUSK;
    g.sever(3);
    expect(g.segs.length).toBe(12);
    expect(g.segs[9].gun).toBe(0);
    g.tailSafe = 0;
    g.sever(6);
    expect(g.segs.length).toBe(6);
    g.sever(0);
    expect(g.segs.length).toBe(T.snap.keep);
  });

  it('splits rocks when shot and returns the smallest pieces', () => {
    const g = arena(4);
    straight(g, 30);
    g.addRock(g.hx, g.hy - 120, 0, 0, [MOTH, 0]);
    for (let i = 0; i < 60 && g.rocks.length < 2; i++) straight(g, 1);
    expect(g.rocks.map((r) => r.segs.length)).toEqual([1, 1]);
    g.rocks.forEach((r) => {
      r.x = g.hx;
      r.y = g.hy - 30;
      r.vx = r.vy = 0;
    });
    straight(g, 12);
    expect(g.rocks.length).toBe(0);
    expect(g.segs.length).toBe(6);
  });

  it('costs a life and the tail when the head is hit, then protects for two seconds', () => {
    const g = arena(12);
    straight(g, 60);
    g.hitHead();
    expect(g.lives).toBe(T.lives - 1);
    expect(g.segs.length).toBe(T.snap.keep);
    g.hitHead();
    expect(g.lives).toBe(T.lives - 1);
    straight(g, 119);
    expect(g.invuln).toBe(1);
  });
});

describe('snap', () => {
  it('banks segments x segments x 10 and keeps four', () => {
    const g = arena(12);
    straight(g, 100);
    g.step({ x: 0, y: 0, snap: true });
    expect(g.score).toBe(12 * 12 * 10);
    straight(g, 200);
    expect(g.segs.length).toBe(4);
    expect(g.snapLeft).toBe(0);
  });

  it('needs at least eight segments', () => {
    const g = arena(7);
    g.step({ x: 0, y: 0, snap: true });
    expect(g.score).toBe(0);
    expect(g.segs.length).toBe(7);
  });

  it('pops faster as it runs down the tail', () => {
    const g = arena(40);
    straight(g, 250);
    const at: number[] = [];
    g.step({ x: 0, y: 0, snap: true });
    for (let i = 0; i < 300 && g.segs.length > 4; i++) {
      g.events.length = 0;
      straight(g, 1);
      if (g.events.some((e) => e.k === 'pop')) at.push(i);
    }
    expect(at.length).toBe(35);
    expect(at[5] - at[0]).toBeGreaterThan(at[34] - at[29]);
  });

  it('clears bullets and hurts enemies near the detonations', () => {
    const g = arena(12);
    straight(g, 100);
    const tip = g.segs[11];
    const e = dummy(g, HUSK, tip.x + 30, tip.y);
    g.shoot(tip.x - 20, tip.y, 0, 0, 1, 1, 9999);
    g.tailSafe = 999;
    g.step({ x: 0, y: 0, snap: true });
    straight(g, 60);
    expect(g.bullets.some((b) => b.on && b.kind === 1)).toBe(false);
    expect(e.hp).toBeLessThan(T.enemy[HUSK].hp);
  });
});

describe('seeded waves', () => {
  it('generates the same waves from the same seed', () => {
    const a = makeRng(20261231);
    const b = makeRng(20261231);
    for (let level = 0; level < 30; level++) expect(genWave(a, level)).toEqual(genWave(b, level));
    const c = makeRng(20270101);
    const d = makeRng(20261231);
    expect(Array.from({ length: 30 }, (_, l) => genWave(c, l))).not.toEqual(Array.from({ length: 30 }, (_, l) => genWave(d, l)));
  });

  it('plays out identically for the same seed and inputs', () => {
    const run = (seed: number) => {
      const g = new Game({ w: W, h: H, seed, mode: 'daily' });
      for (let i = 0; i < 2500; i++) {
        g.events.length = 0;
        g.step({ x: Math.cos(i / 37), y: Math.sin(i / 53), snap: i % 500 === 499 });
      }
      return JSON.stringify([g.rng.next(), g.score, g.lives, g.stage, g.hx, g.hy, g.segs.length, g.enemies.map((e) => [e.type, e.x, e.y, e.state])]);
    };
    expect(run(42)).toBe(run(42));
    expect(run(42)).not.toBe(run(43));
  });

  it('lays out three acts of four waves and a boss', () => {
    expect(CAMPAIGN.length).toBe(12);
    const bosses = Array.from({ length: 15 }, (_, s) => stageInfo('campaign', s).boss);
    expect(bosses).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 3]);
    expect([0, 5, 10].map((s) => stageInfo('campaign', s).view)).toEqual([0, 1, 2]);
  });

  it('survives every stage of every mode without the player touching anything', () => {
    for (const mode of ['campaign', 'endless'] as const) {
      for (const [w, h] of [[W, H], [H, W]]) {
        const g = new Game({ w, h, seed: 3, mode });
        for (let stage = 0; stage < (mode === 'campaign' ? 15 : 20); stage++) {
          g.skipTo(stage);
          g.lives = 99;
          for (let i = 0; i < 900; i++) {
            g.events.length = 0;
            g.step({ x: Math.cos(i / 20), y: Math.sin(i / 31), snap: i % 200 === 0 });
          }
          expect(Number.isFinite(g.hx + g.hy + g.score)).toBe(true);
          for (const e of g.enemies) expect(Number.isFinite(e.x + e.y)).toBe(true);
        }
      }
    }
  });
});
