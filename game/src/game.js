// The rules of Skyfall Isles. One run: the skyfaller on three isles, a clock that turns gravity
// over every thirty seconds, island rims that give way underfoot, six star shards to gather.
// Everything is a plain function over the world, so the screenshot scenes can play it forward.
import {
  AIR, BLOCKS, CRUMBLE_TIME, FLIP_PERIOD, HOTBAR, PLAYER, SCORE,
  SHARD_COUNT, SHARD_REACH, START_KIT, TINTS, WORLD,
} from './config.js';
import { createPlayer } from './player.js';
import { createShards } from './shards.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const FLIP_CLAMP = 1.45;

export function createGame(seed, fx) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const shards = createShards(world);

  const run = {
    mode: MODE_TITLE,
    time: 0,
    mined: 0,
    placed: 0,
    flips: 0,
    score: 0,
    slot: 0,
    gravityDir: 1,
    flipTimer: FLIP_PERIOD,
    flipPeriod: FLIP_PERIOD,
    inventory: {},
    endReason: '',
    toastCooldown: 0,
  };

  const camera = { x: 0, y: 40, z: 36, yaw: 0, pitch: -0.25, shakeX: 0, shakeY: 0, shake: 0, thirdPerson: false, dist: 6.2 };
  const particles = [];
  /** Blocks that have started to give way: key → seconds left, with the cell it names. */
  const crumbling = new Map();

  const emit = {
    sound: () => {},
    toast: () => {},
    flipCue: () => {},
    ...fx,
  };

  function key(x, y, z) {
    return `${x},${y},${z}`;
  }

  /** Start a fresh run on a freshly generated sky. */
  function reset() {
    world.generate();
    shards.reset();
    const sx = 26, sz = 26;
    player.reset(sx + 0.5, world.surfaceY(sx, sz) + 1.01, sz + 0.5);
    run.mode = MODE_TITLE;
    run.time = 0;
    run.mined = 0;
    run.placed = 0;
    run.flips = 0;
    run.score = 0;
    run.slot = 0;
    run.gravityDir = 1;
    run.flipTimer = FLIP_PERIOD;
    run.endReason = '';
    run.toastCooldown = 0;
    run.inventory = { ...START_KIT };
    particles.length = 0;
    crumbling.clear();
    camera.yaw = 0;
    camera.pitch = -0.24;
    camera.x = player.body.x;
    camera.y = player.eyeY();
    camera.z = player.body.z;
    camera.shake = 0;
  }

  const dirX = () => -Math.sin(camera.yaw) * Math.cos(camera.pitch);
  const dirY = () => Math.sin(camera.pitch);
  const dirZ = () => -Math.cos(camera.yaw) * Math.cos(camera.pitch);

  /** Turn the view; called with the mouse's movement. */
  function look(dx, dy) {
    if (run.mode !== MODE_PLAY) return;
    camera.yaw -= dx;
    camera.pitch = Math.max(-FLIP_CLAMP, Math.min(FLIP_CLAMP, camera.pitch + dy));
  }

  /** Move the camera onto the skyfaller, first or third person, and let any shake settle. */
  function followCamera(dt) {
    const body = player.body;
    const eyeY = body.y + PLAYER.eye;
    let targetX = body.x, targetY = eyeY, targetZ = body.z;
    if (camera.thirdPerson) {
      const back = camera.dist;
      targetX = body.x - dirX() * back;
      targetY = eyeY - dirY() * back + 1.0;
      targetZ = body.z - dirZ() * back;
      // Pull in if that spot is inside rock.
      for (let i = 1; i <= 8; i += 1) {
        if (!world.solid(Math.floor(targetX), Math.floor(targetY), Math.floor(targetZ))) break;
        targetX = body.x - dirX() * back * (1 - i / 9);
        targetY = eyeY - dirY() * back * (1 - i / 9) + 1.0;
        targetZ = body.z - dirZ() * back * (1 - i / 9);
      }
    }
    const rate = Math.min(1, dt * 14);
    camera.x += (targetX - camera.x) * rate;
    camera.y += (targetY - camera.y) * rate;
    camera.z += (targetZ - camera.z) * rate;
    camera.shake = Math.max(0, camera.shake - dt * 1.9);
    const jitter = camera.shake * camera.shake;
    camera.shakeX = (Math.random() - 0.5) * jitter * 0.9;
    camera.shakeY = (Math.random() - 0.5) * jitter * 0.9;
  }

  /** A voxel walk from the eye along the view: the first solid cell and the face it was entered by. */
  function pickBlock(maxDist = PLAYER.reach) {
    let x = Math.floor(camera.x), y = Math.floor(camera.y), z = Math.floor(camera.z);
    const dx = dirX(), dy = dirY(), dz = dirZ();
    const stepX = Math.sign(dx), stepY = Math.sign(dy), stepZ = Math.sign(dz);
    const deltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
    const deltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
    const deltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;
    let maxX = stepX > 0 ? (x + 1 - camera.x) / dx : stepX < 0 ? (x - camera.x) / dx : Infinity;
    let maxY = stepY > 0 ? (y + 1 - camera.y) / dy : stepY < 0 ? (y - camera.y) / dy : Infinity;
    let maxZ = stepZ > 0 ? (z + 1 - camera.z) / dz : stepZ < 0 ? (z - camera.z) / dz : Infinity;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < 96; i += 1) {
      if (world.solid(x, y, z)) return { x, y, z, nx, ny, nz };
      if (maxX < maxY && maxX < maxZ) {
        if (maxX > maxDist) break;
        x += stepX; maxX += deltaX; nx = -stepX; ny = 0; nz = 0;
      } else if (maxY < maxZ) {
        if (maxY > maxDist) break;
        y += stepY; maxY += deltaY; nx = 0; ny = -stepY; nz = 0;
      } else {
        if (maxZ > maxDist) break;
        z += stepZ; maxZ += deltaZ; nx = 0; ny = 0; nz = -stepZ;
      }
    }
    return null;
  }

  /** A puff of block-coloured dust at a cell centre. */
  function puff(x, y, z, color, count, power = 2.2) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * power;
      particles.push({
        x: x + 0.2 + Math.random() * 0.6,
        y: y + 0.2 + Math.random() * 0.6,
        z: z + 0.2 + Math.random() * 0.6,
        vx: Math.cos(angle) * speed,
        vy: Math.random() * power + 1.2,
        vz: Math.sin(angle) * speed,
        size: 0.09 + Math.random() * 0.13,
        life: 0.5 + Math.random() * 0.55,
        maxLife: 1,
        spin: Math.random() * 6,
        color,
      });
    }
  }

  /** Mine the block under the crosshair. */
  function dig() {
    if (run.mode !== MODE_PLAY) return false;
    const hit = pickBlock();
    if (!hit) return false;
    const id = world.get(hit.x, hit.y, hit.z);
    if (id === AIR) return false;
    world.set(hit.x, hit.y, hit.z, AIR);
    run.mined += 1;
    run.score += SCORE.mined;
    run.inventory[id] = (run.inventory[id] ?? 0) + 1;
    const block = BLOCKS[id];
    puff(hit.x, hit.y, hit.z, block.glow ? TINTS.shard : block.colors.side, 8);
    emit.sound('mine');
    return true;
  }

  /** Place the carried block against the face under the crosshair. */
  function place() {
    if (run.mode !== MODE_PLAY) return false;
    const id = HOTBAR[run.slot];
    if ((run.inventory[id] ?? 0) <= 0) {
      emit.toast('Out of that block — mine some first');
      return false;
    }
    const hit = pickBlock();
    if (!hit) return false;
    const tx = hit.x + hit.nx, ty = hit.y + hit.ny, tz = hit.z + hit.nz;
    if (ty < 0 || ty >= WORLD.y) return false;
    if (world.get(tx, ty, tz) !== AIR) return false;
    if (player.overlapAt(tx + 0.5, ty, tz + 0.5)) return false;
    const neighbour = world.get(hit.x, hit.y, hit.z);
    if (neighbour === AIR) return false;
    world.set(tx, ty, tz, id);
    run.inventory[id] -= 1;
    run.placed += 1;
    run.score += 2;
    emit.sound('place');
    return true;
  }

  /** Turn gravity over: what was a floor is now a ceiling. */
  function flipGravity() {
    run.gravityDir *= -1;
    run.flips += 1;
    run.flipTimer = FLIP_PERIOD;
    run.score += SCORE.flip;
    player.body.vy = 0;
    camera.shake = 1.15;
    const b = player.body;
    puff(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z), TINTS.spark, 16, 5);
    emit.flipCue();
    emit.sound('flip');
    emit.toast(run.gravityDir < 0 ? 'Gravity flipped — the sky is the floor' : 'Gravity righted — fall back to the isles');
  }

  function lose(reason) {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_LOST;
    run.endReason = reason;
    emit.sound('lose');
  }

  function win() {
    run.mode = MODE_WON;
    run.score += 500;
    emit.sound('win');
  }

  /** Edge blocks underfoot start to give way; the timer runs down while the player stays near. */
  function updateCrumble(dt) {
    if (player.body.grounded) {
      const cell = player.supportCell(run.gravityDir);
      if (world.isRim(cell.x, cell.y, cell.z)) {
        const k = key(cell.x, cell.y, cell.z);
        if (!crumbling.has(k)) {
          crumbling.set(k, CRUMBLE_TIME);
          emit.sound('crumble');
          if (run.toastCooldown <= 0) {
            emit.toast('The island edge is giving way!');
            run.toastCooldown = 4.5;
          }
        }
      }
    }
    for (const [k, time] of crumbling) {
      const left = time - dt;
      if (left > 0) {
        crumbling.set(k, left);
        continue;
      }
      crumbling.delete(k);
      const [x, y, z] = k.split(',').map(Number);
      const id = world.get(x, y, z);
      if (id !== AIR) {
        const block = BLOCKS[id];
        puff(x, y, z, block.colors.side, 12, 3.2);
        world.set(x, y, z, AIR);
        emit.sound('crumble');
        camera.shake = Math.max(camera.shake, 0.5);
      }
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 11 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.spin += dt * 5;
    }
  }

  /** One fixed step of play with the frame's controls. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    run.toastCooldown = Math.max(0, run.toastCooldown - dt);
    run.flipTimer -= dt;
    if (run.flipTimer <= 0) flipGravity();

    const forward = controls.forward ?? 0;
    const strafe = controls.strafe ?? 0;
    const yaw = camera.yaw;
    let wishX = forward * -Math.sin(yaw) + strafe * Math.cos(yaw);
    let wishZ = forward * -Math.cos(yaw) + strafe * -Math.sin(yaw);
    const length = Math.hypot(wishX, wishZ);
    if (length > 1) { wishX /= length; wishZ /= length; }

    const result = player.step(dt, { wishX, wishZ, jump: controls.jump }, run.gravityDir);
    if (result === 'fell') lose('You fell clear of the isles into the deep sky.');
    if (run.mode !== MODE_PLAY) return;

    if (controls.dig) dig();
    if (controls.place) place();
    if (typeof controls.slot === 'number' && controls.slot >= 0) run.slot = controls.slot;

    const taken = shards.collect(player.body.x, player.body.y, player.body.z, SHARD_REACH);
    if (taken > 0) {
      run.score += SCORE.shard * taken;
      emit.sound('shard');
      const found = shards.count();
      emit.toast(found >= SHARD_COUNT ? 'The sixth shard! The isles are yours' : `Star shard ${found} of ${SHARD_COUNT}`);
      puff(Math.floor(player.body.x), Math.floor(player.body.y + 0.8), Math.floor(player.body.z), TINTS.shard, 14, 4);
      if (found >= SHARD_COUNT) win();
    }

    updateCrumble(dt);
    updateParticles(dt);
    followCamera(dt);
  }

  reset();
  return {
    world, player, shards, run, camera, particles, crumbling,
    reset, step, look, dig, place, pickBlock, flipGravity, followCamera, puff,
    start() { run.mode = MODE_PLAY; },
    get dir() { return { x: dirX(), y: dirY(), z: dirZ() }; },
  };
}
