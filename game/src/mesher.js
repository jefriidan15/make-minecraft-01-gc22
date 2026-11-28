// Turns the voxel grid into triangles. One buffer per 16×16×16 chunk, rebuilt only when something
// in it changes. Each vertex carries position, atlas UV and a baked light value (face direction
// times a corner shadow), so the fragment shader only needs a texture and a fog mix.
import { BLOCK, WORLD } from './config.js';
import { ATLAS_SIZE, TILE_SIZE, tileFor } from './textures.js';

const FACE_TOP = 0;
const FACE_SIDE = 1;
const FACE_BOTTOM = 2;
const C = WORLD.chunk;
const UV_SPAN = TILE_SIZE / ATLAS_SIZE;
const UV_INSET = 0.0016;

// Direction, face kind, base shade and the four corners (block-local position + uv corner).
const FACES = [
  {
    n: [0, 1, 0], face: FACE_TOP, shade: 1.0,
    verts: [[0, 1, 0, 0, 1], [0, 1, 1, 0, 0], [1, 1, 1, 1, 0], [1, 1, 0, 1, 1]],
  },
  {
    n: [0, -1, 0], face: FACE_BOTTOM, shade: 0.64,
    verts: [[0, 0, 1, 0, 0], [0, 0, 0, 0, 1], [1, 0, 0, 1, 1], [1, 0, 1, 1, 0]],
  },
  {
    n: [1, 0, 0], face: FACE_SIDE, shade: 0.86,
    verts: [[1, 0, 1, 0, 1], [1, 1, 1, 0, 0], [1, 1, 0, 1, 0], [1, 0, 0, 1, 1]],
  },
  {
    n: [-1, 0, 0], face: FACE_SIDE, shade: 0.74,
    verts: [[0, 0, 0, 0, 1], [0, 1, 0, 0, 0], [0, 1, 1, 1, 0], [0, 0, 1, 1, 1]],
  },
  {
    n: [0, 0, 1], face: FACE_SIDE, shade: 0.94,
    verts: [[0, 0, 1, 0, 1], [1, 0, 1, 1, 1], [1, 1, 1, 1, 0], [0, 1, 1, 0, 0]],
  },
  {
    n: [0, 0, -1], face: FACE_SIDE, shade: 0.8,
    verts: [[1, 0, 0, 0, 1], [0, 0, 0, 1, 1], [0, 1, 0, 1, 0], [1, 1, 0, 0, 0]],
  },
];

const AO_STEPS = [1, 0.83, 0.69, 0.56];

function tileUVs(tile) {
  const col = tile % (ATLAS_SIZE / TILE_SIZE);
  const row = Math.floor(tile / (ATLAS_SIZE / TILE_SIZE));
  const u0 = col * UV_SPAN + UV_INSET;
  const v0 = row * UV_SPAN + UV_INSET;
  return { u0, v0, span: UV_SPAN - UV_INSET * 2 };
}

/**
 * The vertex data for one chunk, or an empty array when it holds only air.
 * Layout: x, y, z, u, v, light — six floats a vertex, six vertices a quad.
 */
export function buildChunkMesh(world, cx, cy, cz) {
  const verts = [];
  const baseX = cx * C;
  const baseY = cy * C;
  const baseZ = cz * C;
  const solid = (x, y, z) => world.get(x, y, z) !== BLOCK.AIR;

  for (let y = 0; y < C; y += 1) {
    const wy = baseY + y;
    for (let z = 0; z < C; z += 1) {
      const wz = baseZ + z;
      for (let x = 0; x < C; x += 1) {
        const wx = baseX + x;
        const id = world.get(wx, wy, wz);
        if (id === BLOCK.AIR) continue;
        const cracked = world.isCracked(wx, wy, wz);

        for (const face of FACES) {
          const nx = wx + face.n[0];
          const ny = wy + face.n[1];
          const nz = wz + face.n[2];
          if (solid(nx, ny, nz)) continue;

          const tile = tileFor(id, face.face, cracked);
          const { u0, v0, span } = tileUVs(tile);
          const axis = face.n[0] !== 0 ? 0 : face.n[1] !== 0 ? 1 : 2;
          const others = [0, 1, 2].filter((a) => a !== axis);
          const t1 = others[0];
          const t2 = others[1];
          const lit = [];
          for (const v of face.verts) {
            const s1 = v[t1] * 2 - 1;
            const s2 = v[t2] * 2 - 1;
            const o1 = [0, 0, 0];
            const o2 = [0, 0, 0];
            const o3 = [0, 0, 0];
            for (let a = 0; a < 3; a += 1) {
              o1[a] = face.n[a] + (a === t1 ? s1 : 0);
              o2[a] = face.n[a] + (a === t2 ? s2 : 0);
              o3[a] = face.n[a] + (a === t1 ? s1 : 0) + (a === t2 ? s2 : 0);
            }
            const a1 = solid(wx + o1[0], wy + o1[1], wz + o1[2]);
            const a2 = solid(wx + o2[0], wy + o2[1], wz + o2[2]);
            const corner = solid(wx + o3[0], wy + o3[1], wz + o3[2]);
            const level = a1 && a2 ? 3 : (a1 ? 1 : 0) + (a2 ? 1 : 0) + (corner ? 1 : 0);
            lit.push(face.shade * AO_STEPS[level]);
          }

          const uv = face.verts.map((v) => [u0 + v[3] * span, v0 + (1 - v[4]) * span]);
          const order = [0, 1, 2, 0, 2, 3];
          for (const i of order) {
            const v = face.verts[i];
            verts.push(wx + v[0], wy + v[1], wz + v[2], uv[i][0], uv[i][1], lit[i]);
          }
        }
      }
    }
  }
  return new Float32Array(verts);
}

export const CHUNK_FLOATS = 6;
