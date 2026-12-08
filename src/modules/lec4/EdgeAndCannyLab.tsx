import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ScanLine,
  CheckCircle2,
  XCircle,
  Sparkles,
  Compass,
  Grid3x3,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import {
  ExpandableDerivation,
  WorkedExampleBox,
} from '../../components/NotebookPrimitives';
import { EdgeBlockStepper } from './EdgeBlockStepper';

type EdgeTab = 'block_stepper' | 'deriv_log' | 'canny_nms';

// ============================================================================
// 1D Signal Processing Helpers (Slides 56-61)
// ============================================================================
function buildStepSignal1D(noiseAmp: number): number[] {
  const N = 160;
  const arr: number[] = [];
  for (let i = 0; i < N; i++) {
    // Smooth-ish 4-pixel transition centered at x = 80
    const step = 1 / (1 + Math.exp(-(i - 80) * 0.9));
    // Deterministic high-frequency pseudo-Gaussian noise
    const n1 = Math.sin(i * 19.31 + 0.7) * Math.cos(i * 7.13);
    const n2 = Math.sin(i * 43.17 - 1.1) * 0.6;
    const noise = noiseAmp * (n1 + n2) * 0.5;
    arr.push(step + noise);
  }
  return arr;
}

function convolve1D(sig: number[], kernel: number[]): number[] {
  const half = Math.floor(kernel.length / 2);
  return sig.map((_, i) => {
    let acc = 0;
    for (let k = -half; k <= half; k++) {
      const idx = Math.max(0, Math.min(sig.length - 1, i + k));
      acc += sig[idx] * kernel[k + half];
    }
    return acc;
  });
}

function makeDoG1DKernel(sigma: number): number[] {
  const half = Math.max(2, Math.ceil(3.2 * sigma));
  const k: number[] = [];
  let absSum = 0;
  for (let x = -half; x <= half; x++) {
    // Derivative of Gaussian: d/dx G_sigma(x) = -(x / sigma^2) G_sigma(x)
    // Flip sign for correlation indexing so rising step -> positive peak!
    const v = (x / (sigma * sigma)) * Math.exp(-(x * x) / (2 * sigma * sigma));
    k.push(v);
    absSum += Math.abs(v);
  }
  return k.map((v) => v / (absSum * 0.5 || 1));
}

function makeLoG1DKernel(sigma: number): number[] {
  const half = Math.max(3, Math.ceil(3.5 * sigma));
  const k: number[] = [];
  let mean = 0;
  for (let x = -half; x <= half; x++) {
    const s2 = sigma * sigma;
    const v = ((x * x - s2) / (s2 * s2)) * Math.exp(-(x * x) / (2 * s2));
    k.push(v);
    mean += v;
  }
  mean /= k.length;
  const zeroSum = k.map((v) => v - mean);
  const absSum = zeroSum.reduce((a, b) => a + Math.abs(b), 0) || 1;
  return zeroSum.map((v) => (v / absSum) * 2.2);
}

// ============================================================================
// Synthetic 2D Scene + Real Canny Pipeline (Slides 69-75)
// ============================================================================
const IMG_W = 128;
const IMG_H = 96;

function buildSyntheticScene(noiseAmp: number): Float32Array {
  const img = new Float32Array(IMG_W * IMG_H);
  for (let y = 0; y < IMG_H; y++) {
    for (let x = 0; x < IMG_W; x++) {
      // Subtle leaf background texture (high-frequency detail like Slide 75!)
      let v = 175 + 22 * Math.sin((x * 0.45 + y * 0.14) * 1.15);

      // Butterfly-like dark wing silhouette (2 symmetric ellipses)
      const lx = (x - 42) / 28;
      const ly = (y - 48) / 24;
      const rx = (x - 86) / 28;
      const ry = (y - 48) / 24;
      const inLeftWing = lx * lx + ly * ly <= 1;
      const inRightWing = rx * rx + ry * ry <= 1;
      // Central body
      const bx = (x - 64) / 5.5;
      const by = (y - 48) / 28;
      const inBody = bx * bx + by * by <= 1;

      if (inLeftWing || inRightWing || inBody) {
        v = 28;
        // Bright white spots on wings (just like Slide 69 butterfly!)
        const spots: [number, number, number][] = [
          [34, 42, 6.5],
          [48, 55, 5.2],
          [30, 56, 4.2],
          [94, 42, 6.5],
          [80, 55, 5.2],
          [98, 56, 4.2],
        ];
        for (const [sx, sy, sr] of spots) {
          if ((x - sx) * (x - sx) + (y - sy) * (y - sy) <= sr * sr) {
            v = 240;
          }
        }
      }

      // Deterministic noise
      const n =
        Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const frac = (n - Math.floor(n)) * 2 - 1;
      img[y * IMG_W + x] = Math.max(0, Math.min(255, v + noiseAmp * frac));
    }
  }
  return img;
}

