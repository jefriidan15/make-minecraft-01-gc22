// Boot and the one loop: build the world from the seed, wire input, HUD, sound and renderer, then
// step the rules at a fixed 60 Hz and paint. Modes are title, play, paused, won and lost.
//
// ?seed=N picks the world. ?shot=start|play|build|end stages a screenshot scene instead of the live
// loop, paints it and sets window.__shotReady (the hand-in pattern).
import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createGame, MODE } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { createWorld } from './world.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 1e9);

const canvas = document.getElementById('game');
const world = createWorld(seed);
const audio = createAudio();
const game = createGame(world, audio);
const hud = createHud();
const renderer = createRenderer(canvas);
const input = createInput(canvas);

const normalize = (v) => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
};

/** A slow drift around the archipelago for the title card and the win card. */
function orbitCamera(seconds) {
  const target = [59, 45, 46];
  const angle = -2.42 + (shot ? 0 : seconds * 0.045);
  const radius = 30;
  const eye = [
    target[0] + Math.cos(angle) * radius,
    76 + (shot ? 0 : Math.sin(seconds * 0.6) * 1.5),
    target[2] + Math.sin(angle) * radius,
  ];
  const forward = normalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  return { eye, forward, up: [0, 1, 0], fov: 1.1 };
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setSize(window.innerWidth * dpr, window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let shotOrbit = false;

function scene(now) {
  const run = game.run;
  const mode = run.mode;
  let camera;
  if (shot ? shotOrbit : mode === MODE.TITLE) camera = orbitCamera(now / 1000);
  else camera = game.camera();

  const showBody = run.view === 'third';
  return {
    world,
    camera,
    particles: game.particles,
    sparkles: game.sparkles,
    avatar: {
      show: showBody,
      x: game.player.pos.x,
      y: game.player.pos.y,
      z: game.player.pos.z,
      yaw: run.yaw + Math.PI,
      flipped: run.pull < 0,
    },
    highlight: mode === MODE.PLAY || shot ? game.target : null,
    time: now / 1000,
  };
}

function restart() {
  audio.unlock();
  game.reset();
  game.run.mode = MODE.PLAY;
  input.clear();
  hud.update(game);
  if (!input.isLocked()) input.requestLock();
}

document.addEventListener('mousedown', () => {
  if (shot) return;
  audio.unlock();
  if (game.run.mode === MODE.TITLE) {
    restart();
  } else if (game.run.mode === MODE.PAUSED) {
    game.run.mode = MODE.PLAY;
    input.requestLock();
  }
});

let hadLock = false;
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    hadLock = true;
  } else {
    if (hadLock && game.run.mode === MODE.PLAY) game.run.mode = MODE.PAUSED;
    hadLock = false;
  }
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && game.run.mode === MODE.PLAY && !input.isLocked()) {
    game.run.mode = MODE.PAUSED;
  }
});

function runShot(name) {
  shotOrbit = stageShot(name, game).orbit;
  hud.update(game);
  let painted = 0;
  function paint() {
    const now = performance.now();
    renderer.draw(scene(now));
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  input.setActive(game.run.mode === MODE.PLAY);
  const look = input.look();

  if (input.takeAction('restart')) {
    restart();
  } else if (game.run.mode === MODE.PLAY) {
    game.look(look.dx, look.dy);
    if (input.takeAction('view')) game.toggleView();
    for (let i = 1; i <= 4; i += 1) {
      if (input.keys.has(`Digit${i}`)) game.selectSlot(i - 1);
    }
    const wheel = input.takeSlotDelta();
    if (wheel) game.cycleSlot(Math.sign(wheel));

    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 6) {
      game.step(STEP, input);
      acc -= STEP;
      guard += 1;
    }
  } else if (game.run.mode === MODE.PAUSED) {
    if (input.takeAction('view')) game.toggleView();
  } else {
    game.updateSparkles(now / 1000);
    acc = 0;
  }

  hud.update(game);
  renderer.draw(scene(now));
}

window.__skyfall = {
  game,
  input,
  renderer,
  state: () => ({
    mode: game.run.mode,
    shards: game.run.shards,
    flipIn: game.run.flipIn,
    pull: game.run.pull,
    pos: { ...game.player.pos },
    grounded: game.player.grounded,
    slot: game.run.slot,
    view: game.run.view,
    counts: { ...game.run.counts },
    target: game.target ? { ...game.target } : null,
    particles: game.particles.length,
  }),
};

if (shot) runShot(shot);
else requestAnimationFrame(frame);
