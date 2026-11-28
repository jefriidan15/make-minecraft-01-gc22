// Column-major 4×4 matrices, the handful the game needs: a perspective lens, a camera that can
// look with any up vector (gravity turns it over), and a model transform for the third-person body.

export function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** A view matrix from an eye, a look direction and an up vector (either way around). */
export function lookAt(eye, forward, up) {
  const f = normalize(forward);
  const s = normalize(cross(f, up));
  const u = cross(s, f);
  return new Float32Array([
    s[0], u[0], -f[0], 0,
    s[1], u[1], -f[1], 0,
    s[2], u[2], -f[2], 0,
    -dot(s, eye), -dot(u, eye), dot(f, eye), 1,
  ]);
}

/** Translation × rotation about Y × an optional half turn about X, for the little walking body. */
export function bodyModel(x, y, z, yaw, flipped) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const flip = flipped ? -1 : 1;
  // Column-major: X axis, Y axis, Z axis, translation. A half turn about X negates Y and Z.
  return new Float32Array([
    c, 0, -s, 0,
    0, flip, 0, 0,
    s * flip, 0, c * flip, 0,
    x, y, z, 1,
  ]);
}
