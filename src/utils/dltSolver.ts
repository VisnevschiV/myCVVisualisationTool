import type { Mat3, Vec3 } from './math3d';

export interface DltResult {
  Q: number[][];
  singularValues: number[];
  rank: number;
  zeroColumns: number[];
  M: number[][] | null; // 3x4
  K: Mat3 | null;
  R: Mat3 | null;
  T: Vec3 | null;
}

/**
 * Builds the exact 2n x 12 DLT matrix Q for Tsai's method (Slides 12-13).
 * Each 3D-2D pair (X,Y,Z) <-> (u,v) yields 2 linear rows:
 *   Row u: [ X, Y, Z, 1,  0, 0, 0, 0,  -uX, -uY, -uZ, -u ]
 *   Row v: [ 0, 0, 0, 0,  X, Y, Z, 1,  -vX, -vY, -vZ, -v ]
 */
export function buildDltMatrixQ(points3D: Vec3[], points2D: { u: number; v: number }[]): number[][] {
  const Q: number[][] = [];
  for (let i = 0; i < points3D.length; i++) {
    const [X, Y, Z] = points3D[i];
    const { u, v } = points2D[i];
    Q.push([X, Y, Z, 1, 0, 0, 0, 0, -u * X, -u * Y, -u * Z, -u]);
    Q.push([0, 0, 0, 0, X, Y, Z, 1, -v * X, -v * Y, -v * Z, -v]);
  }
  return Q;
}

/**
 * Symmetric Jacobi eigendecomposition for a small symmetric n x n matrix A (here 12x12 Q^T Q).
 * Returns eigenvalues (descending) and corresponding unit eigenvectors.
 */
function jacobiEigenSymmetric(A_in: number[][]): { values: number[]; vectors: number[][] } {
  const n = A_in.length;
  const A = A_in.map((r) => [...r]);
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)),
  );

  const maxSweeps = 80;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = A[p][q];
        if (Math.abs(apq) > maxOff) maxOff = Math.abs(apq);
        if (Math.abs(apq) < 1e-13) continue;

        const diff = A[q][q] - A[p][p];
        let t: number;
        if (Math.abs(apq) < Math.abs(diff) * 1e-18) {
          t = apq / diff;
        } else {
          const phi = diff / (2 * apq);
          t = 1 / (Math.abs(phi) + Math.sqrt(phi * phi + 1));
          if (phi < 0) t = -t;
        }
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        const tau = s / (1 + c);

        A[p][p] -= t * apq;
        A[q][q] += t * apq;
        A[p][q] = 0;
        A[q][p] = 0;

        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = A[r][p];
          const arq = A[r][q];
          A[r][p] = arp - s * (arq + tau * arp);
          A[p][r] = A[r][p];
          A[r][q] = arq + s * (arp - tau * arq);
          A[q][r] = A[r][q];
        }
        for (let r = 0; r < n; r++) {
          const vrp = V[r][p];
          const vrq = V[r][q];
          V[r][p] = vrp - s * (vrq + tau * vrp);
          V[r][q] = vrq + s * (vrp - tau * vrq);
        }
      }
    }
    if (maxOff < 1e-12) break;
  }

  const pairs = Array.from({ length: n }, (_, i) => ({
    val: Math.max(0, A[i][i]),
    vec: V.map((row) => row[i]),
  }));
  pairs.sort((a, b) => b.val - a.val);

  return {
    values: pairs.map((p) => p.val),
    vectors: pairs.map((p) => p.vec),
  };
}

/**
 * 3x3 RQ Factorization: decomposes A (3x3) into K (upper triangular, positive diag, K[2][2]=1) and R (orthonormal).
 */
function rqDecompose3x3(A: Mat3): { K: Mat3; R: Mat3; scale: number } {
  // Reverse rows and columns via P: B = (P * A)^T
  const B: Mat3 = [
    [A[2][2], A[1][2], A[0][2]],
    [A[2][1], A[1][1], A[0][1]],
    [A[2][0], A[1][0], A[0][0]],
  ];

  // Gram-Schmidt QR of B = Q_qr * R_qr (working on columns of B)
  const col = (M: Mat3, j: number): Vec3 => [M[0][j], M[1][j], M[2][j]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] - b[0] * s, a[1] - b[1] * s, a[2] - b[2] * s];
  const norm = (a: Vec3) => Math.hypot(a[0], a[1], a[2]) || 1e-12;

  const qCols: Vec3[] = [];
  const Rqr: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];

  for (let j = 0; j < 3; j++) {
    let v = col(B, j);
    for (let i = 0; i < j; i++) {
      const r_ij = dot(qCols[i], v);
      Rqr[i][j] = r_ij;
      v = sub(v, qCols[i], r_ij);
    }
    const r_jj = norm(v);
    Rqr[j][j] = r_jj;
    qCols.push([v[0] / r_jj, v[1] / r_jj, v[2] / r_jj]);
  }

  // K_raw = P * Rqr^T * P (upper triangular)
  const K: Mat3 = [
    [Rqr[2][2], Rqr[1][2], Rqr[0][2]],
    [0, Rqr[1][1], Rqr[0][1]],
    [0, 0, Rqr[0][0]],
  ];

  // R_raw = P * Qqr^T (orthonormal)
  // Row 0 of R_raw = col 2 of Qqr, Row 1 = col 1, Row 2 = col 0 (reversed entries)
  const R: Mat3 = [
    [qCols[2][2], qCols[2][1], qCols[2][0]],
    [qCols[1][2], qCols[1][1], qCols[1][0]],
    [qCols[0][2], qCols[0][1], qCols[0][0]],
  ];

  // Enforce positive diagonal on K
  for (let i = 0; i < 3; i++) {
    if (K[i][i] < 0) {
      for (let r = 0; r < 3; r++) K[r][i] = -K[r][i];
      for (let c = 0; c < 3; c++) R[i][c] = -R[i][c];
    }
  }

  // Normalize K so K[2][2] = 1
  const scale = K[2][2] || 1;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      K[r][c] /= scale;
    }
  }
  // Clean tiny numeric noise in lower triangle
  K[1][0] = 0;
  K[2][0] = 0;
  K[2][1] = 0;
  K[2][2] = 1;

  return { K, R, scale };
}

