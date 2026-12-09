import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Compass,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import {
  ExpandableDerivation,
  WorkedExampleBox,
} from '../../components/NotebookPrimitives';

type HarrisTab = 'ellipse_m' | 'detector_invariance';
type RegionPreset = 'flat' | 'edge' | 'corner' | 'elongated';
type DetectorCriterion = 'harris' | 'shitomasi';

// ============================================================================
// Synthetic 11x11 Patch Generator for Moravec + Structure Tensor M (Slides 35-46)
// ============================================================================
const PSIZE = 13;

function buildPatch(preset: RegionPreset, rotDeg: number): number[][] {
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const mid = (PSIZE - 1) / 2;
  const patch: number[][] = [];
  for (let y = 0; y < PSIZE; y++) {
    const row: number[] = [];
    for (let x = 0; x < PSIZE; x++) {
      const dx = x - mid;
      const dy = y - mid;
      // Rotate into patch-local frame
      const u = dx * c + dy * s;
      const v = -dx * s + dy * c;
      let val = 10;
      if (preset === 'flat') {
        val = 30;
      } else if (preset === 'edge') {
        // Smooth 1-px transition for clean numerical derivatives
        val = 10 + 90 / (1 + Math.exp(v * 2.5));
      } else if (preset === 'corner') {
        // 90-degree dark corner in bottom-right quadrant (like Slide 41!)
        const sx = 1 / (1 + Math.exp(-u * 2.5));
        const sy = 1 / (1 + Math.exp(-v * 2.5));
        val = 100 - 90 * sx * sy;
      } else {
        // Elongated / acute wedge (between edge and corner — lets Harris k slider decide!)
        const sx = 1 / (1 + Math.exp(-(u + 1.4) * 2.2));
        const sy = 1 / (1 + Math.exp(-(v * 2.4 + u * 0.45) * 1.5));
        val = 100 - 90 * sx * sy;
      }
      row.push(val);
    }
    patch.push(row);
  }
  return patch;
}

function analyzeStructureTensor(patch: number[][], harrisK: number) {
  let m11 = 0;
  let m12 = 0;
  let m22 = 0;
  // Sum over interior window (radius 4 around center = 9x9 window) with Gaussian weighting for clean rotation invariance!
  const mid = (PSIZE - 1) / 2;
  const sig = 2.6;
  for (let y = 2; y < PSIZE - 2; y++) {
    for (let x = 2; x < PSIZE - 2; x++) {
      const ix = (patch[y][x + 1] - patch[y][x - 1]) * 0.5;
      const iy = (patch[y + 1][x] - patch[y - 1][x]) * 0.5;
      const dx = x - mid;
      const dy = y - mid;
      const w = Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig));
      m11 += w * ix * ix;
      m12 += w * ix * iy;
      m22 += w * iy * iy;
    }
  }
  // Scale to tidy textbook numbers (0..100 scale)
  const scale = 1 / 140;
  m11 *= scale;
  m12 *= scale;
  m22 *= scale;

  const trace = m11 + m22;
  const det = m11 * m22 - m12 * m12;
  const disc = Math.sqrt(Math.max(0, 4 * m12 * m12 + (m11 - m22) * (m11 - m22)));
  const l1 = 0.5 * (trace + disc); // lambda_max
  const l2 = Math.max(0, 0.5 * (trace - disc)); // lambda_min

  // Angle of eigenvector for lambda_max (direction of quickest SSD change!)
  const eigAngleRad = 0.5 * Math.atan2(2 * m12, m11 - m22);
  const rHarris = det - harrisK * trace * trace;
  const rShiTomasi = Math.min(l1, l2);

  return { m11, m12, m22, trace, det, l1, l2, eigAngleRad, rHarris, rShiTomasi };
}

// ============================================================================
// Live 2D 6-Step Harris & Shi-Tomasi Detector Engine (Slides 47–58)
// ============================================================================
const CW = 112;
const CH = 84;

function buildCornerScene(rotDeg: number, alpha: number, beta: number): Float32Array {
  const img = new Float32Array(CW * CH);
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const cx = CW / 2;
  const cy = CH / 2;

  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      // Transform into rotated scene coordinates
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * c + dy * s;
      const v = -dx * s + dy * c;

      let val = 178; // light wall background

      // Checkerboard patch on left (like Slide 53!)
      if (u >= -42 && u <= -6 && v >= -24 && v <= 24) {
        const bx = Math.floor((u + 42) / 12);
        const by = Math.floor((v + 24) / 12);
        val = (bx + by) % 2 === 0 ? 32 : 230;
      }

      // Street-sign rectangle + inner arrow box on right (like Slide 47!)
      if (u >= 6 && u <= 40 && v >= -22 && v <= 2) {
        val = 36;
        if (u >= 11 && u <= 35 && v >= -17 && v <= -3) {
          val = 235;
        }
      }

      // L-shaped building corner at bottom-right
      if (
        (u >= 10 && u <= 38 && v >= 10 && v <= 26) &&
        !(u >= 22 && v >= 16)
      ) {
        val = 48;
      }

      img[y * CW + x] = Math.max(0, Math.min(255, alpha * val + beta));
    }
  }
  return img;
}

