import { T } from './tuning';
import { Game } from './game/game';
import { dateSeed } from './game/rng';
import type { Ev, Mode } from './game/types';
import { Synth } from './audio/synth';
import { Music } from './audio/music';
import { playSfx } from './audio/sfx';
import { Gamepad } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { Touch } from './input/touch';
import { Effects } from './render/effects';
import { drawHud, layout, type Ui } from './render/hud';
import { BONE, INK } from './render/palette';
import { drawWorld } from './render/renderer';
import { makeSprites } from './render/sprites';
import { Menu, type Item, type Screen } from './ui/menu';
import { loadSave, storeSave, type Save } from './ui/store';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const safeEl = document.getElementById('safe')!;
const save = loadSave();
const sprites = makeSprites();
const fx = new Effects();
const synth = new Synth();
const music = new Music(synth);
const menu = new Menu();
const pad = new Gamepad();
const ui: Ui = { sw: 1, sh: 1, u: 1, safe: { t: 0, r: 0, b: 0, l: 0 }, touch: matchMedia('(pointer: coarse)').matches, left: save.left };

let game: Game;
let demo = true; // the title screen runs a hands-off game behind the menu
let mode: Mode = 'campaign';
let paused = false;
let snapQueued = false;
let acc = 0;
let last = 0;
let clock = 0;
let padHeld = 0;
let bot = false;
let dpr = 1;
let wasReady = false;

function resize(): void {
  dpr = Math.min(devicePixelRatio || 1, 2);
  // Interface sizes grow on tablets and desktops so nothing ends up tiny.
  ui.u = dpr * Math.min(2, Math.max(1, Math.min(innerWidth, innerHeight) / 400));
  ui.sw = canvas.width = Math.round(innerWidth * dpr);
  ui.sh = canvas.height = Math.round(innerHeight * dpr);
  const cs = getComputedStyle(safeEl);
  ui.safe.t = parseFloat(cs.paddingTop) * dpr || 0;
  ui.safe.r = parseFloat(cs.paddingRight) * dpr || 0;
  ui.safe.b = parseFloat(cs.paddingBottom) * dpr || 0;
  ui.safe.l = parseFloat(cs.paddingLeft) * dpr || 0;
}

function apply(): void {
  fx.reduced = save.reduced;
  ui.left = save.left;
  if (synth.ctx) {
    synth.sfx.gain.value = save.sound ? 1 : 0;
    synth.music.gain.value = save.music ? 0.55 : 0;
  }
  storeSave(save);
}

function wake(): void {
  const fresh = !synth.ctx;
  synth.unlock();
  if (fresh) apply();
  if (!paused) music.start();
}

