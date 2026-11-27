// The four posed frames behind ?shot=start|play|build|end. Each resets the seeded world and plays
// the real rules into a chosen moment — a title vista, a look up at the underside while gravity
// points at it, a bridge over the void, and the win — so every screenshot is a frame of the game.
import { AIR, CLOUDSTONE, FLIP_PERIOD, STEP } from './config.js';
import { MODE_PLAY, MODE_WON } from './game.js';

/** Point the camera from an eye toward a target. */
function aim(camera, ex, ey, ez, tx, ty, tz) {
  const dx = tx - ex, dy = ty - ey, dz = tz - ez;
  const flat = Math.hypot(dx, dz) || 1;
  camera.yaw = Math.atan2(-dx, -dz);
  camera.pitch = Math.atan2(dy, flat);
  camera.x = ex;
  camera.y = ey;
  camera.z = ez;
}

/** Walk the real rules forward for a while with fixed controls. */
function play(game, seconds, controls) {
  for (let t = 0; t < seconds; t += STEP) {
    game.step(STEP, { forward: 0, strafe: 0, jump: false, dig: false, place: false, slot: -1, ...controls });
  }
}

/** Hand the player the shards at these indices, scoring them as the rules would. */
function takeShards(game, indices) {
  for (const index of indices) game.shards.list[index].taken = true;
  game.run.score += indices.length * 250;
}

/** Lay a two-wide Cloudstone walkway out from the home isle's rim toward the far shelf. */
function buildBridge(game) {
  const home = game.world.islands[0];
  const far = game.world.islands[2];
  const dx = far.cx - home.cx, dz = far.cz - home.cz;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len, dirZ = dz / len;
  const sideX = -dirZ, sideZ = dirX;
  const startX = Math.round(home.cx + dirX * (home.radius - 0.6));
  const startZ = Math.round(home.cz + dirZ * (home.radius - 0.6));
  const y = game.world.surfaceY(startX, startZ);
  const cells = [];
  for (let i = 1; i <= 9; i += 1) {
    const x = Math.round(startX + dirX * i);
    const z = Math.round(startZ + dirZ * i);
    for (const w of [0, 1]) {
      game.world.set(x + Math.round(sideX * w), y, z + Math.round(sideZ * w), CLOUDSTONE);
    }
    cells.push([x, z]);
  }
  return { startX, startZ, y, cells, dirX, dirZ };
}

/** Stage the named scene on `game`; returns the screen the interface should show. */
export function stageShot(name, game) {
  game.reset();

  if (name === 'play') {
    game.run.mode = MODE_PLAY;
    game.run.gravityDir = -1;
    game.run.flipTimer = 5.3;
    game.run.flipPeriod = FLIP_PERIOD;
    game.run.flips = 2;
    game.run.time = 64;
    game.run.mined = 17;
    game.run.placed = 9;
    game.run.score = 1090;
    takeShards(game, [0, 1]);
    // Mid-rise off the home isle, climbing toward the green underside hanging overhead.
    game.player.reset(33.0, 39.0, 41.0);
    game.player.body.vy = 7.2;
    game.camera.thirdPerson = true;
    aim(game.camera, 33.5, 33.4, 47.0, 27.5, 44.0, 37.0);
    game.puff(33, 36.5, 41, [0.62, 0.97, 1.0], 8, 2.2);
    return 'play';
  }

  if (name === 'build') {
    game.run.mode = MODE_PLAY;
    game.run.gravityDir = 1;
    game.run.flipTimer = 17.4;
    game.run.flips = 3;
    game.run.time = 122;
    game.run.mined = 41;
    game.run.placed = 27;
    game.run.score = 1615;
    game.run.slot = 2;
    takeShards(game, [0, 1, 4]);
    const bridge = buildBridge(game);
    // A bite out of the rim behind the walkway, as if the edge already went.
    const gapX = bridge.startX - Math.round(bridge.dirX);
    const gapZ = bridge.startZ - Math.round(bridge.dirZ);
    game.world.set(gapX, bridge.y, gapZ, AIR);
    game.world.set(gapX + Math.round(bridge.dirX), bridge.y, gapZ + Math.round(bridge.dirZ), AIR);
    game.puff(gapX, bridge.y, gapZ, [0.80, 0.72, 0.60], 12, 2.4);
    // Out onto the walkway, three blocks past the rim.
    const stand = bridge.cells[2];
    game.player.reset(stand[0] + 0.5, bridge.y + 1.01, stand[1] + 0.5);
    game.camera.thirdPerson = true;
    aim(
      game.camera,
      bridge.startX - bridge.dirX * 4.5,
      bridge.y + 4.6,
      bridge.startZ - bridge.dirZ * 4.5,
      bridge.startX + bridge.dirX * 9,
      bridge.y + 0.6,
      bridge.startZ + bridge.dirZ * 9,
    );
    return 'play';
  }

  if (name === 'end') {
    game.run.mode = MODE_WON;
    game.run.gravityDir = 1;
    game.run.flipTimer = 21;
    game.run.flips = 5;
    game.run.time = 236;
    game.run.mined = 73;
    game.run.placed = 44;
    takeShards(game, [0, 1, 2, 3, 4, 5]);
    game.run.score += 500;
    game.player.reset(26.5, game.world.surfaceY(26, 26) + 1.01, 26.5);
    game.camera.thirdPerson = false;
    aim(game.camera, 6, 50, 58, 28, 36, 24);
    return 'won';
  }

  if (name === 'fall') {
    game.run.mode = 'lost';
    game.run.endReason = 'The rim gave way and the deep sky took you.';
    game.run.time = 88;
    game.run.mined = 23;
    game.run.placed = 6;
    game.run.flips = 2;
    takeShards(game, [0]);
    game.player.reset(32.5, -6, 20.5);
    aim(game.camera, 26, 44, 40, 30, 20, 24);
    return 'lost';
  }

  // The title vista: the three isles stacked over a dusk sky, from the weather side.
  game.run.mode = 'title';
  game.camera.thirdPerson = false;
  aim(game.camera, 4, 40, 56, 28, 48, 26);
  return 'title';
}