function runHarrisAndShiTomasi(
  src: Float32Array,
  harrisK: number,
  useGaussWindow: boolean,
  threshPct: number,
) {
  const N = CW * CH;
  const ix = new Float32Array(N);
  const iy = new Float32Array(N);

  // Step 1: Sobel derivatives Ix, Iy
  for (let y = 1; y < CH - 1; y++) {
    for (let x = 1; x < CW - 1; x++) {
      const gx =
        -src[(y - 1) * CW + (x - 1)] +
        src[(y - 1) * CW + (x + 1)] -
        2 * src[y * CW + (x - 1)] +
        2 * src[y * CW + (x + 1)] -
        src[(y + 1) * CW + (x - 1)] +
        src[(y + 1) * CW + (x + 1)];
      const gy =
        -src[(y - 1) * CW + (x - 1)] -
        2 * src[(y - 1) * CW + x] -
        src[(y - 1) * CW + (x + 1)] +
        src[(y + 1) * CW + (x - 1)] +
        2 * src[(y + 1) * CW + x] +
        src[(y + 1) * CW + (x + 1)];
      ix[y * CW + x] = gx * 0.25;
      iy[y * CW + x] = gy * 0.25;
    }
  }

  // Step 2 & 3: Convolve Ix^2, Iy^2, IxIy with 5x5 Box or Gaussian window
  const w1d = useGaussWindow ? [1, 4, 6, 4, 1].map((v) => v / 16) : [0.2, 0.2, 0.2, 0.2, 0.2];
  const sxx = new Float32Array(N);
  const syy = new Float32Array(N);
  const sxy = new Float32Array(N);

  for (let y = 2; y < CH - 2; y++) {
    for (let x = 2; x < CW - 2; x++) {
      let a = 0;
      let b = 0;
      let c = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const wy = w1d[dy + 2];
        for (let dx = -2; dx <= 2; dx++) {
          const w = wy * w1d[dx + 2];
          const k = (y + dy) * CW + (x + dx);
          a += w * ix[k] * ix[k];
          b += w * iy[k] * iy[k];
          c += w * ix[k] * iy[k];
        }
      }
      const idx = y * CW + x;
      sxx[idx] = a;
      syy[idx] = b;
      sxy[idx] = c;
    }
  }

  // Step 4: Harris R and Shi-Tomasi R
  const rHarris = new Float32Array(N);
  const rShi = new Float32Array(N);
  let maxH = 1e-6;
  let maxS = 1e-6;

  for (let i = 0; i < N; i++) {
    const m11 = sxx[i];
    const m22 = syy[i];
    const m12 = sxy[i];
    const tr = m11 + m22;
    const det = m11 * m22 - m12 * m12;
    const rh = Math.max(0, det - harrisK * tr * tr);
    const disc = Math.sqrt(Math.max(0, 4 * m12 * m12 + (m11 - m22) * (m11 - m22)));
    const lmin = Math.max(0, 0.5 * (tr - disc));
    rHarris[i] = rh;
    rShi[i] = lmin;
    if (rh > maxH) maxH = rh;
    if (lmin > maxS) maxS = lmin;
  }

  // Normalize 0..255 for display & relative thresholding
  const hNorm = new Float32Array(N);
  const sNorm = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    hNorm[i] = (rHarris[i] / maxH) * 255;
    sNorm[i] = (rShi[i] / maxS) * 255;
  }

  // Step 5 & 6: Threshold + 5x5 Local-Maxima NMS
  const extractCorners = (resp: Float32Array) => {
    const pts: { x: number; y: number; score: number }[] = [];
    const tVal = (threshPct / 100) * 255;
    for (let y = 4; y < CH - 4; y++) {
      for (let x = 4; x < CW - 4; x++) {
        const val = resp[y * CW + x];
        if (val < tVal) continue;
        let isMax = true;
        for (let dy = -2; dy <= 2 && isMax; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (resp[(y + dy) * CW + (x + dx)] > val) {
              isMax = false;
              break;
            }
          }
        }
        if (isMax) pts.push({ x, y, score: val });
      }
    }
    return pts;
  };

  return {
    hNorm,
    sNorm,
    hCorners: extractCorners(hNorm),
    sCorners: extractCorners(sNorm),
  };
}

function CornerMapCanvas({
  data,
  corners,
  title,
  sub,
  colormap = 'gray',
}: {
  data: Float32Array;
  corners?: { x: number; y: number }[];
  title: string;
  sub: string;
  colormap?: 'gray' | 'heat';
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(CW, CH);
    for (let i = 0; i < data.length; i++) {
      const v = Math.max(0, Math.min(255, Math.round(data[i])));
      if (colormap === 'heat') {
        // Blue -> Cyan -> Yellow heat map like Slides 48-50!
        const t = v / 255;
        img.data[i * 4] = Math.round(t > 0.4 ? Math.min(255, (t - 0.4) * 425) : 35);
        img.data[i * 4 + 1] = Math.round(t > 0.1 ? Math.min(255, t * 290) : 32);
        img.data[i * 4 + 2] = Math.round(t < 0.6 ? 180 : Math.max(30, (1 - t) * 420));
      } else {
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = v;
        img.data[i * 4 + 2] = v;
      }
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    if (corners && corners.length > 0) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.4;
      for (const pt of corners) {
        ctx.beginPath();
        ctx.moveTo(pt.x - 2.5, pt.y - 2.5);
        ctx.lineTo(pt.x + 2.5, pt.y + 2.5);
        ctx.moveTo(pt.x + 2.5, pt.y - 2.5);
        ctx.lineTo(pt.x - 2.5, pt.y + 2.5);
        ctx.stroke();
      }
    }
  }, [data, corners, colormap]);

  return (
    <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-2.5 space-y-1.5">
      <div className="text-xs font-extrabold text-stone-900">{title}</div>
      <canvas
        ref={ref}
        width={CW}
        height={CH}
        className="w-full h-auto rounded-lg border border-stone-300"
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="text-[10.5px] text-stone-600 leading-snug">{sub}</div>
    </div>
  );
}

