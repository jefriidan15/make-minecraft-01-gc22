// Skyfall Isles: every tuning number in one place — world size, block kinds, the gravity-flip
// clock, the crumble delay and the player's body. Blocks are one unit; seconds are the clock.

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The voxel grid, in blocks. */
export const WORLD = { x: 52, y: 64, z: 52 };
/** Seconds between gravity flips, and how long the HUD warns before one. */
export const FLIP_PERIOD = 30;
export const FLIP_WARNING = 6;
/** Seconds an island-edge block holds after it starts to give way. */
export const CRUMBLE_TIME = 1.35;
/** How many star shards a run hides, and how close the player must come to take one. */
export const SHARD_COUNT = 6;
export const SHARD_REACH = 1.35;

export const VIEW = { fov: (62 * Math.PI) / 180, near: 0.08, far: 260 };
export const PLAYER = {
  halfWidth: 0.32,
  height: 1.7,
  eye: 1.5,
  speed: 5.6,
  jump: 8.6,
  gravity: 23,
  reach: 6.5,
};

export const AIR = 0;
export const SKYTUFT = 1;
export const CLAYSTONE = 2;
export const CLOUDSTONE = 3;
export const GLIMMER = 4;
/** The inverted isle's crust: the same tuft grown downward, so its bottom face is grass. */
export const UPTUFT = 5;

/**
 * Each block kind: its name, its three face colours (top, side, bottom) as linear-ish RGB,
 * whether it is solid, and whether it glows.
 */
export const BLOCKS = [
  { name: 'Air', colors: null, solid: false, glow: 0 },
  { name: 'Skytuft', colors: { top: [0.44, 0.78, 0.42], side: [0.44, 0.35, 0.30], bottom: [0.34, 0.27, 0.25] }, solid: true, glow: 0 },
  { name: 'Claystone', colors: { top: [0.74, 0.53, 0.38], side: [0.66, 0.45, 0.32], bottom: [0.52, 0.35, 0.26] }, solid: true, glow: 0 },
  { name: 'Cloudstone', colors: { top: [0.85, 0.88, 0.97], side: [0.74, 0.78, 0.91], bottom: [0.58, 0.62, 0.79] }, solid: true, glow: 0 },
  { name: 'Glimmer', colors: { top: [0.45, 0.95, 0.88], side: [0.30, 0.80, 0.82], bottom: [0.24, 0.62, 0.72] }, solid: true, glow: 1 },
  { name: 'Underbloom', colors: { top: [0.44, 0.78, 0.42], side: [0.42, 0.34, 0.29], bottom: [0.46, 0.80, 0.44] }, solid: true, glow: 0 },
];

/** Blocks the player carries, in hotbar order. */
export const HOTBAR = [SKYTUFT, CLAYSTONE, CLOUDSTONE, GLIMMER];
/** What a fresh run starts with, so building is possible before the first mine. */
export const START_KIT = { [SKYTUFT]: 12, [CLAYSTONE]: 24, [CLOUDSTONE]: 18, [GLIMMER]: 5 };
/** Score weights: shards dominate, then blocks mined and flips survived. */
export const SCORE = { shard: 250, mined: 5, flip: 20 };

/** Palette the HUD and particles borrow. */
export const TINTS = {
  shard: [0.62, 0.97, 1.0],
  dust: [0.80, 0.72, 0.60],
  spark: [1.0, 0.78, 0.42],
};
