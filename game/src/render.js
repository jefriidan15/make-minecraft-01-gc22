// The renderer: raw WebGL 1, three tiny shaders, no library. It paints a dusk sky with drifting
// stars, then the isle mesh, then the skyfaller, the spinning star shards and the dust of mining.
// The only data it needs per frame is the camera plus a handful of tiny model matrices.
import { VIEW } from './config.js';
import { identity, lookAt, modelMatrix, multiply, perspective } from './matrix.js';

const BLOCK_VS = `
attribute vec3 a_pos;
attribute vec3 a_normal;
attribute vec3 a_color;
uniform mat4 u_viewProj;
uniform mat4 u_model;
uniform vec3 u_camPos;
uniform vec3 u_tint;
uniform float u_emissive;
varying vec3 v_color;
varying float v_fog;
void main() {
  vec4 world = u_model * vec4(a_pos, 1.0);
  float sun = 0.82 + 0.24 * max(dot(a_normal, normalize(vec3(0.45, 0.80, 0.30))), 0.0);
  vec3 base = a_color * u_tint * sun;
  v_color = mix(base, base * 1.55 + 0.10, u_emissive);
  v_fog = smoothstep(42.0, 128.0, length(world.xyz - u_camPos));
  gl_Position = u_viewProj * world;
}`;

const BLOCK_FS = `
precision mediump float;
varying vec3 v_color;
varying float v_fog;
uniform vec3 u_fogColor;
uniform float u_alpha;
void main() {
  gl_FragColor = vec4(mix(v_color, u_fogColor, v_fog), u_alpha);
}`;

const SKY_VS = `
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_uv, 0.9999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
varying vec2 v_uv;
uniform float u_time;
uniform float u_aspect;
uniform float u_pitch;
uniform float u_yaw;
uniform float u_fov;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  // Turn each pixel back into a look angle, so the horizon sits where the camera points.
  float halfFov = u_fov * 0.5;
  float elev = u_pitch + atan(v_uv.y * tan(halfFov));
  float azim = u_yaw + atan(v_uv.x * tan(halfFov) * u_aspect);
  float h = clamp(0.5 + elev / 3.14159, 0.0, 1.0);

  vec3 zenith = vec3(0.028, 0.032, 0.105);
  vec3 high = vec3(0.095, 0.090, 0.290);
  vec3 mid = vec3(0.290, 0.195, 0.500);
  vec3 horizon = vec3(0.99, 0.60, 0.42);
  vec3 abyss = vec3(0.145, 0.090, 0.260);

  vec3 col = mix(horizon, mid, smoothstep(0.505, 0.605, h));
  col = mix(col, high, smoothstep(0.60, 0.80, h));
  col = mix(col, zenith, smoothstep(0.80, 1.0, h));
  col = mix(col, abyss, smoothstep(0.50, 0.36, h));

  // The low sun the isles drift around.
  float ce = cos(elev), se = sin(elev);
  vec3 dir = vec3(ce * sin(azim), se, ce * cos(azim));
  vec3 sunDir = normalize(vec3(0.62, 0.055, -0.78));
  float sunDist = acos(clamp(dot(dir, sunDir), -1.0, 1.0));
  col += vec3(1.0, 0.55, 0.28) * smoothstep(0.55, 0.0, sunDist) * 0.30;
  col += vec3(1.0, 0.86, 0.62) * smoothstep(0.11, 0.0, sunDist) * 0.75;

  // Stars thicken toward the zenith and turn slowly overhead.
  vec2 grid = floor(vec2((azim + 3.14159) * 380.0, (elev + 1.5708) * 380.0));
  float seed = hash(grid);
  float twinkle = 0.5 + 0.5 * sin(u_time * 1.6 + seed * 60.0);
  float stars = step(0.988, seed) * smoothstep(0.56, 0.92, h) * (0.35 + 0.65 * twinkle);
  col += vec3(0.86, 0.93, 1.0) * stars;

  gl_FragColor = vec4(col, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function program(gl, vsSource, fsSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vsSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`link: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