function runCannyPipeline(src: Float32Array, sigma: number, threshold: number) {
  const N = IMG_W * IMG_H;
  // Separable Gaussian smoothing
  const half = Math.max(1, Math.ceil(2.5 * sigma));
  const g1d: number[] = [];
  let gSum = 0;
  for (let k = -half; k <= half; k++) {
    const val = Math.exp(-(k * k) / (2 * sigma * sigma));
    g1d.push(val);
    gSum += val;
  }
  for (let i = 0; i < g1d.length; i++) g1d[i] /= gSum;

  const tmp = new Float32Array(N);
  const smooth = new Float32Array(N);
  for (let y = 0; y < IMG_H; y++) {
    for (let x = 0; x < IMG_W; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        const xx = Math.max(0, Math.min(IMG_W - 1, x + k));
        acc += src[y * IMG_W + xx] * g1d[k + half];
      }
      tmp[y * IMG_W + x] = acc;
    }
  }
  for (let y = 0; y < IMG_H; y++) {
    for (let x = 0; x < IMG_W; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        const yy = Math.max(0, Math.min(IMG_H - 1, y + k));
        acc += tmp[yy * IMG_W + x] * g1d[k + half];
      }
      smooth[y * IMG_W + x] = acc;
    }
  }

  // Central difference gradients Ix, Iy + Magnitude + Direction
  const mag = new Float32Array(N);
  const angle = new Float32Array(N);
  let maxMag = 1;
  for (let y = 1; y < IMG_H - 1; y++) {
    for (let x = 1; x < IMG_W - 1; x++) {
      const ix = (smooth[y * IMG_W + (x + 1)] - smooth[y * IMG_W + (x - 1)]) * 0.5;
      const iy = (smooth[(y + 1) * IMG_W + x] - smooth[(y - 1) * IMG_W + x]) * 0.5;
      const m = Math.hypot(ix, iy);
      mag[y * IMG_W + x] = m;
      angle[y * IMG_W + x] = Math.atan2(iy, ix);
      if (m > maxMag) maxMag = m;
    }
  }

  // Normalize mag to 0..255 for clear thresholding & rendering
  const magNorm = new Float32Array(N);
  for (let i = 0; i < N; i++) magNorm[i] = (mag[i] / maxMag) * 255;

  // Step 3: Thresholded Magnitude
  const threshImg = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    threshImg[i] = magNorm[i] >= threshold ? magNorm[i] : 0;
  }

  // Step 4: Non-Maximum Suppression along gradient direction (Slides 73-74)
  const nms = new Float32Array(N);
  for (let y = 1; y < IMG_H - 1; y++) {
    for (let x = 1; x < IMG_W - 1; x++) {
      const idx = y * IMG_W + x;
      const m = threshImg[idx];
      if (m <= 0) continue;
      // Quantize angle mod 180° into 4 directions: 0°, 45°, 90°, 135°
      let deg = ((angle[idx] * 180) / Math.PI) % 180;
      if (deg < 0) deg += 180;

      let n1 = 0;
      let n2 = 0;
      if (deg < 22.5 || deg >= 157.5) {
        n1 = magNorm[y * IMG_W + (x - 1)];
        n2 = magNorm[y * IMG_W + (x + 1)];
      } else if (deg < 67.5) {
        n1 = magNorm[(y - 1) * IMG_W + (x - 1)];
        n2 = magNorm[(y + 1) * IMG_W + (x + 1)];
      } else if (deg < 112.5) {
        n1 = magNorm[(y - 1) * IMG_W + x];
        n2 = magNorm[(y + 1) * IMG_W + x];
      } else {
        n1 = magNorm[(y - 1) * IMG_W + (x + 1)];
        n2 = magNorm[(y + 1) * IMG_W + (x - 1)];
      }

      if (m >= n1 && m >= n2) {
        nms[idx] = 255;
      }
    }
  }

  return { magNorm, threshImg, nms };
}

