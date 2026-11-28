// Raw WebGL, no library. Four small programs: the sky (a full-screen ray gradient with a sun),
// tiny star points, the voxel chunks (textured, baked light, distance fog), and flat colour for
// the third-person body, the aimed-block outline and points for dust and shard sparkle.
import { COLORS, WORLD } from './config.js';
import { buildChunkMesh } from './mesher.js';
import { buildAtlas } from './textures.js';
import { lookAt, perspective, bodyModel } from './matrix.js';

const SKY_VERT = `
attribute vec2 aClip;
uniform vec3 uFwd;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTan;
uniform float uAspect;
varying vec3 vDir;
void main() {
  vDir = normalize(uFwd + uRight * (aClip.x * uTan * uAspect) + uUp * (aClip.y * uTan));
  gl_Position = vec4(aClip, 1.0, 1.0);
}`;

const SKY_FRAG = `
precision highp float;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 low = vec3(0.155, 0.205, 0.395);
  vec3 horizon = vec3(0.88, 0.72, 0.60);
  vec3 mid = vec3(0.225, 0.415, 0.680);
  vec3 top = vec3(0.045, 0.080, 0.230);
  vec3 col = mix(low, horizon, smoothstep(0.30, 0.487, h));
  col = mix(col, mid, smoothstep(0.492, 0.585, h));
  col = mix(col, top, smoothstep(0.60, 1.0, h));
  vec3 sunDir = normalize(vec3(-0.42, 0.30, -0.86));
  float sun = max(dot(d, sunDir), 0.0);
  col += vec3(1.0, 0.86, 0.64) * pow(sun, 2600.0) * 2.0;
  col += vec3(1.0, 0.62, 0.36) * pow(sun, 60.0) * 0.14;
  col += vec3(0.35, 0.55, 0.85) * pow(max(d.y, 0.0), 2.0) * 0.05;
  // Ordered 4×4 dither: breaks up banding in the gradient without spraying per-pixel noise.
  vec2 cell = floor(gl_FragCoord.xy);
  float dither = (mod(cell.x * 3.0 + cell.y * 5.0, 4.0) / 3.0 - 0.5) / 255.0;
  gl_FragColor = vec4(col + dither, 1.0);
}`;

const CHUNK_VERT = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aLight;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uCam;
varying vec2 vUV;
varying float vLight;
varying float vFog;
void main() {
  vUV = aUV;
  vLight = aLight;
  vFog = clamp((distance(aPos, uCam) - 52.0) / 96.0, 0.0, 1.0);
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const CHUNK_FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uFog;
varying vec2 vUV;
varying float vLight;
varying float vFog;
void main() {
  vec3 col = texture2D(uTex, vUV).rgb * vLight;
  col = mix(col, uFog, vFog * vFog * 0.92);
  gl_FragColor = vec4(col, 1.0);
}`;

const POINT_VERT = `
attribute vec3 aPos;
attribute float aSize;
attribute vec4 aColor;
uniform mat4 uProj;
uniform mat4 uView;
varying vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = uProj * uView * vec4(aPos, 1.0);
  gl_PointSize = aSize;
}`;

const POINT_FRAG = `
precision mediump float;
varying vec4 vColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.12, r) * vColor.a;
  gl_FragColor = vec4(vColor.rgb, a);
}`;

const FLAT_VERT = `
attribute vec3 aPos;
attribute vec3 aColor;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
}`;

const FLAT_FRAG = `
precision mediump float;
uniform vec3 uColor;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor * uColor, 1.0);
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

