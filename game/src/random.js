// Deterministic randomness. A seed alone decides the islands, their grain, the shard spots and
// every staged screenshot, so the same ?seed=N always paints the same world.

/** Mulberry32: a small, fast seeded generator returning [0, 1). */
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable hash of up to three integers and a seed, in [0, 1). */
export function hash3(x, y, z, seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth 1D value noise, used for the ragged outlines of the isles. */
export function noise1(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash3(i, 0, 0, seed);
  const b = hash3(i + 1, 0, 0, seed);
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

/** Two-octave 2D value noise on a coarse lattice. */
export function noise2(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash3(xi, 0, zi, seed);
  const b = hash3(xi + 1, 0, zi, seed);
  const c = hash3(xi, 0, zi + 1, seed);
  const d = hash3(xi + 1, 0, zi + 1, seed);
  const top = a + (b - a) * u;
  const bottom = c + (d - c) * u;
  return top + (bottom - top) * v;
}

/** Pick `count` entries of `list` with a minimum spacing, deterministically. */
export function pickSpaced(list, count, minDist, rng) {
  const shuffled = list.slice();
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = t;
  }
  const chosen = [];
  for (const cell of shuffled) {
    if (chosen.every((other) => (other.x - cell.x) ** 2 + (other.z - cell.z) ** 2 >= minDist * minDist)) {
      chosen.push(cell);
      if (chosen.length === count) break;
    }
  }
  return chosen;
}
