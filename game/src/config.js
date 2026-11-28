// Lumenfall: every tuning number lives here. The world is measured in blocks, time in seconds,
// and the one rule that matters is that "up" is where the player falls to.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The game is drawn at a 16:9 field of view and letterboxed to the window. */
export const VIEW = { aspect: 16 / 9, fov: 1.3, near: 0.06, far: 160 };

/** The voxel grid: 48 x 64 x 48 blocks, three chunks across, four up. */
export const WORLD = { x: 48, y: 64, z: 48 };
/** The underside of the great stone ceiling: the surface the player stands on. */
export const SLAB_Y = 38;
/** Above this height the stone turns to bedrock, so nobody digs out of the world. */
export const CAP_Y = 62;
/** Below this height the dark takes the player: no floor, only the abyss. */
export const ABYSS_Y = 16;
/** Edge length of one mesh chunk, in blocks. */
export const CHUNK = 16;

/** How far the player can reach to mine or place, in blocks. */
export const REACH = 5.5;
/** How many light seeds a world hides, and how many falls end a run. */
export const SEEDS = 12;
export const LIVES = 3;
/** Pause between two mines or placements while the mouse is held, in seconds. */
export const EDIT_COOLDOWN = 0.17;

export const PLAYER = {
  half: 0.32,
  height: 1.72,
  eye: 1.5,
  walk: 5.6,
  sprint: 8.2,
  gravity: 24,
  jump: 17.5,
  riseCap: 20,
  descendSpeed: 6.5,
  descendGravity: 26,
  frictionGround: 14,
  frictionAir: 5,
  safeAfter: 0.35,
};

export const AIR = 0;
export const STONE = 1;
export const WOOD = 2;
export const CRYSTAL = 3;
export const LAMP = 4;
export const BEDROCK = 5;
export const DEEPROCK = 6;
export const CLAY = 7;
export const BLUEROCK = 8;

/**
 * The five materials. `color` is linear-ish RGB, `light` is the glow a block throws on its
 * neighbours (baked into the mesh), and `stock` is how much the player starts with.
 */
export const BLOCKS = [
  { name: 'air', label: 'Air', color: [0, 0, 0], solid: false, mineable: false, light: null },
  { name: 'stone', label: 'Batu', color: [0.40, 0.44, 0.55], solid: true, mineable: true, light: null },
  { name: 'wood', label: 'Kayu', color: [0.52, 0.33, 0.17], solid: true, mineable: true, light: null },
  {
    name: 'crystal',
    label: 'Kristal',
    color: [0.36, 0.88, 0.94],
    solid: true,
    mineable: true,
    light: { color: [0.28, 0.74, 0.95], radius: 7.5, strength: 0.62 },
  },
  {
    name: 'lamp',
    label: 'Lampu',
    color: [1.0, 0.72, 0.36],
    solid: true,
    mineable: true,
    light: { color: [1.0, 0.62, 0.26], radius: 10.5, strength: 0.92 },
  },
  { name: 'bedrock', label: 'Batuan Dasar', color: [0.15, 0.17, 0.23], solid: true, mineable: false, light: null },
  {
    name: 'deeprock',
    label: 'Batu Dalam',
    color: [0.21, 0.23, 0.32],
    solid: true,
    mineable: true,
    drop: 1,
    light: null,
  },
  { name: 'clay', label: 'Lempung', color: [0.60, 0.25, 0.17], solid: true, mineable: true, drop: 1, light: null },
  { name: 'bluerock', label: 'Batu Biru', color: [0.26, 0.45, 0.82], solid: true, mineable: true, drop: 1, light: null },
];

/** The four blocks the player can carry and place, in hotbar order (keys 1 to 4). */
export const HOTBAR = [STONE, WOOD, CRYSTAL, LAMP];
export const START_STOCK = { [STONE]: 12, [WOOD]: 6, [CRYSTAL]: 2, [LAMP]: 0 };

/**
 * Ambient darkness, the faint height gradient, and the dark distance fog. The fog takes its
 * colour from the sky gradient behind the cave, so far pillars dissolve into the dark instead of
 * ending on a hard silhouette; the falloff is smooth from near to far.
 */
export const AMBIENT = 0.235;
export const FOG = { near: 9, far: 54 };
export const SKY = { top: [0.034, 0.048, 0.082], bottom: [0.011, 0.014, 0.024] };

/** Seed colours for the two kinds of light seed glow. */
export const SEED_COLOR = [1.0, 0.86, 0.55];

export const BEST_KEY = 'lumenfall-best';
