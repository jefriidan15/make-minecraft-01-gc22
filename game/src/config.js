// Skyfall Isles — the settled numbers and block vocabulary. Everything the world, the renderer
// and the rules share lives here: the three isles' shape, the block kinds, their colours, and the
// timing of the twist (a gravity flip every 30 s, rim blocks that crumble 1.3 s after a step).

export const WORLD = {
  width: 96,
  depth: 96,
  height: 112,
  chunk: 16,
};

export const STEP = 1 / 60;
export const FLIP_SECONDS = 30;
export const CRUMBLE_SECONDS = 1.3;
export const REACH = 6.4;
export const BODY = { half: 0.3, halfHeight: 0.875, eye: 0.72 };
export const MOVE = { walk: 5.4, accel: 46, airAccel: 16, friction: 12, jump: 8.4, gravity: 26, maxFall: 34 };
export const VOID = { low: -18, high: 128 };

export const BLOCK = {
  AIR: 0,
  ASHSTONE: 1,
  SUNMOSS: 2,
  GLOWCRYSTAL: 3,
  CLOUDSAND: 4,
  UMBRABASALT: 5,
  STARSHARD: 6,
};

// tile base: (type - 1) * 6 + face * 2 (+1 when cracked). Face 0 = top, 1 = side, 2 = bottom.
export const FACE_TOP = 0;
export const FACE_SIDE = 1;
export const FACE_BOTTOM = 2;

// Hand-picked colours per kind: [r, g, b] base, a second tone for grain and a face band colour.
export const KINDS = {
  [BLOCK.ASHSTONE]: {
    name: 'Ashstone', solid: true, placeable: true, hardness: 0.18,
    base: [126, 133, 142], grain: [96, 103, 112], band: [150, 158, 168],
  },
  [BLOCK.SUNMOSS]: {
    name: 'Sunmoss', solid: true, placeable: true, hardness: 0.16,
    base: [104, 171, 84], grain: [78, 133, 62], band: [133, 96, 66],
  },
  [BLOCK.GLOWCRYSTAL]: {
    name: 'Glowcrystal', solid: true, placeable: true, hardness: 0.24,
    base: [72, 214, 205], grain: [40, 150, 168], band: [188, 255, 248],
  },
  [BLOCK.CLOUDSAND]: {
    name: 'Cloudsand', solid: true, placeable: true, hardness: 0.14,
    base: [220, 208, 176], grain: [190, 176, 146], band: [242, 234, 208],
  },
  [BLOCK.UMBRABASALT]: {
    name: 'Umbrabasalt', solid: true, placeable: false, hardness: 0.26,
    base: [112, 94, 138], grain: [84, 68, 108], band: [146, 124, 176],
  },
  [BLOCK.STARSHARD]: {
    name: 'Starshard', solid: true, placeable: false, hardness: 0.05,
    base: [255, 210, 74], grain: [226, 156, 30], band: [255, 246, 200],
  },
};

export const HOTBAR = [BLOCK.ASHSTONE, BLOCK.SUNMOSS, BLOCK.GLOWCRYSTAL, BLOCK.CLOUDSAND];
export const START_STOCK = { 1: 64, 2: 48, 3: 24, 4: 64 };

// The archipelago. A normal isle fills from `top` downward; the topsy isle fills upward from
// `bottom`, so its flat underside is the walkable ground once gravity turns around.
export const ISLES = [
  { id: 'emberfall', label: 'Emberfall Isle', kind: 'normal', cx: 48, cz: 48, top: 36, radius: 9.2, depth: 4, shards: 2 },
  { id: 'hollow', label: 'Hollow Isle', kind: 'topsy', cx: 48, cz: 48, bottom: 62, radius: 8.2, depth: 4, shards: 2 },
  { id: 'crown', label: 'Crown Isle', kind: 'normal', cx: 62, cz: 57, top: 46, radius: 6.6, depth: 4, shards: 2 },
];

export const COLORS = {
  skyTop: [14, 22, 58],
  skyMid: [46, 78, 138],
  horizon: [196, 168, 186],
  deep: [10, 16, 38],
  fog: [156, 178, 208],
};
