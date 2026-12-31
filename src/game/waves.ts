import { T } from '../tuning';
import type { Rng } from './rng';
import type { Game } from './game';
import { makeEnemy } from './creatures';
import { FORM, HUSK, LANCER, MOTH, RIVAL, TELE, TICK, WEAVER, type Mode } from './types';

export interface Squad {
  type: number;
  n: number;
}

export interface StageInfo {
  act: number;
  k: number;
  boss: number;
  view: number;
  level: number;
  label: string;
}

export const STAGES = 15;
const BOSS_NAMES = ['THE KNOT', 'THE ORCHARD', 'THE OTHER END'];

const sq = (...list: number[]): Squad[] => {
  const out: Squad[] = [];
  for (let i = 0; i < list.length; i += 2) out.push({ type: list[i], n: list[i + 1] });
  return out;
};

// Each wave teaches one creature or combines two the player already knows.
export const CAMPAIGN: Squad[][] = [
  sq(MOTH, 9),
  sq(TICK, 6, MOTH, 6),
  sq(LANCER, 4, MOTH, 6),
  sq(LANCER, 4, TICK, 6, MOTH, 6),
  sq(WEAVER, 4, MOTH, 6),
  sq(HUSK, 3, TICK, 6),
  sq(WEAVER, 4, LANCER, 4),
  sq(HUSK, 3, WEAVER, 4, MOTH, 6),
  sq(RIVAL, 2, MOTH, 9),
  sq(RIVAL, 2, HUSK, 3, TICK, 4),
  sq(WEAVER, 6, LANCER, 5),
  sq(RIVAL, 2, HUSK, 2, WEAVER, 4, LANCER, 3, MOTH, 6),
];

export function stageInfo(mode: Mode, stage: number): StageInfo {
  const act = Math.floor(stage / 5);
  const k = stage % 5;
  const loop = mode === 'endless';
  const boss = k === 4 ? (act % 3) + 1 : 0;
  return {
    act,
    k,
    boss,
    view: loop ? act % 3 : Math.min(act, 2),
    level: loop ? Math.floor(act / 3) + 1 : 0,
    label: boss ? BOSS_NAMES[boss - 1] : `WAVE ${act + 1}-${k + 1}`,
  };
}

const UNLOCK = [0, 0, 1, 2, 5, 6, 10];
const COST = [0, 1, 1, 1.5, 2, 2.5, 3];
const SIZES = [[], [6, 9], [4, 6], [3, 5], [2, 4], [2, 3], [1, 2]];

export function genWave(rng: Rng, level: number): Squad[] {
  let budget = Math.min(28, 8 + level * 1.3);
  const out: Squad[] = [];
  while (budget > 0 && out.length < 4) {
    const pool = [MOTH, TICK, LANCER, WEAVER, HUSK, RIVAL].filter((t) => UNLOCK[t] <= level && !out.some((s) => s.type === t));
    if (!pool.length) break;
    const type = rng.pick(pool);
    const n = rng.pick(SIZES[type]);
    out.push({ type, n });
    budget -= n * COST[type];
  }
  return out;
}

export function squadsFor(g: Game, info: StageInfo): Squad[] {
  if (g.mode === 'campaign') return CAMPAIGN[info.act * 4 + info.k];
  return genWave(g.rng, g.mode === 'endless' ? g.stage + 4 : g.stage);
}

// Squads swoop in on a shared curve and settle into rows around the formation centre.
export function buildWave(g: Game, squads: Squad[]): void {
  const cols = g.rollX ? 6 : 9;
  const rows: { type: number; n: number; squad: number }[] = [];
  squads.forEach((s, i) => {
    for (let left = s.n; left > 0; left -= cols) rows.push({ type: s.type, n: Math.min(cols, left), squad: i });
  });
  let squad = -1;
  let side = 1;
  let order = 0;
  rows.forEach((row, r) => {
    if (row.squad !== squad) {
      squad = row.squad;
      order = 0;
      side = g.rng.next() < 0.5 ? -1 : 1;
      if (g.d2(g.fx + side * g.w * 0.48, g.fy, g.hx, g.hy) < 260 * 260) side = -side;
    }
    const y0 = g.fy - 120 + g.rng.next() * 240;
    for (let c = 0; c < row.n; c++) {
      const x0 = g.fx + side * g.w * 0.48;
      const e = makeEnemy(g, row.type, x0, y0);
      g.wrapEnt(e);
      e.px = e.x;
      e.py = e.y;
      e.sx = (c - (row.n - 1) / 2) * g.slotGap;
      e.sy = (r - (rows.length - 1) / 2) * (g.slotGap === T.wave.gap ? T.wave.row : g.slotGap);
      e.bez = [x0, y0, g.fx + side * g.w * 0.15, g.fy + 300, g.fx - side * g.w * 0.25, g.fy + 80];
      e.delay = squad * T.wave.squadGap + order++ * T.wave.stagger;
    }
  });
}

const GROUP = [0, 3, 2, 1, 2];

// Picks who peels off next. Pressure rises the longer a wave is left alone.
export function direct(g: Game): void {
  if (--g.atkCd > 0) return;
  const form = g.enemies.filter((e) => e.state === FORM && !e.dead && e.type <= WEAVER);
  g.atkCd = 20;
  if (!form.length) return;
  const lead = g.rng.pick(form);
  const mates = form
    .filter((e) => e.type === lead.type && e !== lead)
    .sort((a, b) => Math.hypot(a.sx - lead.sx, a.sy - lead.sy) - Math.hypot(b.sx - lead.sx, b.sy - lead.sy));
  const group = [lead, ...mates.slice(0, GROUP[lead.type] - 1)];
  if (lead.type === WEAVER) {
    const [a, b] = group;
    a.link = 0;
    if (b) {
      a.link = b.id;
      b.link = a.id;
      a.n = 1;
      b.n = -1;
      a.ang = g.rng.next() * Math.PI * 2;
      a.ax = a.x + g.dx(a.x, b.x) / 2;
      a.ay = a.y + g.dy(a.y, b.y) / 2;
    }
  }
  for (const e of group) {
    e.state = TELE;
    e.t = 0;
  }
  const pace = Math.max(T.wave.atkMin, T.wave.atkBase - g.waveAge * T.wave.atkRamp);
  g.atkCd = form.length <= 3 ? pace * 0.6 : pace;
}
