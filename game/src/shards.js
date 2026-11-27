// The six star shards: where they hang, whether they have been taken, and the gentle check that
// hands one over when the skyfaller drifts close. Two sit on each isle; the pair under the
// inverted one can only be reached while gravity points up.
import { SHARD_SITES } from './world.js';

export function createShards(world) {
  const list = SHARD_SITES.map((site, i) => ({
    x: site.x + 0.5,
    y: 0,
    z: site.z + 0.5,
    taken: false,
    phase: i * 1.37,
    site,
  }));

  /** Sit every shard on its isle (or under it), and hand them all back. */
  function reset() {
    for (const shard of list) {
      shard.y = world.shardY(shard.site.isle, Math.floor(shard.x), Math.floor(shard.z));
      shard.taken = false;
    }
  }

  /** Take any shard within `reach` of (x, y, z); returns how many were taken this call. */
  function collect(x, y, z, reach) {
    let taken = 0;
    for (const shard of list) {
      if (shard.taken) continue;
      const dx = shard.x - x;
      const dy = shard.y + 0.1 - (y + 0.85);
      const dz = shard.z - z;
      if (dx * dx + dy * dy + dz * dz < reach * reach) {
        shard.taken = true;
        taken += 1;
      }
    }
    return taken;
  }

  function count() {
    return list.reduce((n, shard) => n + (shard.taken ? 1 : 0), 0);
  }

  reset();
  return { list, reset, collect, count };
}
