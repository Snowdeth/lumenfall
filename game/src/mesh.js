// Turning voxels into triangles. Each chunk is meshed once, with three things baked into the
// vertex colours: the face's angle to the light, a little ambient occlusion in the inside
// corners, and the warm or cold glow of every nearby crystal and lamp. The same mesh also
// carries a set of darker line segments, so every block keeps a readable edge in the dark.
import { AMBIENT, BLOCKS, CHUNK, WORLD } from './config.js';

/**
 * The six faces of a cube: an outward normal `n`, the two in-plane axes `u` and `v`, the corner
 * `o` the quad starts at, and how much light that face catches (the ceiling's underside, +y,
 * is the brightest because every lamp hangs there).
 */
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], o: [1, 0, 0], shade: 0.88 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], o: [0, 0, 0], shade: 0.88 },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], o: [0, 1, 0], shade: 1.0 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], o: [0, 0, 0], shade: 0.58 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], o: [0, 0, 1], shade: 0.78 },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0], o: [0, 0, 0], shade: 0.78 },
];

/** Ambient occlusion for one vertex, from the three solid neighbours around it. */
function occlusion(side1, side2, corner) {
  if (side1 && side2) return 0.55;
  return 1 - 0.17 * (side1 + side2 + corner);
}

export function buildChunkMesh(world, chunk) {
  const positions = [];
  const colors = [];
  const edgePositions = [];
  const edgeColors = [];
  const { ox, oy, oz } = chunk;
  const maxX = Math.min(ox + CHUNK, WORLD.x);
  const maxY = Math.min(oy + CHUNK, WORLD.y);
  const maxZ = Math.min(oz + CHUNK, WORLD.z);

  // Only the lights that can reach this chunk's vertices.
  const reach = 14;
  const lights = world.lights.filter(
    (light) =>
      light.x >= ox - reach &&
      light.x <= maxX + reach &&
      light.y >= oy - reach &&
      light.y <= maxY + reach &&
      light.z >= oz - reach &&
      light.z <= maxZ + reach,
  );

  for (let y = oy; y < maxY; y += 1) {
    for (let z = oz; z < maxZ; z += 1) {
      for (let x = ox; x < maxX; x += 1) {
        const id = world.get(x, y, z);
        if (id === 0) continue;
        const block = BLOCKS[id];
        const base = block.color;
        const emissive = block.light !== null;

        for (const face of FACES) {
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (BLOCKS[world.get(nx, ny, nz)].solid) continue;

          // Four corners of the quad, each with its own baked light and occlusion.
          const corners = [];
          const cornerColors = [];
          for (let sv = 0; sv <= 1; sv += 1) {
            for (let su = 0; su <= 1; su += 1) {
              const vx = x + face.o[0] + face.u[0] * su + face.v[0] * sv;
              const vy = y + face.o[1] + face.u[1] * su + face.v[1] * sv;
              const vz = z + face.o[2] + face.u[2] * su + face.v[2] * sv;

              let r;
              let g;
              let b;
              if (emissive) {
                r = base[0] * 1.15;
                g = base[1] * 1.15;
                b = base[2] * 1.15;
              } else {
                const du = su ? 1 : -1;
                const dv = sv ? 1 : -1;
                const side1 = world.solid(nx + face.u[0] * du, ny + face.u[1] * du, nz + face.u[2] * du);
                const side2 = world.solid(nx + face.v[0] * dv, ny + face.v[1] * dv, nz + face.v[2] * dv);
                const corner = world.solid(
                  nx + face.u[0] * du + face.v[0] * dv,
                  ny + face.u[1] * du + face.v[1] * dv,
                  nz + face.u[2] * du + face.v[2] * dv,
                );
                const ao = occlusion(side1 ? 1 : 0, side2 ? 1 : 0, corner ? 1 : 0);

                let lr = 0;
                let lg = 0;
                let lb = 0;
                for (const light of lights) {
                  const lx = light.x + 0.5 - vx;
                  const ly = light.y + 0.5 - vy;
                  const lz = light.z + 0.5 - vz;
                  const d2 = lx * lx + ly * ly + lz * lz;
                  const radius2 = light.radius * light.radius;
                  if (d2 >= radius2) continue;
                  const t = 1 - Math.sqrt(d2) / light.radius;
                  const fall = t * t * light.strength;
                  lr += light.color[0] * fall;
                  lg += light.color[1] * fall;
                  lb += light.color[2] * fall;
                }

                const level = (AMBIENT + 0.03) * face.shade * ao;
                r = base[0] * (level + lr * face.shade);
                g = base[1] * (level + lg * face.shade);
                b = base[2] * (level + lb * face.shade);
              }

              corners.push([vx, vy, vz]);
              cornerColors.push([clamp(r), clamp(g), clamp(b)]);
            }
          }

          // Corners come out (0,0), (1,0), (0,1), (1,1): two triangles across that quad.
          const order = [0, 1, 3, 0, 3, 2];
          for (const k of order) {
            positions.push(corners[k][0], corners[k][1], corners[k][2]);
            colors.push(cornerColors[k][0], cornerColors[k][1], cornerColors[k][2]);
          }

          // The block's edge: four slightly brighter, slightly lifted segments.
          const edgeShade = emissive ? 0.5 : 0.55;
          const er = base[0] * (emissive ? 1.1 : face.shade) * edgeShade + 0.075;
          const eg = base[1] * (emissive ? 1.1 : face.shade) * edgeShade + 0.075;
          const eb = base[2] * (emissive ? 1.1 : face.shade) * edgeShade + 0.075;
          const lift = 0.006;
          const ax = face.n[0] * lift;
          const ay = face.n[1] * lift;
          const az = face.n[2] * lift;
          const loop = [0, 1, 3, 2, 0];
          for (let k = 0; k < 4; k += 1) {
            const a = corners[loop[k]];
            const b = corners[loop[k + 1]];
            edgePositions.push(a[0] + ax, a[1] + ay, a[2] + az, b[0] + ax, b[1] + ay, b[2] + az);
            edgeColors.push(clamp(er), clamp(eg), clamp(eb), clamp(er), clamp(eg), clamp(eb));
          }
        }
      }
    }
  }

  return {
    solid: new Float32Array(positions),
    colors: new Float32Array(colors),
    edges: new Float32Array(edgePositions),
    edgeColors: new Float32Array(edgeColors),
    count: positions.length / 3,
    lineCount: edgePositions.length / 3,
  };
}

function clamp(value) {
  return value > 1.4 ? 1.4 : value;
}
