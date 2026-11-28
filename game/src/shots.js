// Screenshot scenes. Each one starts a fresh world from the URL seed and then plays the real rules
// forward — the same mining, placing, collecting and cracking the player can do — so the picture is
// the game itself, not a painted mock-up. ?shot=start|play|build|end&seed=N.
import { BLOCK, BODY, FLIP_SECONDS } from './config.js';
import { MODE } from './game.js';

const IDLE = {
  move: () => ({ forward: 0, strafe: 0, jump: false }),
  takePress: () => ({ mine: 0, place: 0 }),
  mineHeld: () => false,
  placeHeld: () => false,
};

/** Let the world breathe for a moment so dust drifts and the camera settles. */
function idle(game, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) game.step(1 / 60, IDLE);
}

function collect(game, isle) {
  for (const shard of game.world.shards) {
    if (shard.isle === isle && !shard.taken) game.breakAt(shard.x, shard.y, shard.z);
  }
}

/** First person under Hollow Isle, mid-flip: a shard ahead, a crystal jetty and the rim cracking. */
function stagePlay(game) {
  const { world, run, player } = game;
  collect(game, 'emberfall');
  const hollow = world.shards.filter((s) => s.isle === 'hollow').sort((a, b) => a.x - b.x);
  if (hollow.length > 1) game.breakAt(hollow[0].x, hollow[0].y, hollow[0].z);
  const target = hollow[hollow.length - 1];
  if (!target) return;

  // A short crystal jetty past the rim, and a freshly mined hole in the rock ahead.
  for (let i = 0; i < 4; i += 1) {
    game.placeAt(target.x + 3 + i, 62, target.z, BLOCK.GLOWCRYSTAL);
  }
  game.breakAt(target.x + 1, 62, target.z + 1);
  game.breakAt(target.x + 2, 62, target.z + 1);
  game.breakAt(target.x + 1, 62, target.z + 2);

  idle(game, 0.45);

  run.pull = -1;
  run.upY = -1;
  run.flipIn = 11.6;
  run.time = 84.2;
  player.pull = -1;
  const px = target.x - 4.5;
  const pz = target.z + 0.3;
  player.pos.x = px;
  player.pos.z = pz;
  player.pos.y = 62 - BODY.halfHeight - 0.01;
  player.vel.x = 0; player.vel.y = 0; player.vel.z = 0;
  run.yaw = Math.PI / 2;
  run.pitch = 0.02;
  game.updateTarget();
  run.messageTime = 0;

  // The edge underfoot is already giving way.
  for (const cell of world.rimCellsNear(player.pos.x, player.pos.z, 6).slice(0, 7)) {
    world.crack(cell.x, cell.y, cell.z);
  }
  game.updateSparkles(run.time);
}

/** Third person on a block jetty that reaches out over the void, with the rim crumbling behind. */
function stageBuild(game) {
  const { world, run, player } = game;
  collect(game, 'emberfall');

  const angle = 2.62;
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const px = -dz;
  const pz = dx;
  const rootX = 48 + dx * 8.6;
  const rootZ = 48 + dz * 8.6;
  const deckY = 37;

  for (let i = 0; i < 13; i += 1) {
    for (let w = -1; w <= 1; w += 1) {
      const x = Math.round(rootX + dx * i + px * w);
      const z = Math.round(rootZ + dz * i + pz * w);
      const id = i >= 11 ? BLOCK.GLOWCRYSTAL
        : (i + w + 6) % 7 === 0 ? BLOCK.SUNMOSS
          : i % 2 === 0 ? BLOCK.CLOUDSAND : BLOCK.ASHSTONE;
      game.placeAt(x, deckY, z, id);
    }
  }

  // A three-wide hole where the deck has already fallen away, and a crumbling rim at its root.
  for (const i of [5, 6]) {
    for (const w of [-1, 0, 1]) {
      game.breakAt(Math.round(rootX + dx * i + px * w), deckY, Math.round(rootZ + dz * i + pz * w));
    }
  }
  const rim = world.rimCellsNear(rootX, rootZ, 5).filter((c) => c.d > 1.7);
  for (const cell of rim.slice(0, 8)) world.crack(cell.x, cell.y, cell.z);
  if (rim.length > 9) game.breakAt(rim[9].x, rim[9].y, rim[9].z);

  run.view = 'third';
  run.camDistance = 6.5;
  run.flipIn = 16.2;
  run.time = 52.4;
  player.pos.x = Math.round(rootX + dx * 9) + 0.5;
  player.pos.z = Math.round(rootZ + dz * 9) + 0.5;
  player.pos.y = deckY + 1 + BODY.halfHeight + 0.02;
  player.vel.x = 0; player.vel.y = 0; player.vel.z = 0;
  run.yaw = Math.atan2(px, pz);
  run.pitch = -0.3;
  game.updateTarget();
  game.updateSparkles(run.time);
  idle(game, 0.2);
  run.yaw = Math.atan2(px, pz);
  run.pitch = -0.3;
  run.flipIn = 16.2;
  run.camDistance = 6.5;
}

/** Every shard found: the win card over the isles. */
function stageEnd(game) {
  const { run, player } = game;
  for (const shard of game.world.shards.slice()) {
    if (!shard.taken) game.breakAt(shard.x, shard.y, shard.z);
  }
  run.time = 143.6;
  run.shards = 6;
  run.flips = 3;
  run.mode = MODE.WON;
  run.flipIn = 22.8;
  player.pos.x = 52;
  player.pos.z = 52;
  game.updateSparkles(run.time);
}

/** Stage `name` (start, play, build or end) and return the camera to draw it from. */
export function stageShot(name, game) {
  game.reset();
  const { run } = game;
  if (name === 'start') {
    run.mode = MODE.TITLE;
    run.flipIn = FLIP_SECONDS;
    game.updateSparkles(6.2);
    return { orbit: true };
  }
  run.mode = MODE.PLAY;
  if (name === 'build') stageBuild(game);
  else if (name === 'end') { stageEnd(game); return { orbit: true }; }
  else stagePlay(game);
  return { orbit: false };
}