/** A centred unit cube: 36 vertices with white colour and axis normals. */
function cubeData() {
  const faces = [
    { n: [1, 0, 0], c: [[0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5], [0.5, -0.5, -0.5]] },
    { n: [-1, 0, 0], c: [[-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5]] },
    { n: [0, 1, 0], c: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
    { n: [0, -1, 0], c: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
    { n: [0, 0, 1], c: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
    { n: [0, 0, -1], c: [[-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5], [-0.5, -0.5, -0.5]] },
  ];
  const out = new Float32Array(36 * 9);
  let i = 0;
  for (const face of faces) {
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      const p = face.c[corner];
      out[i++] = p[0]; out[i++] = p[1]; out[i++] = p[2];
      out[i++] = face.n[0]; out[i++] = face.n[1]; out[i++] = face.n[2];
      out[i++] = 1; out[i++] = 1; out[i++] = 1;
    }
  }
  return out;
}

/** Skyfaller avatar parts: centre offsets, half sizes and colours. Faces along +Z, turned by yaw. */
const AVATAR_PARTS = [
  { x: -0.17, y: 0.11, z: 0, sx: 0.20, sy: 0.22, sz: 0.34, color: [0.16, 0.20, 0.30] },
  { x: 0.17, y: 0.11, z: 0, sx: 0.20, sy: 0.22, sz: 0.34, color: [0.16, 0.20, 0.30] },
  { x: -0.16, y: 0.50, z: 0, sx: 0.22, sy: 0.58, sz: 0.24, color: [0.20, 0.52, 0.58] },
  { x: 0.16, y: 0.50, z: 0, sx: 0.22, sy: 0.58, sz: 0.24, color: [0.20, 0.52, 0.58] },
  { x: 0, y: 1.02, z: 0, sx: 0.56, sy: 0.60, sz: 0.34, color: [0.28, 0.68, 0.68] },
  { x: 0, y: 1.02, z: -0.22, sx: 0.36, sy: 0.34, sz: 0.14, color: [0.92, 0.62, 0.34] },
  { x: 0, y: 1.56, z: 0, sx: 0.46, sy: 0.46, sz: 0.44, color: [0.90, 0.94, 0.98] },
  { x: 0, y: 1.55, z: 0.23, sx: 0.32, sy: 0.16, sz: 0.04, color: [0.20, 0.86, 0.92] },
];

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL is not available in this browser');

  const blockProgram = program(gl, BLOCK_VS, BLOCK_FS);
  const skyProgram = program(gl, SKY_VS, SKY_FS);
  const blockAttribs = {
    pos: gl.getAttribLocation(blockProgram, 'a_pos'),
    normal: gl.getAttribLocation(blockProgram, 'a_normal'),
    color: gl.getAttribLocation(blockProgram, 'a_color'),
  };
  const blockUniforms = {
    viewProj: gl.getUniformLocation(blockProgram, 'u_viewProj'),
    model: gl.getUniformLocation(blockProgram, 'u_model'),
    camPos: gl.getUniformLocation(blockProgram, 'u_camPos'),
    tint: gl.getUniformLocation(blockProgram, 'u_tint'),
    emissive: gl.getUniformLocation(blockProgram, 'u_emissive'),
    fogColor: gl.getUniformLocation(blockProgram, 'u_fogColor'),
    alpha: gl.getUniformLocation(blockProgram, 'u_alpha'),
  };
  const skyUniforms = {
    time: gl.getUniformLocation(skyProgram, 'u_time'),
    aspect: gl.getUniformLocation(skyProgram, 'u_aspect'),
    pitch: gl.getUniformLocation(skyProgram, 'u_pitch'),
    yaw: gl.getUniformLocation(skyProgram, 'u_yaw'),
    fov: gl.getUniformLocation(skyProgram, 'u_fov'),
  };
  const skyAttrib = gl.getAttribLocation(skyProgram, 'a_uv');

  const meshBuffer = gl.createBuffer();
  const cubeBuffer = gl.createBuffer();
  const skyBuffer = gl.createBuffer();
  let meshVertexCount = 0;

  gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, cubeData(), gl.STATIC_DRAW);

  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProj = new Float32Array(16);
  const model = new Float32Array(16);
  const identityModel = identity(new Float32Array(16));

  const FOG = [0.66, 0.50, 0.64];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(200, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  /** Upload a freshly built world mesh (one interleaved buffer of pos/normal/colour). */
  function uploadMesh(mesh) {
    meshVertexCount = mesh.count / 9;
    gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.data.subarray(0, mesh.count), gl.DYNAMIC_DRAW);
  }

  function bindBlockAttribs(buffer, stride) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(blockAttribs.pos);
    gl.enableVertexAttribArray(blockAttribs.normal);
    gl.enableVertexAttribArray(blockAttribs.color);
    gl.vertexAttribPointer(blockAttribs.pos, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(blockAttribs.normal, 3, gl.FLOAT, false, stride, 12);
    gl.vertexAttribPointer(blockAttribs.color, 3, gl.FLOAT, false, stride, 24);
  }

  /** One centred cube, drawn with the block shader and a per-draw tint. */
  function drawCube(mtx, tint, emissive, alpha) {
    gl.uniformMatrix4fv(blockUniforms.model, false, mtx);
    gl.uniform3f(blockUniforms.tint, tint[0], tint[1], tint[2]);
    gl.uniform1f(blockUniforms.emissive, emissive);
    gl.uniform1f(blockUniforms.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
  }

  /**
   * Paint one frame: sky, world mesh, avatar, shards and particles.
   * frame = { time, camera, shards, particles, avatar, world }
   */
  function draw(frame) {
    resize();
    const { camera } = frame;
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const dirX = -Math.sin(camera.yaw) * cp;
    const dirY = sp;
    const dirZ = -Math.cos(camera.yaw) * cp;
    const eyeY = camera.y + (camera.shakeY ?? 0);
    const eyeX = camera.x + (camera.shakeX ?? 0);
    perspective(proj, VIEW.fov, aspect, VIEW.near, VIEW.far);
    lookAt(view, eyeX, eyeY, camera.z, eyeX + dirX, eyeY + dirY, camera.z + dirZ);
    multiply(viewProj, proj, view);

    gl.clearColor(FOG[0], FOG[1], FOG[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky: one full-screen triangle, no depth write.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProgram);
    gl.uniform1f(skyUniforms.time, frame.time);
    gl.uniform1f(skyUniforms.aspect, aspect);
    gl.uniform1f(skyUniforms.pitch, camera.pitch);
    gl.uniform1f(skyUniforms.yaw, camera.yaw);
    gl.uniform1f(skyUniforms.fov, VIEW.fov);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(skyAttrib);
    gl.vertexAttribPointer(skyAttrib, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(skyAttrib);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.useProgram(blockProgram);
    gl.uniformMatrix4fv(blockUniforms.viewProj, false, viewProj);
    gl.uniform3f(blockUniforms.camPos, eyeX, eyeY, camera.z);
    gl.uniform3f(blockUniforms.fogColor, FOG[0], FOG[1], FOG[2]);
    gl.uniformMatrix4fv(blockUniforms.model, false, identityModel);
    gl.uniform3f(blockUniforms.tint, 1, 1, 1);
    gl.uniform1f(blockUniforms.emissive, 0);
    gl.uniform1f(blockUniforms.alpha, 1);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    // The isles themselves.
    bindBlockAttribs(meshBuffer, 36);
    gl.drawArrays(gl.TRIANGLES, 0, meshVertexCount);

    // The skyfaller, in third person.
    bindBlockAttribs(cubeBuffer, 36);
    if (frame.avatar) {
      const a = frame.avatar;
      for (const part of AVATAR_PARTS) {
        const cos = Math.cos(a.yaw), sin = Math.sin(a.yaw);
        const ox = part.x * cos + part.z * sin;
        const oz = -part.x * sin + part.z * cos;
        modelMatrix(model, a.x + ox, a.y + part.y, a.z + oz, a.yaw, 0, part.sx, part.sy, part.sz);
        drawCube(model, part.color, 0, 1);
      }
    }

    // Star shards: a spinning cube with an additive halo.
    for (const shard of frame.shards) {
      if (shard.taken) continue;
      const bob = Math.sin(frame.time * 1.7 + shard.phase) * 0.18;
      const spin = frame.time * 1.15 + shard.phase;
      modelMatrix(model, shard.x, shard.y + bob, shard.z, spin, 0.42, 0.42, 0.42, 0.42);
      drawCube(model, [0.55, 0.95, 1.0], 1, 1);
      modelMatrix(model, shard.x, shard.y + bob, shard.z, -spin * 0.7, 0.9, 0.92, 0.92, 0.92);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      drawCube(model, [0.30, 0.85, 1.0], 1, 0.13);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // Dust and sparks from mined, placed and crumbling blocks.
    if (frame.particles.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      for (const p of frame.particles) {
        const fade = Math.max(0, Math.min(1, p.life / p.maxLife));
        modelMatrix(model, p.x, p.y, p.z, p.spin, p.spin * 0.5, p.size, p.size, p.size);
        drawCube(model, p.color, 0.4, fade * 0.85);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(skyProgram);
  }

  return { draw, uploadMesh, resize, gl };
}