/**
 * Full numerical Tsai DLT solver: builds Q, runs SVD (via Q^T Q), computes true rank & zero columns,
 * and if rank >= 11, runs RQ factorization to recover K, R, T!
 */
export function solveDltTsai(points3D: Vec3[], points2D: { u: number; v: number }[]): DltResult {
  const Q = buildDltMatrixQ(points3D, points2D);
  const rows = Q.length;

  // Detect columns that are completely zero (e.g., X_w = 0 for all points -> cols 0, 4, 8 are zero!)
  const zeroColumns: number[] = [];
  for (let c = 0; c < 12; c++) {
    let colNormSq = 0;
    for (let r = 0; r < rows; r++) colNormSq += Q[r][c] * Q[r][c];
    if (colNormSq < 1e-10) zeroColumns.push(c);
  }

  if (rows === 0) {
    return { Q, singularValues: Array(12).fill(0), rank: 0, zeroColumns, M: null, K: null, R: null, T: null };
  }

  // Build normalized Q_scaled for numerical conditioning (scale pixels by 1/500 so condition number is crisp)
  // Actually let's normalize u, v by S = 500 during SVD, then un-normalize M!
  const S = 500;
  const Qn: number[][] = [];
  for (let i = 0; i < points3D.length; i++) {
    const [X, Y, Z] = points3D[i];
    const u = points2D[i].u / S;
    const v = points2D[i].v / S;
    Qn.push([X, Y, Z, 1, 0, 0, 0, 0, -u * X, -u * Y, -u * Z, -u]);
    Qn.push([0, 0, 0, 0, X, Y, Z, 1, -v * X, -v * Y, -v * Z, -v]);
  }

  // Compute 12x12 QtQ = Qn^T * Qn
  const QtQ: number[][] = Array.from({ length: 12 }, () => Array(12).fill(0));
  for (let r = 0; r < Qn.length; r++) {
    for (let i = 0; i < 12; i++) {
      const qri = Qn[r][i];
      if (qri === 0) continue;
      for (let j = i; j < 12; j++) {
        QtQ[i][j] += qri * Qn[r][j];
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < i; j++) QtQ[i][j] = QtQ[j][i];
  }

  const { values, vectors } = jacobiEigenSymmetric(QtQ);
  const singularValues = values.map((v) => Math.sqrt(Math.max(0, v)));
  const maxSigma = singularValues[0] || 1;
  const rank = singularValues.filter((s) => s > maxSigma * 1e-4).length;

  if (rank < 11) {
    return { Q, singularValues, rank, zeroColumns, M: null, K: null, R: null, T: null };
  }

  // Smallest right singular vector = vectors[11]
  const mVec = vectors[11];
  // Undo pixel scaling S on rows 1 and 2 of M: M_true = diag(S, S, 1) * M_norm
  const M: number[][] = [
    [mVec[0] * S, mVec[1] * S, mVec[2] * S, mVec[3] * S],
    [mVec[4] * S, mVec[5] * S, mVec[6] * S, mVec[7] * S],
    [mVec[8], mVec[9], mVec[10], mVec[11]],
  ];

  // Ensure det(M_3x3) > 0 so R has det = +1
  const A: Mat3 = [
    [M[0][0], M[0][1], M[0][2]],
    [M[1][0], M[1][1], M[1][2]],
    [M[2][0], M[2][1], M[2][2]],
  ];
  const detA =
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);

  if (detA < 0) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) M[r][c] = -M[r][c];
      for (let c = 0; c < 3; c++) A[r][c] = -A[r][c];
    }
  }

  const { K, R, scale } = rqDecompose3x3(A);

  // Recover T = K^-1 * (m4 / scale)
  const m4: Vec3 = [M[0][3] / scale, M[1][3] / scale, M[2][3] / scale];
  const tz = m4[2];
  const ty = (m4[1] - K[1][2] * tz) / (K[1][1] || 1);
  const tx = (m4[0] - K[0][1] * ty - K[0][2] * tz) / (K[0][0] || 1);
  const T: Vec3 = [tx, ty, tz];

  return { Q, singularValues, rank, zeroColumns, M, K, R, T };
}