function newGame(m: Mode, tutorial: boolean): Game {
  const tall = innerHeight >= innerWidth;
  const seed = m === 'daily' ? dateSeed(new Date()) : (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
  return new Game({ w: tall ? T.short : T.long, h: tall ? T.long : T.short, seed, mode: m, tutorial });
}

function start(m: Mode): void {
  mode = m;
  game = newGame(m, m === 'campaign' && !save.tut);
  demo = false;
  paused = false;
  acc = 0;
  music.groove = 0;
  menu.open(null);
  music.start();
}

function toTitle(): void {
  game = newGame('endless', false);
  demo = true;
  paused = false;
  music.groove = 0;
  menu.open(titleScreen());
}

function pause(): void {
  if (demo || paused || menu.screen) return;
  paused = true;
  touch.release();
  music.stop();
  menu.open(pauseScreen());
}

function resume(): void {
  paused = false;
  last = performance.now();
  menu.open(null);
  music.start();
}

const toggle = (name: string, key: keyof Save): Item => ({
  label: () => `${name} ${save[key] ? 'ON' : 'OFF'}`,
  act: () => {
    (save[key] as boolean) = !save[key];
    apply();
  },
});

function settingsScreen(from: () => Screen, veil: boolean): Screen {
  const back = () => menu.open(from());
  return {
    title: 'SETTINGS',
    veil,
    back,
    items: [
      toggle('SOUND', 'sound'),
      toggle('MUSIC', 'music'),
      toggle('VIBRATION', 'vib'),
      toggle('REDUCED MOTION', 'reduced'),
      toggle('LEFT HANDED', 'left'),
      { label: () => 'BACK', act: back },
    ],
  };
}

function titleScreen(): Screen {
  return {
    title: 'LOOPBITER',
    logo: true,
    veil: true,
    lines: () => (save.best ? [`BEST ${save.best}`] : ['LOOP THEM. BITE YOUR TAIL.']),
    items: [
      { label: () => 'PLAY', act: () => start('campaign') },
      { label: () => 'DAILY', act: () => start('daily') },
      { label: () => (save.won ? 'ENDLESS' : 'ENDLESS - WIN TO UNLOCK'), act: () => start('endless'), off: () => !save.won },
      { label: () => 'SETTINGS', act: () => menu.open(settingsScreen(titleScreen, true)) },
    ],
  };
}

function pauseScreen(): Screen {
  return {
    title: 'PAUSED',
    veil: true,
    back: resume,
    items: [
      { label: () => 'RESUME', act: resume },
      { label: () => 'RESTART', act: () => start(mode) },
      { label: () => 'SETTINGS', act: () => menu.open(settingsScreen(pauseScreen, true)) },
      { label: () => 'QUIT', act: toTitle },
    ],
  };
}

function finish(won: boolean): void {
  const today = dateSeed(new Date());
  if (mode === 'daily') {
    if (save.daily !== today) save.dailyBest = 0;
    save.daily = today;
    save.dailyBest = Math.max(save.dailyBest, game.score);
  }
  const record = game.score > save.best;
  save.best = Math.max(save.best, game.score);
  if (won) save.won = true;
  storeSave(save);
  music.stop();
  paused = true;
  const score = game.score;
  menu.open({
    title: won ? 'YOU BIT THE OTHER END' : 'GAME OVER',
    veil: true,
    back: toTitle,
    lines: () => [
      `SCORE ${score}`,
      record ? 'NEW BEST!' : `BEST ${save.best}`,
      ...(mode === 'daily' ? [`TODAY ${save.dailyBest}`] : []),
      ...(won && mode === 'campaign' ? ['ENDLESS UNLOCKED'] : []),
    ],
    items: [
      { label: () => 'PLAY AGAIN', act: () => start(mode) },
      { label: () => 'TITLE', act: toTitle },
    ],
  });
}

const BUZZ: Partial<Record<Ev['k'], number | number[]>> = { sever: 35, death: [70, 40, 140], pop: 8, loop: 18, block: 15, bossDown: [40, 30, 200] };

function onEvent(e: Ev): void {
  fx.on(e);
  playSfx(synth, e);
  if (e.k === 'snapEnd') music.breakdown();
  else if (e.k === 'stage') music.groove = e.n;
  else if (e.k === 'clear') music.groove = 0;
  const buzz = BUZZ[e.k];
  if (buzz && save.vib && !save.reduced && typeof navigator.vibrate === 'function') navigator.vibrate(buzz);
}

const keys = new Keyboard((code) => {
  wake();
  if (menu.key(code) || demo) return;
  if (code === 'Space') snapQueued = true;
  else if (code === 'KeyP' || code === 'Escape') pause();
  else if (code === 'KeyM') {
    save.sound = save.music = !(save.sound || save.music);
    apply();
  } else if (import.meta.env.DEV) {
    if (code === 'BracketRight') game.skipTo(game.stage + 1);
    else if (code === 'BracketLeft') game.skipTo(game.stage - 1);
    else if (code === 'KeyF') for (let i = 0; i < 36; i++) game.addSeg(1 + Math.floor(Math.random() * 5));
    else if (code === 'KeyB') bot = !bot;
  }
});

const within = (x: number, y: number, c: { x: number; y: number; r: number }) => Math.hypot(x - c.x, y - c.y) <= c.r;

const touch = new Touch(canvas, {
  press: (cx, cy) => {
    wake();
    const x = cx * dpr;
    const y = cy * dpr;
    if (menu.screen) {
      menu.tap(x, y);
      return true;
    }
    if (!ui.touch) return false;
    const L = layout(ui);
    if (within(x, y, L.snap)) snapQueued = true;
    else if (within(x, y, L.pause)) pause();
    else return false;
    return true;
  },
  second: () => (snapQueued = true),
  hover: (cx, cy) => menu.hover(cx * dpr, cy * dpr),
});

function onPad(which: 'a' | 'start'): void {
  wake();
  if (menu.screen) menu.key(which === 'a' ? 'Enter' : 'Escape');
  else if (which === 'a') snapQueued = true;
  else pause();
}

function steer(): { x: number; y: number } {
  if (demo || bot) return { x: Math.cos(clock / 46), y: Math.sin(clock / 46) * 1.3 };
  return { x: keys.x + touch.x + pad.x, y: keys.y + touch.y + pad.y };
}

function update(dt: number): void {
  pad.poll(onPad);
  if (menu.screen) {
    const dir = Math.abs(pad.y) > 0.6 ? Math.sign(pad.y) : 0;
    if (dir !== padHeld && dir) menu.key(dir > 0 ? 'ArrowDown' : 'ArrowUp');
    padHeld = dir;
  }
  if (touch.used) ui.touch = true;
  if (paused) return;
  const input = steer();
  acc += dt * 60 * game.timeScale;
  for (let n = 0; acc >= 1 && n < 5; n++) {
    acc -= 1;
    if (demo) game.lives = T.lives;
    game.step({ x: input.x, y: input.y, snap: demo ? game.segs.length > 20 : snapQueued });
    snapQueued = false;
    if (demo) game.events.length = 0;
    for (const e of game.events) onEvent(e);
    game.events.length = 0;
  }
  if (acc >= 1) acc = 0;
  fx.update(dt * 60, game.freeze > 0);
  if (demo) return;
  if (game.snapReady && !wasReady) synth.tone(synth.sfx, 'triangle', 587, synth.now, 0.18, 0.14, 880);
  wasReady = game.snapReady;
  music.layers = game.segs.length >= 28 ? 3 : game.segs.length >= 16 ? 2 : game.segs.length >= T.snap.min ? 1 : 0;
  if (!save.tut && game.phase !== 'tutorial') {
    save.tut = true;
    storeSave(save);
  }
  if (game.phase === 'over' && game.phaseT > 45) finish(false);
  else if (game.phase === 'won' && game.phaseT > 100) finish(true);
}

function draw(): void {
  const L = layout(ui);
  drawWorld({ ctx, sw: ui.sw, sh: ui.sh, top: demo ? ui.safe.t : L.top + 30 * ui.u, u: ui.u, g: game, alpha: paused ? 1 : acc, fx, sprites, now: clock, reduced: save.reduced });
  if (!demo) {
    drawHud(ctx, game, ui, sprites, clock);
    if (touch.active && !menu.screen) {
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2 * ui.u;
      ctx.beginPath();
      ctx.arc(touch.ox * dpr, touch.oy * dpr, 46 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(touch.kx * dpr, touch.ky * dpr, 13 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  menu.draw(ctx, ui.sw, ui.sh, ui.u, ui.safe.t, ui.safe.b);
}

const cpu: number[] = [];

function frame(ms: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000));
  last = ms;
  clock += dt * 60;
  const t0 = performance.now();
  update(dt);
  draw();
  if (import.meta.env.DEV) {
    cpu.push(performance.now() - t0);
    if (cpu.length > 600) cpu.shift();
  }
}

addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (demo) music.stop();
  else pause();
});
addEventListener('gamepadconnected', wake);

resize();
ctx.fillStyle = BONE;
ctx.fillRect(0, 0, ui.sw, ui.sh);
toTitle();
requestAnimationFrame(frame);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => void navigator.serviceWorker.register('sw.js').catch(() => undefined));
}

if (import.meta.env.DEV) {
  Object.assign(window, {
    lb: {
      get game() {
        return game;
      },
      cpu,
      start,
      save,
      setBot: (on: boolean) => (bot = on),
    },
  });
}