export function HarrisCornerLab() {
  const [tab, setTab] = useState<HarrisTab>('ellipse_m');

  // --- Tab 1: Structure Tensor M, Ellipse & (lambda1, lambda2) Plane ---
  const [preset, setPreset] = useState<RegionPreset>('corner');
  const [patchRotDeg, setPatchRotDeg] = useState<number>(0);
  const [shiftDx, setShiftDx] = useState<number>(1.5);
  const [shiftDy, setShiftDy] = useState<number>(1.5);
  const [criterion, setCriterion] = useState<DetectorCriterion>('harris');
  const [harrisK, setHarrisK] = useState<number>(0.06);

  // --- Tab 2: Live 6-Step Detector + Invariance Lab ---
  const [sceneRot, setSceneRot] = useState<number>(0);
  const [sceneAlpha, setSceneAlpha] = useState<number>(1.0);
  const [sceneBeta, setSceneBeta] = useState<number>(0);
  const [useGaussWin, setUseGaussWin] = useState<boolean>(true);
  const [threshPct, setThreshPct] = useState<number>(20);
  const [demoZoom, setDemoZoom] = useState<number>(1.0); // Slide 56-57 scale demo (1.0 -> 3.0)

  const patch = useMemo(() => buildPatch(preset, patchRotDeg), [preset, patchRotDeg]);
  const tensor = useMemo(() => analyzeStructureTensor(patch, harrisK), [patch, harrisK]);

  // Taylor SSD quadratic value at (shiftDx, shiftDy)
  const ssdQuad =
    tensor.m11 * shiftDx * shiftDx +
    2 * tensor.m12 * shiftDx * shiftDy +
    tensor.m22 * shiftDy * shiftDy;

  // Classification verdict
  const patchClass = useMemo(() => {
    if (tensor.l1 < 2 && tensor.l2 < 2) return 'flat';
    if (criterion === 'shitomasi') {
      return tensor.rShiTomasi > 6 ? 'corner' : 'edge';
    }
    return tensor.rHarris > 22 ? 'corner' : 'edge';
  }, [tensor, criterion]);

  // Live 2D 6-step scene
  const sceneImg = useMemo(
    () => buildCornerScene(sceneRot, sceneAlpha, sceneBeta),
    [sceneRot, sceneAlpha, sceneBeta],
  );
  const detRes = useMemo(
    () => runHarrisAndShiTomasi(sceneImg, harrisK, useGaussWin, threshPct),
    [sceneImg, harrisK, useGaussWin, threshPct],
  );

  // Approximate Slide 57 repeatability curve (1.0 -> 100%, 1.4 -> 38%, 2.0 -> 18%, 3.0 -> 9%)
  const repeatRate = useMemo(() => {
    const pts: [number, number][] = [
      [1.0, 100],
      [1.4, 38],
      [1.8, 18],
      [2.0, 17],
      [2.5, 11],
      [3.0, 9],
      [4.0, 8],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      if (demoZoom >= pts[i][0] && demoZoom <= pts[i + 1][0]) {
        const t = (demoZoom - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + t * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return 8;
  }, [demoZoom]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-xs font-bold">
          <Crosshair className="w-3.5 h-3.5" />
          Week 5 · Slides 32–58 • Moravec, Harris &amp; Shi-Tomasi Corners
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Structure Tensor M, Eigenvalue Ellipses &amp; Harris vs. Shi-Tomasi
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          See how Moravec’s window-shift SSD becomes the <strong>2nd moment matrix <MathTex tex="M" /></strong> via
          1st-order Taylor expansion, watch the <strong>SSD ellipse</strong> rotate without changing{' '}
          <MathTex tex="\lambda_1, \lambda_2" />, and run the full <strong>6-step Harris &amp; Shi-Tomasi</strong>{' '}
          detector live!
        </p>
      </div>

      {/* 2-Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTab('ellipse_m')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'ellipse_m'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-[#1d4ed8]" /> 1. Matrix M, SSD Ellipse &amp; (λ₁, λ₂) Plane
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 35–46: Moravec shift, eigenvalues, Harris k &amp; rotation invariance
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('detector_invariance')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'detector_invariance'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Crosshair className="w-4 h-4 text-[#15803d]" /> 2. Live 6-Step Detector &amp; Scale Failure
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 47–58: Harris vs. Shi-Tomasi peaks, rotation ✓ vs. 2× scale (~18% ✗)
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: MORAVEC SHIFT -> M -> ELLIPSE -> (LAMBDA1, LAMBDA2) PLANE
         ===================================================================== */}
      {tab === 'ellipse_m' && (
        <div className="space-y-6">
          <div className="paper-card rounded-2xl p-5 space-y-5">
            {/* Region Presets + Criterion Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mr-1">
                  Patch:
                </span>
                {(
                  [
                    { id: 'flat', label: 'Flat Region' },
                    { id: 'edge', label: 'Straight Edge' },
                    { id: 'corner', label: '90° Corner ★' },
                    { id: 'elongated', label: 'Elongated Wedge' },
                  ] as { id: RegionPreset; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      preset === p.id
                        ? 'bg-[#dbeafe] border-[#1d4ed8] text-[#1d4ed8]'
                        : 'bg-[#f8f4ea] border-[#dcd2bc] text-stone-700 hover:bg-[#eee7d8]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex p-0.5 rounded-lg bg-[#efe8d8] border border-[#dcd2bc]">
                <button
                  type="button"
                  onClick={() => setCriterion('harris')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    criterion === 'harris' ? 'bg-[#fffefb] text-[#c2410c] shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Harris: det(M) − k·tr²(M)
                </button>
                <button
                  type="button"
                  onClick={() => setCriterion('shitomasi')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    criterion === 'shitomasi' ? 'bg-[#fffefb] text-[#1d4ed8] shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Shi-Tomasi: min(λ₁, λ₂)
                </button>
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <SliderControl
                label="Rotate Patch φ (Test Invariance!)"
                value={patchRotDeg}
                min={0}
                max={90}
                step={5}
                unit="°"
                accent="world"
                onChange={setPatchRotDeg}
              />
              <SliderControl
                label={<span>Shift <MathTex tex="\Delta x" /></span>}
                value={shiftDx}
                min={-3}
                max={3}
                step={0.5}
                decimals={1}
                accent="camera"
                onChange={setShiftDx}
              />
              <SliderControl
                label={<span>Shift <MathTex tex="\Delta y" /></span>}
                value={shiftDy}
                min={-3}
                max={3}
                step={0.5}
                decimals={1}
                accent="camera"
                onChange={setShiftDy}
              />
              <SliderControl
                label={<span>Harris <MathTex tex="k" /> (0.04–0.15)</span>}
                value={harrisK}
                min={0.04}
                max={0.15}
                step={0.01}
                decimals={2}
                accent="translation"
                onChange={setHarrisK}
              />
            </div>

            {/* 3-Column Visual Core: Moravec Patch | SSD Ellipse | (lambda1, lambda2) Plane */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* 1. Patch with Red Reference & Blue Shifted Moravec Window */}
              <div className="lg:col-span-4 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3.5 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-stone-900">
                  <span>1. Patch + Shifted Window</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      patchClass === 'corner'
                        ? 'bg-[#dcfce7] text-[#15803d]'
                        : patchClass === 'edge'
                          ? 'bg-[#ffedd5] text-[#c2410c]'
                          : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {patchClass.toUpperCase()}
                  </span>
                </div>

                <svg viewBox="0 0 182 182" className="w-full max-w-[210px] mx-auto rounded-lg border border-[#dfd7c6]" style={{ backgroundColor: '#fdfbf5' }}>
                  {patch.map((row, y) =>
                    row.map((val, x) => {
                      const g = Math.round(25 + (val / 100) * 225);
                      return (
                        <rect
                          key={`${x}-${y}`}
                          x={x * 14}
                          y={y * 14}
                          width={14}
                          height={14}
                          fill={`rgb(${g},${g},${g})`}
                        />
                      );
                    }),
                  )}
                  {/* Red Reference Window centered at (6.5, 6.5) */}
                  <rect
                    x={3.5 * 14}
                    y={3.5 * 14}
                    width={6 * 14}
                    height={6 * 14}
                    fill="none"
                    stroke="#dc2626"
                    strokeWidth={2.2}
                  />
                  {/* Blue Shifted Window at (6.5 + dx, 6.5 + dy) */}
                  <rect
                    x={(3.5 + shiftDx) * 14}
                    y={(3.5 + shiftDy) * 14}
                    width={6 * 14}
                    height={6 * 14}
                    fill="rgba(37, 99, 235, 0.14)"
                    stroke="#2563eb"
                    strokeWidth={2.2}
                    strokeDasharray="4 2"
                  />
                  {/* Shift arrow */}
                  <line
                    x1={91}
                    y1={91}
                    x2={91 + shiftDx * 14}
                    y2={91 + shiftDy * 14}
                    stroke="#f97316"
                    strokeWidth={2.5}
                  />
                  <circle cx={91} cy={91} r={3} fill="#dc2626" />
                  <circle cx={91 + shiftDx * 14} cy={91 + shiftDy * 14} r={3.5} fill="#2563eb" />
                </svg>

                <div className="rounded-lg bg-[#f8f4ea] border border-[#e5decb] p-2 text-[11px] font-mono text-center">
                  <span className="text-stone-500">SSD({shiftDx.toFixed(1)}, {shiftDy.toFixed(1)}) ≈ </span>
                  <strong className="text-[#c2410c] text-sm">{ssdQuad.toFixed(1)}</strong>
                </div>
              </div>

              {/* 2. SSD Contour Ellipse (Slide 40 & Slide 55!) */}
              <div className="lg:col-span-4 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3.5 flex flex-col justify-between gap-2">
                <div className="text-xs font-extrabold text-stone-900">
                  2. SSD Ellipse (Slide 40 &amp; 55)
                </div>

                <svg viewBox="0 0 200 180" className="w-full h-auto rounded-lg border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={200} height={180} fill="#fdfbf5" />
                  <line x1={16} y1={90} x2={184} y2={90} stroke="#e2e8f0" strokeWidth={1} strokeDasharray="3 3" />
                  <line x1={100} y1={14} x2={100} y2={166} stroke="#e2e8f0" strokeWidth={1} strokeDasharray="3 3" />
                  <text x={186} y={93} fontSize={9.5} fill="#64748b" fontWeight={700}>Δx</text>
                  <text x={104} y={20} fontSize={9.5} fill="#64748b" fontWeight={700}>Δy</text>

                  {/* Semi-axes: r_fast = 1/sqrt(l1), r_slow = 1/sqrt(l2) clamped cleanly to SVG box */}
                  {(() => {
                    const scale = 195;
                    const rFast = Math.max(10, Math.min(72, scale / Math.sqrt(Math.max(4, tensor.l1 * 1.4))));
                    const rSlow = Math.max(10, Math.min(76, scale / Math.sqrt(Math.max(4, tensor.l2 * 1.4))));
                    const deg = (tensor.eigAngleRad * 180) / Math.PI;
                    return (
                      <g transform={`translate(100, 90) rotate(${deg})`}>
                        <ellipse
                          cx={0}
                          cy={0}
                          rx={rFast}
                          ry={rSlow}
                          fill="#99f6e4"
                          fillOpacity={0.55}
                          stroke="#0f766e"
                          strokeWidth={2}
                        />
                        {/* Quickest change axis (1 / sqrt(lambda_max)) */}
                        <line x1={-rFast} y1={0} x2={rFast} y2={0} stroke="#1d4ed8" strokeWidth={2.4} />
                        {/* Slowest change axis (1 / sqrt(lambda_min)) */}
                        <line x1={0} y1={-rSlow} x2={0} y2={rSlow} stroke="#c2410c" strokeWidth={2.4} />
                      </g>
                    );
                  })()}
                  <text x={10} y={168} fontSize={9} fill="#1d4ed8" fontWeight={800}>
                    Blue = 1/√λ_max (steep)
                  </text>
                  <text x={110} y={168} fontSize={9} fill="#c2410c" fontWeight={800}>
                    Orange = 1/√λ_min
                  </text>
                </svg>

                <div className="text-[10.5px] text-stone-600 leading-snug">
                  Drag <strong>Rotate Patch φ</strong>: the ellipse spins, yet{' '}
                  <strong>λ₁ = {tensor.l1.toFixed(1)}</strong> and <strong>λ₂ = {tensor.l2.toFixed(1)}</strong> stay
                  fixed (Rotation Invariant ✓!).
                </div>
              </div>

              {/* 3. (lambda1, lambda2) Classification Plane (Slides 45-46!) */}
              <div className="lg:col-span-4 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3.5 flex flex-col justify-between gap-2">
                <div className="text-xs font-extrabold text-stone-900">
                  3. (λ₁, λ₂) Decision Map ({criterion === 'harris' ? `Harris k=${harrisK.toFixed(2)}` : 'Shi-Tomasi'})
                </div>

                <svg viewBox="0 0 200 180" className="w-full h-auto rounded-lg border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={200} height={180} fill="#fdfbf5" />
                  {/* Coordinate area: x in [24..188], y in [156..14] mapping lambda in [0..55] */}
                  {(() => {
                    const x0 = 24;
                    const y0 = 156;
                    const w = 162;
                    const h = 140;
                    const maxL = 55;
                    const toX = (l: number) => x0 + Math.min(1, l / maxL) * w;
                    const toY = (l: number) => y0 - Math.min(1, l / maxL) * h;

                    // Harris edge-rejection slope: R=0 => l1*l2 = k(l1+l2)^2 => ratio r = l2/l1 satisfies r/(1+r)^2 = k
                    const disc = Math.max(0, 1 - 4 * harrisK);
                    const slopeLow = (1 - 2 * harrisK - Math.sqrt(disc)) / (2 * harrisK); // l2/l1 for bottom wedge
                    const edgeYAtMax = Math.min(maxL, slopeLow * maxL);
                    const edgeXAtMax = Math.min(maxL, slopeLow * maxL);

                    return (
                      <>
                        {/* Background Corner Region (Blue) */}
                        <rect x={x0} y={y0 - h} width={w} height={h} fill="#60a5fa" opacity={0.78} />

                        {criterion === 'shitomasi' ? (
                          <>
                            {/* Shi-Tomasi: Edges are two orange strips l1 < T or l2 < T */}
                            <rect x={x0} y={toY(6)} width={w} height={y0 - toY(6)} fill="#fb923c" opacity={0.88} />
                            <rect x={x0} y={y0 - h} width={toX(6) - x0} height={h} fill="#fb923c" opacity={0.88} />
                            {/* Flat corner square */}
                            <rect x={x0} y={toY(6)} width={toX(6) - x0} height={y0 - toY(6)} fill="#cbd5e1" />
                          </>
                        ) : (
                          <>
                            {/* Harris: Two orange wedges radiating from origin controlled by k! */}
                            <polygon
                              points={`${x0},${y0} ${x0 + w},${y0} ${x0 + w},${toY(edgeYAtMax)}`}
                              fill="#fb923c"
                              opacity={0.88}
                            />
                            <polygon
                              points={`${x0},${y0} ${x0},${y0 - h} ${toX(edgeXAtMax)},${y0 - h}`}
                              fill="#fb923c"
                              opacity={0.88}
                            />
                            {/* Flat triangle near origin */}
                            <polygon
                              points={`${x0},${y0} ${toX(14)},${y0} ${x0},${toY(14)}`}
                              fill="#cbd5e1"
                            />
                          </>
                        )}

                        {/* Axes */}
                        <line x1={x0} y1={y0} x2={x0 + w + 4} y2={y0} stroke="#0f172a" strokeWidth={1.6} />
                        <line x1={x0} y1={y0} x2={x0} y2={y0 - h - 4} stroke="#0f172a" strokeWidth={1.6} />
                        <text x={x0 + w - 4} y={y0 + 13} fontSize={10} fill="#0f172a" fontWeight={800}>λ₁</text>
                        <text x={8} y={y0 - h + 8} fontSize={10} fill="#0f172a" fontWeight={800}>λ₂</text>

                        <text x={112} y={48} fontSize={10.5} fill="#0f172a" fontWeight={800}>Corner</text>
                        <text x={125} y={148} fontSize={9.5} fill="#7c2d12" fontWeight={800}>Edge</text>
                        <text x={28} y={32} fontSize={9.5} fill="#7c2d12" fontWeight={800}>Edge</text>
                        <text x={28} y={151} fontSize={8.5} fill="#334155" fontWeight={800}>Flat</text>

                        {/* Current patch dot (lambda_1, lambda_2) */}
                        <circle
                          cx={toX(tensor.l1)}
                          cy={toY(tensor.l2)}
                          r={6.5}
                          fill="#15803d"
                          stroke="#ffffff"
                          strokeWidth={2.2}
                        />
                      </>
                    );
                  })()}
                </svg>

                <div className="text-[10.5px] text-stone-600 leading-snug">
                  {criterion === 'harris'
                    ? `R_Harris = ${tensor.rHarris.toFixed(1)} · Larger k widens orange wedges (stricter edge rejection!).`
                    : `R_ShiTomasi = min(λ₁, λ₂) = ${tensor.rShiTomasi.toFixed(1)}`}
                </div>
              </div>
            </div>

            {/* Live Structure Tensor M Matrix Readout */}
            <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-6 overflow-x-auto">
                <MathTex
                  tex={`M = \\begin{bmatrix} \\sum I_x^2 & \\sum I_x I_y \\\\ \\sum I_x I_y & \\sum I_y^2 \\end{bmatrix} = \\begin{bmatrix} ${tensor.m11.toFixed(1)} & ${tensor.m12.toFixed(1)} \\\\ ${tensor.m12.toFixed(1)} & ${tensor.m22.toFixed(1)} \\end{bmatrix}`}
                  display
                />
              </div>
              <div className="md:col-span-6 text-xs text-stone-700 space-y-1">
                <div>
                  <strong>Eigenvalues:</strong> <MathTex tex={`\\lambda_1 = ${tensor.l1.toFixed(1)},\\; \\lambda_2 = ${tensor.l2.toFixed(1)}`} />
                </div>
                <div>
                  <strong>det(M) = λ₁λ₂ =</strong> <code className="font-bold">{tensor.det.toFixed(1)}</code> ·{' '}
                  <strong>trace(M) = λ₁+λ₂ =</strong> <code className="font-bold">{tensor.trace.toFixed(1)}</code>
                </div>
                <div className="text-[11px] text-[#c2410c] font-semibold">
                  Slide 39 Warning: <MathTex tex="I_x^2, I_y^2, I_x I_y" /> are <strong>pixel-wise products</strong> summed over the patch (NOT matrix products!).
                </div>
              </div>
            </div>
          </div>

          <ExpandableDerivation title="Step-by-Step Derivation: From Moravec SSD to Structure Tensor M (Slides 38–39)">
            <p>
              Start from Moravec’s Sum of Squared Differences between patch <MathTex tex="\Omega" /> and its shifted copy by <MathTex tex="(\Delta x, \Delta y)" />:
            </p>
            <MathTex tex="\mathrm{SSD}(\Delta x, \Delta y) = \sum_{(x,y)\in\Omega} \left(I(x,y) - I(x+\Delta x, y+\Delta y)\right)^2" display />
            <p>
              Apply a <strong>1st-order Taylor expansion</strong> <MathTex tex="I(x+\Delta x, y+\Delta y) \approx I(x,y) + I_x\Delta x + I_y\Delta y" />:
            </p>
            <MathTex
              tex="\mathrm{SSD}(\Delta x, \Delta y) \approx \sum_{(x,y)\in\Omega} (I_x\Delta x + I_y\Delta y)^2 = \begin{bmatrix}\Delta x & \Delta y\end{bmatrix} \underbrace{\begin{bmatrix}\sum I_x^2 & \sum I_x I_y \\ \sum I_x I_y & \sum I_y^2\end{bmatrix}}_{M\text{ (2nd moment matrix)}} \begin{bmatrix}\Delta x \\ \Delta y\end{bmatrix}"
              display
            />
            <p>
              No more physically shifting the window! Because <MathTex tex="M" /> is symmetric (<MathTex tex="M = R^T \mathrm{diag}(\lambda_1, \lambda_2) R" />), the quadratic surface is a paraboloid whose horizontal slice is an ellipse with semi-axes <MathTex tex="1/\sqrt{\lambda_1}" /> and <MathTex tex="1/\sqrt{\lambda_2}" />.
            </p>
          </ExpandableDerivation>
        </div>
      )}

      {/* =====================================================================
          TAB 2: LIVE 6-STEP DETECTOR + ROTATION / SCALE / ILLUMINATION INVARIANCE
         ===================================================================== */}
      {tab === 'detector_invariance' && (
        <div className="space-y-6">
          {/* Live 6-Step Harris vs Shi-Tomasi Lab (Slides 47-55) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
                  Slides 47–55 · Live 6-Step Detector (Harris vs. Shi-Tomasi)
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Rotate or Change Lighting — Watch Both Detectors Track the Exact Same Corners!
                </h3>
              </div>
              <div className="inline-flex p-0.5 rounded-lg bg-[#efe8d8] border border-[#dcd2bc]">
                <button
                  type="button"
                  onClick={() => setUseGaussWin(true)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    useGaussWin ? 'bg-[#fffefb] text-[#15803d] shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Gaussian Window (Smooth ✓)
                </button>
                <button
                  type="button"
                  onClick={() => setUseGaussWin(false)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    !useGaussWin ? 'bg-[#fffefb] text-[#c2410c] shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Box Window
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SliderControl
                label="Image Rotation"
                value={sceneRot}
                min={-45}
                max={45}
                step={5}
                unit="°"
                accent="world"
                onChange={setSceneRot}
              />
              <SliderControl
                label={<span>Illumination Contrast <MathTex tex="\alpha" /></span>}
                value={sceneAlpha}
                min={0.5}
                max={1.4}
                step={0.1}
                decimals={1}
                accent="translation"
                onChange={setSceneAlpha}
              />
              <SliderControl
                label={<span>Illumination Shift <MathTex tex="\beta" /></span>}
                value={sceneBeta}
                min={-30}
                max={40}
                step={5}
                accent="camera"
                onChange={setSceneBeta}
              />
              <SliderControl
                label="Corner Threshold (%)"
                value={threshPct}
                min={5}
                max={65}
                step={5}
                unit="%"
                accent="image"
                onChange={setThreshPct}
              />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <CornerMapCanvas
                data={sceneImg}
                corners={detRes.hCorners}
                title={`1. Harris Corners (${detRes.hCorners.length})`}
                sub="Red × = local maxima of R_Harris > T"
              />
              <CornerMapCanvas
                data={detRes.hNorm}
                title="2. Harris Response R"
                sub="det(M) − k·tr²(M) — slightly wider peaks"
                colormap="heat"
              />
              <CornerMapCanvas
                data={detRes.sNorm}
                title="3. Shi-Tomasi Response R"
                sub="min(λ₁, λ₂) — sharper localized peaks (Slide 53!)"
                colormap="heat"
              />
              <CornerMapCanvas
                data={sceneImg}
                corners={detRes.sCorners}
                title={`4. Shi-Tomasi (${detRes.sCorners.length})`}
                sub="Red × = local maxima of min(λ₁, λ₂) > T"
              />
            </div>
          </div>

          {/* Interactive Slide 56 & 57 Scale Failure + Repeatability Curve! */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#be123c]">
                  Slides 56–57 · Why Harris Is NOT Scale Invariant!
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Zoom In/Out Inside a Fixed Window — Watch a Corner Turn Into an Edge!
                </h3>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                  demoZoom <= 1.45
                    ? 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                    : 'bg-[#ffe4e6] border-[#fda4af] text-[#be123c]'
                }`}
              >
                {demoZoom <= 1.45 ? 'Window sees: CORNER ✓' : 'Window sees: EDGE ONLY ✗'}
              </span>
            </div>

            <SliderControl
              label={<span>Image Zoom / Scale Factor (Slide 57: ×2 → ~18% repeatability!)</span>}
              value={demoZoom}
              min={1.0}
              max={3.5}
              step={0.1}
              decimals={1}
              unit="×"
              accent="rose"
              onChange={setDemoZoom}
              quickButtons={[
                { label: '1.0× (100%)', value: 1.0 },
                { label: '2.0× (~18%!)', value: 2.0 },
                { label: '3.0× (~9%)', value: 3.0 },
              ]}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Fixed Blue Window over Scaled Curved Corner (Slide 56!) */}
              <div className="lg:col-span-6 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3">
                <svg viewBox="0 0 260 150" className="w-full h-auto rounded border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={260} height={150} fill="#fdfbf5" />
                  {/* Curved corner scaled by demoZoom around (130, 75) */}
                  {(() => {
                    const r = 24 * demoZoom;
                    return (
                      <path
                        d={`M ${130 - r * 0.25} ${75 + r} Q ${130 - r * 0.2} ${75 - r * 0.2}, ${130 + r} ${75 - r * 0.1} L ${130 + r} ${75 + r} Z`}
                        fill="#cbd5e1"
                        stroke="#0f172a"
                        strokeWidth={2.5}
                      />
                    );
                  })()}
                  {/* FIXED blue Harris window! */}
                  <rect
                    x={108}
                    y={53}
                    width={44}
                    height={44}
                    fill="rgba(37, 99, 235, 0.2)"
                    stroke="#1d4ed8"
                    strokeWidth={2.2}
                  />
                  <text x={12} y={18} fontSize={10} fill="#1d4ed8" fontWeight={800}>
                    Fixed Harris Window (Scale = {demoZoom.toFixed(1)}×)
                  </text>
                </svg>
              </div>

              {/* Slide 57 Repeatability Rate Curve */}
              <div className="lg:col-span-6 rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-3">
                <svg viewBox="0 0 280 150" className="w-full h-auto rounded border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={280} height={150} fill="#fdfbf5" />
                  <line x1={38} y1={124} x2={264} y2={124} stroke="#334155" strokeWidth={1.3} />
                  <line x1={38} y1={18} x2={38} y2={124} stroke="#334155" strokeWidth={1.3} />
                  <text x={150} y={142} textAnchor="middle" fontSize={9.5} fill="#475569" fontWeight={700}>
                    Scale Change Factor
                  </text>
                  <text x={14} y={74} textAnchor="middle" fontSize={9.5} fill="#475569" fontWeight={700} transform="rotate(-90 14 74)">
                    Repeatability %
                  </text>
                  {/* Repeatability Curve (Slide 57) */}
                  {(() => {
                    const curve: [number, number][] = [
                      [1.0, 100],
                      [1.4, 38],
                      [1.8, 18],
                      [2.0, 17],
                      [2.5, 11],
                      [3.0, 9],
                      [3.5, 8],
                    ];
                    const toX = (s: number) => 38 + ((s - 1.0) / 2.5) * 220;
                    const toY = (p: number) => 124 - (p / 100) * 102;
                    const d = curve
                      .map(([s, p], i) => `${i === 0 ? 'M' : 'L'} ${toX(s).toFixed(1)} ${toY(p).toFixed(1)}`)
                      .join(' ');
                    return (
                      <>
                        <path d={d} fill="none" stroke="#334155" strokeWidth={2.2} />
                        {/* Dashed crosshairs for current demoZoom */}
                        <line
                          x1={toX(demoZoom)}
                          y1={124}
                          x2={toX(demoZoom)}
                          y2={toY(repeatRate)}
                          stroke="#c2410c"
                          strokeWidth={1.4}
                          strokeDasharray="3 3"
                        />
                        <line
                          x1={38}
                          y1={toY(repeatRate)}
                          x2={toX(demoZoom)}
                          y2={toY(repeatRate)}
                          stroke="#c2410c"
                          strokeWidth={1.4}
                          strokeDasharray="3 3"
                        />
                        <circle cx={toX(demoZoom)} cy={toY(repeatRate)} r={5} fill="#c2410c" stroke="#fffefb" strokeWidth={1.8} />
                        <text x={115} y={36} fontSize={10.5} fill="#c2410c" fontWeight={800}>
                          At {demoZoom.toFixed(1)}× → ~{repeatRate.toFixed(0)}% matched!
                        </text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>

            {/* Invariance Summary Table (Slides 54–58) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3">
                <div className="font-extrabold text-[#15803d] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Rotation
                </div>
                <p className="text-stone-700 mt-0.5">
                  <strong>Invariant!</strong> Ellipse rotates, eigenvalues λ₁, λ₂ stay identical.
                </p>
              </div>
              <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3">
                <div className="font-extrabold text-[#be123c] flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5" /> Scale (Zoom)
                </div>
                <p className="text-stone-700 mt-0.5">
                  <strong>NOT invariant!</strong> Fixed window turns corners into edges (~18% at 2×!).
                </p>
              </div>
              <div className="rounded-xl bg-[#eef8f0] border border-[#86efac] p-3">
                <div className="font-extrabold text-[#15803d] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Illumination
                </div>
                <p className="text-stone-700 mt-0.5">
                  <strong>Generally yes!</strong> Derivatives kill +β; scaling α &amp; monotonic changes preserve local maxima (though fixed T can miss dim corners!).
                </p>
              </div>
              <div className="rounded-xl bg-[#fff7ed] border border-[#fdba74] p-3">
                <div className="font-extrabold text-[#c2410c] flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Viewpoint
                </div>
                <p className="text-stone-700 mt-0.5">
                  <strong>Depends!</strong> Small tilt OK; strong perspective skews corner angles &amp; scale (breaks local maxima).
                </p>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Exam Check (Slide 41 & 46): Why Harris Uses det(M) − k·trace²(M)"
            knowns={
              <>
                <MathTex tex="M" /> has eigenvalues <MathTex tex="\lambda_1, \lambda_2" /> with <MathTex tex="\det(M) = \lambda_1\lambda_2" /> and <MathTex tex="\operatorname{trace}(M) = \lambda_1 + \lambda_2" />.
              </>
            }
            formula={
              <MathTex tex="R_{\text{Harris}} = \det(M) - k\,\operatorname{trace}^2(M) = \lambda_1\lambda_2 - k(\lambda_1 + \lambda_2)^2" display />
            }
            substitution={
              <>
                Computing square-root eigenvalues <MathTex tex="\lambda_{1,2}" /> at every single pixel is slow! Using <MathTex tex="\det" /> and <MathTex tex="\operatorname{trace}" /> needs only <strong>multiplications &amp; additions</strong>.
              </>
            }
            check={
              <>
                On an edge (<MathTex tex="\lambda_1 \gg \lambda_2 \approx 0" />), <MathTex tex="R \approx -k\lambda_1^2 < 0" /> (rejected!). On a flat patch (<MathTex tex="\lambda_1 \approx \lambda_2 \approx 0" />), <MathTex tex="R \approx 0" />. Only when <strong>both</strong> are large is <MathTex tex="R \gg 0" /> <MathTex tex="\checkmark" />.
              </>
            }
          />
        </div>
      )}
    </div>
  );
}
