// The explorer's body: a small axis-aligned box that walks, jumps and — when the isles turn over —
// falls the other way. Gravity is a single sign (`pull`: 1 pulls down, -1 pulls up) that the rules
// flip every 30 seconds; collision and jumping are written against that sign, so nothing else has to
// know which way is down.
import { BODY, BLOCK, MOVE } from './config.js';

const EPS = 1e-4;

export function createPlayer() {
  return {
    pos: { x: 48.5, y: 40, z: 48.5 },
    vel: { x: 0, y: 0, z: 0 },
    grounded: false,
    pull: 1,
    walkTime: 0,
    spawn: { x: 48.5, y: 40, z: 48.5 },
  };
}

function solidAt(world, x, y, z) {
  return world.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== BLOCK.AIR;
}

/** Does the body's box overlap any solid block at its current position? */
function overlapping(world, pos, shiftY = 0) {
  const hw = BODY.half;
  const hh = BODY.halfHeight;
  const minX = Math.floor(pos.x - hw);
  const maxX = Math.floor(pos.x + hw);
  const minY = Math.floor(pos.y + shiftY - hh);
  const maxY = Math.floor(pos.y + shiftY + hh);
  const minZ = Math.floor(pos.z - hw);
  const maxZ = Math.floor(pos.z + hw);
  for (let y = minY; y <= maxY; y += 1) {
    for (let z = minZ; z <= maxZ; z += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (world.get(x, y, z) !== BLOCK.AIR) return true;
      }
    }
  }
  return false;
}

/** Move along one axis in small steps, stopping at the first solid block. */
function moveAxis(world, pos, axis, amount) {
  const hw = BODY.half;
  const hh = BODY.halfHeight;
  let left = amount;
  const direction = Math.sign(amount);
  while (Math.abs(left) > EPS) {
    const step = direction * Math.min(Math.abs(left), 0.3);
    pos[axis] += step;
    left -= step;
    if (!overlapping(world, pos)) continue;
    if (axis === 'y') {
      pos.y = step > 0 ? Math.floor(pos.y + hh) - hh - EPS : Math.floor(pos.y - hh) + 1 + hh + EPS;
      return true;
    }
    if (axis === 'x') {
      pos.x = step > 0 ? Math.floor(pos.x + hw) - hw - EPS : Math.floor(pos.x - hw) + 1 + hw + EPS;
      return true;
    }
    pos.z = step > 0 ? Math.floor(pos.z + hw) - hw - EPS : Math.floor(pos.z - hw) + 1 + hw + EPS;
    return true;
  }
  return false;
}

/** Put the body on top of the highest solid block near a spot. */
export function placeAtSpawn(world, player, x, z, fromY = 60) {
  let y = fromY;
  while (y > 0 && world.get(Math.floor(x), y, Math.floor(z)) === BLOCK.AIR) y -= 1;
  player.pos.x = x;
  player.pos.z = z;
  player.pos.y = y + 1 + BODY.halfHeight + 0.01;
  player.spawn = { x, y: player.pos.y, z };
  player.vel.x = 0;
  player.vel.y = 0;
  player.vel.z = 0;
  player.grounded = true;
}

/**
 * Advance the body one fixed step. `controls` carries the walk axes in camera space, whether jump
 * is held, and the yaw the camera is looking along.
 */
export function stepPlayer(world, player, dt, controls, pull) {
  player.pull = pull;
  const sin = Math.sin(controls.yaw);
  const cos = Math.cos(controls.yaw);
  let wishX = sin * controls.forward + cos * controls.strafe;
  let wishZ = cos * controls.forward - sin * controls.strafe;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }
  const speed = MOVE.walk;
  const targetX = wishX * speed;
  const targetZ = wishZ * speed;
  const accel = (player.grounded ? MOVE.accel : MOVE.airAccel) * dt;

  const dx = targetX - player.vel.x;
  const dz = targetZ - player.vel.z;
  player.vel.x += Math.max(-accel, Math.min(accel, dx));
  player.vel.z += Math.max(-accel, Math.min(accel, dz));
  if (wishLen < 0.01 && player.grounded) {
    const drag = MOVE.friction * dt;
    player.vel.x *= Math.max(0, 1 - drag);
    player.vel.z *= Math.max(0, 1 - drag);
  }

  if (controls.jump && player.grounded) {
    player.vel.y = pull * MOVE.jump;
    player.grounded = false;
  }

  player.vel.y -= pull * MOVE.gravity * dt;
  player.vel.y = Math.max(-MOVE.maxFall, Math.min(MOVE.maxFall, player.vel.y));

  moveAxis(world, player.pos, 'x', player.vel.x * dt);
  moveAxis(world, player.pos, 'z', player.vel.z * dt);
  const hitY = moveAxis(world, player.pos, 'y', player.vel.y * dt);
  if (hitY) player.vel.y = 0;

  // Grounded means a solid block touching the feet, whichever way gravity points.
  const probe = pull > 0 ? -0.03 : 0.03;
  player.grounded = overlapping(world, player.pos, probe);
  if (player.grounded && Math.abs(player.vel.y) < 0.6) {
    player.vel.y = 0;
    player.walkTime += dt * Math.min(1, Math.abs(player.vel.x) + Math.abs(player.vel.z));
  }
}
