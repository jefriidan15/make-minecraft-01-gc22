// The world: one voxel grid holding three floating isles, their shard blocks, and the rim blocks
// that crumble under a player's feet. Generation is fully seeded, so ?seed=N always rebuilds the
// same archipelago. Everything here is plain data: no rendering, no rules, no input.
import {
  BLOCK, CRUMBLE_SECONDS, ISLES, WORLD, KINDS,
} from './config.js';
import { createRng, hash3, noise2, pickSpaced } from './random.js';

const { width: W, depth: D, height: H, chunk: C } = WORLD;

function index(x, y, z) {
  return (y * D + z) * W + x;
}

function chunkKey(cx, cy, cz) {
  return `${cx},${cy},${cz}`;
}

/** A cell is inside an isle when its distance is under a wobbling radius. */
function insideIsle(x, z, cx, cz, radius, seed, squeeze) {
  const dx = x + 0.5 - cx;
  const dz = z + 0.5 - cz;
  const dist = Math.sqrt(dx * dx + dz * dz);
  const wobble = (noise2(x * 0.33, z * 0.33, seed) - 0.5) * 2.6
    + (noise2(x * 0.9, z * 0.9, seed + 77) - 0.5) * 0.9;
  return dist < radius * squeeze + wobble;
}

/** A tall thin spike that gives the topsy isle its jagged, upside-down silhouette. */
function spikeAt(x, z, cx, cz, radius, seed) {
  const dx = x - cx;
  const dz = z - cz;
  if (dx * dx + dz * dz > (radius * 0.55) ** 2) return 0;
  return Math.max(0, Math.floor(hash3(x, 3, z, seed) * 4) - 1);
}

