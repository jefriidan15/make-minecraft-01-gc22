// The skyfaller's body: an axis-aligned box that walks the isles with its own small physics. The
// only unusual part is that gravity has a sign, so the same code that lands you on a hilltop lands
// you on the underside of the isle overhead when gravity turns over.
import { PLAYER, WORLD } from './config.js';

export function createPlayer(world) {
  const body = {
    x: 26.5, y: 34, z: 26.5,
    vx: 0, vy: 0, vz: 0,
    grounded: false,
    halfWidth: PLAYER.halfWidth,
    height: PLAYER.height,
  };

  function reset(x, y, z) {
    body.x = x; body.y = y; body.z = z;
    body.vx = 0; body.vy = 0; body.vz = 0;
    body.grounded = false;
  }

  /** Does a box with its feet at (px, py, pz) touch any solid block? */
  function overlapsAt(px, py, pz) {
    const hw = body.halfWidth;
    const minX = Math.floor(px - hw + 0.0001);
    const maxX = Math.floor(px + hw - 0.0001);
    const minY = Math.floor(py + 0.0001);
    const maxY = Math.floor(py + body.height - 0.0001);
    const minZ = Math.floor(pz - hw + 0.0001);
    const maxZ = Math.floor(pz + hw - 0.0001);
    for (let y = minY; y <= maxY; y += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          if (world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  function overlaps() {
    return overlapsAt(body.x, body.y, body.z);
  }

  /** Move one axis by `delta`, stopping against geometry. Returns true when it collided. */
  function tryAxis(axis, delta) {
    if (delta === 0) return false;
    const before = body[axis];
    body[axis] = before + delta;
    if (!overlaps()) return false;
    let lo = 0, hi = 1;
    for (let i = 0; i < 8; i += 1) {
      const mid = (lo + hi) / 2;
      body[axis] = before + delta * mid;
      if (overlaps()) hi = mid;
      else lo = mid;
    }
    body[axis] = before + delta * lo;
    return true;
  }

  /** The block the feet rest on — or the head, when gravity points up. */
  function supportCell(gravityDir = 1) {
    const x = Math.floor(body.x);
    const z = Math.floor(body.z);
    const y = gravityDir > 0 ? Math.floor(body.y) - 1 : Math.floor(body.y + body.height);
    return { x, y, z };
  }

  /** True when the cell under the feet (in gravity's sense) is solid. */
  function supported(gravityDir) {
    if (gravityDir > 0) return world.solid(Math.floor(body.x), Math.floor(body.y - 0.06), Math.floor(body.z));
    return world.solid(Math.floor(body.x), Math.floor(body.y + body.height + 0.06), Math.floor(body.z));
  }

  /**
   * One physics step. `wishX`/`wishZ` are a world-space direction of at most length 1, `jump` asks
   * for a hop, and `gravityDir` is +1 for ordinary gravity and -1 when it has flipped.
   * Returns 'fell' once the body has left the world's airspace.
   */
  function step(dt, controls, gravityDir) {
    const accel = body.grounded ? 17 : 5;
    const wishX = controls.wishX * PLAYER.speed;
    const wishZ = controls.wishZ * PLAYER.speed;
    body.vx += (wishX - body.vx) * Math.min(1, accel * dt);
    body.vz += (wishZ - body.vz) * Math.min(1, accel * dt);

    body.vy -= gravityDir * PLAYER.gravity * dt;
    if (body.vy > 34) body.vy = 34;
    if (body.vy < -34) body.vy = -34;
    if (controls.jump && body.grounded) {
      body.vy = -gravityDir * PLAYER.jump;
      body.grounded = false;
    }

    tryAxis('x', body.vx * dt);
    tryAxis('z', body.vz * dt);
    const hitY = tryAxis('y', body.vy * dt);
    body.grounded = hitY && Math.sign(body.vy) === -gravityDir;
    if (hitY) body.vy = 0;

    if (body.y < -14 || body.y > WORLD.y + 14) return 'fell';
    return 'ok';
  }

  /** Where the eyes sit: near the top of the body whether it walks a floor or a ceiling. */
  function eyeY() {
    return body.y + PLAYER.eye;
  }

  return { body, reset, step, overlapAt: overlapsAt, overlaps, supportCell, supported, eyeY };
}
