export type Vec3 = [number, number, number];
export type Mat3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function cleanZero(n: number, eps = 1e-4): number {
  return Math.abs(n) < eps ? 0 : n;
}

export function fmt(n: number, decimals = 2): string {
  const c = cleanZero(n, Math.pow(10, -(decimals + 2)));
  return c.toFixed(decimals);
}

export function mat3Identity(): Mat3 {
  return [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
}


export function rotX(deg: number): Mat3 {
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [
    [1, 0, 0],
    [0, c, -s],
    [0, s, c],
  ];
}

export function rotY(deg: number): Mat3 {
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [
    [c, 0, s],
    [0, 1, 0],
    [-s, 0, c],
  ];
}

export function rotZ(deg: number): Mat3 {
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [
    [c, -s, 0],
    [s, c, 0],
    [0, 0, 1],
  ];
}

export function mat3Mul(A: Mat3, B: Mat3): Mat3 {
  const out: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return out;
}

export function mat3Transpose(A: Mat3): Mat3 {
  return [
    [A[0][0], A[1][0], A[2][0]],
    [A[0][1], A[1][1], A[2][1]],
    [A[0][2], A[1][2], A[2][2]],
  ];
}

export function mat3Vec(A: Mat3, v: Vec3): Vec3 {
  return [
    A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2],
    A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2],
    A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2],
  ];
}

export function mat3Col(A: Mat3, col: 0 | 1 | 2): Vec3 {
  return [A[0][col], A[1][col], A[2][col]];
}

export function mat3Row(A: Mat3, row: 0 | 1 | 2): Vec3 {
  return [A[row][0], A[row][1], A[row][2]];
}

export function mat3Det(A: Mat3): number {
  return (
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0])
  );
}

/** Intrinsic Z-Y-X (Yaw around Z, Pitch around Y, Roll around X): R = Rz(yaw) * Ry(pitch) * Rx(roll) */
export function eulerZYXToMat3(rollDeg: number, pitchDeg: number, yawDeg: number): Mat3 {
  return mat3Mul(mat3Mul(rotZ(yawDeg), rotY(pitchDeg)), rotX(rollDeg));
}

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vecSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vecScale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vecLen(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function vecNorm(a: Vec3): Vec3 {
  const l = vecLen(a);
  if (l < 1e-9) return [0, 0, 0];
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function angleBetweenDeg(a: Vec3, b: Vec3): number {
  const la = vecLen(a);
  const lb = vecLen(b);
  if (la < 1e-9 || lb < 1e-9) return 0;
  const cos = Math.max(-1, Math.min(1, vecDot(a, b) / (la * lb)));
  return Math.acos(cos) * RAD2DEG;
}

export function mat3ToLatex(M: Mat3, decimals = 2): string {
  const rows = M.map((row) => row.map((v) => fmt(v, decimals)).join(' & ')).join(' \\\\ ');
  return `\\begin{bmatrix} ${rows} \\end{bmatrix}`;
}

export function vec3ToLatex(v: Vec3, decimals = 2): string {
  return `\\begin{bmatrix} ${fmt(v[0], decimals)} \\\\ ${fmt(v[1], decimals)} \\\\ ${fmt(v[2], decimals)} \\end{bmatrix}`;
}

export interface OrbitCamera {
  azimuth: number;   // radians around Z-up global reference
  elevation: number; // radians above XY plane
  distance: number;
  target: Vec3;
  fovDeg: number;
}

export interface Projected2D {
  x: number;
  y: number;
  depth: number;
  visible: boolean;
}

/**
 * Projects a 3D point in the global scene space (Z-up display frame) onto 2D canvas coordinates.
 */
export function projectOrbit(
  point: Vec3,
  cam: OrbitCamera,
  width: number,
  height: number,
): Projected2D {
  const cx = cam.target[0] + cam.distance * Math.cos(cam.elevation) * Math.cos(cam.azimuth);
  const cy = cam.target[1] + cam.distance * Math.cos(cam.elevation) * Math.sin(cam.azimuth);
  const cz = cam.target[2] + cam.distance * Math.sin(cam.elevation);
  const eye: Vec3 = [cx, cy, cz];

  const forward = vecNorm(vecSub(cam.target, eye));
  const worldUp: Vec3 = [0, 0, 1];
  const right = vecNorm(vecCross(forward, worldUp));
  const up = vecCross(right, forward);

  const rel = vecSub(point, eye);
  const vx = vecDot(rel, right);
  const vy = vecDot(rel, up);
  const vz = vecDot(rel, forward);

  if (vz <= 0.1) {
    return { x: 0, y: 0, depth: vz, visible: false };
  }

  const f = (Math.min(width, height) * 0.5) / Math.tan((cam.fovDeg * DEG2RAD) / 2);
  const sx = width * 0.5 + (vx / vz) * f;
  const sy = height * 0.5 - (vy / vz) * f;
  return { x: sx, y: sy, depth: vz, visible: true };
}

/** Draw a crisp 2D/3D projected arrow on HTML Canvas */
export function drawCanvasArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2.5,
  headSize = 9,
  dashed = false,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([5, 4]);

  const stopX = x2 - Math.cos(angle) * (headSize * 0.6);
  const stopY = y2 - Math.sin(angle) * (headSize * 0.6);

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(stopX, stopY);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headSize * Math.cos(angle - Math.PI / 6.5),
    y2 - headSize * Math.sin(angle - Math.PI / 6.5),
  );
  ctx.lineTo(
    x2 - headSize * Math.cos(angle + Math.PI / 6.5),
    y2 - headSize * Math.sin(angle + Math.PI / 6.5),
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
