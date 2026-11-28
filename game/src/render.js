// The WebGL view: one static program for the chunk meshes and their edges, a slow vertical
// gradient behind everything, additive glows for the light seeds and every lamp and crystal,
// a dark fog that swallows the cave at distance, and a wireframe box around the aimed block.
import { FOG, SEED_COLOR, SKY, VIEW } from './config.js';
import { buildChunkMesh } from './mesh.js';

// Fog is worked out per pixel, from a smooth distance curve, into the very colour the backdrop
// is painted at that height — so the pillars at the far end of the cave thin out into the dark
// instead of meeting it on a hard edge.
const WORLD_VS = `
attribute vec3 aPos;
attribute vec3 aCol;
uniform mat4 uProj;
uniform mat4 uView;
varying vec3 vCol;
varying float vDist;
varying float vNdcY;
void main() {
  vec4 eye = uView * vec4(aPos, 1.0);
  vDist = length(eye.xyz);
  vCol = aCol;
  gl_Position = uProj * eye;
  vNdcY = gl_Position.y / gl_Position.w;
}`;

const WORLD_FS = `
precision mediump float;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uFogTop;
uniform vec3 uFogBottom;
varying vec3 vCol;
varying float vDist;
varying float vNdcY;
void main() {
  float height = clamp(vNdcY * 0.5 + 0.5, 0.0, 1.0);
  vec3 fogColor = mix(uFogBottom, uFogTop, pow(height, 1.25));
  float fog = smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(mix(vCol, fogColor, fog), 1.0);
}`;

const BACK_VS = `
attribute vec2 aPos;
varying float vY;
void main() {
  vY = aPos.y * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BACK_FS = `
