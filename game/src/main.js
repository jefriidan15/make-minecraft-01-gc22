// Boot and the one loop. Input is read every frame, the rules advance in fixed 1/60 s steps, and
// the renderer paints whatever is there. `?seed=N` fixes the sky; `?shot=start|play|build|end`
// stages that scene, paints it and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_WON } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { buildMesh } from './mesher.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.1;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const hud = createHud();
const audio = createAudio();
const renderer = createRenderer(canvas);
const input = createInput(canvas);

let flipsCued = 0;
const game = createGame(seed, {
  sound: (name) => {
    if (typeof audio[name] === 'function') audio[name]();
  },
  toast: (text) => hud.toast(text),
  flipCue: () => {
    flipsCued += 1;
    hud.flipCue();
  },
});

let lastVersion = -1;
// A handle for local play-testing from the console (and for the headless checks).
window.__skyfall = game;

/** Rebuild and upload the isle mesh whenever the world's blocks have changed. */
function syncMesh() {
  if (game.world.version === lastVersion) return;
  lastVersion = game.world.version;
  renderer.uploadMesh(buildMesh(game.world));
}

/** Paint one frame of whatever the game currently holds. */
function paint(time) {
  const { camera, player, run } = game;
  renderer.draw({
    time,
    camera,
    shards: game.shards.list,
    particles: game.particles,
    avatar: camera.thirdPerson && run.mode !== 'title'
      ? { x: player.body.x, y: player.body.y, z: player.body.z, yaw: camera.yaw + Math.PI }
      : null,
  });
}

/* ---------- Normal play ---------- */

function beginRun() {
  hud.hideEnd();
  game.reset();
  game.start();
  hud.showGame();
  audio.unlock();
  flipsCued = 0;
  lastVersion = -1;
  if (!shotName) input.requestLock();
}

function finishRun() {
  const won = game.run.mode === MODE_WON;
  hud.showEnd(won ? 'won' : 'lost', game.run, game.shards.count());
  input.exitLock();
}

function handlePause() {
  if (game.run.mode === MODE_PLAY && !input.locked) {
    game.run.mode = MODE_PAUSED;
    hud.showPause();
  }
}

function resume() {
  if (game.run.mode !== MODE_PAUSED) return;
  input.requestLock();
  game.run.mode = MODE_PLAY;
  hud.hidePause();
}

function onStageClick() {
  if (shotName) return;
  const mode = game.run.mode;
  if (mode === 'title' || mode === MODE_WON || mode === MODE_LOST) beginRun();
  else if (mode === MODE_PAUSED) resume();
  else if (!input.locked) input.requestLock();
}

document.getElementById('startBtn').addEventListener('click', (event) => {
  event.stopPropagation();
  if (!shotName) beginRun();
});
document.getElementById('restartBtn').addEventListener('click', (event) => {
  event.stopPropagation();
  if (!shotName) beginRun();
});
document.addEventListener('pointerlockchange', () => {
  if (shotName) return;
  if (input.locked && game.run.mode === MODE_PAUSED) {
    game.run.mode = MODE_PLAY;
    hud.hidePause();
  } else {
    handlePause();
  }
});
document.getElementById('stage').addEventListener('mousedown', (event) => {
  if (event.target.closest('button')) return;
  onStageClick();
});
window.addEventListener('keydown', (event) => {
  if (shotName) return;
  if (event.code === 'Enter' && (game.run.mode === 'title' || game.run.mode === MODE_WON || game.run.mode === MODE_LOST)) {
    beginRun();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!shotName && document.hidden) handlePause();
});

let accumulator = 0;
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const delta = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  syncMesh();

  const controls = input.consume();
  game.look(controls.lookX, controls.lookY);

  if (controls.restart && game.run.mode !== 'title') beginRun();
  if (controls.toggleView) {
    game.camera.thirdPerson = !game.camera.thirdPerson;
    hud.toast(game.camera.thirdPerson ? 'Third person' : 'First person');
  }

  accumulator += delta;
  let mode = game.run.mode;
  while (accumulator >= STEP) {
    game.step(STEP, controls);
    accumulator -= STEP;
    if (mode === MODE_PLAY && game.run.mode !== MODE_PLAY) {
      mode = game.run.mode;
      finishRun();
    }
  }
  if (game.run.mode === MODE_PAUSED) accumulator = 0;

  hud.update(game.run, game.shards.count());
  paint(now / 1000);
}

/* ---------- Screenshot scenes ---------- */

function runShot(name) {
  const shown = stageShot(name, game);
  if (shown === 'title') {
    hud.showTitle();
  } else if (shown === 'won' || shown === 'lost') {
    hud.showEnd(shown, game.run, game.shards.count());
  } else {
    hud.showGame();
    hud.update(game.run, game.shards.count());
  }
  lastVersion = -1;
  let painted = 0;
  function shotFrame(now) {
    requestAnimationFrame(shotFrame);
    syncMesh();
    paint(now / 1000);
    hud.update(game.run, game.shards.count());
    painted += 1;
    if (painted >= 3) window.__shotReady = true;
  }
  requestAnimationFrame(shotFrame);
}

if (shotName) {
  runShot(shotName);
} else {
  game.reset();
  hud.showTitle();
  requestAnimationFrame(frame);
}
