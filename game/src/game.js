// The rules of Skyfall Isles. The world is data and the player is a body; this file is what ties
// them together: the 30-second gravity flip, the six star shards, mining and placing, rim blocks
// crumbling away, the fall that loses the run and the sixth shard that wins it.
import {
  BODY, BLOCK, FLIP_SECONDS, HOTBAR, KINDS, REACH, START_STOCK, VOID, WORLD,
} from './config.js';
import { createPlayer, placeAtSpawn, stepPlayer } from './player.js';

export const MODE = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSED: 'paused',
  WON: 'won',
  LOST: 'lost',
};

const SHARD_TOTAL = 6;
const MOUSE_SENSITIVITY = 0.0024;
const MINE_INTERVAL = 0.2;
const PLACE_INTERVAL = 0.18;

const forwardVector = (yaw, pitch, upY) => {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [
    Math.sin(yaw) * cp,
    upY * sp,
    Math.cos(yaw) * cp,
  ];
};

export function createGame(world, audio) {
  const player = createPlayer();
  const particles = [];
  const sparkles = [];
  const run = {
    mode: MODE.TITLE,
    time: 0,
    flipIn: FLIP_SECONDS,
    flipFlash: 0,
    flips: 0,
    pull: 1,
    upY: 1,
    yaw: 0,
    pitch: 0.06,
    view: 'first',
    camDistance: 4.2,
    slot: 0,
    shards: 0,
    counts: { ...START_STOCK },
    message: '',
    messageTime: 0,
    cause: '',
    best: 0,
  };
  let mineCooldown = 0;
  let placeCooldown = 0;
  let target = null;
  let stepSound = 0;

  function message(text, seconds = 2.2) {
    run.message = text;
    run.messageTime = seconds;
  }

  function reset() {
    world.generate();
    placeAtSpawn(world, player, 48.5, 48.5, 58);
    player.pull = 1;
    player.vel.x = 0; player.vel.y = 0; player.vel.z = 0;
    particles.length = 0;
    run.time = 0;
    run.flipIn = FLIP_SECONDS;
    run.flipFlash = 0;
    run.flips = 0;
    run.pull = 1;
    run.upY = 1;
    run.yaw = 0;
    run.pitch = 0.04;
    run.view = 'first';
    run.camDistance = 4.2;
    run.slot = 0;
    run.shards = 0;
    run.counts = { ...START_STOCK };
    run.message = '';
    run.messageTime = 0;
    run.cause = '';
    mineCooldown = 0;
    placeCooldown = 0;
    target = null;
    player.grounded = true;
  }

  function flipGravity() {
    run.pull *= -1;
    run.flipIn = FLIP_SECONDS;
    run.flipFlash = 1.5;
    run.flips += 1;
    audio.flip();
    message(run.pull < 0 ? 'GRAVITY FLIPPED — FALL UP TO HOLLOW ISLE' : 'GRAVITY FLIPPED — FALL BACK TO EMBERFALL', 2.6);
  }

  function eyePosition() {
    const up = run.upY;
    return {
      x: player.pos.x,
      y: player.pos.y + up * BODY.eye,
      z: player.pos.z,
    };
  }

  function cameraForward() {
    return forwardVector(run.yaw, run.pitch, run.upY);
  }

  function spawnDust(x, y, z, color, amount = 16, force = 1) {
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (0.6 + Math.random() * 2.2) * force;
      particles.push({
        x: x + 0.5 + (Math.random() - 0.5) * 0.6,
        y: y + 0.5 + (Math.random() - 0.5) * 0.6,
        z: z + 0.5 + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(angle) * speed,
        vy: (Math.random() * 2 - 0.4) * force * -run.pull,
        vz: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.6,
        maxLife: 1.1,
        size: 2.4 + Math.random() * 3.4,
        color,
      });
    }
  }

  function shardRemaining() {
    return SHARD_TOTAL - run.shards;
  }

  function breakAt(x, y, z) {
    const id = world.get(x, y, z);
    if (id === BLOCK.AIR) return false;
    const kind = KINDS[id];
    world.set(x, y, z, BLOCK.AIR);
    spawnDust(x, y, z, kind?.base ?? [200, 200, 200], id === BLOCK.STARSHARD ? 26 : 14, id === BLOCK.STARSHARD ? 1.5 : 1);
    audio.mine(id === BLOCK.ASHSTONE || id === BLOCK.UMBRABASALT);

    if (id === BLOCK.STARSHARD) {
      if (world.collectAt(x, y, z)) {
        run.shards += 1;
        audio.shard();
        message(run.shards >= SHARD_TOTAL ? 'SIX SHARDS — THE ISLES ARE YOURS' : `STAR SHARD ${run.shards}/6`, 2.4);
        if (run.shards >= SHARD_TOTAL && run.mode === MODE.PLAY) {
          run.mode = MODE.WON;
          run.best = run.best === 0 ? run.time : Math.min(run.best, run.time);
          audio.win();
        }
      }
    } else if (kind?.placeable) {
      run.counts[id] = (run.counts[id] ?? 0) + 1;
    }
    return true;
  }

  function cellOverlapsPlayer(x, y, z) {
    const p = player.pos;
    const hw = BODY.half;
    const hh = BODY.halfHeight;
    return x + 1 > p.x - hw && x < p.x + hw
      && y + 1 > p.y - hh && y < p.y + hh
      && z + 1 > p.z - hw && z < p.z + hw;
  }

  function placeAt(x, y, z, id) {
    if (world.get(x, y, z) !== BLOCK.AIR) return false;
    if (!KINDS[id]?.placeable) return false;
    if (cellOverlapsPlayer(x, y, z)) return false;
    if ((run.counts[id] ?? 0) <= 0) return false;
    world.set(x, y, z, id);
    run.counts[id] -= 1;
    spawnDust(x, y, z, KINDS[id].base, 6, 0.6);
    audio.place();
    return true;
  }

  function updateTarget() {
    const eye = eyePosition();
    const dir = cameraForward();
    target = world.raycast(eye.x, eye.y, eye.z, dir[0], dir[1], dir[2], REACH);
  }

  function handleBreak(isleSupport) {
    if (mineCooldown > 0) return;
    updateTarget();
    if (!target) return;
    if (breakAt(target.x, target.y, target.z)) {
      mineCooldown = MINE_INTERVAL;
      updateTarget();
    }
    void isleSupport;
  }

  function handlePlace() {
    if (placeCooldown > 0) return;
    updateTarget();
    if (!target) return;
    const id = HOTBAR[run.slot];
    const x = target.x + target.nx;
    const y = target.y + target.ny;
    const z = target.z + target.nz;
    if (placeAt(x, y, z, id)) placeCooldown = PLACE_INTERVAL;
  }

  function supportCells() {
    const p = player.pos;
    const offset = run.pull > 0 ? -BODY.halfHeight - 0.06 : BODY.halfHeight + 0.06;
    const ys = Math.floor(p.y + offset);
    const cells = new Set();
    for (const dx of [-0.2, 0.2]) {
      for (const dz of [-0.2, 0.2]) {
        const x = Math.floor(p.x + dx);
        const z = Math.floor(p.z + dz);
        if (x >= 0 && z >= 0 && x < WORLD.width && z < WORLD.depth) {
          cells.add((ys * WORLD.depth + z) * WORLD.width + x);
        }
      }
    }
    return Array.from(cells);
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= run.pull * 9 * dt;
      p.vx *= 1 - 1.8 * dt;
      p.vz *= 1 - 1.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }

  function updateSparkles(time) {
    sparkles.length = 0;
    for (const shard of world.shards) {
      if (shard.taken) continue;
      const bob = Math.sin(time * 2 + shard.x) * 0.16;
      sparkles.push({
        x: shard.x + 0.5, y: shard.y + 0.62 + bob, z: shard.z + 0.5,
        size: 6, color: [1.0, 0.86, 0.4], alpha: 0.95,
      });
      for (let i = 0; i < 2; i += 1) {
        const angle = time * (1.4 + i * 0.4) + shard.z + i * Math.PI;
        sparkles.push({
          x: shard.x + 0.5 + Math.cos(angle) * 0.42,
          y: shard.y + 0.62 + bob + Math.sin(time * 3 + i) * 0.1,
          z: shard.z + 0.5 + Math.sin(angle) * 0.42,
          size: 2.6, color: [1.0, 0.94, 0.72], alpha: 0.9,
        });
      }
    }
  }

  function camera() {
    const eye = eyePosition();
    const dir = cameraForward();
    if (run.view === 'third') {
      const up = [0, run.upY, 0];
      const head = { x: eye.x, y: eye.y + run.upY * 0.25, z: eye.z };
      const back = { x: -dir[0], y: -dir[1], z: -dir[2] };
      const hit = world.raycast(head.x, head.y, head.z, back.x, back.y, back.z, run.camDistance + 0.2);
      const distance = Math.max(1.1, hit ? Math.max(0.7, hit.distance - 0.35) : run.camDistance);
      return {
        eye: [head.x + back.x * distance, head.y + back.y * distance, head.z + back.z * distance],
        forward: dir,
        up,
        fov: 1.22,
      };
    }
    return { eye: [eye.x, eye.y, eye.z], forward: dir, up: [0, run.upY, 0], fov: 1.32 };
  }

  function step(dt, input) {
    if (run.mode !== MODE.PLAY) {
      updateSparkles(run.time);
      return;
    }
    run.time += dt;
    run.flipIn -= dt;
    if (run.flipFlash > 0) run.flipFlash = Math.max(0, run.flipFlash - dt);
    if (run.messageTime > 0) run.messageTime = Math.max(0, run.messageTime - dt);
    if (run.flipIn <= 0) flipGravity();

    // The camera's up vector rolls round over ~0.45 s so the flip reads as a turn, not a cut.
    // pull 1 pulls down, so world +y is up; pull -1 pulls up and the camera turns over.
    const targetUp = run.pull;
    run.upY += (targetUp - run.upY) * Math.min(1, dt * 7);
    if (Math.abs(run.upY - targetUp) < 0.001) run.upY = targetUp;

    mineCooldown = Math.max(0, mineCooldown - dt);
    placeCooldown = Math.max(0, placeCooldown - dt);

    const presses = input.takePress();
    if (input.mineHeld() || presses.mine > 0) handleBreak();
    if (input.placeHeld() || presses.place > 0) handlePlace();

    const move = input.move();
    stepPlayer(world, player, dt, { ...move, yaw: run.yaw }, run.pull);

    if (player.grounded) {
      stepSound -= dt;
      const speed = Math.hypot(player.vel.x, player.vel.z);
      if (stepSound <= 0 && speed > 1.2) {
        audio.step(speed > 4.4);
        stepSound = 0.34;
      }
    }

    world.tickCrumble(dt, supportCells(), (cell) => {
      spawnDust(cell.x, cell.y, cell.z, KINDS[cell.id]?.base ?? [180, 180, 180], 18, 1.2);
      audio.crumble();
    });

    updateParticles(dt);
    updateTarget();
    updateSparkles(run.time);

    if (player.pos.y < VOID.low || player.pos.y > VOID.high) {
      run.mode = MODE.LOST;
      run.cause = player.pos.y > VOID.high ? 'You fell up past the last isle.' : 'You fell into the deep sky.';
      audio.lose();
    }
  }

  function look(dx, dy) {
    run.yaw += dx * MOUSE_SENSITIVITY;
    run.pitch = Math.max(-1.5, Math.min(1.5, run.pitch - dy * MOUSE_SENSITIVITY));
  }

  function cycleSlot(delta) {
    run.slot = (run.slot + delta + HOTBAR.length) % HOTBAR.length;
  }

  function selectSlot(index) {
    if (index >= 0 && index < HOTBAR.length) run.slot = index;
  }

  function toggleView() {
    run.view = run.view === 'first' ? 'third' : 'first';
  }

  reset();

  return {
    run,
    world,
    player,
    particles,
    sparkles,
    reset,
    step,
    look,
    camera,
    eyePosition,
    cameraForward,
    cycleSlot,
    selectSlot,
    toggleView,
    breakAt,
    placeAt,
    flipGravity,
    message,
    updateSparkles,
    updateTarget,
    get target() { return target; },
    get shardRemaining() { return shardRemaining(); },
  };
}