function GrayCanvas({ data, label, sub }: { data: Float32Array; label: string; sub: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cvs = ref.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(IMG_W, IMG_H);
    for (let i = 0; i < data.length; i++) {
      const v = Math.max(0, Math.min(255, Math.round(data[i])));
      imgData.data[i * 4] = v;
      imgData.data[i * 4 + 1] = v;
      imgData.data[i * 4 + 2] = v;
      imgData.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }, [data]);

  return (
    <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-2.5 space-y-1.5">
      <div className="text-xs font-extrabold text-stone-900">{label}</div>
      <canvas
        ref={ref}
        width={IMG_W}
        height={IMG_H}
        className="w-full h-auto rounded-lg border border-stone-300"
        style={{ imageRendering: 'pixelated' }}
      />
      <div className="text-[10.5px] text-stone-600 leading-snug">{sub}</div>
    </div>
  );
}

// Zoomed 5x5 diagonal blurred ridge for interactive NMS inspection (Slides 73-74!)
// Edge runs bottom-left to top-right (45°), so gradient points perpendicular along (dx=+1, dy=+1) i.e. 45° SE!
const NMS_RIDGE: number[][] = [
  [12, 24, 52, 92, 55],
  [26, 54, 96, 58, 22],
  [55, 98, 60, 24, 10],
  [95, 56, 22, 10, 5],
  [52, 20, 8, 4, 2],
];