precision mediump float;
uniform vec3 uTop;
uniform vec3 uBottom;
varying float vY;
void main() {
  gl_FragColor = vec4(mix(uBottom, uTop, pow(vY, 1.25)), 1.0);
}`;

const SPRITE_VS = `
attribute vec3 aPos;
attribute vec2 aCorner;
attribute vec3 aCol;
uniform mat4 uProj;
uniform mat4 uView;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vCorner;
varying vec3 vCol;
varying float vFade;
void main() {
  vCorner = aCorner;
  vCol = aCol;
  vec4 eye = uView * vec4(aPos, 1.0);
  vFade = 1.0 - smoothstep(uFogNear, uFogFar, length(eye.xyz));
  gl_Position = uProj * eye;
}`;

const SPRITE_FS = `
precision mediump float;
varying vec2 vCorner;
varying vec3 vCol;
varying float vFade;
void main() {
  float d = length(vCorner);
  if (d > 1.0) discard;
  float glow = pow(1.0 - d, 2.3);
  float core = smoothstep(0.42, 0.0, d);
  vec3 c = vCol * (glow * 1.1 + core * 1.55) * vFade;
  gl_FragColor = vec4(c, (glow * 0.9 + core) * vFade);
}`;

const MAX_SPRITES = 512;
const CORNERS = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function lookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl;
  zy /= zl;
  zz /= zl;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl;
  xy /= xl;
  xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export function createRenderer(canvas, world) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true });
  if (!gl) return null;

  const worldProgram = program(gl, WORLD_VS, WORLD_FS);
  const worldLoc = {
    pos: gl.getAttribLocation(worldProgram, 'aPos'),
    col: gl.getAttribLocation(worldProgram, 'aCol'),
    proj: gl.getUniformLocation(worldProgram, 'uProj'),
    view: gl.getUniformLocation(worldProgram, 'uView'),
    fogNear: gl.getUniformLocation(worldProgram, 'uFogNear'),
    fogFar: gl.getUniformLocation(worldProgram, 'uFogFar'),
    fogTop: gl.getUniformLocation(worldProgram, 'uFogTop'),
    fogBottom: gl.getUniformLocation(worldProgram, 'uFogBottom'),
  };

  const backProgram = program(gl, BACK_VS, BACK_FS);
  const backLoc = {
    pos: gl.getAttribLocation(backProgram, 'aPos'),
    top: gl.getUniformLocation(backProgram, 'uTop'),
    bottom: gl.getUniformLocation(backProgram, 'uBottom'),
  };
  const backBuffer = gl.createBuffer();
  const backVerts = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
  gl.bindBuffer(gl.ARRAY_BUFFER, backBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, backVerts, gl.STATIC_DRAW);

  const spriteProgram = program(gl, SPRITE_VS, SPRITE_FS);
  const spriteLoc = {
    pos: gl.getAttribLocation(spriteProgram, 'aPos'),
    corner: gl.getAttribLocation(spriteProgram, 'aCorner'),
    col: gl.getAttribLocation(spriteProgram, 'aCol'),
    proj: gl.getUniformLocation(spriteProgram, 'uProj'),
    view: gl.getUniformLocation(spriteProgram, 'uView'),
    fogNear: gl.getUniformLocation(spriteProgram, 'uFogNear'),
    fogFar: gl.getUniformLocation(spriteProgram, 'uFogFar'),
  };

  const spriteBuffer = gl.createBuffer();
  const spriteColorBuffer = gl.createBuffer();
  const spriteCornerBuffer = gl.createBuffer();
  const spritePositions = new Float32Array(MAX_SPRITES * 18);
  const spriteColors = new Float32Array(MAX_SPRITES * 18);
  const spriteCorners = new Float32Array(MAX_SPRITES * 12);
  for (let i = 0; i < MAX_SPRITES; i += 1) spriteCorners.set(CORNERS, i * 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, spriteCornerBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, spriteCorners, gl.STATIC_DRAW);

  const highlightBuffer = gl.createBuffer();
  const highlightData = new Float32Array(12 * 6);

  gl.clearColor(SKY.bottom[0], SKY.bottom[1], SKY.bottom[2], 1);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.CULL_FACE);

  let proj = perspective(VIEW.fov, VIEW.aspect, VIEW.near, VIEW.far);

  function resize(width, height) {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    proj = perspective(VIEW.fov, width / height, VIEW.near, VIEW.far);
  }

  function chunkBuffers(chunk) {
    if (!chunk.solid) {
      chunk.solid = gl.createBuffer();
      chunk.colors = gl.createBuffer();
      chunk.edges = gl.createBuffer();
      chunk.edgeColors = gl.createBuffer();
    }
    const mesh = buildChunkMesh(world, chunk);
    chunk.count = mesh.count;
    chunk.lineCount = mesh.lineCount;
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.solid);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.solid, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.colors);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.edges);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.edges, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.edgeColors);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.edgeColors, gl.STATIC_DRAW);
    chunk.dirty = false;
  }

  /** Rebuild whichever chunks the world marked dirty (edits, a new world). */
  function sync() {
    for (const chunk of world.chunks) {
      if (chunk.dirty) chunkBuffers(chunk);
    }
  }

  function drawBackdrop() {
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(backProgram);
    gl.uniform3f(backLoc.top, SKY.top[0], SKY.top[1], SKY.top[2]);
    gl.uniform3f(backLoc.bottom, SKY.bottom[0], SKY.bottom[1], SKY.bottom[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, backBuffer);
    gl.enableVertexAttribArray(backLoc.pos);
    gl.vertexAttribPointer(backLoc.pos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  function drawHighlight(target) {
    const { x, y, z } = target;
    const e = 0.006;
    const x0 = x - e;
    const y0 = y - e;
    const z0 = z - e;
    const x1 = x + 1 + e;
    const y1 = y + 1 + e;
    const z1 = z + 1 + e;
    const segments = [
      [x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y0, z1], [x1, y0, z1, x0, y0, z1], [x0, y0, z1, x0, y0, z0],
      [x0, y1, z0, x1, y1, z0], [x1, y1, z0, x1, y1, z1], [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y1, z0],
      [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x1, y0, z1, x1, y1, z1], [x0, y0, z1, x0, y1, z1],
    ];
    let offset = 0;
    for (const segment of segments) {
      for (let i = 0; i < 6; i += 1) highlightData[offset + i] = segment[i];
      offset += 6;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, highlightBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, highlightData, gl.DYNAMIC_DRAW);
    gl.disableVertexAttribArray(worldLoc.col);
    gl.vertexAttrib3f(worldLoc.col, 1.0, 0.84, 0.5);
    gl.enableVertexAttribArray(worldLoc.pos);
    gl.vertexAttribPointer(worldLoc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINES, 0, 24);
  }

  /** Soft additive glows: a pluck of amber for each seed, a halo for every lamp and crystal. */
  function drawGlows(scene, view) {
    const { eye, seeds, time } = scene;
    const right = [view[0], view[4], view[8]];
    const up = [view[1], view[5], view[9]];
    let vertex = 0;
    let count = 0;

    const push = (x, y, z, scale, r, g, b) => {
      if (count >= MAX_SPRITES) return;
      for (let k = 0; k < 6; k += 1) {
        const cx = CORNERS[k * 2] * scale;
        const cy = CORNERS[k * 2 + 1] * scale;
        spritePositions[vertex] = x + right[0] * cx + up[0] * cy;
        spritePositions[vertex + 1] = y + right[1] * cx + up[1] * cy;
        spritePositions[vertex + 2] = z + right[2] * cx + up[2] * cy;
        spriteColors[vertex] = r;
        spriteColors[vertex + 1] = g;
        spriteColors[vertex + 2] = b;
        vertex += 3;
      }
      count += 1;
    };

    for (let i = 0; i < seeds.length; i += 1) {
      const seed = seeds[i];
      if (seed.taken) continue;
      const scale = 0.48 + 0.07 * Math.sin(time * 2.4 + i * 1.7);
      push(
        seed.x,
        seed.y + Math.sin(time * 1.6 + i) * 0.06,
        seed.z,
        scale,
        SEED_COLOR[0] * 1.15,
        SEED_COLOR[1] * 1.05,
        SEED_COLOR[2] * 0.85,
      );
    }

    for (const light of world.lights) {
      const lx = light.x + 0.5;
      const ly = light.y + 0.5;
      const lz = light.z + 0.5;
      // Lift the halo out of its own block, toward the eye, so it is never hidden inside it.
      const dx = eye[0] - lx;
      const dy = eye[1] - ly;
      const dz = eye[2] - lz;
      const d = Math.hypot(dx, dy, dz) || 1;
      const lift = 0.72;
      push(
        lx + (dx / d) * lift,
        ly + (dy / d) * lift,
        lz + (dz / d) * lift,
        light.radius * 0.15,
        light.color[0] * 0.34,
        light.color[1] * 0.34,
        light.color[2] * 0.34,
      );
    }

    if (!count) return;
    gl.useProgram(spriteProgram);
    gl.uniformMatrix4fv(spriteLoc.proj, false, proj);
    gl.uniformMatrix4fv(spriteLoc.view, false, view);
    gl.uniform1f(spriteLoc.fogNear, FOG.near);
    gl.uniform1f(spriteLoc.fogFar, FOG.far);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, spritePositions.subarray(0, count * 18), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(spriteLoc.pos);
    gl.vertexAttribPointer(spriteLoc.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, spriteColors.subarray(0, count * 18), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(spriteLoc.col);
    gl.vertexAttribPointer(spriteLoc.col, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteCornerBuffer);
    gl.enableVertexAttribArray(spriteLoc.corner);
    gl.vertexAttribPointer(spriteLoc.corner, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, count * 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(spriteLoc.pos);
    gl.disableVertexAttribArray(spriteLoc.col);
    gl.disableVertexAttribArray(spriteLoc.corner);
  }

  function draw(scene) {
    const { eye, yaw, pitch, target, time } = scene;
    const dir = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ];
    const center = [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]];
    const view = lookAt(eye, center, [0, 1, 0]);

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawBackdrop();

    gl.useProgram(worldProgram);
    gl.uniformMatrix4fv(worldLoc.proj, false, proj);
    gl.uniformMatrix4fv(worldLoc.view, false, view);
    gl.uniform1f(worldLoc.fogNear, FOG.near);
    gl.uniform1f(worldLoc.fogFar, FOG.far);
    gl.uniform3f(worldLoc.fogTop, SKY.top[0], SKY.top[1], SKY.top[2]);
    gl.uniform3f(worldLoc.fogBottom, SKY.bottom[0], SKY.bottom[1], SKY.bottom[2]);

    gl.enableVertexAttribArray(worldLoc.pos);
    gl.enableVertexAttribArray(worldLoc.col);
    for (const chunk of world.chunks) {
      if (!chunk.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.solid);
      gl.vertexAttribPointer(worldLoc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.colors);
      gl.vertexAttribPointer(worldLoc.col, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, chunk.count);
    }

    for (const chunk of world.chunks) {
      if (!chunk.lineCount) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.edges);
      gl.vertexAttribPointer(worldLoc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.edgeColors);
      gl.vertexAttribPointer(worldLoc.col, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, chunk.lineCount);
    }
    gl.disableVertexAttribArray(worldLoc.col);

    if (target) {
      gl.uniform1f(worldLoc.fogNear, 200);
      gl.uniform1f(worldLoc.fogFar, 300);
      drawHighlight(target);
    }

    drawGlows(scene, view);
    gl.disableVertexAttribArray(worldLoc.pos);
  }

  return { draw, sync, resize, gl };
}
