// The mesher: walks the voxel grid and emits only the block faces that touch open air, as one
// interleaved triangle soup (position, normal, colour). Each face is shaded and every block gets a
// small deterministic colour jitter, which is what gives the isles their hand-set look without a
// single texture file.
import { AIR, BLOCKS } from './config.js';

/** The six faces, each with its normal, its four corners (counter-clockwise from outside) and its shade. */
const FACES = [
  { n: [1, 0, 0], corners: [[1, 1, 0], [1, 1, 1], [1, 0, 1], [1, 0, 0]], shade: 0.86, top: false },
  { n: [-1, 0, 0], corners: [[0, 1, 1], [0, 1, 0], [0, 0, 0], [0, 0, 1]], shade: 0.78, top: false },
  { n: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.00, top: true },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.62, top: false },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.94, top: false },
  { n: [0, 0, -1], corners: [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], shade: 0.72, top: false },
];

/** A stable 0.94–1.06 brightness per block, from its coordinates. */
function jitter(x, y, z) {
  let h = Math.imul(x * 374761393 + y * 668265263 + z * 2147483647, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  return 0.94 + (h % 1000) / 1000 * 0.12;
}

/**
 * Build the mesh of every solid block in `world`. Returns the interleaved vertex data and the
 * vertex count; the renderer uploads it whenever the world's version changes.
 */
export function buildMesh(world) {
  let capacity = 1 << 16;
  let data = new Float32Array(capacity);
  let count = 0;

  function push(x, y, z, nx, ny, nz, r, g, b) {
    if (count + 9 > capacity) {
      capacity *= 2;
      const grown = new Float32Array(capacity);
      grown.set(data);
      data = grown;
    }
    const at = count;
    data[at] = x; data[at + 1] = y; data[at + 2] = z;
    data[at + 3] = nx; data[at + 4] = ny; data[at + 5] = nz;
    data[at + 6] = r; data[at + 7] = g; data[at + 8] = b;
    count += 9;
  }

  const { sizeX, sizeY, sizeZ, cells } = world;
  for (let y = 0; y < sizeY; y += 1) {
    for (let z = 0; z < sizeZ; z += 1) {
      for (let x = 0; x < sizeX; x += 1) {
        const id = cells[(y * sizeZ + z) * sizeX + x];
        if (id === AIR) continue;
        const block = BLOCKS[id];
        if (!block.solid) continue;
        const tint = jitter(x, y, z);
        for (let f = 0; f < 6; f += 1) {
          const face = FACES[f];
          const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
          const neighbour = nx >= 0 && ny >= 0 && nz >= 0 && nx < sizeX && ny < sizeY && nz < sizeZ
            ? cells[(ny * sizeZ + nz) * sizeX + nx]
            : AIR;
          if (neighbour !== AIR && BLOCKS[neighbour].solid) continue;
          const palette = face.top ? block.colors.top : face.n[1] < 0 ? block.colors.bottom : block.colors.side;
          const light = face.shade * tint;
          const r = palette[0] * light, g = palette[1] * light, b = palette[2] * light;
          const c = face.corners;
          for (const tri of [0, 1, 2, 0, 2, 3]) {
            const corner = c[tri];
            push(x + corner[0], y + corner[1], z + corner[2], face.n[0], face.n[1], face.n[2], r, g, b);
          }
        }
      }
    }
  }
  return { data, count };
}
