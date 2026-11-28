// The voxel world of Lumenfall: a seeded cave with a stone ceiling overhead, hanging columns,
// domes carved into the rock and two lantern-shaped chambers hanging deep above the abyss.
//
// The storage is one flat Uint8Array; meshing is done per chunk by mesh.js. The world owns the
// lights (crystal and lamp blocks) because the mesher bakes them into vertex colours.
import {
  ABYSS_Y,
  AIR,
  BEDROCK,
  BLOCKS,
  BLUEROCK,
  CAP_Y,
  CHUNK,
  CLAY,
  CRYSTAL,
  DEEPROCK,
  LAMP,
  PLAYER,
  SLAB_Y,
  STONE,
  WOOD,
  WORLD,
} from './config.js';

const SX = WORLD.x;
const SY = WORLD.y;
const SZ = WORLD.z;
const NX = SX / CHUNK;
const NY = SY / CHUNK;
const NZ = SZ / CHUNK;

const index = (x, y, z) => (y * SZ + z) * SX + x;
const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export function createWorld(random) {
  const data = new Uint8Array(SX * SY * SZ);
  const chunks = [];
  const seeds = [];
  let lights = [];
  let rng = random;
  const spawn = { x: SX / 2 + 0.5, y: SLAB_Y - PLAYER.height - 0.005, z: SZ / 2 + 0.5 };
  // One material per height, so the same seams run through the ceiling and every column.
  const strata = new Uint8Array(SY);

  for (let cy = 0; cy < NY; cy += 1) {
    for (let cz = 0; cz < NZ; cz += 1) {
      for (let cx = 0; cx < NX; cx += 1) {
        chunks.push({
          ox: cx * CHUNK,
          oy: cy * CHUNK,
          oz: cz * CHUNK,
          dirty: true,
          count: 0,
          lineCount: 0,
          solid: null,
          edges: null,
        });
      }
    }
  }

  const chunkIndex = (cx, cy, cz) => (cy * NZ + cz) * NX + cx;

  /** Block id at a world cell; everything outside the grid is solid bedrock. */
  function get(x, y, z) {
    if (y < 0) return AIR;
    if (x < 0 || x >= SX || z < 0 || z >= SZ || y >= SY) return BEDROCK;
    return data[index(x, y, z)];
  }

  function solid(x, y, z) {
    return BLOCKS[get(Math.floor(x), Math.floor(y), Math.floor(z))].solid;
  }

  /** Mark the chunks around a block dirty so the renderer rebuilds them. */
  function touch(x, y, z, radius) {
    const cx0 = Math.max(0, Math.floor((x - radius) / CHUNK));
    const cx1 = Math.min(NX - 1, Math.floor((x + radius) / CHUNK));
    const cy0 = Math.max(0, Math.floor((y - radius) / CHUNK));
    const cy1 = Math.min(NY - 1, Math.floor((y + radius) / CHUNK));
    const cz0 = Math.max(0, Math.floor((z - radius) / CHUNK));
    const cz1 = Math.min(NZ - 1, Math.floor((z + radius) / CHUNK));
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cz = cz0; cz <= cz1; cz += 1) {
        for (let cx = cx0; cx <= cx1; cx += 1) chunks[chunkIndex(cx, cy, cz)].dirty = true;
      }
    }
  }

  function rebuildLights() {
    lights = [];
    for (let y = 0; y < SY; y += 1) {
      for (let z = 0; z < SZ; z += 1) {
        const row = (y * SZ + z) * SX;
        for (let x = 0; x < SX; x += 1) {
          const light = BLOCKS[data[row + x]].light;
          if (light) lights.push({ x, y, z, color: light.color, radius: light.radius, strength: light.strength });
        }
      }
    }
  }

  /** Change one block; updates the light list and the chunks that must be rebuilt. */
  function set(x, y, z, id) {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return false;
    const i = index(x, y, z);
    const before = data[i];
    if (before === id) return false;
    data[i] = id;
    touch(x, y, z, 1);
    const lightBefore = BLOCKS[before].light;
    const lightAfter = BLOCKS[id].light;
    if (lightBefore || lightAfter) {
      rebuildLights();
      const radius = Math.max(lightBefore ? lightBefore.radius : 0, lightAfter ? lightAfter.radius : 0);
      touch(x, y, z, radius);
    }
    return true;
  }

  /** Write a block while generating: no light bookkeeping, chunks are marked dirty at the end. */
  function put(x, y, z, id) {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return;
    data[index(x, y, z)] = id;
  }

  function carve(x, y, z) {
    put(x, y, z, AIR);
  }

  /** Plain rock a decoration may be set into: stone, deep rock, clay or blue rock, never bedrock. */
  const decorable = (id) => id !== BEDROCK && BLOCKS[id].solid && !BLOCKS[id].light;

  /** Replace an existing block of rock, so a decoration can never float in the air. */
  function decorate(x, y, z, id) {
    if (decorable(get(x, y, z))) put(x, y, z, id);
  }

  const nearStart = (x, z, r) => Math.hypot(x - SX / 2, z - SZ / 2) < r;

  /**
   * Layer the stone above the abyss into bands: mostly grey stone, with seams of red clay and
   * blue rock. The bands are drawn per height, then read back through a slow wobble so a seam
   * rises and dips across the cave instead of running dead level.
   */
  function buildStrata() {
    let y = 0;
    while (y < SY) {
      const thick = 2 + Math.floor(rng() * 4);
      const roll = rng();
      const id = roll < 0.17 ? CLAY : roll < 0.31 ? BLUEROCK : STONE;
      strata.fill(id, y, Math.min(SY, y + thick));
      y += thick;
    }
    // Both seams must be visible from inside the rooms, so place one of each in the slab's own
    // height: the domes are cut through it and the columns hang out of it.
    const blueAt = SLAB_Y + 2 + Math.floor(rng() * 7);
    const clayAt = SLAB_Y + 11 + Math.floor(rng() * 3);
    strata.fill(BLUEROCK, blueAt, blueAt + 3);
    strata.fill(CLAY, clayAt, clayAt + 2);
  }

  const wobble = (x, z) => Math.sin(x * 0.31 + z * 0.17) * 1.15 + Math.sin(x * 0.12 - z * 0.4) * 1.3;

  /** The rock a cell is cut from: stone, red clay or blue rock, following the wobbly seams. */
  function strataAt(x, y, z) {
    const at = Math.round(y + wobble(x, z));
    if (at < 0) return strata[0];
    if (at >= SY) return strata[SY - 1];
    return strata[at];
  }

  /** A tapered hanging column of stone, rooted in the ceiling. */
  function drawColumn(column) {
    const cx = Math.round(column.x);
    const cz = Math.round(column.z);
    const depth = Math.min(column.depth, SLAB_Y - ABYSS_Y - 4);
    for (let d = 0; d < depth; d += 1) {
      const y = SLAB_Y - 1 - d;
      const t = d / depth;
      const radius = Math.max(0.6, column.rad * (1 - 0.5 * t) + 0.5 * Math.sin(d * 0.5 + column.phase) * 0.4);
      const ri = Math.ceil(radius);
      for (let dz = -ri; dz <= ri; dz += 1) {
        for (let dx = -ri; dx <= ri; dx += 1) {
          if (dx * dx + dz * dz > radius * radius) continue;
          put(cx + dx, y, cz + dz, strataAt(cx + dx, y, cz + dz));
        }
      }
    }
    column.cx = cx;
    column.cz = cz;
    column.depth = depth;
    column.tip = SLAB_Y - depth;
  }

  /** A wide dome carved up into the slab: walk in under it and fall up to its ceiling. */
  function carveDome(cx, cz, rx, rz, top) {
    const height = top - SLAB_Y;
    for (let y = SLAB_Y; y < top; y += 1) {
      const t = (y - SLAB_Y + 1) / (height + 1);
      const shrink = 1 - 0.28 * t;
      const ax = rx * shrink;
      const az = rz * shrink;
      for (let dz = -Math.ceil(az); dz <= Math.ceil(az); dz += 1) {
        for (let dx = -Math.ceil(ax); dx <= Math.ceil(ax); dx += 1) {
          if ((dx * dx) / (ax * ax) + (dz * dz) / (az * az) > 1) continue;
          carve(cx + dx, y, cz + dz);
        }
      }
    }
  }

  /** A lantern room hung deep inside a column, open at the bottom so the player rises into it. */
  function carveBulb(cx, cz, cy, radius) {
    for (let y = cy - 3; y <= cy + 3; y += 1) {
      const dy = (y - cy) / 3;
      if (Math.abs(dy) > 1) continue;
      const r = radius * Math.sqrt(1 - dy * dy);
      if (r < 0.8) continue;
      const ri = Math.ceil(r);
      for (let dz = -ri; dz <= ri; dz += 1) {
        for (let dx = -ri; dx <= ri; dx += 1) {
          if (dx * dx + dz * dz > r * r) continue;
          put(cx + dx, y, cz + dz, AIR);
        }
      }
    }
    // A short throat through the tip of the column, so it can be entered from below.
    for (let y = cy - 3; y >= cy - 7; y -= 1) {
      for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) put(cx + dx, y, cz + dz, AIR);
    }
  }

  /**
   * Recolour the rock that lines a room, in a band around its middle: a seam of red clay or blue
   * rock follows the walls and the vault, so every room reads as its own place.
   */
  function ringRoom(cx, cz, rx, rz, fromY, toY, id) {
    const ax = Math.ceil(rx);
    const az = Math.ceil(rz);
    for (let y = fromY; y <= toY; y += 1) {
      for (let dz = -az; dz <= az; dz += 1) {
        for (let dx = -ax; dx <= ax; dx += 1) {
          const x = cx + dx;
          const z = cz + dz;
          if (get(x, y, z) !== AIR) continue;
          for (const [ox, oy, oz] of DIRS) {
            const near = get(x + ox, y + oy, z + oz);
            if (decorable(near)) put(x + ox, y + oy, z + oz, id);
          }
        }
      }
    }
  }

  /**
   * A stubby cluster of lit crystals grown out of one wall block: a few shards leaning into the
   * open air, each with a chance of a second shard further out. Returns how many took root.
   */
  function growCluster(x, y, z) {
    const open = DIRS.filter(([dx, dy, dz]) => get(x + dx, y + dy, z + dz) === AIR);
    if (!open.length) return 0;
    const [dx, dy, dz] = open[Math.floor(rng() * open.length)];
    const bx = x + dx;
    const by = y + dy;
    const bz = z + dz;
    put(bx, by, bz, CRYSTAL);
    let placed = 1;
    // A longer spike, then a few shards fanning out of the base, all touching each other.
    if (rng() < 0.55 && get(bx + dx, by + dy, bz + dz) === AIR) {
      put(bx + dx, by + dy, bz + dz, CRYSTAL);
      placed += 1;
    }
    for (const [sx, sy, sz] of DIRS) {
      if (placed >= 4) break;
      const ax = bx + sx;
      const ay = by + sy;
      const az = bz + sz;
      if (get(ax, ay, az) !== AIR) continue;
      if (rng() < 0.4) continue;
      put(ax, ay, az, CRYSTAL);
      placed += 1;
    }
    return placed;
  }

  /**
   * Hunt for bare rock around a room and grow a few clusters on it. Rock already glowing is
   * skipped, so lamps and single crystals keep their place.
   */
  function clustersInRoom(cx, cz, fromY, toY, spreadX, spreadZ, count) {
    for (let i = 0; i < count; i += 1) {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const x = cx + Math.round((rng() * 2 - 1) * spreadX);
        const z = cz + Math.round((rng() * 2 - 1) * spreadZ);
        const y = fromY + Math.floor(rng() * Math.max(1, toY - fromY));
        const id = get(x, y, z);
        if (!BLOCKS[id].solid || BLOCKS[id].light) continue;
        if (!DIRS.some(([dx, dy, dz]) => get(x + dx, y + dy, z + dz) === AIR)) continue;
        if (growCluster(x, y, z) > 0) break;
      }
    }
  }

  function generate() {
    data.fill(AIR);
    seeds.length = 0;
    buildStrata();

    // 1. The great slab: the ceiling is the ground here, cut through with seams of clay and blue rock.
    for (let y = SLAB_Y; y < SY; y += 1) {
      for (let z = 0; z < SZ; z += 1) {
        for (let x = 0; x < SX; x += 1) {
          put(x, y, z, y >= CAP_Y ? BEDROCK : strataAt(x, y, z));
        }
      }
    }

    // 2. Striped ceiling: ribs of stone hanging a block or two below the slab.
    for (let x = 3; x < SX - 3; x += 4) {
      for (let z = 2; z < SZ - 2; z += 1) {
        if (nearStart(x, z, 5)) continue;
        if (rng() < 0.16) continue;
        put(x, SLAB_Y - 1, z, DEEPROCK);
        if (rng() < 0.24) put(x, SLAB_Y - 2, z, DEEPROCK);
      }
    }
    for (let z = 5; z < SZ - 5; z += 9) {
      for (let x = 2; x < SX - 2; x += 1) {
        if (nearStart(x, z, 5)) continue;
        if (rng() < 0.5) put(x, SLAB_Y - 1, z, DEEPROCK);
      }
    }

    // 3. Sagging bumps and scars in the stone.
    for (let i = 0; i < 60; i += 1) {
      const bx = 3 + Math.floor(rng() * (SX - 6));
      const bz = 3 + Math.floor(rng() * (SZ - 6));
      if (nearStart(bx, bz, 6)) continue;
      const radius = 1 + rng() * 1.8;
      const deep = 1 + Math.floor(rng() * 2);
      for (let y = SLAB_Y - 1; y > SLAB_Y - 1 - deep; y -= 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            if (dx * dx + dz * dz > radius * radius) continue;
            put(bx + dx, y, bz + dz, y === SLAB_Y - 1 ? DEEPROCK : STONE);
          }
        }
      }
    }

    // 4. Hanging columns, the bones of the cave. Two of them frame the first view.
    const columns = [
      { x: SX / 2 - 5, z: 12.5, rad: 2.3, depth: 17, phase: 1.1 },
      { x: SX / 2 + 5, z: 12.5, rad: 2.4, depth: 21, phase: 4.2 },
    ];
    for (let i = 0; i < 260 && columns.length < 14; i += 1) {
      const cx = 4 + rng() * (SX - 8);
      const cz = 4 + rng() * (SZ - 8);
      if (nearStart(cx, cz, 10)) continue;
      if (columns.some((c) => Math.hypot(c.x - cx, c.z - cz) < 7.5)) continue;
      columns.push({
        x: cx,
        z: cz,
        rad: 1.5 + rng() * 1.5,
        depth: 8 + Math.floor(rng() * 20),
        phase: rng() * 9,
      });
    }
    for (const column of columns) drawColumn(column);

    // 5. Domes in the slab: four rooms the player reaches by rising into them.
    const domes = [];
    const spots = [
      [13, 13],
      [35, 13],
      [13, 35],
      [35, 35],
    ];
    for (const [sx, sz] of spots) {
      const cx = sx + Math.floor(rng() * 5) - 2;
      const cz = sz + Math.floor(rng() * 5) - 2;
      const rx = 6 + rng() * 1.4;
      const rz = 6 + rng() * 1.4;
      const top = SLAB_Y + 8 + Math.floor(rng() * 5);
      carveDome(cx, cz, rx, rz, top);
      // Its own seam of red clay or blue rock, ringing the walls at its own height.
      const seam = rng() < 0.55 ? CLAY : BLUEROCK;
      const bandY = SLAB_Y + 2 + Math.floor(rng() * Math.max(1, top - SLAB_Y - 4));
      ringRoom(cx, cz, rx, rz, bandY, bandY + 1, seam);
      domes.push({ cx, cz, rx, rz, top });
    }

    // 6. Two lantern rooms hung deep in the long columns.
    const bulbs = [];
    const deep = columns
      .filter((c) => c.depth >= 15 && c.rad >= 2)
      .sort((a, b) => b.depth - a.depth);
    for (const column of deep) {
      if (bulbs.length >= 2) break;
      const cy = column.tip + 4;
      if (cy < ABYSS_Y + 4) continue;
      carveBulb(column.cx, column.cz, cy, 3.6);
      bulbs.push({ cx: column.cx, cz: column.cz, cy });
    }

    // 7. Dressing: lamps, crystals, old wooden beams, and the light seeds.
    for (const dome of domes) {
      const { cx, cz, rx, rz, top } = dome;
      // Lamps set flush into the dome's ceiling: glowing squares overhead.
      decorate(cx - 2, top, cz - 2, LAMP);
      decorate(cx + 2, top, cz - 2, LAMP);
      decorate(cx - 2, top, cz + 2, LAMP);
      decorate(cx + 2, top, cz + 2, LAMP);
      decorate(cx, top, cz, CRYSTAL);
      // Old beams under the ceiling, and roots hanging from the rim.
      for (let d = -Math.floor(rx) + 1; d <= Math.floor(rx) - 1; d += 1) {
        if (rng() < 0.3) continue;
        const x = cx + d;
        const z = cz - Math.floor(rz) + 2;
        if (!decorable(get(x, top, z)) || get(x, top - 1, z) !== AIR) continue;
        put(x, top - 1, z, WOOD);
        if (rng() < 0.5 && get(x, top - 2, z) === AIR) put(x, top - 2, z, WOOD);
      }
      for (let i = 0; i < 6; i += 1) {
        const dx = Math.floor((rng() * 2 - 1) * (rx - 2));
        const dz = Math.floor((rng() * 2 - 1) * (rz - 2));
        if (rng() < 0.5) decorate(cx + dx, top, cz + dz, CRYSTAL);
        else if (get(cx + dx, top - 1, cz + dz) === AIR && decorable(get(cx + dx, top, cz + dz))) {
          put(cx + dx, top - 1, cz + dz, WOOD);
          if (rng() < 0.5) put(cx + dx, top - 2, cz + dz, WOOD);
        }
      }
      // Glowing crystal clusters on the walls, so the light in here has a shape.
      clustersInRoom(cx, cz, SLAB_Y + 1, top - 1, Math.max(1.5, rx - 2.5), Math.max(1.5, rz - 2.5), 2);
      // Two seeds per dome, floating in the air just under its ceiling.
      const spreadX = Math.max(1.5, rx - 3.5);
      const spreadZ = Math.max(1.5, rz - 3.5);
      const placed = [];
      for (let i = 0; i < 2; i += 1) {
        const spot = openSpot(cx, cz, spreadX, spreadZ, top - 1.15, placed);
        placed.push(spot);
        addSeed(spot.x, top - 1.15, spot.z);
      }
    }

    for (const bulb of bulbs) {
      const { cx, cz, cy } = bulb;
      // Lamps in the lantern's own ceiling.
      decorate(cx - 1, cy + 3, cz - 1, LAMP);
      decorate(cx + 1, cy + 3, cz + 1, LAMP);
      decorate(cx - 1, cy + 3, cz + 1, LAMP);
      decorate(cx + 1, cy + 3, cz - 1, LAMP);
      decorate(cx, cy + 3, cz, CRYSTAL);
      // A glowing rim around the mouth, so it can be seen from below.
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2;
        const x = cx + Math.round(Math.cos(angle) * 3.4);
        const z = cz + Math.round(Math.sin(angle) * 3.4);
        decorate(x, cy - 1, z, i % 2 === 0 ? LAMP : CRYSTAL);
      }
      clustersInRoom(cx, cz, cy - 2, cy + 3, 3, 3, 1);
      const placed = [];
      for (let i = 0; i < 2; i += 1) {
        const spot = openSpot(cx, cz, 1.8, 1.8, cy + 1.1, placed);
        placed.push(spot);
        addSeed(spot.x, cy + 1.1, spot.z);
      }
    }

    // 8. The cave around the start: a ring of lamps set into the ceiling, a few lanterns
    // hanging from it, and crystal seams in the stone.
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const x = Math.round(SX / 2 + Math.cos(angle) * 6.5);
      const z = Math.round(SZ / 2 + Math.sin(angle) * 6.5);
      decorate(x, SLAB_Y, z, LAMP);
    }
    const hero = columns[0];
    for (let i = 0; i < 8; i += 1) {
      const angle = rng() * Math.PI * 2;
      const y = SLAB_Y - 3 - Math.floor(rng() * 11);
      const x = hero.cx + Math.round(Math.cos(angle) * 2.2);
      const z = hero.cz + Math.round(Math.sin(angle) * 2.2);
      decorate(x, y, z, i % 3 === 0 ? LAMP : CRYSTAL);
    }
    for (const column of columns.slice(1)) {
      if (rng() < 0.3) continue;
      const angle = rng() * Math.PI * 2;
      const y = SLAB_Y - 4 - Math.floor(rng() * 9);
      decorate(column.cx + Math.round(Math.cos(angle) * 2), y, column.cz + Math.round(Math.sin(angle) * 2), CRYSTAL);
    }
    // Crystal clusters under the open ceiling and on the flanks of the columns.
    for (let i = 0; i < 7; i += 1) {
      const x = 4 + Math.floor(rng() * (SX - 8));
      const z = 4 + Math.floor(rng() * (SZ - 8));
      if (nearStart(x, z, 5)) continue;
      const y = SLAB_Y - 1 - Math.floor(rng() * 2);
      if (!BLOCKS[get(x, y, z)].solid || BLOCKS[get(x, y - 1, z)].solid) continue;
      growCluster(x, y, z);
    }
    for (const column of columns.slice(0, 6)) {
      const y = column.tip + 3 + Math.floor(rng() * Math.max(1, SLAB_Y - column.tip - 6));
      const angle = rng() * Math.PI * 2;
      const x = column.cx + Math.round(Math.cos(angle) * (column.rad + 0.5));
      const z = column.cz + Math.round(Math.sin(angle) * (column.rad + 0.5));
      if (BLOCKS[get(x, y, z)].solid) growCluster(x, y, z);
    }
    // Lanterns, crystal veins and a few pale pockets along the ceiling.
    for (let i = 0; i < 26; i += 1) {
      const x = 5 + Math.floor(rng() * (SX - 10));
      const z = 5 + Math.floor(rng() * (SZ - 10));
      if (nearStart(x, z, 4)) continue;
      const roll = rng();
      if (roll < 0.35) decorate(x, SLAB_Y, z, CRYSTAL);
      else if (roll < 0.5) decorate(x, SLAB_Y, z, LAMP);
      else if (roll < 0.62 && decorable(get(x, SLAB_Y, z))) put(x, SLAB_Y - 1, z, CRYSTAL);
    }

    // Clean the spawn pocket so the first frame is readable.
    for (let y = SLAB_Y - 6; y < SLAB_Y; y += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          put(Math.floor(SX / 2) + dx, y, Math.floor(SZ / 2) + dz, AIR);
        }
      }
    }

    rebuildLights();
    for (const chunk of chunks) chunk.dirty = true;
  }

  function addSeed(x, y, z) {
    seeds.push({ x, y, z, taken: false });
  }

  /** True when a seed can float here: air at the point and just above and below it. */
  function freeAt(x, y, z) {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    return get(bx, by, bz) === AIR && get(bx, by + 1, bz) === AIR && get(bx, by - 1, bz) === AIR;
  }

  /** Find a free spot inside a room, away from the other seeds already placed in it. */
  function openSpot(cx, cz, spreadX, spreadZ, y, placed) {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const x = cx + (rng() * 2 - 1) * spreadX;
      const z = cz + (rng() * 2 - 1) * spreadZ;
      if (!freeAt(x, y, z)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6)) continue;
      return { x, z };
    }
    return { x: cx + 0.5, z: cz + 0.5 };
  }

  /** Re-roll everything in place, keeping the chunk and GL buffers alive. */
  function regenerate(nextRandom) {
    rng = nextRandom;
    generate();
  }

  /**
   * Walk a ray through the grid (Amanatides & Woo) and return the first solid block, with the
   * face normal that was crossed. Used for mining, placing and the block highlight.
   */
  function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx >= 0 ? 1 : -1;
    const stepY = dy >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const invX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const invY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const invZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * invX;
    let tMaxY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * invY;
    let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * invZ;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let distance = 0;
    for (let i = 0; i < 512; i += 1) {
      const id = get(x, y, z);
      if (id !== AIR && BLOCKS[id].solid) return { x, y, z, id, nx, ny, nz, distance };
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        distance = tMaxX;
        tMaxX += invX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        distance = tMaxY;
        tMaxY += invY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        distance = tMaxZ;
        tMaxZ += invZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (distance > maxDist) return null;
    }
    return null;
  }

  generate();

  return {
    chunks,
    seeds,
    get lights() {
      return lights;
    },
    spawn,
    get,
    set,
    put,
    solid,
    regenerate,
    raycast,
  };
}
