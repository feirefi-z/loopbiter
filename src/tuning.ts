// Every balance number lives here. Distances are world units, times are 60 Hz steps.
export const T = {
  short: 600,
  long: 1100,

  head: { speed: 4.4, turn: 0.2, grip: 0.16, r: 9, fireEvery: 8, shotSpeed: 11, shotLife: 40 },
  tail: { start: 4, max: 40, spacing: 18, tip: 260, r: 9, safe: 45 },
  loop: { skip: 60, bite: 10, minArea: 1600, cooldown: 12, freeze: 5, bigDmg: 14, score: 50, bulletScore: 10, overflow: 200 },
  snap: { min: 8, keep: 4, radius: 80, dmg: 4, first: 5, accel: 0.22 },

  lives: 3,
  maxLives: 5,
  invuln: 120,
  lifeEvery: 20000,
  deathClear: 220,

  rock: { life: 1300, pickup: 22, chunk: 4 },

  // hp, radius, score — indexed by creature type id
  enemy: [
    { hp: 0, r: 0, score: 0 },
    { hp: 1, r: 13, score: 40 }, // moth
    { hp: 2, r: 11, score: 60 }, // tick
    { hp: 3, r: 13, score: 90 }, // lancer
    { hp: 3, r: 13, score: 110 }, // weaver
    { hp: 8, r: 16, score: 160 }, // husk
    { hp: 6, r: 12, score: 220 }, // rival
    { hp: 1, r: 40, score: 3000 }, // knot core
    { hp: 22, r: 20, score: 400 }, // knot coil
    { hp: 20, r: 36, score: 300 }, // orchard boulder
    { hp: 1, r: 13, score: 800 }, // orchard seed
    { hp: 1, r: 24, score: 5000 }, // other end head
    { hp: 1, r: 18, score: 0 }, // other end body
    { hp: 26, r: 17, score: 700 }, // other end tail tip
  ],

  gun: {
    moth: { range: 300, every: 26, speed: 9, life: 34, dmg: 1 },
    tick: { range: 64, radius: 74, every: 80, dmg: 2 },
    lancer: { range: 420, every: 75, speed: 12, life: 40, dmg: 2 },
    weaver: { range: 240, hop: 150, links: 3, every: 70, dmg: 1 },
  },

  shot: { speed: 2.3, life: 420, r: 4 },

  wave: { enterTime: 110, stagger: 7, squadGap: 50, atkBase: 150, atkMin: 55, atkRamp: 0.06, gap: 66, row: 56 },
  moth: { tele: 32, speed: 4.5, turn: 0.045, home: 100, end: 150, fireAt: 40 },
  tick: { tele: 24, speed: 3.1, crawl: 50, giveUp: 600 },
  lancer: { tele: 55, aim: 25, speed: 12, run: 40 },
  weaver: { tele: 30, arm: 80, span: 150, speed: 3.4, drift: 1, spin: 0.005, last: 520, maxLen: 380, width: 6, lone: 2.6 },
  husk: { speed: 1.05, turn: 0.018, cycle: 210, tele: 45, spread: 0.3 },
  rival: { speed: 3.2, turn: 0.06, tail: 3, sense: 130, tele: 26, lunge: 7.5, lungeFor: 28, rest: 150 },

  knot: { coils: 5, rest: 62, reach: 215, expose: 330, tele: 50, every: 260, everyLate: 150, ring: 190, ringTele: 45, ringShots: 10, adds: 420 },
  orchard: { boulders: 4, orbit: 52, drift: 0.35, regrow: 540, budMin: 200, budMax: 320, budTele: 60, maxAdds: 10, slotR: 115 },
  otherEnd: { parts: 44, spacing: 24, speed: 2.1, speedUp: 0.45, amp: 150, waves: 2, shed: 10, stages: 4, fire: 170, fireTele: 40, fan: 5, adds: 520 },

  flow: { intro: 80, clear: 70 },
  view: { slow: 0.35, roll: 1 / 24, follow: 1 / 14, ring: 1 / 40, farAt: 0.27 },
} as const;