function program(gl, vsSource, fsSource, attributes) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vsSource));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(prog)}`);
  const attrib = {};
  for (const name of attributes) attrib[name] = gl.getAttribLocation(prog, name);
  return { prog, attrib };
}

function boxVertices(boxes) {
  const out = [];
  const faces = [
    { n: [0, 1, 0], shade: 1.0, corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
    { n: [0, -1, 0], shade: 0.5, corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
    { n: [1, 0, 0], shade: 0.84, corners: [[1, 0, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0]] },
    { n: [-1, 0, 0], shade: 0.72, corners: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] },
    { n: [0, 0, 1], shade: 0.94, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], shade: 0.78, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];
  for (const box of boxes) {
    const [min, max, color] = box;
    for (const face of faces) {
      const tri = [0, 1, 2, 0, 2, 3];
      for (const i of tri) {
        const c = face.corners[i];
        out.push(
          min[0] + (max[0] - min[0]) * c[0],
          min[1] + (max[1] - min[1]) * c[1],
          min[2] + (max[2] - min[2]) * c[2],
          color[0] * face.shade,
          color[1] * face.shade,
          color[2] * face.shade,
        );
      }
    }
  }
  return new Float32Array(out);
}

/** The explorer: boots, coat, scarf, pack and a bright visor. Built from boxes, no model file. */
function avatarVertices() {
  const teal = [0.16, 0.5, 0.52];
  const coat = [0.94, 0.5, 0.24];
  const coatDark = [0.76, 0.36, 0.18];
  const skin = [0.93, 0.81, 0.68];
  const pack = [0.52, 0.34, 0.74];
  const visor = [0.35, 0.98, 0.95];
  const gold = [1.0, 0.84, 0.42];
  return boxVertices([
    [[-0.2, -0.88, -0.13], [-0.02, -0.2, 0.13], teal],
    [[0.02, -0.88, -0.13], [0.2, -0.2, 0.13], teal],
    [[-0.24, -0.24, -0.16], [0.24, 0.36, 0.16], coat],
    [[-0.25, 0.28, -0.17], [0.25, 0.4, 0.17], coatDark],
    [[-0.08, 0.34, -0.19], [0.08, 0.44, 0.0], gold],
    [[-0.34, -0.16, -0.1], [-0.24, 0.34, 0.1], coatDark],
    [[0.24, -0.16, -0.1], [0.34, 0.34, 0.1], coatDark],
    [[-0.19, 0.44, -0.18], [0.19, 0.82, 0.18], skin],
    [[-0.15, 0.56, -0.19], [0.15, 0.68, -0.16], visor],
    [[-0.16, -0.06, 0.16], [0.16, 0.34, 0.3], pack],
    [[-0.05, 0.04, 0.29], [0.05, 0.2, 0.33], gold],
  ]);
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    antialias: true, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: true,
  });
  if (!gl) throw new Error('WebGL is not available in this browser');

  const sky = program(gl, SKY_VERT, SKY_FRAG, ['aClip']);
  const chunk = program(gl, CHUNK_VERT, CHUNK_FRAG, ['aPos', 'aUV', 'aLight']);
  const point = program(gl, POINT_VERT, POINT_FRAG, ['aPos', 'aSize', 'aColor']);
  const flat = program(gl, FLAT_VERT, FLAT_FRAG, ['aPos', 'aColor']);

  const u = {
    skyFwd: gl.getUniformLocation(sky.prog, 'uFwd'),
    skyRight: gl.getUniformLocation(sky.prog, 'uRight'),
    skyUp: gl.getUniformLocation(sky.prog, 'uUp'),
    skyTan: gl.getUniformLocation(sky.prog, 'uTan'),
    skyAspect: gl.getUniformLocation(sky.prog, 'uAspect'),
    chunkProj: gl.getUniformLocation(chunk.prog, 'uProj'),
    chunkView: gl.getUniformLocation(chunk.prog, 'uView'),
    chunkCam: gl.getUniformLocation(chunk.prog, 'uCam'),
    chunkFog: gl.getUniformLocation(chunk.prog, 'uFog'),
    chunkTex: gl.getUniformLocation(chunk.prog, 'uTex'),
    pointProj: gl.getUniformLocation(point.prog, 'uProj'),
    pointView: gl.getUniformLocation(point.prog, 'uView'),
    flatProj: gl.getUniformLocation(flat.prog, 'uProj'),
    flatView: gl.getUniformLocation(flat.prog, 'uView'),
    flatModel: gl.getUniformLocation(flat.prog, 'uModel'),
    flatColor: gl.getUniformLocation(flat.prog, 'uColor'),
  };

  // Full-screen triangle pair for the sky.
  const skyQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  // Atlas texture.
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // Stars: tiny points on a dome, never quads.
  const starData = [];
  let starSeed = 1234567;
  const rand = () => {
    starSeed = (starSeed * 1103515245 + 12345) & 0x7fffffff;
    return starSeed / 0x7fffffff;
  };
  for (let i = 0; i < 950; i += 1) {
    const theta = rand() * Math.PI * 2;
    const y = Math.pow(rand(), 0.55) * 0.98 - 0.02;
    const r = Math.sqrt(1 - y * y);
    const dist = 430;
    const cx = 48;
    const cy = 44;
    const cz = 48;
    const warm = rand();
    const size = 1 + rand() * 1.6;
    const alpha = 0.35 + rand() * 0.65;
    starData.push(
      cx + Math.cos(theta) * r * dist,
      cy + y * dist,
      cz + Math.sin(theta) * r * dist,
      size,
      warm > 0.82 ? 1.0 : 0.82,
      warm > 0.82 ? 0.86 : 0.92,
      warm > 0.82 ? 0.66 : 1.0,
      alpha,
    );
  }
  const starBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(starData), gl.STATIC_DRAW);

  const pointBuffer = gl.createBuffer();
  const flatBuffer = gl.createBuffer();
  const avatarData = avatarVertices();
  const avatarBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, avatarBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, avatarData, gl.STATIC_DRAW);

  const outlineData = new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1,
    0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1,
    1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1,
  ]);
  const outlineBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, outlineData, gl.STATIC_DRAW);

  const meshes = new Map();
  let meshed = false;
  let width = 1;
  let height = 1;
  let aspect = 1;

  function setSize(w, h) {
    width = Math.max(1, Math.floor(w));
    height = Math.max(1, Math.floor(h));
    canvas.width = width;
    canvas.height = height;
    aspect = width / height;
    gl.viewport(0, 0, width, height);
  }

  function uploadChunk(key) {
    const [cx, cy, cz] = key.split(',').map(Number);
    const data = buildChunkMesh(worldRef, cx, cy, cz);
    let entry = meshes.get(key);
    if (!entry) {
      entry = { buffer: gl.createBuffer(), count: 0 };
      meshes.set(key, entry);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    entry.count = data.length / 6;
  }

  let worldRef = null;

  function syncMeshes(world) {
    worldRef = world;
    if (!meshed) {
      for (const key of world.allChunks()) uploadChunk(key);
      meshed = true;
      return;
    }
    for (const key of world.takeDirty()) uploadChunk(key);
  }

  function resetWorld(world) {
    worldRef = world;
    meshed = false;
    for (const [key, entry] of meshes) {
      gl.deleteBuffer(entry.buffer);
      meshes.delete(key);
    }
    syncMeshes(world);
  }

  function bindPoints(buffer, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const stride = 8 * 4;
    gl.enableVertexAttribArray(point.attrib.aPos);
    gl.vertexAttribPointer(point.attrib.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(point.attrib.aSize);
    gl.vertexAttribPointer(point.attrib.aSize, 1, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(point.attrib.aColor);
    gl.vertexAttribPointer(point.attrib.aColor, 4, gl.FLOAT, false, stride, 16);
  }

  function packPoints(list) {
    const out = new Float32Array(list.length * 8);
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      out[i * 8] = p.x;
      out[i * 8 + 1] = p.y;
      out[i * 8 + 2] = p.z;
      out[i * 8 + 3] = p.size;
      out[i * 8 + 4] = p.color[0];
      out[i * 8 + 5] = p.color[1];
      out[i * 8 + 6] = p.color[2];
      out[i * 8 + 7] = p.alpha;
    }
    return out;
  }

  function basis(camera) {
    const f = camera.forward;
    const len = Math.hypot(f[0], f[1], f[2]) || 1;
    const fwd = [f[0] / len, f[1] / len, f[2] / len];
    let right = [
      fwd[1] * camera.up[2] - fwd[2] * camera.up[1],
      fwd[2] * camera.up[0] - fwd[0] * camera.up[2],
      fwd[0] * camera.up[1] - fwd[1] * camera.up[0],
    ];
    const rl = Math.hypot(right[0], right[1], right[2]) || 1;
    right = [right[0] / rl, right[1] / rl, right[2] / rl];
    const up = [
      right[1] * fwd[2] - right[2] * fwd[1],
      right[2] * fwd[0] - right[0] * fwd[2],
      right[0] * fwd[1] - right[1] * fwd[0],
    ];
    return { fwd, right, up };
  }

  function draw(scene) {
    const { world, camera, particles, sparkles, avatar, highlight, time } = scene;
    syncMeshes(world);
    const { fwd, right, up } = basis(camera);
    const proj = perspective(camera.fov, aspect, 0.08, 900);
    const view = lookAt(camera.eye, fwd, up);
    const horizon = COLORS.fog;

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.clearColor(COLORS.deep[0] / 255, COLORS.deep[1] / 255, COLORS.deep[2] / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky.
    gl.useProgram(sky.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
    gl.enableVertexAttribArray(sky.attrib.aClip);
    gl.vertexAttribPointer(sky.attrib.aClip, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3f(u.skyFwd, fwd[0], fwd[1], fwd[2]);
    gl.uniform3f(u.skyRight, right[0], right[1], right[2]);
    gl.uniform3f(u.skyUp, up[0], up[1], up[2]);
    gl.uniform1f(u.skyTan, Math.tan(camera.fov / 2));
    gl.uniform1f(u.skyAspect, aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Stars: one- and two-pixel points of light.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(point.prog);
    gl.uniformMatrix4fv(u.pointProj, false, proj);
    gl.uniformMatrix4fv(u.pointView, false, view);
    bindPoints(starBuffer, null);
    gl.drawArrays(gl.POINTS, 0, starData.length / 8);

    // World.
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.useProgram(chunk.prog);
    gl.uniformMatrix4fv(u.chunkProj, false, proj);
    gl.uniformMatrix4fv(u.chunkView, false, view);
    gl.uniform3f(u.chunkCam, camera.eye[0], camera.eye[1], camera.eye[2]);
    gl.uniform3f(u.chunkFog, horizon[0] / 255, horizon[1] / 255, horizon[2] / 255);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(u.chunkTex, 0);
    for (const entry of meshes.values()) {
      if (!entry.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
      gl.enableVertexAttribArray(chunk.attrib.aPos);
      gl.vertexAttribPointer(chunk.attrib.aPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(chunk.attrib.aUV);
      gl.vertexAttribPointer(chunk.attrib.aUV, 2, gl.FLOAT, false, 24, 12);
      gl.enableVertexAttribArray(chunk.attrib.aLight);
      gl.vertexAttribPointer(chunk.attrib.aLight, 1, gl.FLOAT, false, 24, 20);
      gl.drawArrays(gl.TRIANGLES, 0, entry.count);
    }

    // Third-person body and the aimed-block outline.
    gl.useProgram(flat.prog);
    gl.uniformMatrix4fv(u.flatProj, false, proj);
    gl.uniformMatrix4fv(u.flatView, false, view);
    if (avatar && avatar.show) {
      gl.uniformMatrix4fv(u.flatModel, false, bodyModel(avatar.x, avatar.y, avatar.z, avatar.yaw, avatar.flipped));
      gl.uniform3f(u.flatColor, 1, 1, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, avatarBuffer);
      gl.enableVertexAttribArray(flat.attrib.aPos);
      gl.vertexAttribPointer(flat.attrib.aPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(flat.attrib.aColor);
      gl.vertexAttribPointer(flat.attrib.aColor, 3, gl.FLOAT, false, 24, 12);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.DEPTH_TEST);
      gl.drawArrays(gl.TRIANGLES, 0, avatarData.length / 6);
    }
    if (highlight) {
      const pulse = 0.55 + 0.25 * Math.sin(time * 6);
      gl.uniformMatrix4fv(u.flatModel, false, bodyModel(highlight.x - 0.004, highlight.y - 0.004, highlight.z - 0.004, 0, false));
      gl.uniform3f(u.flatColor, pulse, pulse * 1.05, pulse * 1.1);
      gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuffer);
      gl.enableVertexAttribArray(flat.attrib.aPos);
      gl.vertexAttribPointer(flat.attrib.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.disableVertexAttribArray(flat.attrib.aColor);
      gl.vertexAttrib3f(flat.attrib.aColor, 1, 1, 1);
      gl.drawArrays(gl.LINES, 0, 24);
    }

    // Dust: soft alpha points that fall with the local gravity.
    gl.useProgram(point.prog);
    gl.uniformMatrix4fv(u.pointProj, false, proj);
    gl.uniformMatrix4fv(u.pointView, false, view);
    if (particles.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      bindPoints(pointBuffer, packPoints(particles));
      gl.drawArrays(gl.POINTS, 0, particles.length);
    }
    if (sparkles.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      bindPoints(pointBuffer, packPoints(sparkles));
      gl.drawArrays(gl.POINTS, 0, sparkles.length);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }

  return {
    gl,
    setSize,
    draw,
    resetWorld,
    get size() { return { width, height, aspect }; },
  };
}