export function createWorld(seed) {
  const data = new Uint8Array(W * H * D);
  const dirty = new Set();
  const rim = new Set();
  const cracked = new Set();
  const timers = new Map();
  const shards = [];

  function markDirty(x, y, z) {
    const cx = Math.floor(x / C);
    const cy = Math.floor(y / C);
    const cz = Math.floor(z / C);
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        for (let k = -1; k <= 1; k += 1) {
          const nx = cx + i;
          const ny = cy + j;
          const nz = cz + k;
          if (nx >= 0 && ny >= 0 && nz >= 0 && nx * C < W && ny * C < H && nz * C < D) {
            dirty.add(chunkKey(nx, ny, nz));
          }
        }
      }
    }
  }

  function get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return BLOCK.AIR;
    return data[index(x, y, z)];
  }

  function set(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return;
    data[index(x, y, z)] = id;
    if (id === BLOCK.AIR) {
      rim.delete(index(x, y, z));
      cracked.delete(index(x, y, z));
      timers.delete(index(x, y, z));
    }
    markDirty(x, y, z);
  }

  /** Every non-empty chunk in the grid, for the renderer's first build. */
  function allChunks() {
    const keys = [];
    for (let cy = 0; cy * C < H; cy += 1) {
      for (let cz = 0; cz * C < D; cz += 1) {
        for (let cx = 0; cx * C < W; cx += 1) keys.push(chunkKey(cx, cy, cz));
      }
    }
    return keys;
  }

  function generate() {
    data.fill(0);
    dirty.clear();
    rim.clear();
    cracked.clear();
    timers.clear();
    shards.length = 0;
    const rng = createRng(seed);

    for (const isle of ISLES) {
      const topsy = isle.kind === 'topsy';
      const layers = isle.depth;
      const ys = topsy
        ? Array.from({ length: layers }, (_, i) => isle.bottom + i)
        : Array.from({ length: layers }, (_, i) => isle.top - i);

      for (const y of ys) {
        const layer = topsy ? y - isle.bottom : isle.top - y;
        // Normal isles taper downward; the topsy isle tapers upward into jagged spears.
        const squeeze = 1 - layer * (topsy ? 0.2 : 0.16);
        const minX = Math.max(0, Math.floor(isle.cx - isle.radius - 4));
        const maxX = Math.min(W - 1, Math.ceil(isle.cx + isle.radius + 4));
        const minZ = Math.max(0, Math.floor(isle.cz - isle.radius - 4));
        const maxZ = Math.min(D - 1, Math.ceil(isle.cz + isle.radius + 4));
        for (let z = minZ; z <= maxZ; z += 1) {
          for (let x = minX; x <= maxX; x += 1) {
            if (!insideIsle(x, z, isle.cx, isle.cz, isle.radius, seed + isle.cx * 31, squeeze)) continue;
            let id = BLOCK.ASHSTONE;
            if (topsy) {
              if (layer === 0) id = BLOCK.UMBRABASALT;
              else if (layer === layers - 1 && hash3(x, y, z, seed + 21) > 0.82) id = BLOCK.GLOWCRYSTAL;
            } else {
              if (layer === 0) id = BLOCK.SUNMOSS;
              else if (layer === layers - 1) id = BLOCK.UMBRABASALT;
              else if (layer === 1 && hash3(x, y, z, seed + 9) > 0.86) id = BLOCK.CLOUDSAND;
            }
            data[index(x, y, z)] = id;
          }
        }
      }

      if (topsy) {
        // Spears reaching up from the inverted landmass.
        for (let z = Math.floor(isle.cz - isle.radius); z <= isle.cz + isle.radius; z += 1) {
          for (let x = Math.floor(isle.cx - isle.radius); x <= isle.cx + isle.radius; x += 1) {
            const spike = spikeAt(x, z, isle.cx, isle.cz, isle.radius, seed + 5);
            for (let i = 1; i <= spike; i += 1) {
              if (get(x, isle.bottom + layers - 1 + i, z) === BLOCK.AIR) {
                data[index(x, isle.bottom + layers - 1 + i, z)] = i === spike ? BLOCK.GLOWCRYSTAL : BLOCK.UMBRABASALT;
              }
            }
          }
        }
        // Rock knuckles hanging below the flat underside, so the walkable floor has some shape.
        for (let z = Math.floor(isle.cz - isle.radius); z <= isle.cz + isle.radius; z += 1) {
          for (let x = Math.floor(isle.cx - isle.radius); x <= isle.cx + isle.radius; x += 1) {
            if (!insideIsle(x, z, isle.cx, isle.cz, isle.radius, seed + isle.cx * 31, 0.7)) continue;
            if (hash3(x, 2, z, seed + 41) > 0.82
              && get(x, isle.bottom - 1, z) === BLOCK.AIR
              && get(x, isle.bottom, z) !== BLOCK.AIR) {
              data[index(x, isle.bottom - 1, z)] = BLOCK.UMBRABASALT;
            }
          }
        }
      } else {
        // Rough the top surface: low mossy mounds and a few rock clusters break the flat plate.
        for (let z = Math.floor(isle.cz - isle.radius); z <= isle.cz + isle.radius; z += 1) {
          for (let x = Math.floor(isle.cx - isle.radius); x <= isle.cx + isle.radius; x += 1) {
            if (!insideIsle(x, z, isle.cx, isle.cz, isle.radius, seed + isle.cx * 31, 0.94)) continue;
            const bump = hash3(x, 1, z, seed + 31);
            if (bump > 0.87 && get(x, isle.top + 1, z) === BLOCK.AIR) {
              data[index(x, isle.top + 1, z)] = BLOCK.SUNMOSS;
            }
          }
        }
        for (let i = 0; i < 4; i += 1) {
          const angle = rng() * Math.PI * 2;
          const reach = isle.radius * (0.15 + rng() * 0.5);
          const bx = Math.round(isle.cx + Math.cos(angle) * reach);
          const bz = Math.round(isle.cz + Math.sin(angle) * reach);
          const tall = 1 + (i % 2);
          for (let dy = 1; dy <= tall; dy += 1) {
            for (let dz = 0; dz < 2; dz += 1) {
              for (let dx = 0; dx < 2; dx += 1) {
                if (get(bx + dx, isle.top + dy, bz + dz) === BLOCK.AIR
                  && get(bx + dx, isle.top + dy - 1, bz + dz) !== BLOCK.AIR) {
                  data[index(bx + dx, isle.top + dy, bz + dz)] = BLOCK.ASHSTONE;
                }
              }
            }
          }
        }

        // A few glowing crystal outcrops on the top surface, plus hanging rock beneath the rim.
        for (let i = 0; i < 7; i += 1) {
          const angle = rng() * Math.PI * 2;
          const reach = isle.radius * (0.2 + rng() * 0.55);
          const x = Math.round(isle.cx + Math.cos(angle) * reach);
          const z = Math.round(isle.cz + Math.sin(angle) * reach);
          const height = 1 + Math.floor(rng() * 3);
          for (let h = 1; h <= height; h += 1) {
            if (get(x, isle.top + h, z) === BLOCK.AIR) data[index(x, isle.top + h, z)] = BLOCK.GLOWCRYSTAL;
          }
        }
        for (let i = 0; i < 10; i += 1) {
          const angle = rng() * Math.PI * 2;
          const reach = isle.radius * (0.3 + rng() * 0.6);
          const x = Math.round(isle.cx + Math.cos(angle) * reach);
          const z = Math.round(isle.cz + Math.sin(angle) * reach);
          const drop = 1 + Math.floor(rng() * 3);
          for (let d = 1; d <= drop; d += 1) {
            if (get(x, isle.top - layers + 1 - d, z) === BLOCK.AIR && d < 3) {
              data[index(x, isle.top - layers + 1 - d, z)] = BLOCK.UMBRABASALT;
            }
          }
        }
      }
    }

    // Loose rubble drifting beside the isles: it gives the sky depth and something to mine.
    const rubble = [
      [30, 49, 12], [64, 33, 10], [66, 40, 44], [33, 55, 78], [78, 55, 70],
      [36, 39, 26], [56, 69, 36], [42, 63, 66], [70, 28, 20], [24, 45, 60],
    ];
    for (const [x, y, z] of rubble) {
      if (get(x, y, z) === BLOCK.AIR) {
        data[index(x, y, z)] = y % 2 === 0 ? BLOCK.ASHSTONE : BLOCK.UMBRABASALT;
      }
    }

    // Rim: a walkable-surface block with open air on any side is fragile.
    for (const isle of ISLES) {
      const surfaceY = isle.kind === 'topsy' ? isle.bottom : isle.top;
      for (let z = 0; z < D; z += 1) {
        for (let x = 0; x < W; x += 1) {
          if (get(x, surfaceY, z) === BLOCK.AIR) continue;
          const open = get(x + 1, surfaceY, z) === BLOCK.AIR || get(x - 1, surfaceY, z) === BLOCK.AIR
            || get(x, surfaceY, z + 1) === BLOCK.AIR || get(x, surfaceY, z - 1) === BLOCK.AIR;
          if (open) rim.add(index(x, surfaceY, z));
        }
      }
    }

    // Shards: two per isle, planted on its walkable surface, away from the crumbling rim.
    for (const isle of ISLES) {
      const surfaceY = isle.kind === 'topsy' ? isle.bottom : isle.top;
      const candidates = [];
      const openSide = isle.kind === 'topsy' ? surfaceY - 1 : surfaceY + 1;
      for (let z = 0; z < D; z += 1) {
        for (let x = 0; x < W; x += 1) {
          const idx = index(x, surfaceY, z);
          if (get(x, surfaceY, z) === BLOCK.AIR || rim.has(idx)) continue;
          if (get(x, openSide, z) !== BLOCK.AIR) continue;
          const dx = x + 0.5 - isle.cx;
          const dz = z + 0.5 - isle.cz;
          if (dx * dx + dz * dz > (isle.radius * 0.62) ** 2) continue;
          candidates.push({ x, z, y: surfaceY });
        }
      }
      const spots = pickSpaced(candidates, isle.shards, 3.4, rng);
      for (const spot of spots) {
        data[index(spot.x, spot.y, spot.z)] = BLOCK.STARSHARD;
        cracked.delete(index(spot.x, spot.y, spot.z));
        timers.delete(index(spot.x, spot.y, spot.z));
        rim.delete(index(spot.x, spot.y, spot.z));
        shards.push({ x: spot.x, y: spot.y, z: spot.z, isle: isle.id, taken: false });
      }
    }

    for (const key of allChunks()) dirty.add(key);
  }

  function takeDirty() {
    const list = Array.from(dirty);
    dirty.clear();
    return list;
  }

  function tickCrumble(dt, supportCells, onBreak) {
    for (const cell of supportCells) {
      if (!rim.has(cell)) continue;
      if (!timers.has(cell)) {
        timers.set(cell, CRUMBLE_SECONDS);
        cracked.add(cell);
        const y = Math.floor(cell / (W * D));
        const rest = cell - y * W * D;
        const z = Math.floor(rest / W);
        const x = rest - z * W;
        markDirty(x, y, z);
      }
    }
    for (const [cell, remaining] of timers) {
      const left = remaining - dt;
      if (left > 0) {
        timers.set(cell, left);
        continue;
      }
      const y = Math.floor(cell / (W * D));
      const rest = cell - y * W * D;
      const z = Math.floor(rest / W);
      const x = rest - z * W;
      const id = get(x, y, z);
      timers.delete(cell);
      cracked.delete(cell);
      rim.delete(cell);
      if (id !== BLOCK.AIR) {
        set(x, y, z, BLOCK.AIR);
        onBreak({ x, y, z, id, crumble: true });
      }
    }
  }

  function isCracked(x, y, z) {
    return cracked.has(index(x, y, z));
  }

  /** Start a rim block cracking, for staged scenes that show the edge giving way. */
  function crack(x, y, z) {
    const cell = index(x, y, z);
    if (!rim.has(cell)) return false;
    cracked.add(cell);
    timers.set(cell, CRUMBLE_SECONDS * 0.75);
    markDirty(x, y, z);
    return true;
  }

  /** Rim cells around a point, nearest first: handy for staging and for hints. */
  function rimCellsNear(x, z, radius) {
    const out = [];
    for (const cell of rim) {
      const y = Math.floor(cell / (W * D));
      const rest = cell - y * W * D;
      const cz = Math.floor(rest / W);
      const cx = rest - cz * W;
      const d = Math.hypot(cx - x, cz - z);
      if (d <= radius) out.push({ x: cx, y, z: cz, d });
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }

  function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    const sz = Math.sign(dz);
    const tdx = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tdy = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tdz = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tmx = dx === 0 ? Infinity : (sx > 0 ? (x + 1 - ox) / dx : (ox - x) / -dx);
    let tmy = dy === 0 ? Infinity : (sy > 0 ? (y + 1 - oy) / dy : (oy - y) / -dy);
    let tmz = dz === 0 ? Infinity : (sz > 0 ? (z + 1 - oz) / dz : (oz - z) / -dz);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let travelled = 0;
    for (let i = 0; i < 160; i += 1) {
      const id = get(x, y, z);
      if (id !== BLOCK.AIR) return { x, y, z, id, nx, ny, nz, distance: travelled };
      if (tmx < tmy && tmx < tmz) {
        x += sx; travelled = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0;
      } else if (tmy < tmz) {
        y += sy; travelled = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0;
      } else {
        z += sz; travelled = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz;
      }
      if (travelled > maxDist) return null;
    }
    return null;
  }

  /** The block under a world-space point, given which way gravity pulls. */
  function supportCell(px, py, pz, gravity) {
    const x = Math.floor(px);
    const z = Math.floor(pz);
    const y = gravity < 0 ? Math.floor(py - 0.02) : Math.floor(py + 0.02);
    return { x, y, z, index: index(x, y, z) };
  }

  function shardBlock(a, b, c) {
    return shards.find((s) => !s.taken && s.x === a && s.y === b && s.z === c);
  }

  function collectAt(a, b, c) {
    const shard = shardBlock(a, b, c);
    if (!shard) return false;
    shard.taken = true;
    return true;
  }

  function remainingShards() {
    return shards.filter((s) => !s.taken).length;
  }

  function kindOf(id) {
    return KINDS[id] ?? null;
  }

  generate();

  return {
    seed,
    get,
    set,
    generate,
    allChunks,
    takeDirty,
    tickCrumble,
    isCracked,
    crack,
    rimCellsNear,
    raycast,
    supportCell,
    shardBlock,
    collectAt,
    remainingShards,
    kindOf,
    shards,
    rimCount: () => rim.size,
  };
}
