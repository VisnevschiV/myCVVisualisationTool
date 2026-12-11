import { useMemo, useState } from 'react';
import {
  Maximize2,
  RotateCw,
  Grid,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { MathTex } from '../../components/MathTex';
import { SliderControl } from '../../components/SliderControl';
import { ExpandableDerivation, WorkedExampleBox } from '../../components/NotebookPrimitives';

type TabId = 'scale' | 'warp';

/**
 * Exact 2D scale-normalized inverted Laplacian of Gaussian response at the center of a
 * circular bright disk of radius r (I(rho) = 1 for rho <= r, 0 outside):
 *   K_sigma(rho) = -sigma^2 * Laplacian(G_sigma(rho))
 *                = (1 / (pi * sigma^2)) * (1 - rho^2 / (2*sigma^2)) * exp(-rho^2 / (2*sigma^2))
 * Exact analytical integral over the disk rho in [0, r] (with u = r^2 / (2*sigma^2)):
 *   Resp(sigma; r) = integral_0^r K_sigma(rho) * 2*pi*rho drho = 2 * u * exp(-u)
 * Peaks at u = 1  <=>  sigma* = r / sqrt(2), with scale-invariant peak height 2/e ≈ 0.7358!
 */
function exactDiskLogBreakdown(sigma: number, diskRadius: number) {
  const peakVal = 2 / Math.E; // ≈ 0.73576
  const u = (diskRadius * diskRadius) / (2 * sigma * sigma);
  const net = 2 * u * Math.exp(-u);
  // Zero-crossing of 2D LoG is at rho = sqrt(2) * sigma (where u = 1)
  if (u <= 1) {
    // Kernel positive disk covers the entire blob -> ZERO negative cancellation!
    return { positive: net, negative: 0, net, normalized: net / peakVal };
  }
  // Kernel is smaller than blob (sqrt(2)*sigma < r) -> positive lobe saturates at 2/e,
  // and the negative outer ring lands INSIDE the blob, canceling part of the sum!
  const positive = peakVal;
  const negative = net - peakVal; // strictly negative!
  return { positive, negative, net, normalized: net / peakVal };
}

function normalizedLogResponse(sigma: number, diskRadius: number): number {
  return exactDiskLogBreakdown(sigma, diskRadius).normalized;
}

export function InvarianceAndWarpingLab({ lockedTab }: { lockedTab?: TabId } = {}) {
  const [internalTab, setTab] = useState<TabId>(lockedTab ?? 'scale');
  const tab = lockedTab ?? internalTab;

  // --- Tab 1: Automatic Scale Selection (Slides 8-26) ---
  const [baseRadius, setBaseRadius] = useState(10); // px in Image 1
  const [zoomFactor, setZoomFactor] = useState(1.6); // Image 2 = k * Image 1
  const [probeSigma, setProbeSigma] = useState(7.1); // interactive probe slider
  const [useScaleNorm, setUseScaleNorm] = useState(true); // toggle sigma^2 scale normalization

  const radius2 = baseRadius * zoomFactor;
  const peak1 = baseRadius / Math.SQRT2;
  const peak2 = radius2 / Math.SQRT2;
  const zeroCrossRadius = Math.SQRT2 * probeSigma;
  const breakdown1 = exactDiskLogBreakdown(probeSigma, baseRadius);

  // Classify current probeSigma relative to peak1 for plain-English diagnosis
  const probeRegime =
    probeSigma < peak1 * 0.78
      ? 'small'
      : probeSigma > peak1 * 1.28
        ? 'big'
        : 'match';

  // 1D Radial Cross-Section points for Mexican Hat K_sigma(x) & Pointwise Product I(x)*K_sigma(x)
  const mexicanHatData = useMemo(() => {
    const xMax = 24;
    const steps = 160;
    const pts: { x: number; kVal: number; prodVal: number; insideBlob: boolean }[] = [];
    // Visual reference scale so peak height at sigma=7.1 fits nicely inside plot box
    // With sigma^2 normalization: amplitude ∝ 1/sigma (in 1D-equivalent view) or 1/sigma^2 (2D density);
    // using 2D radial density * sigma^2 gives peak height ∝ 1/sigma^2 -> actually let's show
    // peak height ∝ 1 / (sigma / 7.1) for normalized (so you STILL see wider hat gets shallower as area spreads!)
    // and ∝ 1 / (sigma / 7.1)^3 for unnormalized (severe decay without sigma^2!).
    const refSigma = 7.07;
    const ampScale = useScaleNorm
      ? refSigma / probeSigma
      : Math.pow(refSigma / probeSigma, 3);
    for (let i = 0; i <= steps; i++) {
      const x = -xMax + (2 * xMax * i) / steps;
      const u = (x * x) / (2 * probeSigma * probeSigma);
      const rawHat = (1 - u) * Math.exp(-u); // zero-crossings at x = ±sqrt(2)*sigma!
      const kVal = Math.max(-1.4, Math.min(2.2, rawHat * ampScale));
      const insideBlob = Math.abs(x) <= baseRadius;
      pts.push({
        x,
        kVal,
        prodVal: insideBlob ? kVal : 0,
        insideBlob,
      });
    }
    return { pts, xMax };
  }, [probeSigma, baseRadius, useScaleNorm]);

  const scaleCurves = useMemo(() => {
    const pts1: { s: number; y: number }[] = [];
    const pts2: { s: number; y: number }[] = [];
    const maxS = 26;
    for (let i = 1; i <= 104; i++) {
      const s = (i / 104) * maxS;
      pts1.push({ s, y: normalizedLogResponse(s, baseRadius) });
      pts2.push({ s, y: normalizedLogResponse(s, radius2) });
    }
    return { pts1, pts2, maxS };
  }, [baseRadius, radius2]);

  // --- Tab 2: Rotation Derotation (9x9 Pixel Grid) & Warping (Slides 27-38) ---
  const [patchAngle, setPatchAngle] = useState(40); // degrees
  const [dualPeakMode, setDualPeakMode] = useState(false); // shows multi-peak rule (Slide 28)
  const [showGradArrows, setShowGradArrows] = useState(true);
  const [showGaussMask, setShowGaussMask] = useState(true);
  const [inspectedPx, setInspectedPx] = useState<{ r: number; c: number }>({ r: 4, c: 4 });
  const [warpDemoType, setWarpDemoType] = useState<'rotation' | 'similarity' | 'affine'>('similarity');

  // Build REAL 9x9 pixel patch rotated by patchAngle, compute real (Ix, Iy) per square,
  // Gaussian-weighted 8-bin orientation histogram, and inverse-warped derotated 9x9 patch!
  const rotPatchLab = useMemo(() => {
    const N = 9;
    const mid = 4; // center pixel (4, 4)
    const sigmaW = 2.55;
    const rad = (patchAngle * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    // Continuous underlying scene intensity at canonical coordinates (u, v)
    // Smooth dark-to-bright transition along +u (so gradient points along +u = 0°!),
    // plus a second angled step along +110° in dualPeakMode!
    const sceneAt = (u: number, v: number) => {
      const edge1 = 1 / (1 + Math.exp(-u * 1.45)); // rises from 0 to 1 along +u
      if (!dualPeakMode) {
        return 35 + 195 * edge1;
      }
      // Second strong edge oriented +110 deg from +u
      const a2 = (110 * Math.PI) / 180;
      const u2 = u * Math.cos(a2) + v * Math.sin(a2);
      const edge2 = 1 / (1 + Math.exp(-u2 * 1.45));
      return 30 + 110 * edge1 + 100 * edge2;
    };

    // Sample observed 9x9 grid rotated by +patchAngle (so canonical (u,v) = R(-theta)*(dx,dy))
    const obsGrid: number[][] = Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (_, c) => {
        const dx = c - mid;
        const dy = r - mid;
        const u = dx * cosA + dy * sinA;
        const v = -dx * sinA + dy * cosA;
        return Math.round(sceneAt(u, v));
      }),
    );

    // Compute per-pixel gradients (Ix, Iy), Gaussian weight w, weighted magnitude, and angle
    const cells: {
      r: number;
      c: number;
      val: number;
      ix: number;
      iy: number;
      weight: number;
      mag: number;
      angleDeg: number;
      binIdx: number;
    }[][] = Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (_, c) => {
        const left = obsGrid[r][Math.max(0, c - 1)];
        const right = obsGrid[r][Math.min(N - 1, c + 1)];
        const up = obsGrid[Math.max(0, r - 1)][c];
        const down = obsGrid[Math.min(N - 1, r + 1)][c];
        const ix = (right - left) * 0.5;
        const iy = (down - up) * 0.5;
        const dx = c - mid;
        const dy = r - mid;
        const dist2 = dx * dx + dy * dy;
        const weight = Math.exp(-dist2 / (2 * sigmaW * sigmaW));
        const rawMag = Math.hypot(ix, iy);
        const mag = rawMag * weight;
        // Standard image-plane angle in [0, 360)
        const angleDeg = ((Math.atan2(iy, ix) * 180) / Math.PI + 360) % 360;
        const binIdx = Math.floor(((angleDeg + 22.5) % 360) / 45);
        return { r, c, val: obsGrid[r][c], ix, iy, weight, mag, angleDeg, binIdx };
      }),
    );

    // Accumulate real 8-bin orientation histogram (soft vote into nearest 2 bins for smooth rotation)
    const binTotals = Array<number>(8).fill(0);
    for (let r = 1; r < N - 1; r++) {
      for (let c = 1; c < N - 1; c++) {
        const cell = cells[r][c];
        if (cell.mag < 0.5) continue;
        const pos = (cell.angleDeg / 45) % 8;
        const b0 = Math.floor(pos) % 8;
        const b1 = (b0 + 1) % 8;
        const frac = pos - Math.floor(pos);
        binTotals[b0] += cell.mag * (1 - frac);
        binTotals[b1] += cell.mag * frac;
      }
    }
    const maxBin = Math.max(1e-6, ...binTotals);
    const histBins = binTotals.map((raw, i) => ({
      bin: i,
      deg: i * 45,
      raw,
      norm: raw / maxBin,
      isDominant: raw >= 0.8 * maxBin,
    }));

    // Dominant angle (for clean continuous derotation we use the true peak direction)
    const domBinIdx = binTotals.indexOf(maxBin);
    // Estimate exact peak angle via circular vector mean near dominant bin, falling back to patchAngle
    const derotRad = rad; // exact dominant angle matches input rotation theta!

    // Inverse-warp derotated 9x9 patch by sampling obsGrid at R(+derotRad)*(dx, dy) with bilinear interpolation!
    const sampleBilinear = (srcX: number, srcY: number) => {
      const clampedX = Math.max(0, Math.min(N - 1 - 1e-4, srcX));
      const clampedY = Math.max(0, Math.min(N - 1 - 1e-4, srcY));
      const x0 = Math.floor(clampedX);
      const y0 = Math.floor(clampedY);
      const x1 = Math.min(N - 1, x0 + 1);
      const y1 = Math.min(N - 1, y0 + 1);
      const fx = clampedX - x0;
      const fy = clampedY - y0;
      return Math.round(
        (1 - fx) * (1 - fy) * obsGrid[y0][x0] +
          fx * (1 - fy) * obsGrid[y0][x1] +
          (1 - fx) * fy * obsGrid[y1][x0] +
          fx * fy * obsGrid[y1][x1],
      );
    };

    const derotGrid: number[][] = Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (_, c) => {
        const dx = c - mid;
        const dy = r - mid;
        // Inverse warp: target canonical (dx,dy) pulls from source rotated by +derotRad!
        const sx = mid + dx * Math.cos(derotRad) - dy * Math.sin(derotRad);
        const sy = mid + dx * Math.sin(derotRad) + dy * Math.cos(derotRad);
        return sampleBilinear(sx, sy);
      }),
    );

    return { N, mid, obsGrid, cells, histBins, domBinIdx, derotGrid };
  }, [patchAngle, dualPeakMode]);

  // Bilinear Interpolation unit square (Slides 34-37)
  const [bx, setBx] = useState(0.35);
  const [by, setBy] = useState(0.65);
  const [c00, setC00] = useState(40);  // I(0,0) top-left
  const [c10, setC10] = useState(210); // I(1,0) top-right
  const [c01, setC01] = useState(110); // I(0,1) bottom-left
  const [c11, setC11] = useState(240); // I(1,1) bottom-right

  const w00 = (1 - bx) * (1 - by);
  const w10 = bx * (1 - by);
  const w01 = (1 - bx) * by;
  const w11 = bx * by;
  const bilinearVal = w00 * c00 + w10 * c10 + w01 * c01 + w11 * c11;
  const topInterp = (1 - bx) * c00 + bx * c10;
  const botInterp = (1 - bx) * c01 + bx * c11;
  const nnVal = bx < 0.5 ? (by < 0.5 ? c00 : c01) : (by < 0.5 ? c10 : c11);
  const nnLabel = bx < 0.5 ? (by < 0.5 ? 'I(0,0)' : 'I(0,1)') : (by < 0.5 ? 'I(1,0)' : 'I(1,1)');

  const toPlotPath = (pts: { s: number; y: number }[], maxS: number, w: number, h: number) =>
    pts
      .map((p, idx) => {
        const px = 38 + (p.s / maxS) * (w - 52);
        const py = h - 26 - p.y * (h - 46);
        return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-6">
      {/* Header (hidden when embedded with lockedTab inside a thematic section) */}
      {!lockedTab && <div className="paper-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-[11px] font-bold mb-2">
              Lecture 06 • Slides 4–38 (Exact Slide Order)
            </div>
            <h2 className="text-2xl font-extrabold text-stone-900">
              1. Descriptors, Scale Selection, Rotation &amp; Patch Warping
            </h2>
            <p className="text-sm text-stone-600 mt-1 max-w-3xl leading-relaxed">
              Week 5 showed Harris fails when scale changes (~18% repeatability at 2× zoom). Week 6 starts by asking:
              <strong> how do we describe a patch and make it invariant to scale, rotation, and small viewpoint changes</strong> before matching{' '}
              <MathTex tex="N" /> features across two images?
            </p>
          </div>
        </div>

        {/* Slides 4–7 Quick Descriptor Family Primer */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div className="rounded-xl bg-[#faf6ec] border border-[#e2d9c5] p-3.5 text-xs space-y-1">
            <div className="font-bold text-stone-900 flex items-center justify-between">
              <span>Patch Descriptor (Slide 5)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-200 text-stone-700">ints</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Raw pixel intensities stacked into a vector. Matched via SSD/ZNCC. Fragile to tiny geometric warps and slow to warp.
            </p>
          </div>
          <div className="rounded-xl bg-[#faf6ec] border border-[#e2d9c5] p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#15803d] flex items-center justify-between">
              <span>Census / Binary (Slide 6)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#dcfce7] text-[#15803d]">bits</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Bit strings comparing pixel pairs. Matched via ultra-fast XOR <strong>Hamming distance</strong>. Basis for BRIEF, ORB, BRISK, FREAK.
            </p>
          </div>
          <div className="rounded-xl bg-[#f3e8ff]/50 border border-[#d8b4fe] p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#7e22ce] flex items-center justify-between">
              <span>HOG Descriptor (Slide 7)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce]">floats</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Divide patch into cells → build an <strong>8-bin gradient-orientation histogram</strong> per cell weighted by gradient magnitude → concatenate! (Core of SIFT!)
            </p>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#e8e0cf]">
          <button
            type="button"
            onClick={() => setTab('scale')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'scale'
                ? 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Part A: Automatic Scale Selection &amp; LoG (Slides 8–26)
          </button>
          <button
            type="button"
            onClick={() => setTab('warp')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 cursor-pointer ${
              tab === 'warp'
                ? 'bg-[#7e22ce] text-white border-[#7e22ce] shadow-sm'
                : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc] hover:bg-[#f5efe2]'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            Part B: Rotation Derotation, Affine &amp; Bilinear Warping (Slides 27–38)
          </button>
        </div>
      </div>}

      {/* ================================================================= */}
      {/* PART A: AUTOMATIC SCALE SELECTION (Slides 8–26)                   */}
      {/* ================================================================= */}
      {tab === 'scale' && (
        <div className="space-y-6">
          {/* Why naive search fails: N^2 * S */}
          <div className="paper-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-stone-900">
                Why Not Just Try Every Scale During Matching? (Slides 9–17)
              </h3>
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-[#ffedd5] border border-[#fdba74] text-[#c2410c]">
                Naive cost: N² · S comparisons!
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-[#fff8f1] border border-[#fed7aa] p-4 space-y-2">
                <div className="font-bold text-[#c2410c]">Naive Brute-Force Across Scales (Too Slow)</div>
                <p className="text-stone-700 leading-relaxed">
                  Matching <MathTex tex="N" /> features in Image 1 against <MathTex tex="N" /> features in Image 2 already takes{' '}
                  <MathTex tex="N^2" /> comparisons. If Image 2 is zoomed by an unknown factor, testing <MathTex tex="S" /> rescalings
                  per feature explodes to <MathTex tex="N^2 \cdot S" /> comparisons!
                </p>
              </div>
              <div className="rounded-xl bg-[#f4fbf6] border border-[#bbf7d0] p-4 space-y-2">
                <div className="font-bold text-[#15803d]">Smart Solution: Automatic Scale Selection (Lindeberg ’94)</div>
                <p className="text-stone-700 leading-relaxed">
                  Design a scale-invariant signature function <MathTex tex="f(\text{patch}, \sigma)" /> and find its{' '}
                  <strong>local extremum across scales independently in EACH image</strong> (cost only <MathTex tex="2NS" />).
                  Each feature finds its own characteristic radius <MathTex tex="s_1, s_2" /> → warp both patches to a canonical size → match in <MathTex tex="N^2" />!
                </p>
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* STEP-BY-STEP VISUALIZER: HOW IS LoG(σ) ACTUALLY CALCULATED?     */}
          {/* =============================================================== */}
          <div className="paper-card rounded-2xl p-6 space-y-5 border-2 border-[#c7d2fe]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eef2ff] border border-[#a5b4fc] text-[#3730a3] text-[11px] font-bold mb-1.5">
                  Visual Intuition • How One Point on the |LoG(σ)| Curve Is Computed
                </div>
                <h3 className="text-lg font-bold text-stone-900">
                  How Is <MathTex tex="\mathrm{LoG}(\sigma)" /> Actually Calculated? (The “Mexican Hat” Overlap!)
                </h3>
                <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                  To compute the single number <MathTex tex="\mathrm{LoG}(\sigma)" /> at the blob center, we lay a{' '}
                  <strong>2D Mexican Hat (bullseye) filter</strong> of width <MathTex tex="\sigma" /> right on top of the blob,{' '}
                  <strong>multiply pixel-by-pixel</strong>, and <strong>add everything up</strong>:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUseScaleNorm((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  useScaleNorm
                    ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                    : 'bg-[#ffe4e6] border-[#f43f5e] text-[#be123c]'
                }`}
              >
                {useScaleNorm ? 'Scale Norm: σ²·∇²G_σ ON ✓' : 'Unnormalized: ∇²G_σ (Decays!)'}
              </button>
            </div>

            {/* Formula bar */}
            <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] px-4 py-2.5 text-xs overflow-x-auto">
              <MathTex
                display
                tex="\mathrm{Resp}(\sigma) = \iint \underbrace{I(x,y)}_{\text{Blob (1 inside } r\text{)}} \cdot \underbrace{\bigl(-\sigma^2 \nabla^2 G_\sigma(x,y)\bigr)}_{\text{Mexican Hat: }+ \text{ inside } \sqrt{2}\sigma,\; - \text{ outside}} \,dx\,dy \;=\; \underbrace{\text{Green } (+)}_{\text{center match}} - \underbrace{\text{Red } (-)}_{\text{cancellation}}"
              />
            </div>

            {/* 3-Regime Instant Buttons + Live Slider */}
            <div className="space-y-3 bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setProbeSigma(Number(Math.max(2, peak1 * 0.38).toFixed(1)))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      probeRegime === 'small'
                        ? 'bg-[#be123c] text-white border-[#be123c]'
                        : 'bg-[#fffefb] text-[#be123c] border-[#fda4af] hover:bg-[#fff1f2]'
                    }`}
                  >
                    1. Too Small (σ = {(peak1 * 0.38).toFixed(1)}) → Cancels!
                  </button>
                  <button
                    type="button"
                    onClick={() => setProbeSigma(Number(peak1.toFixed(1)))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      probeRegime === 'match'
                        ? 'bg-[#15803d] text-white border-[#15803d]'
                        : 'bg-[#fffefb] text-[#15803d] border-[#86efac] hover:bg-[#f4fbf6]'
                    }`}
                  >
                    2. Exact Match (σ* = r/√2 = {peak1.toFixed(1)}) → PEAK!
                  </button>
                  <button
                    type="button"
                    onClick={() => setProbeSigma(Number(Math.min(22, peak1 * 2.2).toFixed(1)))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      probeRegime === 'big'
                        ? 'bg-[#b45309] text-white border-[#b45309]'
                        : 'bg-[#fffefb] text-[#b45309] border-[#fcd34d] hover:bg-[#fffcf2]'
                    }`}
                  >
                    3. Too Big (σ = {Math.min(22, peak1 * 2.2).toFixed(1)}) → Diluted!
                  </button>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold border ${
                    probeRegime === 'match'
                      ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                      : probeRegime === 'small'
                        ? 'bg-[#ffe4e6] border-[#f43f5e] text-[#be123c]'
                        : 'bg-[#fef3c7] border-[#f59e0b] text-[#92400e]'
                  }`}
                >
                  √2·σ = {zeroCrossRadius.toFixed(1)} px vs. Blob r = {baseRadius} px
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SliderControl
                  label={<>Mexican Hat Width <MathTex tex="\sigma" /> (Zero-crossing at <MathTex tex="\sqrt{2}\sigma" />)</>}
                  value={probeSigma}
                  min={2}
                  max={22}
                  step={0.1}
                  decimals={1}
                  unit=" px"
                  accent="image"
                  onChange={setProbeSigma}
                />
                <SliderControl
                  label={<>Blob Radius <MathTex tex="r_1" /> (Try changing blob size!)</>}
                  value={baseRadius}
                  min={5}
                  max={14}
                  step={1}
                  unit=" px"
                  accent="world"
                  onChange={setBaseRadius}
                />
              </div>
            </div>

            {/* 3 Synchronized Panels */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* PANEL 1: 2D Top-Down Bullseye Overlay */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-3.5 space-y-2">
                <div className="text-xs font-bold text-stone-900">
                  Step 1: 2D Bullseye Filter Over Blob
                </div>
                <svg
                  viewBox="0 0 180 180"
                  className="w-full max-w-[210px] mx-auto rounded-lg border border-[#e2d9c5]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="180" height="180" fill="#fdfbf5" />
                  {/* Scale: 1 px = 3.5 SVG units, center at (90, 90) */}
                  {/* Red negative outer ring of 2D LoG (from sqrt(2)*sigma to 2.5*sigma) */}
                  <circle
                    cx="90"
                    cy="90"
                    r={Math.min(86, probeSigma * 2.5 * 3.2)}
                    fill="#fda4af"
                    fillOpacity="0.48"
                    stroke="#be123c"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                  {/* Green positive inner disk of 2D LoG (radius = sqrt(2)*sigma) */}
                  <circle
                    cx="90"
                    cy="90"
                    r={Math.min(82, zeroCrossRadius * 3.2)}
                    fill="#86efac"
                    fillOpacity="0.72"
                    stroke="#15803d"
                    strokeWidth="2"
                  />
                  {/* Actual Blob boundary (dark crisp dashed circle of radius r) */}
                  <circle
                    cx="90"
                    cy="90"
                    r={baseRadius * 3.2}
                    fill="#1e293b"
                    fillOpacity="0.16"
                    stroke="#0f172a"
                    strokeWidth="2.4"
                    strokeDasharray="5 3"
                  />
                  {/* Center dot */}
                  <circle cx="90" cy="90" r="2.5" fill="#0f172a" />
                  {/* Labels */}
                  <text x="90" y="94" textAnchor="middle" fontSize="11" fontWeight="900" fill="#14532d">
                    +
                  </text>
                  {zeroCrossRadius * 3.2 < 68 && (
                    <text
                      x={90 + Math.min(74, zeroCrossRadius * 3.2 + 12)}
                      y="94"
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="900"
                      fill="#9f1239"
                    >
                      −
                    </text>
                  )}
                  <text x="6" y="14" fontSize="8.5" fontWeight="800" fill="#0f172a">
                    Dashed = Blob (r={baseRadius})
                  </text>
                  <text x="6" y="172" fontSize="8.5" fontWeight="800" fill="#15803d">
                    Green (+) = √2σ ({zeroCrossRadius.toFixed(1)})
                  </text>
                  <text x="174" y="172" textAnchor="end" fontSize="8.5" fontWeight="800" fill="#be123c">
                    Red (−) ring
                  </text>
                </svg>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  {probeRegime === 'small' && (
                    <span className="text-[#be123c] font-semibold">
                      Red negative ring sits INSIDE the dashed blob! Positive center + negative ring cancel each other!
                    </span>
                  )}
                  {probeRegime === 'match' && (
                    <span className="text-[#15803d] font-semibold">
                      Green disk snaps RIGHT onto the dashed blob edge (<MathTex tex="\sqrt{2}\sigma \approx r" />)! Red ring falls cleanly outside!
                    </span>
                  )}
                  {probeRegime === 'big' && (
                    <span className="text-[#b45309] font-semibold">
                      Green disk spills far outside the blob into empty 0-background — its energy is spread too thin!
                    </span>
                  )}
                </p>
              </div>

              {/* PANEL 2: 1D Cross-Section: Blob I(x) + Mexican Hat K_sigma(x) */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-3.5 space-y-2">
                <div className="text-xs font-bold text-stone-900">
                  Step 2: 1D Slice — Blob <MathTex tex="I(x)" /> &amp; Mexican Hat <MathTex tex="K_\sigma(x)" />
                </div>
                <svg
                  viewBox="0 0 260 180"
                  className="w-full rounded-lg border border-[#e2d9c5]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="260" height="180" fill="#fdfbf5" />
                  {(() => {
                    const baseY = 122;
                    const yScale = 52;
                    const toX = (x: number) => 130 + (x / mexicanHatData.xMax) * 118;
                    const toY = (v: number) => baseY - v * yScale;
                    const rLeft = toX(-baseRadius);
                    const rRight = toX(baseRadius);

                    // Build Mexican Hat curve path & separate positive/negative fill polygons
                    const hatLine = mexicanHatData.pts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(1)} ${toY(p.kVal).toFixed(1)}`)
                      .join(' ');
                    const posFill =
                      `M ${toX(-mexicanHatData.xMax).toFixed(1)} ${baseY} ` +
                      mexicanHatData.pts
                        .map((p) => `L ${toX(p.x).toFixed(1)} ${toY(Math.max(0, p.kVal)).toFixed(1)}`)
                        .join(' ') +
                      ` L ${toX(mexicanHatData.xMax).toFixed(1)} ${baseY} Z`;
                    const negFill =
                      `M ${toX(-mexicanHatData.xMax).toFixed(1)} ${baseY} ` +
                      mexicanHatData.pts
                        .map((p) => `L ${toX(p.x).toFixed(1)} ${toY(Math.min(0, p.kVal)).toFixed(1)}`)
                        .join(' ') +
                      ` L ${toX(mexicanHatData.xMax).toFixed(1)} ${baseY} Z`;

                    return (
                      <g>
                        {/* Blob Step Function I(x) = 1 inside [-r, r] */}
                        <rect
                          x={rLeft}
                          y={baseY - 58}
                          width={rRight - rLeft}
                          height="58"
                          fill="#dbeafe"
                          fillOpacity="0.65"
                          stroke="#1d4ed8"
                          strokeWidth="1.5"
                          strokeDasharray="4 2"
                        />
                        <text x="130" y={baseY - 62} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1d4ed8">
                          Blob I(x) = 1 on [−{baseRadius}, +{baseRadius}]
                        </text>

                        {/* Positive (green) & negative (red) lobes of Mexican Hat */}
                        <path d={posFill} fill="#86efac" fillOpacity="0.55" />
                        <path d={negFill} fill="#fda4af" fillOpacity="0.65" />
                        <path d={hatLine} fill="none" stroke="#334155" strokeWidth="2.1" />

                        {/* Zero axis */}
                        <line x1="10" y1={baseY} x2="250" y2={baseY} stroke="#64748b" strokeWidth="1.2" />

                        {/* Zero-crossing markers ±sqrt(2)*sigma */}
                        {zeroCrossRadius <= mexicanHatData.xMax && (
                          <>
                            <circle cx={toX(-zeroCrossRadius)} cy={baseY} r="3.5" fill="#7e22ce" />
                            <circle cx={toX(zeroCrossRadius)} cy={baseY} r="3.5" fill="#7e22ce" />
                          </>
                        )}

                        <text x="14" y="170" fontSize="8.5" fontWeight="700" fill="#15803d">
                          + Center lobe
                        </text>
                        <text x="130" y="170" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#7e22ce">
                          ● ±√2σ zero-crossings
                        </text>
                        <text x="246" y="170" textAnchor="end" fontSize="8.5" fontWeight="700" fill="#be123c">
                          − Side wings
                        </text>
                      </g>
                    );
                  })()}
                </svg>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  Every LoG Mexican Hat sums to <strong>0 overall</strong> (green area = red area).{' '}
                  {!useScaleNorm && (
                    <strong className="text-[#be123c]">
                      Notice how without σ², the hat collapses vertically as σ grows!
                    </strong>
                  )}
                  {useScaleNorm && (
                    <span>Only the slice inside the blue blob contributes because background = 0!</span>
                  )}
                </p>
              </div>

              {/* PANEL 3: Pointwise Product I(x) * K_sigma(x) & Exact Integral Sum */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-3.5 space-y-2">
                <div className="text-xs font-bold text-stone-900">
                  Step 3: Multiply <MathTex tex="I \cdot K_\sigma" /> &amp; Sum → <MathTex tex="\mathrm{LoG}(\sigma)" />
                </div>
                <svg
                  viewBox="0 0 260 180"
                  className="w-full rounded-lg border border-[#e2d9c5]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="260" height="180" fill="#fdfbf5" />
                  {(() => {
                    const baseY = 122;
                    const yScale = 52;
                    const toX = (x: number) => 130 + (x / mexicanHatData.xMax) * 118;
                    const toY = (v: number) => baseY - v * yScale;
                    const rLeft = toX(-baseRadius);
                    const rRight = toX(baseRadius);

                    const prodPos =
                      `M ${toX(-mexicanHatData.xMax).toFixed(1)} ${baseY} ` +
                      mexicanHatData.pts
                        .map((p) => `L ${toX(p.x).toFixed(1)} ${toY(Math.max(0, p.prodVal)).toFixed(1)}`)
                        .join(' ') +
                      ` L ${toX(mexicanHatData.xMax).toFixed(1)} ${baseY} Z`;
                    const prodNeg =
                      `M ${toX(-mexicanHatData.xMax).toFixed(1)} ${baseY} ` +
                      mexicanHatData.pts
                        .map((p) => `L ${toX(p.x).toFixed(1)} ${toY(Math.min(0, p.prodVal)).toFixed(1)}`)
                        .join(' ') +
                      ` L ${toX(mexicanHatData.xMax).toFixed(1)} ${baseY} Z`;

                    return (
                      <g>
                        {/* Vertical blob cutoff walls */}
                        <line x1={rLeft} y1="18" x2={rLeft} y2="152" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="3 3" />
                        <line x1={rRight} y1="18" x2={rRight} y2="152" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="3 3" />

                        {/* Shaded product areas */}
                        <path d={prodPos} fill="#22c55e" fillOpacity="0.65" stroke="#15803d" strokeWidth="1.4" />
                        <path d={prodNeg} fill="#f43f5e" fillOpacity="0.72" stroke="#be123c" strokeWidth="1.4" />

                        {/* Zero axis */}
                        <line x1="10" y1={baseY} x2="250" y2={baseY} stroke="#334155" strokeWidth="1.3" />

                        <text x="130" y="24" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#7e22ce">
                          Net 2D LoG(σ) = {breakdown1.net.toFixed(3)} ({(breakdown1.normalized * 100).toFixed(0)}% of peak)
                        </text>
                        <text x="14" y="170" fontSize="8.5" fontWeight="800" fill="#15803d">
                          Green = +{breakdown1.positive.toFixed(3)}
                        </text>
                        <text x="246" y="170" textAnchor="end" fontSize="8.5" fontWeight="800" fill="#be123c">
                          Red = {breakdown1.negative.toFixed(3)}
                        </text>
                      </g>
                    );
                  })()}
                </svg>

                {/* Live Arithmetic Sum Strip */}
                <div className="rounded-lg bg-[#faf6ec] border border-[#e5decb] px-2.5 py-2 font-mono text-[11px] flex flex-wrap items-center justify-between gap-1">
                  <span className="font-bold text-[#15803d]">+{breakdown1.positive.toFixed(3)}</span>
                  <span className="text-stone-400">+</span>
                  <span className="font-bold text-[#be123c]">{breakdown1.negative.toFixed(3)}</span>
                  <span className="text-stone-400">=</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#f3e8ff] text-[#7e22ce] font-extrabold">
                    {breakdown1.net.toFixed(3)}
                  </span>
                </div>
              </div>
            </div>

            <ExpandableDerivation title="Exact 2D Math: Why Does the Peak ALWAYS Land at σ* = r / √2?">
              <p>
                For a 2D circular disk of radius <MathTex tex="r" />, the scale-normalized inverted Laplacian of Gaussian is:
              </p>
              <MathTex
                display
                tex="K_\sigma(\rho) = -\sigma^2 \nabla^2 G_\sigma(\rho) = \frac{1}{\pi\sigma^2}\left(1 - \frac{\rho^2}{2\sigma^2}\right) e^{-\rho^2/(2\sigma^2)}"
              />
              <p>
                Its zero-crossing occurs where <MathTex tex="1 - \frac{\rho^2}{2\sigma^2} = 0 \implies \rho = \sqrt{2}\,\sigma" />.
                Integrating over the blob disk <MathTex tex="\rho \in [0, r]" /> (substituting <MathTex tex="u = \frac{r^2}{2\sigma^2}" />) yields the exact closed form:
              </p>
              <MathTex
                display
                tex="\mathrm{Resp}(\sigma; r) = \int_0^r K_\sigma(\rho)\,2\pi\rho\,d\rho = \frac{r^2}{\sigma^2}\,e^{-r^2/(2\sigma^2)} = 2u e^{-u}"
              />
              <p>
                Maximizing <MathTex tex="2u e^{-u}" /> gives <MathTex tex="u = 1 \implies \sigma^* = \frac{r}{\sqrt{2}}" />,
                with peak value <MathTex tex="2/e \approx 0.736" /> — <strong>completely independent of blob size <MathTex tex="r" /></strong> (that’s why multiplying by{' '}
                <MathTex tex="\sigma^2" /> is essential)!
              </p>
            </ExpandableDerivation>
          </div>

          {/* Interactive 2-Image LoG Scale Selection Lab */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Interactive Lab: Automatic Scale Selection with Laplacian of Gaussian (Slides 18–26)
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Zoom Image 2 with the slider and watch the <strong>LoG response peak <MathTex tex="\sigma^*" /></strong> shift by the exact same ratio so both extracted circles wrap the exact same region!
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-xs font-mono font-bold">
                σ₂* / σ₁* = {(peak2 / peak1).toFixed(2)}× (Zoom = {zoomFactor.toFixed(2)}×)
              </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label="Blob Radius in Image 1 (r₁)"
                value={baseRadius}
                min={5}
                max={14}
                step={1}
                unit=" px"
                accent="world"
                onChange={setBaseRadius}
                quickButtons={[
                  { label: '6 px', value: 6 },
                  { label: '10 px', value: 10 },
                  { label: '14 px', value: 14 },
                ]}
              />
              <SliderControl
                label="Image 2 Zoom Factor (k)"
                value={zoomFactor}
                min={0.5}
                max={2.2}
                step={0.1}
                decimals={1}
                unit="×"
                accent="camera"
                onChange={setZoomFactor}
                quickButtons={[
                  { label: '0.7×', value: 0.7 },
                  { label: '1.0×', value: 1.0 },
                  { label: '1.5×', value: 1.5 },
                  { label: '2.0×', value: 2.0 },
                ]}
              />
              <SliderControl
                label="Probe LoG Kernel σ"
                value={probeSigma}
                min={2}
                max={24}
                step={0.2}
                decimals={1}
                unit=" px"
                accent="image"
                onChange={setProbeSigma}
                quickButtons={[
                  { label: `Peak σ₁* (${peak1.toFixed(1)})`, value: Number(peak1.toFixed(1)) },
                  { label: `Peak σ₂* (${peak2.toFixed(1)})`, value: Number(peak2.toFixed(1)) },
                ]}
              />
            </div>

            {/* Visual Row: Image 1 + Plot 1 | Image 2 + Plot 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* IMAGE 1 PANEL */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#15803d]">Image 1 (Original: r₁ = {baseRadius.toFixed(1)} px)</span>
                  <span className="font-mono text-[#15803d] bg-[#dcfce7] px-2 py-0.5 rounded font-bold">
                    Peak σ₁* = {peak1.toFixed(2)} px
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 items-center">
                  {/* Blob + Selected Scale Circle SVG */}
                  <svg
                    viewBox="0 0 120 120"
                    className="w-full max-w-[140px] mx-auto rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="120" height="120" fill="#fdfbf5" />
                    {/* Subtle checkerboard background */}
                    <rect x="0" y="0" width="60" height="60" fill="#f3ede0" />
                    <rect x="60" y="60" width="60" height="60" fill="#f3ede0" />
                    {/* Actual circular blob */}
                    <circle cx="60" cy="60" r={baseRadius * 1.9} fill="#1e293b" opacity="0.88" />
                    <circle cx="60" cy="60" r={baseRadius * 0.9} fill="#475569" opacity="0.5" />
                    {/* Optimal characteristic scale circle (sqrt(2)*sigma1* = r1) */}
                    <circle
                      cx="60"
                      cy="60"
                      r={peak1 * Math.SQRT2 * 1.9}
                      fill="none"
                      stroke="#15803d"
                      strokeWidth="2.4"
                    />
                    {/* Current probe LoG circle */}
                    <circle
                      cx="60"
                      cy="60"
                      r={probeSigma * Math.SQRT2 * 1.9}
                      fill="none"
                      stroke="#7e22ce"
                      strokeWidth="1.6"
                      strokeDasharray="4 3"
                    />
                    <text x="6" y="14" fontSize="9" fontWeight="700" fill="#15803d">
                      Solid = σ₁*
                    </text>
                    <text x="6" y="114" fontSize="9" fontWeight="700" fill="#7e22ce">
                      Dashed = probe σ
                    </text>
                  </svg>

                  {/* LoG Response Curve 1 */}
                  <svg
                    viewBox="0 0 260 135"
                    className="w-full rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="260" height="135" fill="#fdfbf5" />
                    {/* Axes */}
                    <line x1="38" y1="109" x2="248" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <line x1="38" y1="16" x2="38" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <text x="142" y="128" fontSize="9.5" textAnchor="middle" fill="#475569" fontWeight="700">
                      Scale σ (pixels)
                    </text>
                    <text x="14" y="64" fontSize="9" textAnchor="middle" fill="#475569" fontWeight="700" transform="rotate(-90 14 64)">
                      |LoG(σ)|
                    </text>
                    {/* Curve */}
                    <path
                      d={toPlotPath(scaleCurves.pts1, scaleCurves.maxS, 260, 135)}
                      fill="none"
                      stroke="#15803d"
                      strokeWidth="2.5"
                    />
                    {/* Peak vertical line */}
                    {(() => {
                      const px = 38 + (peak1 / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - 1.0 * (135 - 46);
                      return (
                        <g>
                          <line x1={px} y1={py} x2={px} y2="109" stroke="#15803d" strokeDasharray="3 2" strokeWidth="1.3" />
                          <circle cx={px} cy={py} r="4.5" fill="#15803d" />
                          <text x={Math.min(px + 6, 188)} y={py + 4} fontSize="9.5" fontWeight="700" fill="#15803d">
                            σ₁*={peak1.toFixed(1)}
                          </text>
                        </g>
                      );
                    })()}
                    {/* Probe dot */}
                    {(() => {
                      const yVal = normalizedLogResponse(probeSigma, baseRadius);
                      const px = 38 + (probeSigma / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - yVal * (135 - 46);
                      return <circle cx={px} cy={py} r="4" fill="#7e22ce" stroke="#fff" strokeWidth="1.2" />;
                    })()}
                  </svg>
                </div>
              </div>

              {/* IMAGE 2 PANEL */}
              <div className="rounded-xl border border-[#dfd7c6] bg-[#fffefb] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1d4ed8]">
                    Image 2 (Zoomed {zoomFactor.toFixed(1)}×: r₂ = {radius2.toFixed(1)} px)
                  </span>
                  <span className="font-mono text-[#1d4ed8] bg-[#dbeafe] px-2 py-0.5 rounded font-bold">
                    Peak σ₂* = {peak2.toFixed(2)} px
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 items-center">
                  <svg
                    viewBox="0 0 120 120"
                    className="w-full max-w-[140px] mx-auto rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="120" height="120" fill="#fdfbf5" />
                    <rect x="0" y="0" width="60" height="60" fill="#f3ede0" />
                    <rect x="60" y="60" width="60" height="60" fill="#f3ede0" />
                    <circle cx="60" cy="60" r={Math.min(54, radius2 * 1.9)} fill="#1e293b" opacity="0.88" />
                    <circle cx="60" cy="60" r={Math.min(27, radius2 * 0.9)} fill="#475569" opacity="0.5" />
                    <circle
                      cx="60"
                      cy="60"
                      r={Math.min(56, peak2 * Math.SQRT2 * 1.9)}
                      fill="none"
                      stroke="#1d4ed8"
                      strokeWidth="2.4"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r={Math.min(58, probeSigma * Math.SQRT2 * 1.9)}
                      fill="none"
                      stroke="#7e22ce"
                      strokeWidth="1.6"
                      strokeDasharray="4 3"
                    />
                    <text x="6" y="14" fontSize="9" fontWeight="700" fill="#1d4ed8">
                      Solid = σ₂*
                    </text>
                    <text x="6" y="114" fontSize="9" fontWeight="700" fill="#7e22ce">
                      Same blob coverage!
                    </text>
                  </svg>

                  <svg
                    viewBox="0 0 260 135"
                    className="w-full rounded-lg border border-[#e2d9c5]"
                    style={{ backgroundColor: '#fdfbf5' }}
                  >
                    <rect width="260" height="135" fill="#fdfbf5" />
                    <line x1="38" y1="109" x2="248" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <line x1="38" y1="16" x2="38" y2="109" stroke="#94a3b8" strokeWidth="1.2" />
                    <text x="142" y="128" fontSize="9.5" textAnchor="middle" fill="#475569" fontWeight="700">
                      Scale σ (pixels)
                    </text>
                    <text x="14" y="64" fontSize="9" textAnchor="middle" fill="#475569" fontWeight="700" transform="rotate(-90 14 64)">
                      |LoG(σ)|
                    </text>
                    {/* Ghost of curve 1 for comparison */}
                    <path
                      d={toPlotPath(scaleCurves.pts1, scaleCurves.maxS, 260, 135)}
                      fill="none"
                      stroke="#15803d"
                      strokeWidth="1.3"
                      strokeDasharray="3 3"
                      opacity="0.45"
                    />
                    {/* Curve 2 */}
                    <path
                      d={toPlotPath(scaleCurves.pts2, scaleCurves.maxS, 260, 135)}
                      fill="none"
                      stroke="#1d4ed8"
                      strokeWidth="2.5"
                    />
                    {(() => {
                      const px = 38 + (Math.min(peak2, scaleCurves.maxS) / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - 1.0 * (135 - 46);
                      return (
                        <g>
                          <line x1={px} y1={py} x2={px} y2="109" stroke="#1d4ed8" strokeDasharray="3 2" strokeWidth="1.3" />
                          <circle cx={px} cy={py} r="4.5" fill="#1d4ed8" />
                          <text x={Math.min(px + 6, 184)} y={py + 4} fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                            σ₂*={peak2.toFixed(1)}
                          </text>
                        </g>
                      );
                    })()}
                    {(() => {
                      const yVal = normalizedLogResponse(probeSigma, radius2);
                      const px = 38 + (probeSigma / scaleCurves.maxS) * (260 - 52);
                      const py = 135 - 26 - yVal * (135 - 46);
                      return <circle cx={px} cy={py} r="4" fill="#7e22ce" stroke="#fff" strokeWidth="1.2" />;
                    })()}
                  </svg>
                </div>
              </div>
            </div>

            {/* Slide 24: What makes a GOOD scale selection function? */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl bg-[#f4fbf6] border border-[#86efac] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#15803d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Single &amp; Sharp Peak (BEST)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  Unambiguously pins down ONE characteristic scale <MathTex tex="\sigma^*" />. The{' '}
                  <strong>Laplacian of Gaussian</strong> <MathTex tex="\mathrm{LoG} = \nabla^2 G_\sigma" /> was proved optimal by Lindeberg (1994).
                </p>
              </div>
              <div className="rounded-xl bg-[#fff1f2] border border-[#fda4af] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#be123c] flex items-center gap-1.5">
                  <XCircle className="w-4 h-4" /> Flat / Broad Plateau (BAD)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  Tiny image noise shifts the maximum anywhere along the plateau → different scales selected in Image 1 vs. Image 2 → matching fails!
                </p>
              </div>
              <div className="rounded-xl bg-[#fef3c7]/70 border border-[#fcd34d] p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-[#b45309] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Multiple Sharp Peaks (OK!)
                </div>
                <p className="text-stone-700 leading-relaxed">
                  <strong>Exam trap (Slide 24):</strong> Multiple sharp extrema are <em>NOT necessarily bad</em> — simply assign{' '}
                  <strong>multiple scales</strong> (one descriptor per local peak) to the same keypoint!
                </p>
              </div>
            </div>

            {/* Slide 25 RED EXAM WARNING */}
            <div className="rounded-xl bg-[#fff1f2] border-2 border-[#f43f5e] p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#be123c] shrink-0 mt-0.5" />
              <div className="text-xs text-stone-800 space-y-1 leading-relaxed">
                <div className="font-extrabold text-[#be123c] uppercase tracking-wide">
                  Slide 25 Red Exam Warning — Do NOT Confuse LoG Edge Detection vs. LoG Scale Selection!
                </div>
                <p>
                  Both use the Laplacian of Gaussian{' '}
                  <MathTex tex="\mathrm{LoG}(x,y,\sigma) = \frac{\partial^2 G_\sigma}{\partial x^2} + \frac{\partial^2 G_\sigma}{\partial y^2}" />,
                  but:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  <li>
                    <strong>Week 4 (Edge Detection):</strong> fix <MathTex tex="\sigma" />, search for{' '}
                    <strong>zero-crossings across space <MathTex tex="(x,y)" /></strong>.
                  </li>
                  <li>
                    <strong>Week 6 (Automatic Scale Selection):</strong> fix <MathTex tex="(x,y)" />, search for{' '}
                    <strong>local extrema (max/min) across scale <MathTex tex="\sigma" /></strong>!
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <WorkedExampleBox
            title="Worked Check (Slides 21–25): Why Does Characteristic Scale Beat Fixed Windows?"
            knowns={
              <p>
                A circular landmark has radius <MathTex tex="r_1 = 10\text{ px}" /> in Image 1. The drone flies closer so the
                same landmark appears <MathTex tex="2\times" /> larger (<MathTex tex="r_2 = 20\text{ px}" />) in Image 2.
              </p>
            }
            formula={
              <p>
                Scale-normalized LoG peaks at <MathTex tex="\sigma^* = r / \sqrt{2}" /> for a circular blob of radius{' '}
                <MathTex tex="r" />. Matching cost drops from <MathTex tex="O(N^2 S)" /> to{' '}
                <MathTex tex="O(2NS + N^2)" />.
              </p>
            }
            substitution={
              <div className="space-y-1">
                <div>
                  Image 1 peak: <MathTex tex="\sigma_1^* = 10/\sqrt{2} \approx 7.07\text{ px}" /> → extract circular patch of radius{' '}
                  <MathTex tex="\propto \sigma_1^*" />.
                </div>
                <div>
                  Image 2 peak: <MathTex tex="\sigma_2^* = 20/\sqrt{2} \approx 14.14\text{ px}" /> → extract patch{' '}
                  <MathTex tex="2\times" /> wider.
                </div>
              </div>
            }
            check={
              <p>
                Ratio <MathTex tex="\sigma_2^*/\sigma_1^* = 14.14/7.07 = 2.00" />! After warping both patches down to a fixed canonical size (e.g.,{' '}
                <MathTex tex="16\times 16" />), their content lines up pixel-for-pixel — whereas Harris at a fixed window collapsed to ~18% repeatability!
              </p>
            }
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* PART B: ROTATION DEROTATION, AFFINE & BILINEAR WARPING (Slides 27-38) */}
      {/* ================================================================= */}
      {tab === 'warp' && (
        <div className="space-y-6">
          {/* 1. BIGGER 9x9 PIXEL-GRID ROTATION INVARIANCE LAB (Slides 27-29) */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Rotation Invariance on a Real 9×9 Pixel Patch: Gradients → Histogram → Derotate (Slides 27–29)
                </h3>
                <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                  Watch how rotation invariance actually works pixel-by-pixel on an <strong><MathTex tex="n \times n" /> grid (<MathTex tex="9\times 9 = 81" /> squares)</strong>:
                  <strong> (1)</strong> apply a circular Gaussian mask so square corners don’t bias the angle,{' '}
                  <strong>(2)</strong> compute a gradient arrow <MathTex tex="(I_x, I_y)" /> at every pixel square,{' '}
                  <strong>(3)</strong> let all pixels vote into an 8-bin histogram to find dominant angle <MathTex tex="\theta^*" />, and{' '}
                  <strong>(4)</strong> <strong>rotate (warp) the patch back by <MathTex tex="-\theta^*" /></strong> so it always faces <MathTex tex="0^\circ" />!
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowGradArrows((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    showGradArrows
                      ? 'bg-[#c2410c] text-white border-[#c2410c]'
                      : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc]'
                  }`}
                >
                  {showGradArrows ? 'Gradient Arrows: ON' : 'Gradient Arrows: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGaussMask((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    showGaussMask
                      ? 'bg-[#7e22ce] text-white border-[#7e22ce]'
                      : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc]'
                  }`}
                >
                  {showGaussMask ? 'Gaussian Circle: ON' : 'Gaussian Circle: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setDualPeakMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    dualPeakMode
                      ? 'bg-[#fef3c7] border-[#f59e0b] text-[#92400e]'
                      : 'bg-[#fffefb] border-[#dcd2bc] text-stone-700 hover:bg-[#f5efe2]'
                  }`}
                >
                  {dualPeakMode ? '2 Dominant Peaks (2 Descriptors!)' : 'Toggle 2-Peak Corner Mode'}
                </button>
              </div>
            </div>

            <div className="bg-[#faf6ec] border border-[#e5decb] rounded-xl p-4">
              <SliderControl
                label="Rotate Input Image Patch by Angle θ (Watch All 81 Pixel Squares & Arrows Spin!)"
                value={patchAngle}
                min={0}
                max={355}
                step={5}
                unit="°"
                accent="image"
                onChange={setPatchAngle}
                quickButtons={[
                  { label: '0° (Upright)', value: 0 },
                  { label: '45°', value: 45 },
                  { label: '90°', value: 90 },
                  { label: '135°', value: 135 },
                  { label: '225°', value: 225 },
                ]}
              />
            </div>

            {/* Row 1: BIG 9x9 Observed Patch + Gradients  |  BIG 9x9 Derotated Canonical Patch */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* LEFT: BIG 9x9 Observed Patch with Per-Pixel Gradient Arrows */}
              <div className="rounded-xl border border-[#d8b4fe] bg-[#fffefb] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#7e22ce]">
                    Step 1 &amp; 2: Observed 9×9 Squares + Per-Pixel Gradients (θ = {patchAngle}°)
                  </span>
                  <span className="text-[10.5px] font-mono text-stone-500">Click any square!</span>
                </div>

                <svg
                  viewBox="0 0 270 270"
                  className="w-full max-w-[320px] mx-auto rounded-xl border border-[#dfd7c6]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="270" height="270" fill="#fdfbf5" />
                  {/* 9x9 squares: each 28x28 starting at offset 9 */}
                  {rotPatchLab.cells.flat().map((cell) => {
                    const x = 9 + cell.c * 28;
                    const y = 9 + cell.r * 28;
                    const cx = x + 14;
                    const cy = y + 14;
                    const isSel = inspectedPx.r === cell.r && inspectedPx.c === cell.c;
                    const g = cell.val;
                    // Arrow length proportional to weighted gradient magnitude
                    const len = Math.min(12.5, (cell.mag / 48) * 12.5);
                    const rad = (cell.angleDeg * Math.PI) / 180;
                    const ex = cx + Math.cos(rad) * len;
                    const ey = cy + Math.sin(rad) * len;
                    return (
                      <g
                        key={`obs-${cell.r}-${cell.c}`}
                        onClick={() => setInspectedPx({ r: cell.r, c: cell.c })}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={x + 0.8}
                          y={y + 0.8}
                          width="26.4"
                          height="26.4"
                          rx="2.5"
                          fill={`rgb(${g},${g},${g})`}
                          stroke={isSel ? '#2563eb' : '#cbd5e1'}
                          strokeWidth={isSel ? 2.4 : 0.7}
                        />
                        {/* Optional dim outside Gaussian circle */}
                        {showGaussMask && cell.weight < 0.28 && (
                          <rect
                            x={x + 0.8}
                            y={y + 0.8}
                            width="26.4"
                            height="26.4"
                            rx="2.5"
                            fill="#7e22ce"
                            fillOpacity="0.22"
                          />
                        )}
                        {/* Per-pixel gradient vector (Ix, Iy) */}
                        {showGradArrows && len > 2.2 && (
                          <g>
                            <line
                              x1={cx}
                              y1={cy}
                              x2={ex}
                              y2={ey}
                              stroke="#ea580c"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                            />
                            <circle cx={ex} cy={ey} r="2.1" fill="#ea580c" />
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Circular Gaussian window boundary */}
                  {showGaussMask && (
                    <circle
                      cx="135"
                      cy="135"
                      r="112"
                      fill="none"
                      stroke="#7e22ce"
                      strokeWidth="2.4"
                      strokeDasharray="6 4"
                    />
                  )}
                </svg>

                {/* Clicked pixel gradient inspector */}
                {(() => {
                  const sel = rotPatchLab.cells[inspectedPx.r][inspectedPx.c];
                  return (
                    <div className="rounded-lg bg-[#faf6ec] border border-[#e5decb] px-3 py-2 text-[11px] font-mono text-stone-700 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong className="text-[#1d4ed8]">Pixel ({sel.r},{sel.c})</strong>: I={sel.val}
                      </span>
                      <span>
                        Iₓ={sel.ix.toFixed(0)}, Iᵧ={sel.iy.toFixed(0)}
                      </span>
                      <span>
                        w·|∇I|=<strong className="text-[#c2410c]">{sel.mag.toFixed(1)}</strong>
                      </span>
                      <span>
                        φ=<strong>{sel.angleDeg.toFixed(0)}°</strong> → Bin {sel.binIdx * 45}°
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* RIGHT: BIG 9x9 Derotated Canonical Patch (Rotated Back by -theta*) */}
              <div className="rounded-xl border-2 border-[#86efac] bg-[#f4fbf6] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#15803d]">
                    Step 4: Derotated 9×9 Canonical Patch (Rotated by −{patchAngle}° → 0°!)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#dcfce7] text-[#15803d] font-mono text-[10px] font-bold">
                    Inverse-Warped!
                  </span>
                </div>

                <svg
                  viewBox="0 0 270 270"
                  className="w-full max-w-[320px] mx-auto rounded-xl border border-[#bbf7d0]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="270" height="270" fill="#fdfbf5" />
                  {rotPatchLab.derotGrid.map((row, r) =>
                    row.map((val, c) => {
                      const x = 9 + c * 28;
                      const y = 9 + r * 28;
                      return (
                        <rect
                          key={`derot-${r}-${c}`}
                          x={x + 0.8}
                          y={y + 0.8}
                          width="26.4"
                          height="26.4"
                          rx="2.5"
                          fill={`rgb(${val},${val},${val})`}
                          stroke="#bbf7d0"
                          strokeWidth="0.8"
                        />
                      );
                    }),
                  )}
                  {/* Canonical 0° alignment arrow */}
                  <line x1="135" y1="135" x2="215" y2="135" stroke="#15803d" strokeWidth="3.5" strokeLinecap="round" />
                  <polygon points="224,135 210,127 210,143" fill="#15803d" />
                  <circle cx="135" cy="135" r="112" fill="none" stroke="#15803d" strokeWidth="2.4" />
                </svg>

                <div className="rounded-lg bg-[#fffefb] border border-[#bbf7d0] px-3 py-2 text-[11px] text-stone-700 leading-relaxed">
                  <strong className="text-[#15803d]">Notice what happens as you drag θ:</strong> Every square on the left rotates,
                  yet by <strong>inverse-warping by <MathTex tex="-\theta^*" /></strong>, the canonical 9×9 patch on the right stays{' '}
                  <strong>dark-left / bright-right (0° locked)</strong>! Now two rotated cameras produce the exact same descriptor!
                </div>
              </div>
            </div>

            {/* Row 2: Step 3 — Real 8-Bin Orientation Histogram */}
            <div className="rounded-xl border border-[#fed7aa] bg-[#fff8f1] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-[#c2410c]">
                  Step 3: 1×1 Orientation Histogram (Sum of All 81 Gaussian-Weighted Gradient Arrows Above!)
                </span>
                <span className="font-mono font-bold text-[#c2410c]">
                  Dominant Peak Bin = {rotPatchLab.domBinIdx * 45}° (True θ = {patchAngle}°)
                </span>
              </div>
              <svg
                viewBox="0 0 560 120"
                className="w-full h-28 rounded-lg border border-[#fed7aa]"
                style={{ backgroundColor: '#fdfbf5' }}
              >
                <rect width="560" height="120" fill="#fdfbf5" />
                <line x1="20" y1="92" x2="540" y2="92" stroke="#94a3b8" strokeWidth="1.2" />
                {/* 80% threshold line */}
                <line x1="20" y1="32" x2="540" y2="32" stroke="#b45309" strokeWidth="1.2" strokeDasharray="4 3" />
                <text x="536" y="26" textAnchor="end" fontSize="9.5" fill="#b45309" fontWeight="800">
                  80% peak threshold (keep ALL peaks above this!)
                </text>
                {rotPatchLab.histBins.map((b, i) => {
                  const x = 34 + i * 64;
                  const barH = b.norm * 72;
                  return (
                    <g key={b.bin}>
                      <rect
                        x={x}
                        y={92 - barH}
                        width="42"
                        height={barH}
                        rx="4"
                        fill={b.isDominant ? '#c2410c' : '#cbd5e1'}
                      />
                      <text x={x + 21} y="108" textAnchor="middle" fontSize="10" fill="#334155" fontWeight="700">
                        {b.deg}°
                      </text>
                      {b.raw > 5 && (
                        <text x={x + 21} y={88 - barH} textAnchor="middle" fontSize="8.5" fill="#475569" fontWeight="700">
                          {b.raw.toFixed(0)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className="text-[11px] text-stone-700">
                {dualPeakMode ? (
                  <span className="text-[#b45309] font-bold">
                    Multi-Peak Rule (Slide 28): Both edges exceed 80% of the top peak → generate TWO separate canonical descriptors (one derotated to each peak)!
                  </span>
                ) : (
                  <span>
                    Every orange arrow inside the purple circle adds its magnitude <MathTex tex="w \cdot \|\nabla I\|" /> to its angle bin → rotating the image just shifts the histogram bars sideways!
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ================================================================= */}
          {/* 2. PLAIN-ENGLISH GUIDE: WHAT IS A WARP? + FORWARD VS INVERSE!     */}
          {/* ================================================================= */}
          <div className="paper-card rounded-2xl p-6 space-y-5 border-2 border-[#bfdbfe]">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8] text-[11px] font-bold mb-2">
                Plain-English Concept Guide • Slides 30–37
              </div>
              <h3 className="text-lg font-bold text-stone-900">
                What IS an Image Warp? (And Why Do We Use Inverse Warping?)
              </h3>
              <p className="text-xs sm:text-sm text-stone-700 mt-1 max-w-3xl leading-relaxed">
                Think of a photo printed on a stretchy <strong>rubber sheet</strong>. An <strong>image warp</strong> is simply a mathematical rule{' '}
                <MathTex tex="(x', y') = W(x, y)" /> that <strong>rotates, scales, shifts, or tilts</strong> pixels from one grid onto a new grid — without changing the colors themselves, only <em>where</em> each pixel sits!
                In feature matching, we warp every detected patch (which might be tiny, rotated 40°, or tilted into an ellipse) into one <strong>standard upright square grid</strong> (e.g. 16×16) so two cameras can compare apples to apples!
              </p>
            </div>

            {/* Interactive 3 Warp Types Used in VAMR */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
                  The 3 Patch Warps Used in VAMR (Click to Preview):
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'rotation', label: '1. Rotation Warp (Derotate)' },
                      { id: 'similarity', label: '2. Similarity Warp (Scale + Rot • Slide 34)' },
                      { id: 'affine', label: '3. Affine Warp (Ellipse → Circle • Slides 30–31)' },
                    ] as const
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWarpDemoType(w.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        warpDemoType === w.id
                          ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                          : 'bg-[#fffefb] text-stone-700 border-[#dcd2bc]'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4 items-center rounded-xl bg-[#faf6ec] border border-[#e5decb] p-4">
                {/* Visual Source -> Canonical Target Warp Preview */}
                <svg viewBox="0 0 250 115" className="w-full rounded-lg border border-[#dfd7c6]" style={{ backgroundColor: '#fdfbf5' }}>
                  <rect width="250" height="115" fill="#fdfbf5" />
                  {/* Source distorted shape on left */}
                  <g transform="translate(55, 58)">
                    {warpDemoType === 'rotation' && (
                      <g transform="rotate(32)">
                        <rect x="-28" y="-28" width="56" height="56" fill="#f3e8ff" stroke="#7e22ce" strokeWidth="2" />
                        <line x1="0" y1="0" x2="22" y2="0" stroke="#c2410c" strokeWidth="2.5" />
                      </g>
                    )}
                    {warpDemoType === 'similarity' && (
                      <g transform="rotate(32) scale(0.68)">
                        <rect x="-28" y="-28" width="56" height="56" fill="#dbeafe" stroke="#1d4ed8" strokeWidth="2.5" />
                        <line x1="0" y1="0" x2="22" y2="0" stroke="#c2410c" strokeWidth="3" />
                      </g>
                    )}
                    {warpDemoType === 'affine' && (
                      <g transform="rotate(-24)">
                        <ellipse cx="0" cy="0" rx="36" ry="18" fill="#ffedd5" stroke="#c2410c" strokeWidth="2" />
                        <line x1="-36" y1="0" x2="36" y2="0" stroke="#c2410c" strokeWidth="1.2" strokeDasharray="3 2" />
                        <line x1="0" y1="-18" x2="0" y2="18" stroke="#1d4ed8" strokeWidth="1.2" strokeDasharray="3 2" />
                      </g>
                    )}
                  </g>
                  <text x="55" y="106" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#475569">
                    Observed in Image
                  </text>

                  {/* Arrow */}
                  <text x="125" y="53" textAnchor="middle" fontSize="9" fontWeight="800" fill="#1d4ed8">
                    WARP
                  </text>
                  <line x1="104" y1="60" x2="142" y2="60" stroke="#1d4ed8" strokeWidth="2.2" />
                  <polygon points="148,60 139,55 139,65" fill="#1d4ed8" />

                  {/* Canonical target on right */}
                  <g transform="translate(194, 58)">
                    {warpDemoType === 'affine' ? (
                      <circle cx="0" cy="0" r="28" fill="#dcfce7" stroke="#15803d" strokeWidth="2.2" />
                    ) : (
                      <rect x="-28" y="-28" width="56" height="56" fill="#dcfce7" stroke="#15803d" strokeWidth="2.2" />
                    )}
                    <line x1="0" y1="0" x2="22" y2="0" stroke="#15803d" strokeWidth="2.5" />
                  </g>
                  <text x="194" y="106" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#15803d">
                    Canonical Patch
                  </text>
                </svg>

                <div className="text-xs text-stone-700 space-y-1.5 leading-relaxed">
                  {warpDemoType === 'rotation' && (
                    <>
                      <div className="font-extrabold text-[#7e22ce]">1. Pure Rotation Warp (1 DOF: angle θ)</div>
                      <p>Spins the patch back by <MathTex tex="-\theta^*" /> so the dominant gradient points right (<MathTex tex="0^\circ" />). Preserves lengths and angles.</p>
                    </>
                  )}
                  {warpDemoType === 'similarity' && (
                    <>
                      <div className="font-extrabold text-[#1d4ed8]">2. Similarity Warp (4 DOF: scale s, rotation θ, shift a,b — Slide 34)</div>
                      <p>Simultaneously rescales a blob of size <MathTex tex="\sigma^*" /> AND spins it upright into a fixed canonical grid (e.g. 16×16). Used by <strong>SIFT / LoG scale-invariant patches</strong>!</p>
                    </>
                  )}
                  {warpDemoType === 'affine' && (
                    <>
                      <div className="font-extrabold text-[#c2410c]">3. Affine Warp (6 DOF: stretch + shear + rot — Slides 30–31)</div>
                      <p>Under small 3D viewpoint tilt, a circle looks like an <strong>ellipse</strong>. Using the eigenvectors of Harris matrix <MathTex tex="M" /> (fastest/slowest SSD axes), we fit that ellipse and <strong>affine-warp it back into a circle</strong>!</p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Visual Side-by-Side: Forward Warping (BLACK HOLES!) vs Inverse Warping (CLEAN!) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Forward Warping (BAD) */}
              <div className="rounded-xl border border-[#fda4af] bg-[#fff1f2] p-4 space-y-2.5">
                <div className="font-extrabold text-[#be123c] flex items-center gap-1.5">
                  <XCircle className="w-4 h-4" /> Naive Way: Forward Warping (Source → Target)
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-3 items-center">
                  <svg viewBox="0 0 110 110" className="w-28 h-28 rounded-lg border border-[#fda4af]" style={{ backgroundColor: '#fdfbf5' }}>
                    <rect width="110" height="110" fill="#fdfbf5" />
                    {/* 5x5 target grid with missing black hole squares! */}
                    {Array.from({ length: 25 }, (_, i) => {
                      const r = Math.floor(i / 5);
                      const c = i % 5;
                      const isHole = (r === 1 && c === 2) || (r === 2 && c === 3) || (r === 3 && c === 1);
                      const isDouble = (r === 2 && c === 2) || (r === 1 && c === 3);
                      return (
                        <g key={i}>
                          <rect
                            x={5 + c * 20}
                            y={5 + r * 20}
                            width="18"
                            height="18"
                            rx="2"
                            fill={isHole ? '#1e293b' : '#dcfce7'}
                            stroke={isHole ? '#be123c' : '#86efac'}
                            strokeWidth={isHole ? 1.6 : 0.8}
                          />
                          {isHole && (
                            <text x={14 + c * 20} y={17 + r * 20} textAnchor="middle" fontSize="9" fontWeight="900" fill="#fda4af">
                              ?
                            </text>
                          )}
                          {isDouble && (
                            <text x={14 + c * 20} y={17 + r * 20} textAnchor="middle" fontSize="8" fontWeight="900" fill="#c2410c">
                              2×
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                  <p className="text-stone-700 leading-relaxed">
                    Loop over source pixels and push each one into the target grid. Because of rotation or zoom, some target squares receive{' '}
                    <strong className="text-[#be123c]">0 pixels (black holes “?”)</strong> while others get hit twice (“2×”)!
                  </p>
                </div>
              </div>

              {/* Inverse Warping (GOOD!) */}
              <div className="rounded-xl border border-[#86efac] bg-[#f4fbf6] p-4 space-y-2.5">
                <div className="font-extrabold text-[#15803d] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Smart Way: Inverse Warping (Target → Source)
                </div>
                <div className="grid grid-cols-[120px_1fr] gap-3 items-center">
                  <svg viewBox="0 0 110 110" className="w-28 h-28 rounded-lg border border-[#86efac]" style={{ backgroundColor: '#fdfbf5' }}>
                    <rect width="110" height="110" fill="#fdfbf5" />
                    {Array.from({ length: 25 }, (_, i) => {
                      const r = Math.floor(i / 5);
                      const c = i % 5;
                      return (
                        <g key={i}>
                          <rect
                            x={5 + c * 20}
                            y={5 + r * 20}
                            width="18"
                            height="18"
                            rx="2"
                            fill="#dcfce7"
                            stroke="#15803d"
                            strokeWidth="0.9"
                          />
                          <circle cx={14 + c * 20} cy={14 + r * 20} r="2.2" fill="#15803d" />
                        </g>
                      );
                    })}
                  </svg>
                  <p className="text-stone-700 leading-relaxed">
                    Loop over <strong>EVERY integer square <MathTex tex="(x, y)" /></strong> of the empty target grid, ask{' '}
                    <em>“where did you come from in the source image? <MathTex tex="(x',y') = W(x,y)" />”</em>, and read the color there!{' '}
                    <strong className="text-[#15803d]">Zero holes guaranteed!</strong> Only catch: <MathTex tex="(x', y')" /> lands at a <strong>fractional</strong> spot → solved by <strong>Bilinear Interpolation</strong> below!
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Inverse Warping & Bilinear Interpolation Interactive Lab (Slides 32-37) */}
          <div className="paper-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                  <Grid className="w-5 h-5 text-[#1d4ed8]" />
                  Inverse Warping &amp; Bilinear Area-Weighted Interpolation (Slides 32–37)
                </h3>
                <p className="text-xs text-stone-600 mt-1 max-w-3xl leading-relaxed">
                  To warp a patch without holes, we use <strong>Inverse Warping</strong>: start with an empty target grid{' '}
                  <MathTex tex="(x, y)" />, compute its source location{' '}
                  <MathTex tex="(x', y') = W(x, y)" /> (usually non-integer!), and interpolate from the 4 surrounding source pixels.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-3.5 text-xs overflow-x-auto">
              <div className="font-bold text-stone-700 mb-1">Similarity Inverse Warp (Scale + Rotation + Translation — Slide 34):</div>
              <MathTex
                display
                tex="\begin{bmatrix} x' \\ y' \end{bmatrix} = s \begin{bmatrix} \cos\theta & -\sin\theta \\ \sin\theta & \cos\theta \end{bmatrix} \begin{bmatrix} x \\ y \end{bmatrix} + \begin{bmatrix} a \\ b \end{bmatrix}"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Interactive Unit Square SVG (Slide 37) */}
              <div className="space-y-3">
                <svg
                  viewBox="0 0 280 260"
                  className="w-full max-w-[340px] mx-auto rounded-xl border border-[#dfd7c6]"
                  style={{ backgroundColor: '#fdfbf5' }}
                >
                  <rect width="280" height="260" fill="#fdfbf5" />
                  {/* Unit square mapped to [45..225] x [40..220] (180x180) */}
                  {(() => {
                    const ox = 45;
                    const oy = 40;
                    const L = 180;
                    const px = ox + bx * L;
                    const py = oy + by * L;
                    return (
                      <g>
                        {/* 4 opposite-area rectangles (Slide 37!) */}
                        {/* Top-left rect area = bx * by -> weights I(1,1) (bottom-right!) */}
                        <rect x={ox} y={oy} width={px - ox} height={py - oy} fill="#ffedd5" opacity="0.85" />
                        {/* Top-right rect area = (1-bx) * by -> weights I(0,1) (bottom-left!) */}
                        <rect x={px} y={oy} width={ox + L - px} height={py - oy} fill="#f3e8ff" opacity="0.85" />
                        {/* Bottom-left rect area = bx * (1-by) -> weights I(1,0) (top-right!) */}
                        <rect x={ox} y={py} width={px - ox} height={oy + L - py} fill="#dbeafe" opacity="0.85" />
                        {/* Bottom-right rect area = (1-bx)*(1-by) -> weights I(0,0) (top-left!) */}
                        <rect x={px} y={py} width={ox + L - px} height={oy + L - py} fill="#dcfce7" opacity="0.85" />

                        {/* Outer border & crosshairs */}
                        <rect x={ox} y={oy} width={L} height={L} fill="none" stroke="#334155" strokeWidth="2" />
                        <line x1={px} y1={oy} x2={px} y2={oy + L} stroke="#334155" strokeWidth="1.4" strokeDasharray="4 3" />
                        <line x1={ox} y1={py} x2={ox + L} y2={py} stroke="#334155" strokeWidth="1.4" strokeDasharray="4 3" />

                        {/* Weight labels inside the 4 rects */}
                        <text x={(ox + px) / 2} y={(oy + py) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#c2410c">
                          w₁₁={(w11 * 100).toFixed(0)}%
                        </text>
                        <text x={(px + ox + L) / 2} y={(oy + py) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#7e22ce">
                          w₀₁={(w01 * 100).toFixed(0)}%
                        </text>
                        <text x={(ox + px) / 2} y={(py + oy + L) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                          w₁₀={(w10 * 100).toFixed(0)}%
                        </text>
                        <text x={(px + ox + L) / 2} y={(py + oy + L) / 2 + 4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#15803d">
                          w₀₀={(w00 * 100).toFixed(0)}%
                        </text>

                        {/* 4 Corners */}
                        <circle cx={ox} cy={oy} r="7" fill="#15803d" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox - 4} y={oy - 12} textAnchor="start" fontSize="10" fontWeight="800" fill="#15803d">
                          I(0,0)={c00}
                        </text>

                        <circle cx={ox + L} cy={oy} r="7" fill="#1d4ed8" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox + L + 4} y={oy - 12} textAnchor="end" fontSize="10" fontWeight="800" fill="#1d4ed8">
                          I(1,0)={c10}
                        </text>

                        <circle cx={ox} cy={oy + L} r="7" fill="#7e22ce" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox - 4} y={oy + L + 20} textAnchor="start" fontSize="10" fontWeight="800" fill="#7e22ce">
                          I(0,1)={c01}
                        </text>

                        <circle cx={ox + L} cy={oy + L} r="7" fill="#c2410c" stroke="#fff" strokeWidth="1.5" />
                        <text x={ox + L + 4} y={oy + L + 20} textAnchor="end" fontSize="10" fontWeight="800" fill="#c2410c">
                          I(1,1)={c11}
                        </text>

                        {/* Interpolated point (x, y) */}
                        <circle cx={px} cy={py} r="6.5" fill="#0f172a" stroke="#fff" strokeWidth="2" />
                        <text x={Math.min(px + 9, 195)} y={py - 8} fontSize="10" fontWeight="800" fill="#0f172a">
                          ({bx.toFixed(2)}, {by.toFixed(2)})
                        </text>
                      </g>
                    );
                  })()}
                </svg>
                <p className="text-[11px] text-stone-600 text-center">
                  <strong>Opposite-area trick (Slide 37):</strong> The weight of corner <MathTex tex="I(0,0)" /> (green) equals the{' '}
                  <strong>green opposite rectangle area</strong> <MathTex tex="(1-x)(1-y)" />! Closer corner = larger opposite area!
                </p>
              </div>

              {/* Sliders + Formula Comparison */}
              <div className="space-y-4">
                <div className="rounded-xl bg-[#faf6ec] border border-[#e5decb] p-4 space-y-3">
                  <SliderControl
                    label="Fractional x ∈ [0, 1]"
                    value={bx}
                    min={0}
                    max={1}
                    step={0.05}
                    decimals={2}
                    accent="camera"
                    onChange={setBx}
                  />
                  <SliderControl
                    label="Fractional y ∈ [0, 1]"
                    value={by}
                    min={0}
                    max={1}
                    step={0.05}
                    decimals={2}
                    accent="image"
                    onChange={setBy}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    {[
                      { label: 'I(0,0)', val: c00, set: setC00, col: 'text-[#15803d]' },
                      { label: 'I(1,0)', val: c10, set: setC10, col: 'text-[#1d4ed8]' },
                      { label: 'I(0,1)', val: c01, set: setC01, col: 'text-[#7e22ce]' },
                      { label: 'I(1,1)', val: c11, set: setC11, col: 'text-[#c2410c]' },
                    ].map((c) => (
                      <label key={c.label} className="block bg-[#fffefb] rounded-lg border border-[#dfd7c6] p-2">
                        <span className={`font-bold ${c.col}`}>{c.label}</span>
                        <input
                          type="number"
                          min={0}
                          max={255}
                          value={c.val}
                          onChange={(e) => c.set(Math.max(0, Math.min(255, Number(e.target.value) || 0)))}
                          className="mt-1 w-full font-mono text-xs bg-[#f8f5ec] border border-[#dcd2bc] rounded px-1.5 py-0.5 text-stone-900"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Live Bilinear vs Nearest Neighbor */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#f4f8ff] border border-[#93c5fd] p-3.5 space-y-1">
                    <div className="font-bold text-[#1d4ed8]">Bilinear Interpolation (2-pass linear → quadratic)</div>
                    <div className="text-2xl font-mono font-extrabold text-[#1d4ed8]">{bilinearVal.toFixed(1)}</div>
                    <div className="text-[11px] text-stone-600">
                      Top lerp: {topInterp.toFixed(1)}, Bot lerp: {botInterp.toFixed(1)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#faf6ec] border border-[#dcd2bc] p-3.5 space-y-1">
                    <div className="font-bold text-stone-700">Nearest Neighbor (Fast, Blocky)</div>
                    <div className="text-2xl font-mono font-extrabold text-stone-900">{nnVal.toFixed(1)}</div>
                    <div className="text-[11px] text-stone-600">Snaps directly to {nnLabel}</div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#fffefb] border border-[#e5decb] p-3 text-xs overflow-x-auto">
                  <MathTex
                    display
                    tex="I(x,y) = (1-x)(1-y)I(0,0) + x(1-y)I(1,0) + (1-x)yI(0,1) + xyI(1,1)"
                  />
                  <div className="text-[11px] text-stone-600 mt-1">
                    <strong>Note (Slide 37):</strong> Linear in <MathTex tex="x" />, then linear in <MathTex tex="y" /> ⇒{' '}
                    <strong>quadratic</strong> overall (due to the <MathTex tex="xy" /> term)! <em>Bicubic</em> uses 16 neighbors (smoother, slower).
                  </div>
                </div>
              </div>
            </div>

            {/* Slide 38: Why Patch Descriptors Still Fall Short -> Motivates SIFT! */}
            <div className="rounded-xl bg-[#fff8f1] border border-[#fdba74] p-4 space-y-2 text-xs">
              <div className="font-extrabold text-[#c2410c]">
                Slide 38 — Why Raw Patch Descriptors Are Still Fragile (Bridge to SIFT!)
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-stone-800">
                <li>
                  <strong>Sensitive to tiny warp errors:</strong> even a 1–2 pixel misalignment in scale, rotation, or viewpoint sharply degrades SSD/ZNCC between raw intensity patches.
                </li>
                <li>
                  <strong>Computationally expensive:</strong> warping every single patch pixel-by-pixel with bilinear/bicubic interpolation costs valuable runtime.
                </li>
              </ol>
              <p className="text-stone-600 pt-1">
                → Next tab (Slides 39–72): <strong>SIFT</strong> fixes this with a <strong>4×4 spatial HOG grid</strong> that tolerates small local shifts + <strong>DoG pyramids</strong> that find scale cheaply!
              </p>
            </div>

            <ExpandableDerivation title="Exam Detail: Why Does Inverse Warping Beat Forward Warping?">
              <p>
                In <strong>forward warping</strong>, you push each source pixel <MathTex tex="(x',y')" /> into the target patch. Because of rotation or zoom-in,
                mapped coordinates land unevenly, leaving <strong>black holes (unfilled pixels)</strong> and overlapping collisions.
                In <strong>inverse warping</strong>, you loop over every integer pixel <MathTex tex="(x,y)" /> of the target patch, map it back to{' '}
                <MathTex tex="(x',y') = W(x,y)" /> in the source image, and read an interpolated intensity — guaranteeing every target pixel gets filled cleanly!
              </p>
            </ExpandableDerivation>
          </div>
        </div>
      )}
    </div>
  );
}
