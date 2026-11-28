// The art. Every block face is painted here, pixel by pixel, into one 128×128 atlas: six block
// kinds × three faces × a cracked variant, drawn from the kind's palette in config.js. The grain is
// coarse (four-pixel clumps) so it reads as rock and moss up close instead of television static.
import { BLOCK, KINDS } from './config.js';
import { hash3 } from './random.js';

export const ATLAS_SIZE = 128;
export const TILE_SIZE = 16;
export const TILES_PER_ROW = ATLAS_SIZE / TILE_SIZE;

/** The atlas slot for a kind on a face, cracked or whole. */
export function tileFor(type, face, cracked) {
  return (type - 1) * 6 + face * 2 + (cracked ? 1 : 0);
}

/** A jagged fracture line drawn over a cracked tile. */
function crackMask(x, y, tile) {
  const seed = tile * 71 + 13;
  const wob = Math.sin(y * 0.85 + (seed % 7)) * 2.6;
  const main = 4 + (seed % 8) + wob;
  if (Math.abs(x - main) < 1.05) return true;
  if (y > 8 && Math.abs(x - (4 + (seed % 8) - 5.5 + Math.cos(y * 1.3) * 1.7)) < 0.95) return true;
  return false;
}

const mix = (a, b, t) => a + (b - a) * t;

function paintTile(data, tile, type, face, cracked) {
  const kind = KINDS[type];
  const { base, grain, band } = kind;
  const ox = (tile % TILES_PER_ROW) * TILE_SIZE;
  const oy = Math.floor(tile / TILES_PER_ROW) * TILE_SIZE;
  const faceLight = face === 0 ? 1.08 : face === 2 ? 0.92 : 1;

  for (let y = 0; y < TILE_SIZE; y += 1) {
    for (let x = 0; x < TILE_SIZE; x += 1) {
      const patch = hash3(x >> 2, y >> 2, type * 7 + face, 3311);
      const fine = hash3(x, y, type * 13 + face, 9187);
      let r = mix(base[0], grain[0], patch * 0.5);
      let g = mix(base[1], grain[1], patch * 0.5);
      let b = mix(base[2], grain[2], patch * 0.5);

      if (type === BLOCK.ASHSTONE) {
        if (patch > 0.8) { r = mix(r, band[0], 0.45); g = mix(g, band[1], 0.45); b = mix(b, band[2], 0.45); }
        if (fine > 0.94) { r = band[0]; g = band[1]; b = band[2]; }
        if (face === 2 && y < 2) { r *= 0.78; g *= 0.78; b *= 0.8; }
      } else if (type === BLOCK.SUNMOSS) {
        if (face === 0) {
          if (patch > 0.72) { r = 148; g = 204; b = 108; }
          if (fine > 0.95) { r = 196; g = 226; b = 140; }
        } else if (face === 1) {
          if (y < 4) { r = band[0]; g = band[1]; b = band[2]; }
          else if (patch > 0.72) { r = mix(band[0], base[0], 0.4); g = mix(band[1], base[1], 0.4); b = mix(band[2], base[2], 0.4); }
          if (y === 4 && fine > 0.5) { r = 96; g = 118; b = 74; }
        } else {
          r = 104; g = 110; b = 118;
          if (patch > 0.85) { r = 88; g = 94; b = 102; }
        }
      } else if (type === BLOCK.GLOWCRYSTAL) {
        const facet = ((x + y) >> 2) % 3;
        if (facet === 0) { r = mix(r, band[0], 0.75); g = mix(g, band[1], 0.75); b = mix(b, band[2], 0.75); }
        if (facet === 1) { r = mix(r, grain[0], 0.5); g = mix(g, grain[1], 0.5); b = mix(b, grain[2], 0.5); }
        if (fine > 0.96) { r = 236; g = 255; b = 252; }
      } else if (type === BLOCK.CLOUDSAND) {
        if (patch > 0.78) { r = mix(r, band[0], 0.5); g = mix(g, band[1], 0.5); b = mix(b, band[2], 0.5); }
        if (fine > 0.97) { r = band[0]; g = band[1]; b = band[2]; }
        if (y < 2 && face === 0) { r = 238; g = 228; b = 200; }
      } else if (type === BLOCK.UMBRABASALT) {
        if (x % 5 === 1) { r = mix(r, grain[0], 0.6); g = mix(g, grain[1], 0.6); b = mix(b, grain[2], 0.6); }
        if (patch > 0.84) { r = mix(r, band[0], 0.55); g = mix(g, band[1], 0.55); b = mix(b, band[2], 0.55); }
        if (face === 2 && (x < 2 || x > 13)) { r = band[0]; g = band[1]; b = band[2]; }
      } else if (type === BLOCK.STARSHARD) {
        const dx = Math.abs(x - 7.5);
        const dy = Math.abs(y - 7.5);
        if (dx + dy < 2.2) { r = 255; g = 252; b = 228; }
        else if (dx * 0.6 + dy * 1.9 < 6.2) { r = 255; g = 232; b = 126; }
        else if (dx * 2.4 + dy * 0.7 < 6.4) { r = mix(r, 255, 0.45); g = mix(g, 214, 0.45); b = mix(b, 90, 0.45); }
        if (fine > 0.95) { r = band[0]; g = band[1]; b = band[2]; }
      }

      if (cracked) {
        if (crackMask(x, y, tile)) { r *= 0.26; g *= 0.26; b *= 0.3; }
        else { r *= 0.58; g *= 0.58; b *= 0.62; }
      }

      const offset = ((oy + y) * ATLAS_SIZE + ox + x) * 4;
      data[offset] = Math.min(255, Math.round(r * faceLight));
      data[offset + 1] = Math.min(255, Math.round(g * faceLight));
      data[offset + 2] = Math.min(255, Math.round(b * faceLight));
      data[offset + 3] = 255;
    }
  }
}

/** Paint the whole atlas into an RGBA byte array ready for texImage2D. */
export function buildAtlas() {
  const data = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4);
  for (let type = 1; type <= 6; type += 1) {
    for (let face = 0; face < 3; face += 1) {
      for (let cracked = 0; cracked < 2; cracked += 1) {
        paintTile(data, tileFor(type, face, cracked), type, face, cracked === 1);
      }
    }
  }
  return data;
}
