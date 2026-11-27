// The world: a single voxel grid holding three drifting isles. Generation is seeded and
// deterministic, so ?seed=N always builds the same sky. Each island is a lens of Skytuft over
// Claystone over Cloudstone, with a Cloudstone keel hanging beneath it — and the inverted isle
// grows downward, its grass on the underside, so a flipped fall lands you on its ceiling.
import { AIR, BLOCKS, CLAYSTONE, CLOUDSTONE, SKYTUFT, UPTUFT, WORLD } from './config.js';

/** A small deterministic PRNG (mulberry32): one seed, one sky. */
export function createRandom(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The isles of Skyfall: the home plate, the inverted isle above it, and the far shelf. */
export const ISLES = [
  { name: 'Home Isle', cx: 26, cy: 30, cz: 26, radius: 9.2, inverted: false, seed: 11 },
  { name: 'The Underside', cx: 22, cy: 50, cz: 31, radius: 7.4, inverted: true, seed: 23 },
  { name: 'Far Shelf', cx: 42, cy: 38, cz: 11, radius: 6.6, inverted: false, seed: 37 },
];

/** Where each of the six star shards waits: two per isle, the middle pair only reachable flipped. */
export const SHARD_SITES = [
  { isle: 0, x: 30, z: 24 },
  { isle: 0, x: 21, z: 29 },
  { isle: 1, x: 22, z: 28 },
  { isle: 1, x: 26, z: 32 },
  { isle: 2, x: 41, z: 10 },
  { isle: 2, x: 44, z: 14 },
];

export function createWorld(seed) {
  const sizeX = WORLD.x, sizeY = WORLD.y, sizeZ = WORLD.z;
  const cells = new Uint8Array(sizeX * sizeY * sizeZ);
  /** Rim blocks: the outer ring of every isle, which crumbles when stepped on. */
  const rim = new Uint8Array(sizeX * sizeY * sizeZ);
  const solidTable = new Uint8Array(256);
  for (let i = 0; i < BLOCKS.length; i += 1) solidTable[i] = BLOCKS[i].solid ? 1 : 0;

  const index = (x, y, z) => (y * sizeZ + z) * sizeX + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sizeX && y < sizeY && z < sizeZ;

  function get(x, y, z) {
    return inside(x, y, z) ? cells[index(x, y, z)] : AIR;
  }
  function solid(x, y, z) {
    return solidTable[get(x, y, z)] === 1;
  }
  /** True for a block on an isle's outer rim (the part that gives way underfoot). */
  function isRim(x, y, z) {
    if (!inside(x, y, z)) return false;
    return rim[index(x, y, z)] === 1;
  }

  function put(x, y, z, id) {
    if (inside(x, y, z)) cells[index(x, y, z)] = id;
  }

  /** Raise one isle: a noisy dome of Skytuft, Claystone and Cloudstone with a hanging keel. */
  function raiseIsle(isle) {
    const { cx, cy, cz, radius, inverted } = isle;
    const rand = createRandom(seed ^ (isle.seed * 2654435761));
    const reach = Math.ceil(radius) + 1;
    for (let dx = -reach; dx <= reach; dx += 1) {
      for (let dz = -reach; dz <= reach; dz += 1) {
        const dist = Math.hypot(dx, dz) / radius;
        if (dist > 1) continue;
        const wobble = (rand() - 0.5) * 1.1;
        const dome = (1 - dist * dist) * 3.4;
        const thickness = Math.max(2, Math.round(2 + dome + wobble));
        // Where the walkable crust sits: the top of a normal isle, the underside of a flipped one.
        const crust = cy + Math.round((1 - dist * dist) * 1.1 + wobble * 0.5);
        const dir = inverted ? 1 : -1;
        for (let layer = 0; layer < thickness; layer += 1) {
          const y = crust + dir * layer;
          let id = CLOUDSTONE;
          if (layer === 0) id = inverted ? UPTUFT : SKYTUFT;
          else if (layer === 1) id = CLAYSTONE;
          else if (layer === 2) id = CLAYSTONE;
          put(cx + dx, y, cz + dz, id);
        }
        // A keel of Cloudstone tapering away from the crust, deepest under the middle.
        if (dist < 0.82) {
          const keel = Math.round((0.82 - dist) * 9 * (0.7 + rand() * 0.6));
          for (let k = 1; k <= keel; k += 1) {
            put(cx + dx, crust + dir * (thickness + k), cz + dz, CLOUDSTONE);
          }
        }
        // The outer ring of the crust is fragile, and so is the layer just behind it.
        if (dist > 0.74) {
          const x = cx + dx, z = cz + dz;
          rim[index(x, crust, z)] = 1;
          if (inside(x, crust + dir, z)) rim[index(x, crust + dir, z)] = 1;
        }
      }
    }
  }

  /** The highest solid block in a column, or -1 for open sky. */
  function surfaceY(x, z) {
    for (let y = sizeY - 1; y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return -1;
  }

  /** The lowest solid block in a column, or sizeY for open sky. */
  function undersideY(x, z) {
    for (let y = 0; y < sizeY; y += 1) if (solid(x, y, z)) return y;
    return sizeY;
  }

  /** Where a shard anchored at (x, z) hover: a little above a normal isle, below a flipped one. */
  function shardY(isleIndex, x, z) {
    const isle = ISLES[isleIndex];
    if (isle.inverted) return undersideY(x, z) - 0.95;
    return surfaceY(x, z) + 0.95;
  }

  function generate() {
    cells.fill(0);
    rim.fill(0);
    for (const isle of ISLES) raiseIsle(isle);
  }
  generate();

  let version = 1;
  return {
    sizeX, sizeY, sizeZ, cells, islands: ISLES,
    get, solid, isRim, put, surfaceY, undersideY, shardY, index, inside,
    generate,
    get version() { return version; },
    /** Edit a cell (mine or place) and bump the version so the mesh rebuilds. */
    set(x, y, z, id) {
      if (!inside(x, y, z)) return false;
      const at = index(x, y, z);
      if (cells[at] === id) return false;
      cells[at] = id;
      rim[at] = 0;
      version += 1;
      return true;
    },
  };
}