export function EdgeAndCannyLab() {
  const [tab, setTab] = useState<EdgeTab>('block_stepper');

  // --- Tab 1: 1D Noisy Edge + DoG + LoG + 2D Gradient ---
  const [noise1D, setNoise1D] = useState<number>(0.18);
  const [sigma1D, setSigma1D] = useState<number>(5.0);
  const [gradIx, setGradIx] = useState<number>(40);
  const [gradIy, setGradIy] = useState<number>(30);

  // --- Tab 2: Canny Pipeline + Zoomed NMS ---
  const [cannyNoise, setCannyNoise] = useState<number>(18);
  const [cannySigma, setCannySigma] = useState<number>(1.6);
  const [cannyThresh, setCannyThresh] = useState<number>(48);
  const [nmsCell, setNmsCell] = useState<[number, number]>([2, 1]); // Peak on the diagonal ridge!

  // Compute 1D signals
  const plots1D = useMemo(() => {
    const sig = buildStepSignal1D(noise1D);
    const rawDiff = convolve1D(sig, [-0.5, 0, 0.5]);
    const dog = convolve1D(sig, makeDoG1DKernel(sigma1D));
    const log = convolve1D(sig, makeLoG1DKernel(sigma1D));
    return { sig, rawDiff, dog, log };
  }, [noise1D, sigma1D]);

  // Compute Canny outputs
  const canny = useMemo(() => {
    const gray = buildSyntheticScene(cannyNoise);
    const res = runCannyPipeline(gray, cannySigma, cannyThresh);
    return { gray, ...res };
  }, [cannyNoise, cannySigma, cannyThresh]);

  // Zoomed NMS verdict for selected cell (r, c) along gradient direction (dr=+1, dc=+1) & (-1, -1)
  const nmsInfo = useMemo(() => {
    const [r, c] = nmsCell;
    const val = NMS_RIDGE[r][c];
    const hasPrev = r - 1 >= 0 && c - 1 >= 0;
    const hasNext = r + 1 < 5 && c + 1 < 5;
    const prevVal = hasPrev ? NMS_RIDGE[r - 1][c - 1] : 0;
    const nextVal = hasNext ? NMS_RIDGE[r + 1][c + 1] : 0;
    const survives = val >= prevVal && val >= nextVal && val >= 40;
    return { r, c, val, prevVal, nextVal, hasPrev, hasNext, survives };
  }, [nmsCell]);

  const gradMag = Math.hypot(gradIx, gradIy);
  const gradAngleDeg = (Math.atan2(gradIy, gradIx) * 180) / Math.PI;

  const render1DPlot = (
    data: number[],
    color: string,
    yMin: number,
    yMax: number,
    title: string,
    zeroLine: boolean,
    highlightCenter: 'peak' | 'zero' | 'none',
  ) => {
    const W = 420;
    const H = 96;
    const toX = (i: number) => 16 + (i / (data.length - 1)) * (W - 32);
    const toY = (v: number) => {
      const t = (v - yMin) / (yMax - yMin || 1);
      return H - 14 - Math.max(0, Math.min(1, t)) * (H - 28);
    };
    const path = data
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
      .join(' ');
    const xMid = toX(80);
    return (
      <div className="rounded-xl border border-[#dfd7c6] bg-[#fdfbf5] p-2.5 space-y-1">
        <div className="text-[11.5px] font-bold text-stone-800">{title}</div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded border border-[#e5decb]" style={{ backgroundColor: '#fdfbf5' }}>
          <rect x={0} y={0} width={W} height={H} fill="#fdfbf5" />
          {/* True edge x = 80 guide */}
          <line x1={xMid} y1={8} x2={xMid} y2={H - 8} stroke="#cbd5e1" strokeWidth={1.2} strokeDasharray="3 3" />
          {zeroLine && (
            <line x1={16} y1={toY(0)} x2={W - 16} y2={toY(0)} stroke="#94a3b8" strokeWidth={1} strokeDasharray="4 3" />
          )}
          <path d={path} fill="none" stroke={color} strokeWidth={2} />
          {highlightCenter === 'peak' && (
            <circle cx={xMid} cy={toY(data[80])} r={4.5} fill="#15803d" stroke="#fffefb" strokeWidth={1.5} />
          )}
          {highlightCenter === 'zero' && (
            <circle cx={xMid} cy={toY(0)} r={4.5} fill="#7e22ce" stroke="#fffefb" strokeWidth={1.5} />
          )}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="paper-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-xs font-bold">
          <Activity className="w-3.5 h-3.5" />
          Week 4 · Slides 48–76 • Edge Detection &amp; Canny
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Gradients, Derivative of Gaussian, LoG &amp; Canny Edge Detector
        </h2>
        <p className="text-sm text-stone-700 max-w-3xl leading-relaxed">
          An edge is a steep cliff in intensity <MathTex tex="I(x, y)" />. See why raw derivatives explode on noisy
          images, how <strong>Derivative of Gaussian</strong> finds peaks and <strong>Laplacian of Gaussian</strong>{' '}
          finds zero-crossings, and step through all 4 stages of <strong>Canny</strong> + Non-Maxima Suppression!
        </p>
      </div>

      {/* 3-Tab Switcher */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setTab('block_stepper')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'block_stepper'
              ? 'bg-[#fffefb] border-[#15803d] shadow-sm ring-2 ring-[#15803d]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Grid3x3 className="w-4 h-4 text-[#15803d]" /> 1. Block-by-Block Edge Stepper
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slide a 3×3 block over a 10×10 grid: see Gₓ, Gᵧ, ‖∇I‖ &amp; paint shapes!
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('deriv_log')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'deriv_log'
              ? 'bg-[#fffefb] border-[#1d4ed8] shadow-sm ring-2 ring-[#1d4ed8]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-[#1d4ed8]" /> 2. Derivatives, DoG, LoG &amp; Gradient
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 51–67: noise explosion, smooth-then-diff, Prewitt/Sobel &amp; LoG
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('canny_nms')}
          className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
            tab === 'canny_nms'
              ? 'bg-[#fffefb] border-[#c2410c] shadow-sm ring-2 ring-[#c2410c]/15'
              : 'bg-[#f8f4ea] border-[#e2d9c5] text-stone-600 hover:bg-[#fffefb]'
          }`}
        >
          <div className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <ScanLine className="w-4 h-4 text-[#c2410c]" /> 3. Canny Pipeline &amp; NMS Thinning
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Slides 69–76: live 4-stage Canny, zoomed NMS thinning &amp; HED/EDTER
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: BLOCK-BY-BLOCK 10x10 EDGE DETECTION STEPPER
         ===================================================================== */}
      {tab === 'block_stepper' && <EdgeBlockStepper />}

      {/* =====================================================================
          TAB 2: 1D NOISY EDGE + DOG + LOG + 2D KERNELS & GRADIENT VECTOR
         ===================================================================== */}
      {tab === 'deriv_log' && (
        <div className="space-y-6">
          {/* Interactive 1D Noise -> Raw Diff -> DoG -> LoG (Slides 56-61!) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1d4ed8]">
                  Slides 56–61 · Why Smooth Before Differentiating?
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  1D Noisy Step Edge: Raw Derivative vs. DoG Peak vs. LoG Zero-Crossing
                </h3>
              </div>
              <div className="rounded-lg bg-[#fef3c7] border border-[#fcd34d] px-2.5 py-1 text-xs font-bold text-[#92400e]">
                <MathTex tex="\frac{\partial}{\partial x}(I * G_\sigma) = I * \frac{\partial G_\sigma}{\partial x}" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SliderControl
                label="Noise Amplitude on I(x)"
                value={noise1D}
                min={0}
                max={0.45}
                step={0.02}
                decimals={2}
                accent="translation"
                onChange={setNoise1D}
                quickButtons={[
                  { label: 'Clean (0.00)', value: 0 },
                  { label: 'Noisy (0.18)', value: 0.18 },
                  { label: 'Heavy (0.36)', value: 0.36 },
                ]}
              />
              <SliderControl
                label={<span>Gaussian Scale <MathTex tex="\sigma" /></span>}
                value={sigma1D}
                min={1.0}
                max={12.0}
                step={0.5}
                decimals={1}
                unit=" px"
                accent="world"
                onChange={setSigma1D}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {render1DPlot(
                plots1D.sig,
                '#334155',
                -0.35,
                1.35,
                '1. Input 1D Signal I(x) — True cliff is at center dashed line',
                false,
                'none',
              )}
              {render1DPlot(
                plots1D.rawDiff,
                '#c2410c',
                -0.4,
                0.4,
                '2. Raw Derivative ∂I/∂x — Noise drowns out the edge! (Slide 56)',
                true,
                'none',
              )}
              {render1DPlot(
                plots1D.dog,
                '#15803d',
                -0.35,
                1.15,
                '3. Derivative of Gaussian I * (∂G/∂x) → Clean PEAK at edge! (Slide 58)',
                true,
                'peak',
              )}
              {render1DPlot(
                plots1D.log,
                '#7e22ce',
                -0.75,
                0.75,
                '4. Laplacian of Gaussian I * (∂²G/∂x²) → Clean ZERO-CROSSING! (Slide 61)',
                true,
                'zero',
              )}
            </div>
          </div>

          {/* 2D Derivative Kernels (Prewitt, Sobel, LoG) + Interactive Gradient Vector (Slide 54-55 & 62) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Popular Derivative Kernels */}
            <div className="lg:col-span-7 paper-card rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                  Slides 54 &amp; 62 · Derivative Filters (All Sum to 0!)
                </div>
                <span className="px-2 py-0.5 rounded bg-[#ffedd5] border border-[#fdba74] text-[#c2410c] text-[10.5px] font-bold">
                  Σ weights = 0 ⇒ 0 on flat regions!
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3 space-y-1.5">
                  <div className="font-bold text-stone-900">Prewitt (Equal vertical average)</div>
                  <MathTex tex="G_x = \begin{bmatrix}-1&0&1\\-1&0&1\\-1&0&1\end{bmatrix},\; G_y = \begin{bmatrix}-1&-1&-1\\0&0&0\\1&1&1\end{bmatrix}" />
                </div>
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-3 space-y-1.5">
                  <div className="font-bold text-stone-900">Sobel (Gaussian-weighted center 2!)</div>
                  <MathTex tex="G_x = \begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix},\; G_y = \begin{bmatrix}-1&-2&-1\\0&0&0\\1&2&1\end{bmatrix}" />
                </div>
                <div className="sm:col-span-2 rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3 space-y-1.5">
                  <div className="font-bold text-[#7e22ce]">
                    Laplacian of Gaussian (LoG) — Circularly Symmetric (<MathTex tex="\nabla^2 G_\sigma = \frac{\partial^2 G_\sigma}{\partial x^2} + \frac{\partial^2 G_\sigma}{\partial y^2}" />)
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <MathTex tex="\begin{bmatrix}0&1&0\\1&-4&1\\0&1&0\end{bmatrix} \quad\text{or}\quad \begin{bmatrix}1&1&1\\1&-8&1\\1&1&1\end{bmatrix}" />
                    <span className="text-[11px] text-stone-600 max-w-xs">
                      Isotropic (detects edges in <strong>all directions at once</strong> in a single convolution — edges occur at <strong>zero-crossings</strong>!).
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive 2D Image Gradient Vector (Slide 55) */}
            <div className="lg:col-span-5 paper-card rounded-2xl p-5 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#1d4ed8] flex items-center gap-1.5">
                <Compass className="w-4 h-4" /> Slide 55 · Image Gradient Vector ∇I
              </div>

              <div className="flex items-center gap-4">
                <svg viewBox="0 0 130 130" className="w-32 h-32 shrink-0 rounded-xl border border-[#dfd7c6]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect x={0} y={0} width={130} height={130} fill="#fdfbf5" />
                  {/* Edge line (perpendicular to gradient!) */}
                  {gradMag > 1 && (
                    <line
                      x1={65 - (gradIy / gradMag) * 52}
                      y1={65 + (gradIx / gradMag) * 52}
                      x2={65 + (gradIy / gradMag) * 52}
                      y2={65 - (gradIx / gradMag) * 52}
                      stroke="#15803d"
                      strokeWidth={3}
                      strokeDasharray="5 3"
                    />
                  )}
                  {/* Gradient arrow (steepest ascent, image y points DOWN) */}
                  <line
                    x1={65}
                    y1={65}
                    x2={65 + (gradIx / 60) * 48}
                    y2={65 + (gradIy / 60) * 48}
                    stroke="#c2410c"
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                  <circle cx={65} cy={65} r={3.5} fill="#0f172a" />
                  <circle cx={65 + (gradIx / 60) * 48} cy={65 + (gradIy / 60) * 48} r={4} fill="#c2410c" />
                  <text x={8} y={16} fontSize={9.5} fill="#15803d" fontWeight={700}>Edge (⊥ ∇I)</text>
                  <text x={8} y={122} fontSize={9.5} fill="#c2410c" fontWeight={700}>∇I (ascent)</text>
                </svg>

                <div className="flex-1 space-y-2.5">
                  <SliderControl label={<MathTex tex="\partial I / \partial x" />} value={gradIx} min={-50} max={50} step={5} accent="camera" onChange={setGradIx} />
                  <SliderControl label={<MathTex tex="\partial I / \partial y" />} value={gradIy} min={-50} max={50} step={5} accent="translation" onChange={setGradIy} />
                </div>
              </div>

              <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-2.5 text-xs space-y-1">
                <div>
                  <strong>Strength:</strong>{' '}
                  <MathTex tex={`\\|\\nabla I\\| = \\sqrt{(${gradIx})^2 + (${gradIy})^2} = ${gradMag.toFixed(1)}`} />
                </div>
                <div>
                  <strong>Direction (⊥ to edge):</strong>{' '}
                  <MathTex tex={`\\theta = \\mathrm{atan2}(${gradIy}, ${gradIx}) = ${gradAngleDeg.toFixed(1)}^\\circ`} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: LIVE CANNY 4-STAGE PIPELINE + ZOOMED NMS INSPECTOR
         ===================================================================== */}
      {tab === 'canny_nms' && (
        <div className="space-y-6">
          {/* Live 4-Stage Canny Pipeline (Slides 69-75!) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#c2410c]">
                  Slides 69–75 · The Canny Edge Detector (1986)
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Tune Noise, Gaussian σ &amp; Threshold T to Watch All 4 Stages Live!
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCannyNoise(12);
                    setCannySigma(1.2);
                    setCannyThresh(36);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#f8f4ea] border border-[#dcd2bc] text-xs font-bold text-stone-700 hover:bg-[#eee7d8] cursor-pointer"
                >
                  Fine Details (Small σ)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCannyNoise(12);
                    setCannySigma(3.0);
                    setCannyThresh(68);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-xs font-bold text-[#15803d] cursor-pointer"
                >
                  Main Outlines Only (Big σ + High T)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <SliderControl
                label="Input Image Noise"
                value={cannyNoise}
                min={0}
                max={48}
                step={2}
                accent="image"
                onChange={setCannyNoise}
              />
              <SliderControl
                label={<span>DoG Scale <MathTex tex="\sigma" /> (removes fine texture!)</span>}
                value={cannySigma}
                min={0.8}
                max={3.8}
                step={0.2}
                decimals={1}
                unit=" px"
                accent="camera"
                onChange={setCannySigma}
              />
              <SliderControl
                label={<span>Gradient Threshold <MathTex tex="T" /></span>}
                value={cannyThresh}
                min={10}
                max={140}
                step={2}
                accent="translation"
                onChange={setCannyThresh}
              />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <GrayCanvas
                data={canny.gray}
                label="1. Grayscale Input"
                sub="Wing silhouette + bright spots + background stripes"
              />
              <GrayCanvas
                data={canny.magNorm}
                label="2. DoG Strength ‖∇I‖"
                sub="Convolve with ∂G/∂x, ∂G/∂y → magnitude"
              />
              <GrayCanvas
                data={canny.threshImg}
                label="3. Thresholded ‖∇I‖"
                sub="Zero out weak gradients (< T) — still THICK ridges!"
              />
              <GrayCanvas
                data={canny.nms}
                label="4. NMS Edge Thinning"
                sub="Keep ONLY local max along gradient → 1-px crisp edges!"
              />
            </div>

            <div className="rounded-xl bg-[#fef3c7]/70 border border-[#fcd34d] p-3 text-xs text-stone-800">
              <strong>Slide 75 Exam Question — “What parameters can we tune to remove high-frequency details?”</strong>{' '}
              (1) Increase the Gaussian smoothing scale <strong><MathTex tex="\sigma" /></strong> so fine leaf stripes get blurred away before taking gradients, and/or (2) raise the <strong>threshold <MathTex tex="T" /></strong> so weak edges are discarded!
            </div>
          </div>

          {/* Interactive Zoomed Non-Maximum Suppression (NMS) Inspector (Slides 73-74!) */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
                  Slides 73–74 · Understanding Check #13
                </div>
                <h3 className="text-base font-extrabold text-stone-900">
                  Interactive Non-Maxima Suppression (NMS): Click Any Pixel on the Thick Ridge!
                </h3>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${
                  nmsInfo.survives
                    ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]'
                    : 'bg-[#ffe4e6] text-[#be123c] border-[#fda4af]'
                }`}
              >
                {nmsInfo.survives ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Local Max → KEEP (Edge = 1)
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" /> Not Local Max → SUPPRESS (0)
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Clickable 5x5 Thick Gradient Ridge */}
              <div className="lg:col-span-5 flex flex-col items-center gap-2">
                <div className="text-xs font-bold text-stone-700">
                  Thick Gradient Magnitude ‖∇I‖ (Gradient points ↘ perpendicular to ridge)
                </div>
                <div className="grid grid-cols-5 gap-1 p-2 rounded-xl bg-[#1e293b] border border-stone-700">
                  {NMS_RIDGE.map((row, r) =>
                    row.map((val, c) => {
                      const isSel = r === nmsInfo.r && c === nmsInfo.c;
                      const isNeighbor =
                        (r === nmsInfo.r - 1 && c === nmsInfo.c - 1) ||
                        (r === nmsInfo.r + 1 && c === nmsInfo.c + 1);
                      const gray = Math.round((val / 100) * 245);
                      return (
                        <button
                          key={`nms-${r}-${c}`}
                          type="button"
                          onClick={() => setNmsCell([r, c])}
                          className={`w-12 h-12 rounded-md font-mono text-xs font-extrabold flex flex-col items-center justify-center transition cursor-pointer ${
                            isSel
                              ? 'ring-2 ring-[#f97316] scale-105 z-10'
                              : isNeighbor
                                ? 'ring-2 ring-[#38bdf8]'
                                : ''
                          }`}
                          style={{
                            backgroundColor: `rgb(${gray}, ${gray}, ${gray})`,
                            color: gray > 140 ? '#0f172a' : '#f8fafc',
                          }}
                        >
                          <span>{val}</span>
                          {isNeighbor && <span className="text-[8px] text-[#38bdf8] font-black">±∇I</span>}
                          {isSel && <span className="text-[8px] text-[#ea580c] font-black">YOU</span>}
                        </button>
                      );
                    }),
                  )}
                </div>
                <div className="text-[10.5px] text-stone-500 text-center">
                  Orange = selected pixel · Cyan = the 2 neighbors along the gradient direction <MathTex tex="\pm\theta" />!
                </div>
              </div>

              {/* Step-by-step NMS Decision Box */}
              <div className="lg:col-span-7 space-y-3 text-xs">
                <div className="rounded-xl bg-[#f8f4ea] border border-[#e5decb] p-4 space-y-2">
                  <div className="font-extrabold text-stone-900">
                    How NMS Decides Pixel ({nmsInfo.r}, {nmsInfo.c}):
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-stone-700">
                    <li>
                      Compute gradient direction <MathTex tex="\theta = \mathrm{atan2}(I_y, I_x)" /> (here <MathTex tex="45^\circ" /> ↘, perpendicular to the diagonal edge).
                    </li>
                    <li>
                      Read the two neighbor magnitudes along <MathTex tex="-\theta" /> (top-left) and <MathTex tex="+\theta" /> (bottom-right):
                      <div className="mt-1 font-mono font-bold flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8]">
                          Prev: {nmsInfo.hasPrev ? nmsInfo.prevVal : '0 (border)'}
                        </span>
                        <span>vs.</span>
                        <span className="px-2 py-0.5 rounded bg-[#ffedd5] text-[#c2410c]">
                          Center: {nmsInfo.val}
                        </span>
                        <span>vs.</span>
                        <span className="px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8]">
                          Next: {nmsInfo.hasNext ? nmsInfo.nextVal : '0 (border)'}
                        </span>
                      </div>
                    </li>
                    <li>
                      <strong>Rule:</strong> Keep pixel (<MathTex tex="= 1" />) <strong>only if</strong>{' '}
                      <MathTex tex="\text{Center} \ge \text{Prev}" /> AND <MathTex tex="\text{Center} \ge \text{Next}" />!
                      Otherwise suppress it to <strong>0</strong>.
                    </li>
                  </ol>
                </div>

                {/* Slide 76 Deep Learning Edge Detection Callout */}
                <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] p-3.5 space-y-1">
                  <div className="font-extrabold text-[#7e22ce] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Slide 76 · Modern Deep Learning Edge Detectors (HED &amp; EDTER)
                  </div>
                  <p className="text-stone-700 leading-relaxed">
                    Canny only reacts to raw brightness gradients (so background stripes or shadows trigger edges too).
                    Supervised detectors like <strong>HED</strong> (CNN, ICCV 2015 — &gt;30% better &amp; faster) and{' '}
                    <strong>EDTER</strong> (Transformer, CVPR 2022 — uses global long-range context first, then local details)
                    learn to predict <strong>human-perceived object boundaries</strong>!
                  </p>
                </div>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Summary Check: Why Canny Uses Both DoG AND Non-Maxima Suppression"
            knowns={
              <>Noisy grayscale image <MathTex tex="I" /> with sharp object boundaries and fine background texture.</>
            }
            formula={
              <MathTex
                tex="I_x = I * \frac{\partial G_\sigma}{\partial x},\quad I_y = I * \frac{\partial G_\sigma}{\partial y},\quad \|\nabla I\| = \sqrt{I_x^2 + I_y^2},\quad \theta = \mathrm{atan2}(I_y, I_x)"
                display
              />
            }
            substitution={
              <>
                Smoothing with <MathTex tex="G_\sigma" /> kills noise — <em>but</em> widens every sharp cliff into a multi-pixel thick bright band in <MathTex tex="\|\nabla I\|" />!
              </>
            }
            check={
              <>
                <strong>NMS</strong> walks perpendicular to each thick band (along <MathTex tex="\theta" />) and keeps only the single highest peak pixel, restoring crisp 1-pixel-wide contours <MathTex tex="\checkmark" />.
              </>
            }
          />

          <ExpandableDerivation title="Side-by-Side Comparison: Smoothing Filters vs. Derivative Filters (Slide 67)">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#eef8f0] border border-[#86efac] p-3 space-y-1">
                <div className="font-extrabold text-[#15803d]">Smoothing Filter (Low-Pass)</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Removes high-frequency components (noise/detail)</li>
                  <li>All weights are <strong>positive</strong></li>
                  <li>Weights <strong>sum to 1</strong> → preserves brightness of flat regions</li>
                </ul>
              </div>
              <div className="rounded-lg bg-[#fff7ed] border border-[#fdba74] p-3 space-y-1">
                <div className="font-extrabold text-[#c2410c]">Derivative Filter (High-Pass)</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Highlights high-frequency components (edges/contrast)</li>
                  <li>Has <strong>opposite signs</strong> (+ and −)</li>
                  <li>Weights <strong>sum to 0</strong> → zero response in flat regions</li>
                </ul>
              </div>
            </div>
          </ExpandableDerivation>
        </div>
      )}
    </div>
  );
}
